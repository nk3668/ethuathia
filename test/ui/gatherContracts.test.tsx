// @vitest-environment jsdom
/**
 * Gather and Delve contracts (ETH-027) as the player sees them: offered per dungeon with nothing named
 * before the Underfold opens, the goal on Prepare and in the Codex, and the progress on the status
 * pill, the carrier's party card, the map tooltip and the log.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACTS, ITEM_WARDLAMP } from '../../src/content';
import { availableContracts, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { createRun, snapshot, step } from '../../src/sim';
import type { Entity, EntityId, RunState } from '../../src/sim';
import { codexEntry } from '../../src/ui/codex/registry';
import { describeTile } from '../../src/ui/map/scene';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { QUESTS_LOG_TEXT } from '../../src/ui/shell/logText/quests';
import { PartyCard } from '../../src/ui/shell/PartyCard';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

const LAMP = 'contract.lamp_count';
const UNDERFOLD_ONLY = ['contract.lost_waystones', 'contract.long_sounding'];

beforeEach(() => {
  resetProfileStore();
  useSimStore.getState().reset();
});
afterEach(cleanup);

const opened = (profile: Profile): Profile => ({ ...profile, milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } });

function prepareText(): string {
  useRunStore.setState({ screen: 'prepare', startError: null });
  render(<PrepareScreen />);
  if (screen.queryByTestId('prepare-contracts') === null) act(() => screen.getByRole('tab', { name: /^Embark/ }).click());
  return screen.getByTestId('prepare-contracts').textContent ?? '';
}

describe('the offer', () => {
  it('has the Old Delve pair from the start, with goal and floors, and names nothing of the Underfold', () => {
    expect(availableContracts(newProfile(), 'dungeon.old_delve').map((c) => c.id)).toEqual(expect.arrayContaining([LAMP, 'contract.deep_sounding']));
    const text = prepareText();
    expect(text).toContain('Bring out 4 of 6 wardlamps, floors 2 to 7 · Pays 120 Renown');
    expect(text).toContain('Reach floor 8 and walk out · Pays 120 Renown');
    for (const word of ['Underfold', 'Waystone', 'waystone', 'Long Sounding']) expect(text).not.toContain(word);
    for (const id of UNDERFOLD_ONLY) {
      const entry = codexEntry(id);
      expect(entry?.renderer.visible?.(entry.def as never, newProfile(), {})).toBe(false);
    }
  });

  it('shows the Underfold pair once it is open', () => {
    useProfileStore.setState({ profile: opened(newProfile()) });
    const text = prepareText();
    expect(text).toContain('The Lost Waystones');
    expect(text).toContain('Bring out 6 of 9 waystones, floors 3 to 11');
    expect(text).toContain('Reach floor 18 and walk out');
  });

  it('is explained in the Codex', () => {
    const entry = codexEntry(LAMP);
    const fields = entry?.renderer.fields?.(entry.def as never, newProfile()) ?? [];
    const objective = fields.find((f) => f.label === 'Objective');
    expect(objective?.value).toBe('Find 4 of the Wardlamps on floors 2 to 7 and carry them out');
    expect(objective?.hint).toContain('a fallen bearer’s goods drop where they fell');
    expect(objective?.hint).toContain('can’t be completed');
    expect(objective?.hint).toContain('far from the stairs up, so');
    expect(objective?.hint).toContain('and the goal can still be met');
  });
});

describe('in the run', () => {
  const HALL = ['############', '#<@.....>..#', '############'];
  function halls(): { state: RunState; ids: EntityId[] } {
    const party = ['Brannoc', 'Mira'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
    const state = createRun({ party, depth: 8, floorTexts: Array.from({ length: 8 }, () => HALL), forks: {}, monsters: false, contracts: [LAMP] }, 1);
    step(state, []);
    const carrier = state.entities[state.party[0] as EntityId] as Entity;
    carrier.inventory = { items: [...(carrier.inventory?.items ?? []), { def: ITEM_WARDLAMP.id, qty: 2 }] };
    step(state, []);
    return { state, ids: state.party };
  }

  it('shows the party’s 2/4 on the carrier’s card only, with their own count', async () => {
    const { state, ids } = halls();
    useSimStore.setState({ snapshot: snapshot(state) });
    const { container } = render(
      <>
        <PartyCard id={ids[0] as EntityId} slot={1} compact={false} />
        <PartyCard id={ids[1] as EntityId} slot={2} compact />
      </>,
    );
    const markers = [...container.querySelectorAll('span')].filter((s) => s.textContent === '◆ wardlamps 2/4');
    expect(markers).toHaveLength(1);
    act(() => (markers[0] as HTMLElement).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('Brannoc carries 2.');
  });

  it('stays true on a card that carries more than the party needs', async () => {
    const { state, ids } = halls();
    const carrier = state.entities[ids[0] as EntityId] as Entity;
    const lamps = carrier.inventory?.items.find((i) => i.def === ITEM_WARDLAMP.id);
    if (lamps === undefined) throw new Error('no lamps');
    lamps.qty = 6;
    step(state, []);
    useSimStore.setState({ snapshot: snapshot(state) });
    const { container } = render(<PartyCard id={ids[0] as EntityId} slot={1} compact={false} />);
    const marker = [...container.querySelectorAll('span')].find((s) => s.textContent === '◆ wardlamps 4/4') as HTMLElement;
    act(() => marker.focus());
    expect((await screen.findByRole('tooltip')).textContent).toBe('The Lamp Count: the party has the 4 wardlamps it needs. Brannoc carries 6.');
  });

  it('shows 2/4 on the status pill and in the map tooltip, and says when it can’t be done', async () => {
    const { state } = halls();
    const snap = snapshot(state);
    useSimStore.setState({ snapshot: snap });
    render(<RunStatusPill />);
    expect(document.body.textContent).toContain('The Lamp Count 2/4');
    const lamp = { pos: { x: 3, y: 1 }, def: ITEM_WARDLAMP.id, qty: 1, visible: true };
    const withLamp = { ...snap, domains: { ...snap.domains, items: { ...snap.domains.items, floor: [lamp] } } };
    expect(JSON.stringify(describeTile(withLamp, lamp.pos))).toContain('Wardlamp (The Lamp Count, 2/4)');
    cleanup();
    const contracts = snap.domains.quests.contracts.map((c) => ({ ...c, impossible: true as const }));
    useSimStore.setState({ snapshot: { ...snap, domains: { ...snap.domains, quests: { contracts } } } });
    render(<RunStatusPill />);
    expect(document.body.textContent).toContain('Can’t be completed');
    const chip = [...document.querySelectorAll('span[tabindex]')].find((s) => s.textContent?.includes('The Lamp Count')) as HTMLElement;
    act(() => chip.focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('too few wardlamps are left to find');
    cleanup();
    const leaving = { ...snap.domains.run, leaving: true };
    useSimStore.setState({ snapshot: { ...snap, domains: { ...snap.domains, quests: { contracts }, run: leaving } } });
    render(<RunStatusPill />);
    const again = [...document.querySelectorAll('span[tabindex]')].find((s) => s.textContent?.includes('The Lamp Count')) as HTMLElement;
    act(() => again.focus());
    const text = (await screen.findByRole('tooltip')).textContent;
    expect(text).toContain('the party is heading out without enough wardlamps');
    expect(text).not.toContain('left to find');
  });

  it('words the log for a gather contract', () => {
    const text = (e: unknown, type: 'contractProgress' | 'contractLost' | 'contractGoodsDropped') =>
      (QUESTS_LOG_TEXT[type].text as unknown as (e: never, n: () => string) => readonly unknown[])(e as never, () => 'Mira').map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join('');
    expect(text({ contract: LAMP, current: 2, target: 4 }, 'contractProgress')).toContain('2 of 4');
    expect(text({ contract: LAMP }, 'contractLost')).toContain('the party carries too few');
    expect(text({ contract: 'contract.recover_relic' }, 'contractLost')).toContain('its bearer has fallen');
    expect(text({ actor: 1, item: ITEM_WARDLAMP.id, qty: 2 }, 'contractGoodsDropped')).toContain('2 wardlamps fall from Mira’s pack.');
    expect(CONTRACTS.get(LAMP).description).toContain('drop where they fell');
  });
});
