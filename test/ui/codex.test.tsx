// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import {
  BONUS_SECTIONS,
  baseEnchantmentFor,
  CLASS_VANGUARD,
  CLASSES,
  CONTENT_KINDS,
  CONTRACT_CHAINED_FOLIO,
  CONTRACT_SEALED_INDEX,
  enchantmentFits,
  FEATURE_DOOR,
  FLOOR_TYPES,
  HINT_REQUIRED_KINDS,
  ITEM_CHAINED_FOLIO,
  ITEM_FLANGED_MACE,
  ITEM_OWL_EYE_RING,
  ITEM_SEALED_INDEX,
  ITEMS,
  reachableFloorTypes,
  ROUTE_TYPES,
  ITEM_STATE_INFO,
  LOADOUT_CAREFUL,
  LOADOUT_BOLD,
  LOADOUT_GREEDY,
  MONSTER_BASALT_GIANT,
  MONSTER_GLOAM_RAT,
  MONSTER_TEMPLATES,
  MONSTERS,
  OMEN_TEEMING_DARK,
  STATUS_POISONED,
  STATUSES,
  statusResistMode,
  TALENT_VANGUARD_IRON_DISCIPLINE,
  TALENT_VANGUARD_SHATTER,
  TALENT_VANGUARD_SHIELDBREAKER,
  TERRAIN_WALL,
  STRATA,
  UPGRADE_WARDING_LORE,
  UPGRADES,
  BUILDINGS,
  ABILITIES,
  isHatchAbility,
  STATUS_STOKED,
} from '../../src/content';
import { UNDERFOLD_PLACEHOLDER_SIZES, underfoldPlaceholderFloorId } from '../../src/content/floors';
import type { EnchantmentDef, ItemDef, MonsterDef } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import { CODEX_TRACKER, discoveriesOf, emptyRunResult, itemEnchantmentIds } from '../../src/sim';
import type { ItemInstance, SimEvent } from '../../src/sim';
import floorRenderer from '../../src/ui/codex/renderers/floor';
import statusRenderer, { effectText as statusEffectText } from '../../src/ui/codex/renderers/status';
import talentRenderer from '../../src/ui/codex/renderers/talent';
import { CodexModal, CodexPanel } from '../../src/ui/codex/CodexPanel';
import { Explain, ExplainCard } from '../../src/ui/codex/Explain';
import { ALL_RENDERERS, CODEX_RENDERERS, codexEntry, collectRenderers } from '../../src/ui/codex/registry';
import { defineCodexRenderer } from '../../src/ui/codex/types';
import { AppShell } from '../../src/ui/shell/AppShell';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { withoutForks } from '../withoutForks';

function setNarrow(narrow: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: narrow,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

function reset() {
  cleanup();
  setNarrow(false);
  resetProfileStore();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null });
}

beforeEach(reset);
afterEach(() => {
  reset();
  delete (window as Partial<Window>).matchMedia;
});

/** Banks a run that discovered `entries` and optionally recorded monster `kills`. */
function bank(entries: Record<string, string[]>, kills: Record<string, number> = {}) {
  const result = {
    ...emptyRunResult('retreat' as const),
    extras: {
      'track.codex': entries,
      ...(Object.keys(kills).length > 0 ? { 'track.kills': { kills: 0, trophies: 0, byMonster: kills } } : {}),
    },
  };
  act(() => useProfileStore.setState({ profile: applyRunResult(newProfile(), result) }));
}

const section = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}`) });
const detailPane = () => screen.getByRole('region', { name: 'Codex entry' });

describe('Locked dungeon visibility (ETH-338)', () => {
  it('updates rows, details and progress when the profile unlocks and relocks a dungeon', async () => {
    const user = userEvent.setup();
    useUiStore.setState({ openWindow: 'codex' });
    render(<CodexModal />);
    const dialog = screen.getByRole('dialog');
    const progress = () => within(dialog).getByText(/\d+ \/ \d+ discovered/).textContent;
    const counts = () => {
      const match = progress()?.match(/(\d+)\s*\/\s*(\d+)/);
      if (!match) throw new Error('Missing discovery counts');
      return [Number(match[1]), Number(match[2])];
    };
    const before = progress();
    const beforeCounts = counts();
    expect(within(section('Dungeons')).getByText('1 / 1')).toBeTruthy();
    expect(screen.queryByText('The Far Muster')).toBeNull();
    const search = within(dialog).getByRole('searchbox', { name: 'Search the Codex' });
    await user.type(search, 'Underfold');
    expect(screen.queryByText('The Far Muster')).toBeNull();
    expect(within(detailPane()).queryByText('The Underfold')).toBeNull();
    expect(progress()).toBe(before);
    expect(counts()).toEqual(beforeCounts);
    act(() => useProfileStore.setState((s) => ({ profile: { ...s.profile, milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } } })));
    expect(progress()).not.toBe(before);
    // The dungeon and its three contracts; and with a bonus section type in the game, the Cartographer's quest, building and nodes, which wait on the Underfold.
    const cartographer = BUILDINGS.has('building.cartographer') ? 2 + UPGRADES.all().filter((n) => n.building === 'building.cartographer').length : 0;
    // The Underfold's fountain, trap and floor bounties are listed once it opens (ETH-029).
    const gained = 4 + 3 + cartographer;
    expect(counts()).toEqual(beforeCounts.map((n) => n + gained));
    expect(within(section('Dungeons')).getByText('2 / 2')).toBeTruthy();
    await user.clear(search);
    await user.click(within(section('Contracts')).getByRole('button', { name: /The Far Muster/ }));
    expect(within(detailPane()).getByText('The Underfold')).toBeTruthy();
    const after = progress();
    await user.click(within(dialog).getByRole('button', { name: 'Contracts' }));
    expect(progress()).toBe(after);
    expect(counts()).toEqual(beforeCounts.map((n) => n + gained));
    act(() => useProfileStore.setState({ profile: newProfile() }));
    expect(screen.queryByText('The Far Muster')).toBeNull();
    expect(within(detailPane()).queryByText('The Underfold')).toBeNull();
    expect(progress()).toBe(before);
  });
});

describe('Strata in the Codex (ETH-229)', () => {
  it('lists only strata the party has entered, with no locked rows', () => {
    const { unmount } = render(<CodexPanel />);
    expect(screen.queryByRole('region', { name: /^Strata/ })).toBeNull();
    expect(screen.queryByText('???', { selector: '[data-entry^="stratum."] *' })).toBeNull();
    unmount();
    bank({ 'stratum.upper_workings': ['seen'] });
    render(<CodexPanel />);
    const strata = section('Strata');
    expect(within(strata).getByText(STRATA.get('stratum.upper_workings').name)).toBeTruthy();
    expect(within(strata).queryByText(STRATA.get('stratum.middle_workings').name)).toBeNull();
    expect(within(strata).queryByText(STRATA.get('stratum.lower_workings').name)).toBeNull();
    expect(within(strata).queryByText('???')).toBeNull();
    expect(within(strata).getByText('1 / 1')).toBeTruthy();
  });
});

describe('Mixed-stack help (ETH-156)', () => {
  it('explains hidden blessings on potion and scroll entries without naming any copy', async () => {
    const user = userEvent.setup();
    bank({ 'item.mending_draught': ['seen'], 'item.scroll_of_renewal': ['seen'] });
    render(<CodexPanel />);
    for (const name of ['Mending draught', 'Scroll of renewal']) {
      await user.click(within(section('Items')).getByRole('button', { name: new RegExp(name) }));
      const pane = detailPane();
      expect(within(pane).getByText('Hidden blessing')).toBeTruthy();
      expect(within(pane).getByText('Hidden blessing').closest('[title]')?.getAttribute('title')).toBe(ITEM_STATE_INFO.mixedStacks);
    }
    expect(ITEM_STATE_INFO.mixedStacks).toMatch(/random copy/);
    expect(ITEM_STATE_INFO.mixedStacks).toMatch(/one stack per blessing/);
    expect(ITEM_STATE_INFO.blessingUnknown).toMatch(/random copy/);
  });
});

describe('Codex renderers', () => {
  it('cover content kinds only, one file per kind, and every kind has a section', () => {
    const kinds = new Set(CONTENT_KINDS.map((k) => k.registry.kind));
    for (const kind of CODEX_RENDERERS.keys()) expect(kinds.has(kind), kind).toBe(true);
    expect(ALL_RENDERERS.map((r) => r.registry.kind).sort()).toEqual([...kinds].sort());
  });

  it('refuse two renderers for one kind and a file with no renderer', () => {
    const one = defineCodexRenderer({ registry: CLASSES, label: 'A', order: 1 });
    expect(() => collectRenderers({ './a.tsx': { default: one }, './b.tsx': { default: one } })).toThrow(/Two Codex renderers/);
    expect(() => collectRenderers({ './c.tsx': {} })).toThrow(/no default export/);
  });

  it('look up any def by id with its renderer', () => {
    expect(codexEntry(CLASS_VANGUARD.id)?.renderer.label).toBe('Classes');
    expect(codexEntry('monster.nothing')).toBeUndefined();
  });

  it('require hints for every Codex kind that can appear undiscovered', () => {
    for (const r of ALL_RENDERERS) {
      if (r.hidden !== true && r.alwaysKnown !== true) {
        expect(HINT_REQUIRED_KINDS.has(r.registry.kind), r.registry.kind).toBe(true);
      }
    }
  });
});

describe('CodexPanel', () => {
  it('shows undiscovered entries as ??? with their glyph and riddle hint, and always-known terrain by name', () => {
    render(<CodexPanel />);
    const classes = section('Classes');
    expect(within(classes).getAllByText('???')).toHaveLength(CLASSES.size);
    expect(within(classes).getByText(CLASS_VANGUARD.hint ?? '')).toBeTruthy();
    expect(within(classes).queryByText(CLASS_VANGUARD.name)).toBeNull();
    expect(within(classes).getByText('0 / ' + CLASSES.size)).toBeTruthy();

    // Undiscovered entries with a glyph (such as Door or Gloam rat) show their glyph and riddle hint.
    const features = section('Dungeon features');
    const door = within(features).getByTitle(FEATURE_DOOR.hint ?? '');
    expect(within(door).getByText(FEATURE_DOOR.glyph.ch)).toBeTruthy();
    expect(within(door).getByText(FEATURE_DOOR.hint ?? '')).toBeTruthy();

    expect(within(section('Terrain')).getByText(TERRAIN_WALL.name)).toBeTruthy();
  });

  it('fills in from the profile, showing the selected entry page with lore and stats on the right', async () => {
    const user = userEvent.setup();
    bank({ [CLASS_VANGUARD.id]: ['seen'] });
    render(<CodexPanel />);
    const classes = section('Classes');
    expect(within(classes).getByText(CLASS_VANGUARD.name)).toBeTruthy();
    expect(within(classes).getByText('Seen')).toBeTruthy();
    expect(within(classes).getByText('1 / ' + CLASSES.size)).toBeTruthy();

    await user.click(within(classes).getByRole('button', { name: new RegExp(CLASS_VANGUARD.name) }));
    const detail = detailPane();
    expect(within(detail).getByText(CLASS_VANGUARD.description)).toBeTruthy();
    expect(within(detail).getByText('Grit').nextSibling?.textContent).toBe(String(CLASS_VANGUARD.attributes.grit));
    expect(within(detail).getByText('Attributes').nextSibling?.textContent).toBe('BRN 11 · FIN 9 · WIT 4 · GRT 13');
  });

  it('reveals monster entries in tiers at 0 (seen), 1 (basics), 10 (full stats) and 50 (lore and drops) kills (ETH-091)', async () => {
    const user = userEvent.setup();

    // Tier 0: seen only (0 kills) — name and riddle hint shown, no stats or full lore yet.
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen'] });
    render(<CodexPanel />);
    await user.click(within(section('Monsters')).getByRole('button', { name: new RegExp(MONSTER_GLOAM_RAT.name) }));
    let detail = detailPane();
    expect(within(detail).getByText(MONSTER_GLOAM_RAT.hint ?? '')).toBeTruthy();
    expect(within(detail).queryByText(MONSTER_GLOAM_RAT.description)).toBeNull();
    expect(within(detail).queryByText('HP')).toBeNull();
    expect(within(detail).getByLabelText('Encounter record').textContent).toContain('Next tier at 1 kill (basics)');

    // Tier 1: 1 kill — reveals basics (Role, HP, Damage, Speed, Found on), still hides full stats and lore/drops.
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen', 'killed'] }, { [MONSTER_GLOAM_RAT.id]: 1 });
    detail = detailPane();
    expect(within(detail).getByText('Role').nextSibling?.textContent).toBe('Skirmisher');
    expect(within(detail).getByText('HP').nextSibling?.textContent).toBe(String(MONSTER_GLOAM_RAT.stats.hp));
    expect(within(detail).getByText('Damage').nextSibling?.textContent).toBe('1–3 + 0');
    expect(within(detail).getByText('Speed').nextSibling?.textContent).toBe(String(MONSTER_GLOAM_RAT.stats.speed));
    expect(within(detail).getByText('Found on').nextSibling?.textContent).toBe('Danger 1–4');
    expect(within(detail).queryByText('Evasion')).toBeNull();
    expect(within(detail).queryByText('Behavior')).toBeNull();
    expect(within(detail).queryByText('Drops')).toBeNull();
    expect(within(detail).queryByText(MONSTER_GLOAM_RAT.description)).toBeNull();
    expect(within(detail).getByLabelText('Encounter record').textContent).toContain('Next tier at 10 kills (full stats)');

    // Tier 2: 10 kills — reveals full stats (Accuracy, Evasion, Armor, Threat, Crowds, Behavior, Variants met), still hides lore/drops.
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen', 'killed'] }, { [MONSTER_GLOAM_RAT.id]: 10 });
    detail = detailPane();
    expect(within(detail).getByText('Evasion').nextSibling?.textContent).toBe(String(MONSTER_GLOAM_RAT.stats.evasion));
    expect(within(detail).getByText('Threat').nextSibling?.textContent).toBe(String(MONSTER_GLOAM_RAT.threat));
    expect(within(detail).getByText('Behavior')).toBeTruthy();
    expect(within(detail).queryByText('Drops')).toBeNull();
    expect(within(detail).queryByText(MONSTER_GLOAM_RAT.description)).toBeNull();
    expect(within(detail).getByLabelText('Encounter record').textContent).toContain('Next tier at 50 kills (lore and drops)');

    // Tier 3: 50 kills — reveals full lore description and Drops.
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen', 'killed'] }, { [MONSTER_GLOAM_RAT.id]: 50 });
    detail = detailPane();
    expect(within(detail).getByText(MONSTER_GLOAM_RAT.description)).toBeTruthy();
    expect(within(detail).getByText('Drops').nextSibling?.textContent).toContain('1 Trophy on kill');
    expect(within(detail).getByLabelText('Encounter record').textContent).toContain('All tiers unlocked');

    // Innate monster bundle traits render in the full-stats kill tier (ETH-133, ETH-134).
    const sampleWithBundle: MonsterDef = {
      ...MONSTER_GLOAM_RAT,
      bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] },
    };
    const monsterFields = codexEntry(MONSTER_GLOAM_RAT.id)?.renderer.fields?.(sampleWithBundle);
    expect(monsterFields?.find((f) => f.label === 'Traits')).toMatchObject({
      value: 'Armor +1',
      minKills: 10,
    });
    const giantFields = codexEntry(MONSTER_BASALT_GIANT.id)?.renderer.fields?.(MONSTER_BASALT_GIANT);
    expect(giantFields?.find((f) => f.label === 'Traits')).toMatchObject({
      value: 'each turn: heals 1 HP',
      minKills: 10,
    });

    const orsoltFields = codexEntry('monster.kilnmaster_orsolt')?.renderer.fields?.(MONSTERS.get('monster.kilnmaster_orsolt'));
    expect(String(orsoltFields?.find((f) => f.label === 'Traits')?.value)).toContain('while a Cinder-flue of its group lives');

    // Dungeon Codex entry displays variable depth range and Danger curve without leaking a rolled depth.
    await user.click(within(section('Dungeons')).getByRole('button', { name: /The Old Delve/ }));
    expect(within(detailPane()).getByText('Depth').nextSibling?.textContent).toBe('9–12 floors');
    expect(within(detailPane()).getByText('Danger').nextSibling?.textContent).toBe('1 (+1/floor)');
    // The Difficulty row (ETH-295) is drawn from the definition alone.
    expect(within(detailPane()).getByText('Difficulty').nextSibling?.textContent).toBe('Moderate (1 of 4)');
  });

  it('lists a dungeon behind a milestone only once it opens (ETH-295)', () => {
    render(<CodexPanel />);
    const dungeons = () => within(section('Dungeons'));
    expect(dungeons().queryByRole('button', { name: /The Underfold/ })).toBeNull();
    expect(dungeons().getByRole('button', { name: /The Old Delve/ })).toBeTruthy();
    act(() => useProfileStore.setState((s) => ({ profile: { ...s.profile, milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } } })));
    expect(dungeons().getByRole('button', { name: /The Underfold/ })).toBeTruthy();
  });

  const CHANDLERY_ROWS = 10;
  // The Larderkin's and Duskwings' own, with Veiled (ETH-416).
  const UNDERFOLD_FORK_ROWS = 19;

  it('lists the collapsed stairs only once a dungeon forks, or once found (ETH-297)', () => {
    const row = () => document.querySelector('[data-entry="feature.collapsed_stairs"]');
    const totals = () => {
      cleanup();
      useUiStore.setState({ openWindow: 'codex' });
      render(<CodexModal />);
      const shown = within(screen.getByRole('dialog')).getByText(/\d+ \/ \d+ discovered/).textContent ?? '';
      return { listed: row() !== null, total: Number(/\/\s*(\d+)/.exec(shown)?.[1]) };
    };
    const restore = withoutForks();
    onTestFinished(restore);
    const none = totals();
    expect(none.listed).toBe(false);
    restore();
    // The Old Delve's fork (ETH-298) lists them, with the route types (ETH-413) and the Chandlery's ten rows (ETH-414, with Nan Tallowmere, ETH-026).
    expect(totals()).toEqual({ listed: true, total: none.total + 1 + ROUTE_TYPES.size + CHANDLERY_ROWS + UNDERFOLD_FORK_ROWS });
    onTestFinished(withoutForks());

    act(() => useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries: { 'feature.collapsed_stairs': ['seen'] } } } })));
    expect(totals()).toEqual({ listed: true, total: none.total + 1 });
  });

  it('fills in live from the running sim before the run ends, including kill and death counts', async () => {
    const user = userEvent.setup();
    render(<CodexPanel />);
    expect(within(section('Dungeon features')).queryByText(FEATURE_DOOR.name)).toBeNull();
    act(() =>
      useSimStore.getState().receiveEvents([
        { type: 'doorOpened', actor: 1, door: 2, pos: { x: 1, y: 1 }, turn: 3 },
        {
          type: 'killed',
          killer: 1,
          killerDef: 'actor.adventurer',
          byParty: true,
          victim: 5,
          victimDef: MONSTER_GLOAM_RAT.id,
          threat: 1,
          floor: 'd1',
          pos: { x: 2, y: 1 },
          turn: 4,
        },
      ]),
    );
    expect(within(section('Dungeon features')).getByText(FEATURE_DOOR.name)).toBeTruthy();
    expect(within(section('Dungeon features')).getByText('Used')).toBeTruthy();

    await user.click(within(section('Monsters')).getByRole('button', { name: new RegExp(MONSTER_GLOAM_RAT.name) }));
    const record = within(detailPane()).getByLabelText('Encounter record');
    expect(record.textContent).toContain('Slain1');
    expect(record.textContent).toContain('Adventurers lost0');
  });

  it('searches known entries only, and filters by section', async () => {
    const user = userEvent.setup();
    bank({ [FEATURE_DOOR.id]: ['used'] });
    render(<CodexPanel />);
    const search = screen.getByRole('searchbox', { name: 'Search the Codex' });

    await user.type(search, 'hinges');
    expect(within(section('Dungeon features')).getByText(FEATURE_DOOR.name)).toBeTruthy();
    expect(screen.queryByText('???')).toBeNull();
    expect(screen.queryByRole('region', { name: /^Terrain/ })).toBeNull();

    await user.clear(search);
    await user.type(search, 'gloam');
    expect(screen.getByText(/Nothing you have discovered matches/)).toBeTruthy();

    await user.clear(search);
    await user.click(within(screen.getByRole('group', { name: 'Codex sections' })).getByRole('button', { name: 'Terrain' }));
    expect(screen.getByRole('region', { name: /^Terrain/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /^Classes/ })).toBeNull();
  });

  it('cannot search up a buff put on out of sight until the party sees it (ETH-345)', async () => {
    const user = userEvent.setup();
    render(<CodexPanel />);
    const search = screen.getByRole('searchbox', { name: 'Search the Codex' });
    const hidden = ['status.stoked', 'status.veiled', 'status.guttering'].map((status, i) => (
      { seq: i, event: { type: 'statusApplied', turn: 1, actor: 7, status, turns: 3, potency: 1, mode: 'new', visible: false } as SimEvent }
    ));
    act(() => useSimStore.setState({ discoveries: hidden.reduce((d, l) => CODEX_TRACKER.reduce(d, l.event), CODEX_TRACKER.init()) }));
    // By its description: a talent shares the name.
    await user.type(search, 'great kiln');
    const stoked = () => screen.queryAllByText(STATUS_STOKED.name, { exact: true });
    expect(stoked()).toEqual([]);
    act(() => useSimStore.setState({ discoveries: CODEX_TRACKER.reduce(CODEX_TRACKER.init(), { type: 'statusSighted', turn: 2, actor: 7, status: 'status.stoked' }) }));
    expect(stoked().length).toBeGreaterThan(0);
  });

  it('supports keyboard arrow navigation across entries in the list pane', async () => {
    const user = userEvent.setup();
    render(<CodexPanel />);
    await user.click(within(screen.getByRole('group', { name: 'Codex sections' })).getByRole('button', { name: 'Terrain' }));

    const wallBtn = within(section('Terrain')).getByRole('button', { name: new RegExp(TERRAIN_WALL.name) });
    wallBtn.focus();
    await user.keyboard('{ArrowDown}');
    const active = document.activeElement as HTMLElement | null;
    expect(active?.getAttribute('data-entry')).toBe('terrain.floor');
    expect(within(detailPane()).getByRole('heading', { name: 'Floor' })).toBeTruthy();

    await user.keyboard('{ArrowUp}');
    expect((document.activeElement as HTMLElement | null)?.getAttribute('data-entry')).toBe(TERRAIN_WALL.id);
  });

  it('collapses to one pane at tablet width with a Back to list button that restores focus', async () => {
    setNarrow(true);
    const user = userEvent.setup();
    render(<CodexPanel />);

    // List pane is shown first; detail pane is hidden until an entry is chosen.
    expect(screen.getByRole('searchbox', { name: 'Search the Codex' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Codex entry' })).toBeNull();

    const wallBtn = within(section('Terrain')).getByRole('button', { name: new RegExp(TERRAIN_WALL.name) });
    await user.click(wallBtn);

    expect(screen.queryByRole('searchbox', { name: 'Search the Codex' })).toBeNull();
    const detail = detailPane();
    expect(within(detail).getByRole('heading', { name: TERRAIN_WALL.name })).toBeTruthy();

    const backBtn = within(detail).getByRole('button', { name: /Back to list/ });
    await user.click(backBtn);

    expect(screen.getByRole('searchbox', { name: 'Search the Codex' })).toBeTruthy();
    expect((document.activeElement as HTMLElement | null)?.getAttribute('data-entry')).toBe(TERRAIN_WALL.id);
  });

  it('does not double-count adventurers lost once the run is banked, and avoids substring fallback on modern runs', async () => {
    const user = userEvent.setup();
    const fellMoment = {
      kind: 'adventurerFell',
      turn: 12,
      floor: 'd1',
      pos: { x: 2, y: 1 },
      depth: 1,
      actors: [1],
      ids: [MONSTER_GLOAM_RAT.id],
    };
    const result = {
      ...emptyRunResult('wipe' as const),
      extras: {
        'track.codex': { [MONSTER_GLOAM_RAT.id]: ['seen'], [STATUS_POISONED.id]: ['seen'] },
        'track.chronicle': [fellMoment],
        'run.party': [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        'track.deaths': {
          fallen: [{ actor: 1, depth: 1, turn: 12, how: 'was slain by a poisoned gloam rat' }],
        },
      },
    };
    act(() => {
      useProfileStore.setState({ profile: applyRunResult(newProfile(), result) });
      // Same chronicle still sits in simStore after run end, marked banked.
      useSimStore.setState({ chronicle: { entries: [fellMoment] }, banked: true });
    });

    render(<CodexPanel />);
    await user.click(within(section('Monsters')).getByRole('button', { name: new RegExp(MONSTER_GLOAM_RAT.name) }));
    const ratRecord = within(detailPane()).getByLabelText('Encounter record');
    expect(ratRecord.textContent).toContain('Adventurers lost1');

    // Modern run has `moments.length > 0` naming gloam rat, not status.poisoned: no substring false positive.
    await user.click(within(section('Statuses')).getByRole('button', { name: new RegExp(STATUS_POISONED.name) }));
    expect(within(detailPane()).queryByLabelText('Encounter record')).toBeNull();
  });

  it('does not double-count kills or unlock tiers early once the run is banked (ETH-091)', async () => {
    const user = userEvent.setup();
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen', 'killed'] }, { [MONSTER_GLOAM_RAT.id]: 5 });
    act(() => {
      // The ended run's live kills still sit in simStore after onRunEnded banked them.
      useSimStore.setState({ monsterKills: { [MONSTER_GLOAM_RAT.id]: 5 }, banked: true });
    });

    render(<CodexPanel />);
    await user.click(within(section('Monsters')).getByRole('button', { name: new RegExp(MONSTER_GLOAM_RAT.name) }));
    const detail = detailPane();
    const record = within(detail).getByLabelText('Encounter record');
    expect(record.textContent).toContain('Slain5');
    expect(record.textContent).toContain('Next tier at 10 kills (full stats)');
    expect(within(detail).getByText('HP')).toBeTruthy();
    expect(within(detail).queryByText('Evasion')).toBeNull();
  });

  it('omits the Slain row for non-monster entries that caused adventurer deaths', async () => {
    const user = userEvent.setup();
    const poisonDeath = {
      kind: 'adventurerFell',
      turn: 15,
      floor: 'd2',
      pos: { x: 1, y: 1 },
      depth: 2,
      actors: [1],
      ids: [STATUS_POISONED.id],
    };
    const result = {
      ...emptyRunResult('wipe' as const),
      extras: {
        'track.codex': { [STATUS_POISONED.id]: ['seen'] },
        'track.chronicle': [poisonDeath],
      },
    };
    act(() => {
      useProfileStore.setState({ profile: applyRunResult(newProfile(), result) });
    });

    render(<CodexPanel />);
    await user.click(within(section('Statuses')).getByRole('button', { name: new RegExp(STATUS_POISONED.name) }));
    const record = within(detailPane()).getByLabelText('Encounter record');
    expect(record.textContent).toContain('Adventurers lost1');
    expect(record.textContent).not.toContain('Slain');
  });

  it('shows the kill and identify training reveals on Reaver and Lorekeeper entries (ETH-184)', async () => {
    const user = userEvent.setup();
    bank({ 'class.reaver': ['seen'], 'class.lorekeeper': ['seen'] });
    render(<CodexPanel />);
    await user.click(within(section('Classes')).getByRole('button', { name: /Reaver/ }));
    expect(within(detailPane()).getByText('Training').nextSibling?.textContent).toBe(
      'Achieve in one run: killed 40 monsters. Then bought at the Smithy for 600 Trophies.',
    );
    await user.click(within(section('Classes')).getByRole('button', { name: /Lorekeeper/ }));
    expect(within(detailPane()).getByText('Training').nextSibling?.textContent).toBe(
      'Achieve in one run: identified 5 items. Then bought at the Guild Hall for 750 Renown.',
    );
  });
});

describe('CodexModal', () => {
  it('returns focus to what opened it when closed with Escape', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button" onClick={() => useUiStore.getState().setOpenWindow('codex')}>
          Open Codex
        </button>
        <CodexModal />
      </>,
    );

    const openBtn = screen.getByRole('button', { name: 'Open Codex' });
    await user.click(openBtn);

    const dialog = screen.getByRole('dialog', { name: 'Codex' });
    expect(within(dialog).getByRole('searchbox', { name: 'Search the Codex' })).toBeTruthy();
    expect(within(dialog).getByRole('region', { name: 'Codex entry' })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Codex' })).toBeNull();
    expect(document.activeElement).toBe(openBtn);
  });

  it('makes the narrow SideDrawer inert behind the Codex modal and restores it on close', async () => {
    setNarrow(true);
    const user = userEvent.setup();
    useUiStore.setState({ drawerOpen: false, openWindow: null });
    render(<AppShell />);

    await user.click(screen.getByRole('button', { name: /Panels/ }));
    const drawer = screen.getByRole('dialog', { name: 'Side panel' });
    act(() => useUiStore.getState().setOpenWindow('codex'));

    expect(screen.getByRole('dialog', { name: 'Codex' })).toBeTruthy();
    expect(drawer.closest('[inert]')).not.toBeNull();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Codex' })).toBeNull();
    expect(drawer.closest('[inert]')).toBeNull();
  });
});

describe('Explain', () => {
  it('does not double-count kills in Explain once the run is banked (ETH-091)', async () => {
    const user = userEvent.setup();
    bank({ [MONSTER_GLOAM_RAT.id]: ['seen', 'killed'] }, { [MONSTER_GLOAM_RAT.id]: 25 });
    act(() => {
      useSimStore.setState({ monsterKills: { [MONSTER_GLOAM_RAT.id]: 25 }, banked: true });
    });

    render(<Explain id={MONSTER_GLOAM_RAT.id} />);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('HP');
    expect(tip.textContent).toContain(MONSTER_GLOAM_RAT.hint ?? '');
    expect(tip.textContent).not.toContain(MONSTER_GLOAM_RAT.description);
  });

  it('shows the description (not ???) for a Codex-hidden town upgrade even with an empty Codex', async () => {
    const user = userEvent.setup();
    const upgrade = UPGRADES.get('upgrade.hardy_recruits');
    render(<Explain id={upgrade.id} />);
    expect(screen.getByText(upgrade.name)).toBeTruthy();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain(upgrade.name);
    expect(tip.textContent).toContain(upgrade.description);
    expect(tip.textContent).not.toContain('???');
  });

  it('shows only glyph and riddle hint for an undiscovered entry (ETH-091)', async () => {
    const user = userEvent.setup();
    render(<Explain id={ITEM_FLANGED_MACE.id} />);
    expect(screen.getByText(ITEM_FLANGED_MACE.name)).toBeTruthy();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('???');
    expect(tip.textContent).toContain(ITEM_FLANGED_MACE.glyph.ch);
    expect(tip.textContent).toContain(ITEM_FLANGED_MACE.hint ?? '');
    expect(tip.textContent).not.toContain(ITEM_FLANGED_MACE.description);
    expect(tip.textContent).not.toContain('StatsDamage +3');
  });

  it('names a discovered def and explains it in a tooltip on focus, with its key fields', async () => {
    const user = userEvent.setup();
    bank({ [CLASS_VANGUARD.id]: ['seen'] });
    render(<Explain id={CLASS_VANGUARD.id} />);
    expect(screen.getByText(CLASS_VANGUARD.name)).toBeTruthy();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain(CLASS_VANGUARD.description);
    expect(tip.textContent).toContain('AttributesBRN 11 · FIN 9 · WIT 4 · GRT 13');
  });

  it('shows a discovered piece of gear’s slot, base type and stats (ETH-043)', async () => {
    const user = userEvent.setup();
    bank({ [ITEM_FLANGED_MACE.id]: ['seen'] });
    render(<Explain id={ITEM_FLANGED_MACE.id} />);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('WornMain hand · Mace');
    expect(tip.textContent).toContain('StatsDamage +2, Accuracy −1');
  });

  it('shows that a discovered ring fits either ring slot (ETH-111)', async () => {
    const user = userEvent.setup();
    bank({ [ITEM_OWL_EYE_RING.id]: ['seen'] });
    render(<Explain id={ITEM_OWL_EYE_RING.id} />);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('WornLeft ring or Right ring · Ring');
    expect(tip.textContent).toContain('StatsSight +1, Accuracy +1');
  });

  it('shows a ranged weapon’s Range and a two-hander’s Hands, and neither for a plain weapon (ETH-208)', async () => {
    const user = userEvent.setup();
    bank({ 'item.sling': ['seen'], 'item.shortbow': ['seen'] });
    const sling = render(<Explain id="item.sling" />);
    await user.tab();
    const slingTip = await screen.findByRole('tooltip');
    expect(slingTip.textContent).toContain('Range4 tiles');
    expect(slingTip.textContent).not.toContain('HandsTwo-handed');
    sling.unmount();
    cleanup();
    render(<Explain id="item.shortbow" />);
    await user.tab();
    const bowTip = await screen.findByRole('tooltip');
    expect(bowTip.textContent).toContain('Range6 tiles');
    expect(bowTip.textContent).toContain('HandsTwo-handed');
    cleanup();
    bank({ [ITEM_FLANGED_MACE.id]: ['seen'] });
    render(<Explain id={ITEM_FLANGED_MACE.id} />);
    await user.tab();
    const maceTip = await screen.findByRole('tooltip');
    expect(maceTip.textContent).not.toMatch(/Range\d|HandsTwo/);
  });

  it('renders an unknown id as plain text', () => {
    const { container } = render(<Explain id="monster.nothing">a thing</Explain>);
    expect(container.textContent).toBe('a thing');
    expect(container.querySelector('[tabindex]')).toBeNull();
  });

  it('hides the real def behind a generic unidentified tooltip card (ETH-044)', async () => {
    const user = userEvent.setup();
    render(<Explain id="item.mending_draught" unidentified={{ name: 'Cloudy red vial', category: 'Potions' }} />);
    expect(screen.getByText('Cloudy red vial')).toBeTruthy();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Unidentified');
    expect(tip.textContent).not.toContain('Mending draught');
    expect(tip.textContent).not.toContain('heals 12 HP');
    // Ability tags (ETH-192) are as hidden as the effect: an unidentified card never says "Healing".
    expect(tip.textContent).not.toContain('Healing');
    expect(tip.textContent).not.toContain('Works as');
  });

  it("shows an identified item's ability tags in plain words (ETH-192)", async () => {
    const user = userEvent.setup();
    bank({ 'item.mending_draught': ['seen'] });
    render(<Explain id="item.mending_draught" />);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Works as');
    expect(tip.textContent).toContain('Healing');
  });

  it('explains The Chained Folio contract and hides/reveals the Chained folio item by discovery (ETH-197)', async () => {
    const user = userEvent.setup();
    render(<Explain id={CONTRACT_CHAINED_FOLIO.id} />);
    await user.tab();
    const contractTip = await screen.findByRole('tooltip');
    expect(contractTip.textContent).toContain('Find the Chained folio on floor 4 and carry it out');
    expect(contractTip.textContent).toContain('OpensLibrary');
    expect(contractTip.textContent).toContain('Reward120 Renown');
    cleanup();

    render(<Explain id={ITEM_CHAINED_FOLIO.id} />);
    await user.tab();
    const hiddenTip = await screen.findByRole('tooltip');
    expect(hiddenTip.textContent).toContain('???');
    expect(hiddenTip.textContent).toContain(ITEM_CHAINED_FOLIO.hint ?? '');
    expect(hiddenTip.textContent).not.toContain(ITEM_CHAINED_FOLIO.description);
    cleanup();

    bank({ [ITEM_CHAINED_FOLIO.id]: ['seen'] });
    render(<Explain id={ITEM_CHAINED_FOLIO.id} />);
    await user.tab();
    const seenTip = await screen.findByRole('tooltip');
    expect(seenTip.textContent).toContain(ITEM_CHAINED_FOLIO.name);
    expect(seenTip.textContent).toContain(ITEM_CHAINED_FOLIO.description);
  });

  it('explains The Sealed Index, Sealed index, Teeming Dark and Warding Lore (ETH-163)', async () => {
    const user = userEvent.setup();
    render(<Explain id={CONTRACT_SEALED_INDEX.id} />);
    await user.tab();
    const contractTip = await screen.findByRole('tooltip');
    expect(contractTip.textContent).toContain('Find the Sealed index on floor 6 and carry it out');
    expect(contractTip.textContent).toContain('OpensLibrary, tier 2');
    expect(contractTip.textContent).toContain('Reward300 Renown');
    cleanup();

    render(<Explain id={ITEM_SEALED_INDEX.id} />);
    await user.tab();
    const hiddenIndexTip = await screen.findByRole('tooltip');
    expect(hiddenIndexTip.textContent).toContain('???');
    expect(hiddenIndexTip.textContent).toContain(ITEM_SEALED_INDEX.hint ?? '');
    expect(hiddenIndexTip.textContent).not.toContain(ITEM_SEALED_INDEX.description);
    cleanup();

    bank({ [ITEM_SEALED_INDEX.id]: ['seen'], [OMEN_TEEMING_DARK.id]: ['seen'] });
    render(<Explain id={ITEM_SEALED_INDEX.id} />);
    await user.tab();
    const seenIndexTip = await screen.findByRole('tooltip');
    expect(seenIndexTip.textContent).toContain(ITEM_SEALED_INDEX.name);
    expect(seenIndexTip.textContent).toContain(ITEM_SEALED_INDEX.description);
    cleanup();

    render(<Explain id={OMEN_TEEMING_DARK.id} />);
    await user.tab();
    const omenTip = await screen.findByRole('tooltip');
    expect(omenTip.textContent).toContain(OMEN_TEEMING_DARK.name);
    expect(omenTip.textContent).toContain(OMEN_TEEMING_DARK.description);
    expect(omenTip.textContent).toContain('Rank I');
    cleanup();

    render(<Explain id={UPGRADE_WARDING_LORE.id} />);
    await user.tab();
    const upgradeTip = await screen.findByRole('tooltip');
    expect(upgradeTip.textContent).toContain(UPGRADE_WARDING_LORE.name);
    expect(upgradeTip.textContent).toContain(UPGRADE_WARDING_LORE.description);
    expect(upgradeTip.textContent).not.toContain('???');
  });

  it('includes an Enchantments section in the Codex (ETH-044)', () => {
    bank({ 'enchant.keen': ['seen'] });
    render(<CodexPanel />);
    expect(within(section('Enchantments')).getByText('Keen')).toBeTruthy();
  });

  it.each([
    ['enchant.wild_swing', 'Wild Swing', 'Damage +4', 'Damage +1'],
    ['enchant.ironbound', 'Ironbound', 'Armor +4', 'Armor +1'],
    ['artifact.bellringers_debt', 'Bellringer', 'Damage +6', 'Damage +2'],
    ['artifact.borrowed_hour', 'Borrowed Hour', 'Speed ×1.2', 'Speed ×1.08'],
  ])('reveals both bargain states only after discovering %s', (id, name, bound, freed) => {
    const card = <ExplainCard id={id} fields="all" />;
    const { container } = render(card);
    expect(container.textContent).toContain('???');
    expect(container.textContent).not.toContain(name);
    expect(container.textContent).not.toContain(bound);
    act(() => bank({ [id]: ['seen'] }));
    for (const part of [name, 'While cursed', bound, 'After cleansing', freed]) {
      expect(container.textContent).toContain(part);
    }
    expect(container.textContent).not.toContain('strongroom');
  });

  it('marks content mentions in the log', () => {
    act(() => {
      useSimStore.getState().receiveEvents([{ type: 'doorOpened', actor: 1, door: 2, pos: { x: 1, y: 1 }, turn: 3 }]);
    });
    const { container } = render(<LogPanel />);
    const link = container.querySelector(`[data-explain="${FEATURE_DOOR.id}"]`);
    expect(link?.textContent).toBe('door');
  });

  it('shows starter Loadouts as always known in the Codex with slot details and Explain tooltip (ETH-164)', async () => {
    const user = userEvent.setup();
    render(<CodexPanel />);
    const loadouts = section('Loadouts');
    expect(within(loadouts).getByText(LOADOUT_CAREFUL.name)).toBeTruthy();
    expect(within(loadouts).getByText(LOADOUT_BOLD.name)).toBeTruthy();
    expect(within(loadouts).getByText(LOADOUT_GREEDY.name)).toBeTruthy();

    await user.click(within(loadouts).getByRole('button', { name: new RegExp(LOADOUT_CAREFUL.name) }));
    const detail = detailPane();
    expect(within(detail).getByText('Stance').nextSibling?.textContent).toBe('Steady');
    expect(within(detail).getByText('Formation').nextSibling?.textContent).toBe('Spread out');
    expect(within(detail).getByText('Saved loadouts')).toBeTruthy();
    cleanup();

    render(<Explain id={LOADOUT_CAREFUL.id} />);
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain(LOADOUT_CAREFUL.name);
    expect(tip.textContent).toContain('Tank');
  });
});

describe('Codex discoverability / reachability (ETH-131)', () => {
  it('reaches every non-alwaysKnown, non-hidden Codex entry through real discovery events', () => {
    const pos = { x: 1, y: 1 };
    const gearDefs = ITEMS.all().filter((i): i is ItemDef & { gear: NonNullable<ItemDef['gear']> } => i.gear !== undefined);

    const eventsForEnchantment = (ench: EnchantmentDef): SimEvent[] => {
      const host = gearDefs.find((g) => (ench.kind === 'base' ? baseEnchantmentFor(g)?.id === ench.id : enchantmentFits(ench, g)));
      expect(host, `no fitting gear for ${ench.id}`).toBeDefined();
      const gear = host as ItemDef;
      const instance: ItemInstance =
        ench.kind === 'base' ? { def: gear.id, qty: 1, enchant: 1 } : { def: gear.id, qty: 1, enchantments: [{ id: ench.id, level: 1 }] };
      const enchantments = itemEnchantmentIds(instance);
      return [
        { type: 'itemIdentified', turn: 1, actor: 1, item: gear.id, name: gear.name, was: gear.name, method: 'effect', enchantments, floor: 'd1', pos },
        { type: 'equipped', turn: 2, actor: 1, item: gear.id, slot: 'mainHand', replaced: null, enchantments, floor: 'd1', pos },
      ];
    };

    const probesByKind: Readonly<Record<string, (id: string, def: unknown) => readonly SimEvent[]>> = {
      class: (id) => [{ type: 'runStarted', turn: 0, party: [{ actor: 1, name: 'Mira', classId: id, raceId: 'race.human' }], depth: 1, floorType: null }],
      race: (id) => [{ type: 'runStarted', turn: 0, party: [{ actor: 1, name: 'Mira', classId: CLASS_VANGUARD.id, raceId: id }], depth: 1, floorType: null }],
      stratum: (id) => [{ type: 'stratumEntered', turn: 1, floor: 'd1', depth: 1, stratum: id, name: 'x' }],
      currency: (id) => [{ type: 'fragmentsAwarded', turn: 1, amount: 2, source: id, name: 'x', floor: 'd1', pos }],
      'lost chart': (id) => [{ type: 'lostChartFound', turn: 1, chart: id, name: 'x', monsterDef: MONSTER_GLOAM_RAT.id, floor: 'd1', pos }],
      trap: (id) => [{ type: 'trapFound', turn: 1, actor: 1, trap: id, floor: 'd1', pos, how: 'noticed' }],
      'floor type': (id) => [{ type: 'floorEntered', turn: 1, actor: 1, floor: 'd2', depth: 2, firstVisit: true, floorType: id }],
      feature: (id) => {
        const gated = BONUS_SECTIONS.all().find((s) => s.gate === id);
        if (gated !== undefined) return [{ type: 'gateSighted', turn: 1, actor: 1, feature: 2, section: gated.id, floor: 'd1', pos }];
        if (id === 'feature.door') return [{ type: 'doorOpened', turn: 1, actor: 1, door: 2, pos }];
        if (id === 'feature.stairs_up') return [{ type: 'tookStairs', turn: 1, actor: 1, dir: 'up', from: 'd2', to: 'd1', depth: 1, pos }];
        if (id === 'feature.collapsed_stairs') return [{ type: 'stairsCollapsed', turn: 1, actor: 1, floor: 'd1', pos }];
        if (id === 'feature.stairs_down') return [{ type: 'tookStairs', turn: 1, actor: 1, dir: 'down', from: 'd1', to: 'd2', depth: 2, pos }];
        if (id === 'feature.willow_curtain') return [{ type: 'curtainSighted', turn: 1, actor: 1, feature: 2, def: id, floor: 'd1', pos }];
        if (id === 'feature.grove_keepers') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.grove_keepers', floor: 'd1', pos }];
        if (id === 'feature.fountain') return [{ type: 'encounterUsed', turn: 1, actor: 1, feature: 3, encounter: 'encounter.fountain', choice: 'default', left: 0, floor: 'd1', pos }];
        if (id === 'feature.corpse') {
          return [{ type: 'corpseConsumed', turn: 1, actor: 1, monsterDef: MONSTER_GLOAM_RAT.id, monsterName: 'Gloam rat', healed: 4, hp: 10, maxHp: 12, floor: 'd1', pos }];
        }
        const giver = { 'feature.captive_cage': 'encounter.captive_cage', 'feature.leaning_shrine': 'encounter.leaning_shrine', 'feature.last_letter': 'encounter.last_letter' }[id];
        if (giver !== undefined) return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: giver, floor: 'd1', pos }];
        const cursed = {
          'feature.black_well': 'encounter.black_well',
          'feature.cracked_mirror': 'encounter.cracked_mirror',
          'feature.latching_arch': 'encounter.latching_arch',
          'feature.mourning_censer': 'encounter.mourning_censer',
          'feature.gilded_scales': 'encounter.gilded_scales',
          'feature.snuffed_lantern': 'encounter.snuffed_lantern',
          'feature.rusted_handbell': 'encounter.rusted_handbell',
        }[id];
        if (cursed !== undefined) return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: cursed, floor: 'd1', pos }];
        if (id === 'feature.cache') return [{ type: 'cacheSighted', turn: 1, actor: 1, floor: 'd1', pos }];
        if (id === 'feature.vault_chest') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.vault_chest', floor: 'd1', pos }];
        if (id === 'feature.silent_bell') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.silent_bell', floor: 'd1', pos }];
        if (id === 'feature.casting_mould') return [{ type: 'scenerySighted', turn: 1, actor: 1, feature: 4, def: id, floor: 'd1', pos }];
        if (id === 'feature.survey_notes') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.survey_notes', floor: 'd1', pos }];
        if (id === 'feature.ever_burning_brazier') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.ever_burning_brazier', floor: 'd1', pos }];
        if (id === 'feature.quench_anvil') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.quench_anvil', floor: 'd1', pos }];
        if (id === 'feature.challenge_stone') return [{ type: 'encounterSighted', turn: 1, actor: 1, feature: 3, encounter: 'encounter.challenge_stone', floor: 'd1', pos }];
        if (id === 'feature.companion') {
          return [{ type: 'companionJoined', turn: 1, companion: 2, def: MONSTER_GLOAM_RAT.id,
            kind: 'pet', name: "Mira's gloam rat", leader: 1, floor: 'd1', pos }];
        }
        if (id === 'feature.ground_zone') {
          return [{ type: 'zoneCreated', turn: 1, zoneId: 1, name: 'Wellspring', source: 'ability.test', faction: 'party', affects: 'allies', disposition: 'helpful', radius: 1, turns: 6, floor: 'd1', pos }];
        }
        return [];
      },
      draught: (id) => [{ type: 'encounterUsed', turn: 1, actor: 1, feature: 3, encounter: 'encounter.fountain', choice: 'default', outcomeId: id, left: 0, floor: 'd1', pos }],
      family: (id) => [{ type: 'monsterSighted', turn: 1, actor: 1, monster: 5, def: MONSTERS.all().find((m) => m.family === id)?.id ?? id, floor: 'd1', pos }],
      monster: (id) => [{ type: 'monsterSighted', turn: 1, actor: 1, monster: 5, def: id, floor: 'd1', pos }],
      template: (id) => [{ type: 'monsterSighted', turn: 1, actor: 1, monster: 5, def: MONSTER_GLOAM_RAT.id, templates: [id], floor: 'd1', pos }],
      status: (id) => [{ type: 'statusApplied', turn: 1, actor: 1, status: id, turns: 2, potency: 1, mode: 'new' }],
      item: (id, def) =>
        (def as ItemDef).category === 'gold'
          ? [{ type: 'goldPickedUp', turn: 1, actor: 1, item: id, amount: 10, floor: 'd1', pos }]
          : // A thrown flask (ETH-195) is never picked up from the floor: it is issued, then thrown.
            (def as ItemDef).category === 'flask'
            ? [{ type: 'thrown', turn: 1, actor: 1, actorDef: 'adventurer', target: 5, targetDef: MONSTER_GLOAM_RAT.id, item: id, floor: 'd1', pos }]
            : [{ type: 'pickedUp', turn: 1, actor: 1, item: id, qty: 1, value: 10, floor: 'd1', pos }],
      // A hatch ability is met through `hatched`, with both sides in sight (ETH-416).
      ability: (id) => [
        isHatchAbility(ABILITIES.get(id))
          ? { type: 'hatched', turn: 1, actor: 1, actorDef: 'monster.husk_nurse', brood: 2, broodDef: 'monster.ashwing_cloud', ability: id, floor: 'd1', pos }
          : { type: 'abilityUsed', turn: 1, actor: 1, actorDef: 'adventurer', ability: id, targets: [], floor: 'd1', pos },
      ],
      enchantment: (_id, def) => eventsForEnchantment(def as EnchantmentDef),
      // Affixes and artifacts are met when identified (ETH-045).
      affix: (id) => [{ type: 'itemIdentified', turn: 1, actor: 1, item: 'item.iron_hatchet', name: 'x', was: 'x', method: 'effect', affixes: [id], floor: 'd1', pos }],
      artifact: (id) => [{ type: 'itemIdentified', turn: 1, actor: 1, item: 'item.iron_hatchet', name: 'x', was: 'x', method: 'effect', artifact: id, floor: 'd1', pos }],
      // A route type is met when a sign names it (ETH-413).
      'route type': (id) => [{ type: 'forkSignsRead', turn: 1, actor: 1, floor: 'd1', pos, usual: { stratum: 'stratum.middle_workings', routeType: id }, alternate: { stratum: 'stratum.lower_workings', routeType: id } }],
      // An Omen is met when a run starts under it (ETH-185): its run modifier is announced.
      omen: (id) => [{ type: 'runModifierAdded', turn: 0, key: id, source: { id, label: id }, scope: 'monsters', atStart: true }],
    };

    for (const renderer of ALL_RENDERERS) {
      if (renderer.alwaysKnown === true || renderer.hidden === true) continue;
      const defs = renderer.registry.all();
      if (defs.length === 0) continue;
      const probe = probesByKind[renderer.registry.kind];
      expect(probe, `no discovery probe for Codex kind "${renderer.registry.kind}"`).toBeDefined();
      for (const def of defs) {
        const marks = (probe as NonNullable<typeof probe>)(def.id, def).flatMap(discoveriesOf).filter((d) => d.id === def.id);
        expect(marks.length, `Codex entry "${def.id}" (${renderer.registry.kind}) is unreachable`).toBeGreaterThan(0);
      }
    }
    expect(MONSTERS.all().length).toBeGreaterThanOrEqual(18);
    expect(MONSTER_TEMPLATES.all().length).toBeGreaterThanOrEqual(8);
  });

  it('gives every registered status a meaningful Codex effect summary and formats ward effects (ETH-199)', () => {
    expect(statusEffectText({ kind: 'ward', amount: 8, turns: 6 })).toBe('grants Warded (8 shield for 6 turns)');
    const zoneText = statusEffectText({
      kind: 'createZone',
      name: 'Wellspring',
      radius: 1,
      turns: 10,
      affects: 'allies',
      effects: [{ kind: 'heal', amount: 2 }],
    });
    expect(zoneText).toContain('Wellspring');
    expect(zoneText).toContain('radius 1');
    expect(zoneText).toContain('10 turns');
    expect(zoneText).toContain('heals 2 HP');
    for (const def of STATUSES.all()) {
      const effect = (statusRenderer.fields?.(def) ?? []).find((f) => f.label === 'Effect')?.value;
      expect(effect, `${def.id} Codex Effect`).toBeTruthy();
      expect(effect, `${def.id} Codex Effect`).not.toBe('No effect');
    }
    const effectOf = (id: string) => (statusRenderer.fields?.(STATUSES.get(id)) ?? []).find((f) => f.label === 'Effect')?.value;
    expect(effectOf('status.warded')).toBe('Absorbs incoming damage until broken');
    expect(effectOf('status.guarded')).toBe('Redirects blows to an adjacent guard');
    expect(effectOf('status.rooted')).toBe('Cannot move');
    expect(effectOf('status.silenced')).toBe('Cannot use abilities or monster powers');
    expect(effectOf('status.taunted')).toBe('Forces focus on the taunter (creatures only)');
    expect(effectOf('status.feared')).toBe('Forces fleeing from the source (creatures and adventurers)');
    expect(STATUSES.get('status.taunted').description).toContain('(creatures only)');
    expect(STATUSES.get('status.feared').description).toContain('(creatures and adventurers');
    expect(effectOf('status.wary')).toBe('Blocks Taunted');

    for (const def of STATUSES.all()) {
      const resist = (statusRenderer.fields?.(def) ?? []).find((f) => f.label === 'Resistance')?.value;
      if (!def.harmful) expect(resist, def.id).toBeUndefined();
      else if (statusResistMode(def) === 'avoid') expect(resist, def.id).toBe('Chance to shrug off whole (Status resistance)');
      else expect(resist, def.id).toBe('Duration shortened by Status resistance (at least 1 turn)');
    }

    const talentEffect = (def: unknown) => (talentRenderer.fields?.(def as never) ?? []).find((f) => f.label === 'Effect per rank')?.value;
    expect(talentEffect(TALENT_VANGUARD_SHATTER)).toContain('Duration +994 turns');
    expect(talentEffect(TALENT_VANGUARD_SHATTER)).toContain('Potency +2');
    expect(talentEffect(TALENT_VANGUARD_IRON_DISCIPLINE)).toContain('Inspired (party)');
    expect(talentEffect(TALENT_VANGUARD_SHIELDBREAKER)).toContain('Party: +1 accuracy against Exposed foes (on every blow)');
  });
});

describe('retired Underfold placeholder floor types (ETH-339)', () => {
  it('excludes all six unreachable placeholder layouts from normal Floors discovery and totals while preserving older profiles', async () => {
    const user = userEvent.setup();
    const retired = UNDERFOLD_PLACEHOLDER_SIZES.map(underfoldPlaceholderFloorId);
    const reachable = reachableFloorTypes();
    const fresh = newProfile();

    for (const def of FLOOR_TYPES.all()) {
      expect(floorRenderer.visible?.(def, fresh, {}), def.id).toBe(reachable.has(def.id));
    }

    render(<CodexPanel />);
    await user.click(screen.getByRole('button', { name: 'Floors' }));
    const heading = screen.getByRole('heading', { name: /Floors/ });
    expect(heading.textContent).toContain(`0 / ${reachable.size}`);
    for (const id of retired) {
      expect(document.querySelector(`[data-entry="${id}"]`), id).toBeNull();
    }
    expect(document.querySelector('[data-entry="floor.halls"]')).not.toBeNull();
    expect(document.querySelector('[data-entry="floor.fortress_vast"]')).not.toBeNull();

    // An older profile that already entered a retired layout keeps it visible and counted.
    cleanup();
    const legacyId = retired[0] as string;
    const legacy = { ...fresh, codex: { ...fresh.codex, entries: { [legacyId]: ['seen' as const] } } };
    useProfileStore.setState({ profile: legacy });
    expect(floorRenderer.visible?.(FLOOR_TYPES.get(legacyId), legacy, {})).toBe(true);
    expect(floorRenderer.visible?.(FLOOR_TYPES.get(retired[1] as string), legacy, {})).toBe(false);
    render(<CodexPanel />);
    await user.click(screen.getByRole('button', { name: 'Floors' }));
    expect(screen.getByRole('heading', { name: /Floors/ }).textContent).toContain(`1 / ${reachable.size + 1}`);
    expect(document.querySelector(`[data-entry="${legacyId}"]`)).not.toBeNull();
    expect(document.querySelector(`[data-entry="${retired[1] as string}"]`)).toBeNull();
  });
});
