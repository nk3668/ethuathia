// @vitest-environment jsdom
/**
 * The roster on screen (ETH-068): the Roster tab, naming an adventurer in a party slot, keeping and
 * dismissing, and what the graveyard, the run summary and the old-save notice say.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOADOUTS, talentBuildProblems, TALENTS, UPGRADES } from '../../src/content';
import { newRecord } from '../../src/meta';
import type { AdventurerRecord, Profile, RecruitPick } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunConfig, RunResult } from '../../src/sim';
import { unspentTalentInfo } from '../../src/ui/prepare/hubSummary';
import { applyPreparePartyLoadout } from '../../src/ui/prepare/loadoutApply';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { AppShell } from '../../src/ui/shell/AppShell';
import { RunSummaryRoster } from '../../src/ui/shell/RunSummaryRoster';
import { GraveyardPanel } from '../../src/ui/stats/GraveyardPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', report: null, startError: null, pastRun: null });
  useUiStore.setState({ openWindow: null, helpOpen: false, drawerOpen: false, dismissing: null, justImported: false });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const profile = () => useProfileStore.getState().profile;
const records = () => profile().adventurers.records;
const slots = () => profile().prepare.choices.party.slots;
const record = (id: string) => records()[id] as AdventurerRecord;

/** Adds a record to the stored profile and returns its id. */
function add(name: string, over: Partial<AdventurerRecord> = {}, runs = 1): string {
  const { slice, record: fresh } = newRecord(profile().adventurers, { name, classId: 'class.vanguard', raceId: 'race.human', born: 1 });
  const full: AdventurerRecord = { ...fresh, history: { ...fresh.history, runs }, ...over };
  useProfileStore.setState((s) => ({ profile: { ...s.profile, adventurers: { ...slice, records: { ...slice.records, [full.id]: full } } } }));
  return full.id;
}

function setSlots(...next: RecruitPick[]): void {
  useProfileStore.setState((s) => ({
    profile: { ...s.profile, prepare: { choices: { ...s.profile.prepare.choices, party: { ...s.profile.prepare.choices.party, slots: next } } } },
  }));
}

const named = (id: string): RecruitPick => ({ classId: 'class.vanguard', raceId: 'race.human', recordId: id });

const berth = UPGRADES.all().find((n) => n.grants.some((g) => g.kind === 'capacity' && g.key === 'partySize')) as { id: string };
function twoSlots(): void {
  useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { ...s.profile.upgrades, owned: [berth.id] } } }));
}

const openTab = (name: string | RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const card = (name: string) => within(screen.getByRole('region', { name: 'Roster' })).getByRole('listitem', { name });

describe('the Roster tab', () => {
  it('appears once anyone is on the roster, and lists them with their history', () => {
    render(<PrepareScreen />);
    expect(screen.queryByRole('tab', { name: 'Roster' })).toBeNull();
    cleanup();

    const id = add('Mira', { peakLevel: 4, title: 'Mira the Bold', traits: ['trait.brave'] }, 5);
    setSlots(named(id));
    render(<PrepareScreen />);
    openTab('Roster');
    const text = card('Mira').textContent as string;
    for (const part of ['Human Vanguard', 'Lv 4', 'Mira the Bold', 'In party slot 1', '5 runs', 'Traits: trait.brave']) {
      expect(text).toContain(part);
    }
    expect(screen.getByRole('region', { name: 'Roster' }).textContent).toContain('1 of 50 adventurers');
  });

  it('sorts by name, runs survived and peak level', () => {
    add('Cato', { peakLevel: 9 }, 2);
    add('Abel', { peakLevel: 1 }, 1);
    add('Bram', { peakLevel: 5 }, 7);
    render(<PrepareScreen />);
    openTab('Roster');
    const order = () => within(screen.getByRole('region', { name: 'Roster' })).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'));
    const sort = (value: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Sort by' }), { target: { value } });
    expect(order()).toEqual(['Abel', 'Bram', 'Cato']);
    sort('runs');
    expect(order()).toEqual(['Bram', 'Cato', 'Abel']);
    sort('level');
    expect(order()).toEqual(['Cato', 'Bram', 'Abel']);
  });

  it('names the unlock that keeps someone from going, and the slot picker refuses them', () => {
    add('Odo', { classId: 'class.outrider' });
    render(<PrepareScreen />);
    const unlock = UPGRADES.all().find((n) => n.grants.some((g) => g.kind === 'unlock' && g.id === 'class.outrider'))?.name as string;
    const option = screen.getByRole('option', { name: new RegExp(`Odo.*locked: buy ${unlock}`) }) as HTMLOptionElement;
    expect(option.disabled).toBe(true);
    openTab('Roster');
    expect(card('Odo').textContent).toContain(`Can’t go until the guild buys ${unlock}.`);
  });

  it('keeps and releases an adventurer, up to the limit', () => {
    const id = add('Mira');
    render(<PrepareScreen />);
    openTab('Roster');
    const keep = () => within(card('Mira')).getByRole('button', { name: 'Keep Mira' });
    fireEvent.click(keep());
    expect(record(id).keep).toBe(true);
    expect(keep().getAttribute('aria-pressed')).toBe('true');
    expect(keep().textContent).toContain('Kept');
    fireEvent.click(keep());
    expect(record(id).keep).toBeUndefined();

    for (let i = 0; i < 46; i++) act(() => void add(`Kept ${i}`, { keep: true }));
    expect((keep() as HTMLButtonElement).disabled).toBe(true);
    expect(card('Mira').textContent).toContain('46 are kept already');
  });

  it('asks before dismissing, then frees their slot to a recruit', () => {
    const id = add('Mira');
    setSlots(named(id));
    render(<AppShell />);
    openTab('Roster');
    const ask = () => fireEvent.click(within(card('Mira')).getByRole('button', { name: 'Dismiss Mira' }));
    ask();
    const dialog = screen.getByRole('alertdialog', { name: 'Dismiss Mira?' });
    expect(screen.getByRole('main').hasAttribute('inert')).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(record(id)).toBeDefined();

    ask();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Dismiss for good' }));
    expect(records()[id]).toBeUndefined();
    expect(slots()).toEqual([{ classId: 'class.vanguard', raceId: 'race.human' }]);
    // Nobody is left, so the tab goes and the screen falls back to Embark.
    expect(screen.queryByRole('tab', { name: 'Roster' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Embark' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('naming an adventurer in a party slot', () => {
  const picker = (slot: number) => document.querySelector(`select[name="slot-${slot - 1}-adventurer"]`) as HTMLSelectElement;
  const pickerValue = (slot: number, id: string) => fireEvent.change(picker(slot), { target: { value: id } });
  const heroSelect = (kind: string) => document.querySelector(`select[name="slot-0-${kind}"]`) as HTMLSelectElement;

  it('fixes their class and race, and going back to a recruit frees them', () => {
    const id = add('Mira', { raceId: 'race.human' });
    render(<PrepareScreen />);
    pickerValue(1, id);
    expect(slots()[0]).toEqual(named(id));
    expect(heroSelect('class').disabled).toBe(true);
    expect(heroSelect('race').disabled).toBe(true);
    openTab(/Builds/);
    expect((screen.getByRole('combobox', { name: 'Active slot class' }) as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText('Mira keeps their class.')).toBeDefined();
    openTab('Embark');
    pickerValue(1, '');
    expect(slots()[0]?.recordId).toBeUndefined();
    expect(heroSelect('class').disabled).toBe(false);
  });

  it('will not name one adventurer in two slots', () => {
    const id = add('Mira');
    twoSlots();
    setSlots(named(id), { classId: null, raceId: null });
    render(<PrepareScreen />);
    // A party of more than one starts with its rows closed.
    for (const button of screen.getAllByRole('button', { expanded: false })) fireEvent.click(button);
    const option = [...picker(2).options].find((o) => o.value === id) as HTMLOptionElement;
    expect(option.disabled).toBe(true);
    expect(option.textContent).toContain('(in slot 1)');
  });

  it('saves a tactics edit to the adventurer, not the slot', () => {
    const id = add('Mira');
    setSlots(named(id));
    const tactics = { role: 'tactic.damage' };
    act(() => useProfileStore.getState().updateRunChoices({ party: { slots: [{ ...named(id), tactics }] } }));
    expect(record(id).tactics).toMatchObject(tactics);
    expect(slots()[0]).toEqual(named(id));
  });

  it('shows an adventurer’s own unspent points, not the slot’s', () => {
    const id = add('Mira');
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { ...s.profile.upgrades, owned: ['upgrade.training_grounds'] },
        mastery: { ...s.profile.mastery, classes: { ...s.profile.mastery.classes, 'class.vanguard': { xp: 100000 } } },
      } as Profile,
    }));
    setSlots(named(id));
    const before = unspentTalentInfo(profile(), profile().prepare.choices).total;
    const first = talentOf('class.vanguard');
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        adventurers: { ...s.profile.adventurers, records: { ...s.profile.adventurers.records, [id]: { ...record(id), talents: { [first]: 1 } } } },
      },
    }));
    expect(before).toBeGreaterThan(0);
    expect(unspentTalentInfo(profile(), profile().prepare.choices).total).toBe(before - 1);
  });

  it('stays through a loadout of the same class, and gives way to a recruit of another', () => {
    const id = add('Mira', { raceId: 'race.human' });
    const party = { slots: [named(id)] };
    const apply = (classId: string): readonly RecruitPick[] => {
      let next = party.slots as readonly RecruitPick[];
      applyPreparePartyLoadout({
        profile: profile(),
        party,
        loadout: { ...(LOADOUTS.all()[0] as ReturnType<typeof LOADOUTS.all>[number]), roster: [{ classId, raceId: null }] },
        slotCount: 1,
        slotClasses: [undefined],
        update: (_key, value) => {
          next = (value as typeof party).slots;
        },
        setLinkedBuilds: () => undefined,
      });
      return next;
    };
    expect(apply('class.vanguard')[0]).toMatchObject({ recordId: id, raceId: 'race.human' });
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, upgrades: { ...s.profile.upgrades, owned: UPGRADES.all().map((n) => n.id) } },
    }));
    expect(apply('class.outrider')[0]?.recordId).toBeUndefined();
  });

  it('takes the survivor into the next run, as auto-restart starts it', () => {
    const start = (seed: number): RunConfig => useProfileStore.getState().startRun(seed);
    const first = start(3);
    useProfileStore.getState().applyRunResult(retreat(first));
    const second = start(4);
    expect(second.party[0]?.recordId).toBe(first.party[0]?.recordId);
    expect(second.party[0]?.name).toBe(first.party[0]?.name);
  });
});

function talentOf(classId: string): string {
  return TALENTS.all().find((t) => talentBuildProblems(classId, { [t.id]: 1 }).length === 0)?.id as string;
}

function retreat(config: RunConfig): RunResult {
  return {
    ...emptyRunResult('retreat'),
    turns: 100,
    deepestDepth: 2,
    extras: {
      'run.party': config.party.map((m, i) => ({ actor: i + 1, name: m.name, classId: m.classId, raceId: m.raceId, recordId: m.recordId })),
    },
  };
}

describe('the graveyard', () => {
  it('shows the title, the epitaph and the best item, and says when none was recorded', () => {
    const dead = { status: 'fallen' as const, death: { depth: 3, turn: 9, run: 1, killer: null, how: 'fell' } };
    add('Mira', { ...dead, title: 'Mira the Bold', epitaph: 'Here lies Mira.', best: { def: 'item.iron_cap', name: '+1 Iron cap' } });
    add('Odo', { ...dead, best: null });
    add('Abel', dead);
    render(<GraveyardPanel />);
    const text = document.body.textContent as string;
    expect(text).toContain('Mira the Bold');
    expect(text).toContain('Here lies Mira.');
    expect(text).toContain('Best item: +1 Iron cap');
    expect(text).toContain('Wore nothing beyond starting kit');
    expect(text).toContain('Best item not recorded');
  });
});

describe('what the run did to the roster', () => {
  const party = (id: string) => [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', recordId: id }];

  it('names who earned a title and who left a full roster in the run summary', () => {
    const id = add('Mira', { title: 'Mira the Bold' }, 5);
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, adventurers: { ...s.profile.adventurers, notice: { reason: 'full', run: s.profile.history.totals.runs, names: ['Odo', 'Abel'] } } },
    }));
    render(<RunSummaryRoster recorded={party(id)} />);
    const text = screen.getByRole('region', { name: 'The roster' }).textContent as string;
    expect(text).toContain('Mira has earned a title: Mira the Bold.');
    expect(text).toContain('Odo, Abel left to make room.');
  });

  it('says nothing about an older title or an earlier run’s leavers', () => {
    const id = add('Mira', { title: 'Mira the Bold' }, 6);
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, adventurers: { ...s.profile.adventurers, notice: { reason: 'full', run: s.profile.history.totals.runs - 1, names: ['Odo'] } } },
    }));
    const { container } = render(<RunSummaryRoster recorded={party(id)} />);
    expect(container.textContent).toBe('');
  });

  it('tells an upgraded save who left, until the player closes the notice', () => {
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, adventurers: { ...s.profile.adventurers, notice: { reason: 'upgrade', run: 0, names: ['Odo'] } } },
    }));
    render(<PrepareScreen />);
    const notice = screen.getByRole('region', { name: 'Roster notice' });
    expect(notice.textContent).toContain('1 adventurer has left');
    expect(notice.textContent).toContain('Odo');
    fireEvent.click(within(notice).getByRole('button', { name: 'Close roster notice' }));
    expect(screen.queryByRole('region', { name: 'Roster notice' })).toBeNull();
    expect(profile().adventurers.notice).toBeUndefined();
    expect(useProfileStore.getState().dirty).toBe(true);
  });
});
