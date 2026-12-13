import { expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import { TALENT_MISTCALLER_KINDLE } from '../../src/content/mistcallerPyre';
import { createRun, getEntity, KILLS_TRACKER, runReport, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActorEntity, EntityId, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { logLines } from '../../src/ui/shell/text';
import { EMPTY_RUN_METRICS, tallyRunMetrics } from '../../src/ui/stores/runMetrics';

it('keeps the status and caster in the death line when the kill is credited', () => {
  const event: SimEvent = {
    type: 'died', turn: 3, actor: 2, name: 'Gloam rat', def: 'monster.gloam_rat',
    cause: 'status.burning', killer: 1, floor: 'd1', pos: { x: 4, y: 1 },
  };
  const lines = logLines([{ event, seq: 0 }], () => 'Mira');
  expect(lines.map((line) => line.text)).toEqual(['The gloam rat dies from Burning inflicted by Mira.']);
  expect(lines[0]?.actors).toContain(1);
});

it('includes status ticks in the log filter for both applier and target', () => {
  const by = { id: 1, def: 'actor.adventurer' };
  const events: SimEvent[] = [
    { type: 'damaged', turn: 2, actor: 3, amount: 2, source: 'status.burning', status: { id: 'status.burning', by } },
    { type: 'healed', turn: 3, actor: 2, amount: 1, source: 'status.renewing', status: { id: 'status.renewing', by } },
    { type: 'damaged', turn: 4, actor: 3, amount: 2, source: 'status.burning', status: { id: 'status.burning' } },
  ];
  const lines = logLines(events.map((event, seq) => ({ event, seq })), String);
  expect(lines.map((line) => line.actors)).toEqual([[3, 1], [2, 1], [3]]);
});

it('counts a delayed Kindle kill once in live metrics and the final report', () => {
  const state = createRun({
    party: [{ name: 'Mira', classId: 'class.mistcaller', raceId: 'race.human', talents: { [TALENT_MISTCALLER_KINDLE.id]: 1 } }],
    depth: 1, floorText: ['###########', '#<@.......#', '###########'], monsters: false,
  }, 11);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }) as ActorEntity;
  rat.actor.hp = 1;
  const cast: SimEvent[] = [];
  runCast(state, hero, ABILITIES.get('ability.kindle'), rat, (e) => cast.push({ ...e, turn: state.turn }));
  let live = tallyRunMetrics(EMPTY_RUN_METRICS, cast, state.party);
  for (let i = 0; i < 5 && state.entities[rat.id] !== undefined; i++) {
    live = tallyRunMetrics(live, step(state, [], { decide: waitDecide }));
  }
  expect(state.entities[rat.id]).toBeUndefined();
  for (let i = 0; i < 20 && state.domains.run.end === null; i++) {
    live = tallyRunMetrics(live, step(state, i === 0 ? [{ type: 'retreat' }] : []));
  }
  const report = runReport(state);
  expect(live.totalKills).toBe(1);
  expect(live.byActor[hero.id]?.kills).toBe(1);
  expect(report.result.extras[KILLS_TRACKER.id]).toMatchObject({
    kills: live.totalKills, byActor: { [hero.id]: live.byActor[hero.id]?.kills }, byMonster: { [rat.def]: 1 },
  });
});
