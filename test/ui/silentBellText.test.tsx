// @vitest-environment jsdom
/** What the player reads about the Bell ward and dormant sentinels (ETH-306). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { STATUSES } from '../../src/content';
import { createRun, getEntity, moveEntity, performAction, snapshot, spawnMonster } from '../../src/sim';
import type { ActorEntity, EntityId, SimEvent, Snapshot } from '../../src/sim';
import statusCodex from '../../src/ui/codex/renderers/status';
import { describeTile } from '../../src/ui/map/scene';
import { FoesZonesStrip } from '../../src/ui/shell/FoesZonesStrip';
import { StatusBadges } from '../../src/ui/shell/PartyStats';
import { statusLeft } from '../../src/ui/shell/statusLeft';
import { describe as describeEvent, partsText } from '../../src/ui/shell/text';
import { useSimStore } from '../../src/ui/stores/simStore';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HALL = ['############', '#@.........#', '#..........#', '#..........#', '############'];
const WARD = 'status.bell_ward';

afterEach(() => {
  cleanup();
  useSimStore.getState().reset();
});

/** A hall with the bell and a dormant sentinel, the bell rung if asked. */
function hall(rung: boolean) {
  const state = createRun({ party: [HERO], floorText: HALL, depth: 1, monsters: false, placedEncounters: [{ encounter: 'encounter.silent_bell', depth: 1, pos: { x: 4, y: 1 } }] }, 3);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  moveEntity(state, hero.id, 'd1', { x: 3, y: 1 });
  spawnMonster(state, 'monster.bell_sentinel', 'd1', { x: 3, y: 3 }, undefined, { groupId: 40, asleep: true, dormant: true });
  const events: SimEvent[] = [];
  if (rung) performAction(state, hero, { id: 'interact' }, (e) => events.push(e as SimEvent));
  return { state, hero, events };
}

const line = (e: SimEvent) => partsText(describeEvent(e, () => 'Mira').parts ?? []) || describeEvent(e, () => 'Mira').text;
const hover = (snap: Snapshot, x: number, y: number) => {
  return describeTile(snap, { x, y })?.things.join('; ') ?? '';
};

describe('the Bell ward’s wording', () => {
  it('says "until spent" where turns would be', () => {
    expect(statusLeft(WARD, 0, 't')).toBe('until spent');
    expect(statusLeft('status.poisoned', 3, 't')).toBe('3t');
    const { state, hero, events } = hall(true);
    const applied = events.find((e) => e.type === 'statusApplied') as SimEvent;
    expect(line(applied)).toContain('until spent');
    expect(line(applied)).not.toContain('0 turns');
    expect(hover(snapshot(state), hero.pos.x, hero.pos.y)).toContain('(until spent)');
    const fields = JSON.stringify(statusCodex.fields?.(STATUSES.get(WARD)).map((f) => [f.label, f.value]));
    expect(fields).toContain('Lasts until spent');
    expect(fields).toContain('Never renewed');
  });

  it('shows it on the party card’s badge', () => {
    const { state, hero } = hall(true);
    useSimStore.getState().receiveSnapshot(snapshot(state));
    render(<StatusBadges id={hero.id} />);
    const badge = screen.getByRole('list', { name: 'Statuses' });
    expect(badge.textContent).toContain('until spent');
    expect(badge.textContent).not.toMatch(/\b0\b/);
  });
});

describe('the foes strip', () => {
  it('counts turns with a t, beside the foe and in its tooltip', async () => {
    const { state } = hall(false);
    const snap = snapshot(state);
    const foe = snap.floor.actors.find((a) => a.faction === 'monster');
    if (foe === undefined) throw new Error('expected the sentinel in view');
    foe.statuses = [{ status: 'status.poisoned', remaining: 3, potency: 1 }];
    useSimStore.getState().receiveSnapshot(snap);
    const { container } = render(<FoesZonesStrip />);
    expect(container.textContent).toContain('Poisoned 3t');
    const button = screen.getAllByRole('button').find((b) => b.textContent?.includes('Bell sentinel'));
    if (button === undefined) throw new Error('expected a button for the foe');
    fireEvent.focus(button);
    fireEvent.mouseEnter(button);
    expect((await screen.findByRole('tooltip')).textContent).toContain('Poisoned (3t)');
  });
});

describe('dormant sentinels’ wording', () => {
  it('names the tile dormant, not merely asleep', () => {
    const { state } = hall(false);
    const text = hover(snapshot(state), 3, 3);
    expect(text).toContain('Dormant (drawn as z): wakes only when hurt or when the bell rings');
    expect(text).not.toContain('Asleep');
  });

  it('logs the bell’s wake with no count', () => {
    const woke = hall(true).events.find((e) => e.type === 'encounterWoke') as SimEvent;
    expect(line(woke)).toBe('The silent bell wakes whatever stood dormant, and draws it to Mira.');
  });
});
