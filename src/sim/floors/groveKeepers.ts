/** The Elder Grove's residents know their own clearing and ring. They keep their own turns and goals. */
import { ENCOUNTER_GROVE_KEEPERS, FEATURE_GROVE_KEEPERS, SECTION_ELDER_GROVE } from '../../content';
import { DIRS_8, Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { followMap } from '../ai/navigate';
import { defineRuleAction, newAiPart, noParams } from '../ai/types';
import { BASELINE_FLEE_PERCENT, FLEE_RELEASE_PERCENT } from '../combat/fleeConfig';
import { distance, hpPercent, isHostile, visibleEnemies } from '../combat/rules';
import { addEntity, getFloor, removeEntity } from '../entities';
import { buildGoalMap, floorPathGrid } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { registerInvariant } from '../invariants';
import { curtainsOn, inClearing } from '../shelter';
import { fillVitals, newStatsPart } from '../stats/getStat';
import type { ActorEntity, Floor, FloorId, RunState } from '../state';
import { floorDanger } from './dungeon';
import { insideGrove, isGroveKeeper } from './groveKeeperState';

function partyInGrove(state: RunState, floor: Floor): boolean {
  return state.party.some((id) => {
    const member = state.entities[id];
    return member?.actor !== undefined && member.actor.hp > 0 && member.floor === floor.id && insideGrove(floor, member.pos);
  });
}

/** Physical entry is independent of the AI visit stage and may result from another actor's turn. */
export function activateGroveKeepers(state: RunState, floorId: FloorId): void {
  const floor = getFloor(state, floorId);
  const grove = floor.section?.grove;
  if (grove !== undefined && grove.entered !== true && partyInGrove(state, floor)) grove.entered = true;
}

/** Join only. The old stored floor plan and all its existing entity IDs and rolls are preserved. */
export function addGroveKeepers(state: RunState, floor: Floor): void {
  const section = floor.section;
  if (section?.type !== SECTION_ELDER_GROVE.id) return;
  const curtain = curtainsOn(state, floor.id)[0];
  const marker = floor.entities.map((id) => state.entities[id]).find((e) =>
    e?.feature?.kind === 'encounter' && e.feature.encounter === ENCOUNTER_GROVE_KEEPERS.id,
  );
  if (curtain === undefined || marker?.feature?.kind !== 'encounter') return;

  const { x, y, w, h } = curtain.inside;
  const west = x - 2;
  const east = x + w + 1;
  const north = y - 2;
  const south = y + h + 1;
  section.grove = {
    offer: marker.feature,
    patrol: [{ x: west, y: north }, { x: east, y: north }, { x: east, y: south }, { x: west, y: south }],
  };
  removeEntity(state, marker.id);
  const rng = new Rng(seedState(state.seed, `grove-keepers/${floor.id}`));
  const count = rng.int(2, 3);
  const homes: Pos[] = [];
  for (let row = y + 1; row < y + h - 1; row++) {
    for (let col = x + 1; col < x + w - 1; col++) homes.push({ x: col, y: row });
  }
  const danger = floorDanger(state, floor.depth);
  for (let i = 0; i < count; i++) {
    const [home] = homes.splice(rng.int(0, homes.length - 1), 1);
    if (home === undefined) break;
    const hp = 21 + 2 * danger;
    fillVitals(state, addEntity(state, {
      floor: floor.id,
      pos: home,
      def: FEATURE_GROVE_KEEPERS.id,
      actor: { energy: 0, hp, mp: 0, faction: 'party' },
      stats: newStatsPart({ hp, speed: 90, damage: 2 + Math.floor(danger / 3), accuracy: 2, evasion: 1, sight: 7 }),
      ai: newAiPart([{ condition: { id: 'cond.always' }, action: { id: ACT_GROVE_KEEPER.id }, enabled: true }]),
      groveKeeper: { home, patrolAt: section.side === 'right' ? (i < 2 ? 1 : 2) : (i < 2 ? 2 : 3) },
    }));
  }
}

function keeperGrid(state: RunState, floor: Floor): PathGrid {
  const paths = floorPathGrid(state, floor.id, { sheltered: true });
  const { width, height, cost } = paths;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (!insideGrove(floor, { x, y })) cost[y * width + x] = 0;
  }
  return paths;
}

/** Update a keeper's ongoing retreat and patrol when it takes a turn. Rule previews read this state. */
export function updateGroveKeeper(state: RunState, actor: ActorEntity): void {
  if (!isGroveKeeper(actor) || actor.actor.hp <= 0) return;
  const floor = getFloor(state, actor.floor);
  const grove = floor.section?.grove;
  if (grove?.entered !== true) return;
  const keeper = actor.groveKeeper;
  const health = hpPercent(state, actor);
  const curtains = curtainsOn(state, floor.id);
  const inShelter = inClearing(curtains, actor.pos.x, actor.pos.y);
  if (health < BASELINE_FLEE_PERCENT) keeper.retreating = true;
  if (keeper.retreating === true && inShelter && health >= FLEE_RELEASE_PERCENT && partyInGrove(state, floor)) {
    const opening = curtains[0]?.pos;
    const threatened = opening !== undefined && floor.entities.some((id) => {
      const foe = state.entities[id];
      return foe?.actor !== undefined && foe.actor.hp > 0 && isHostile(actor, foe) && distance(foe.pos, opening) <= 2;
    });
    if (!threatened) delete keeper.retreating;
  }
  const waypoint = grove.patrol[keeper.patrolAt];
  if (waypoint !== undefined && distance(waypoint, actor.pos) === 0) keeper.patrolAt = (keeper.patrolAt + 1) % grove.patrol.length;
}

const wait = () => ({ request: { id: 'wait' as const }, detail: 'tending the Grove', idle: true as const });

/** Wait safely until activated. Fight in the ring and return through the one sheltered opening. */
export const ACT_GROVE_KEEPER = defineRuleAction({
  id: 'act.grove_keeper',
  name: 'Tend the Elder Grove',
  description: 'Grove keepers patrol the ring while adventurers visit, fight predators, and retreat into the clearing when wounded.',
  parse: noParams,
  resolve(ctx) {
    const { state, actor } = ctx;
    if (!isGroveKeeper(actor)) return null;
    const floor = getFloor(state, actor.floor);
    const grove = floor.section?.grove;
    if (grove?.entered !== true) return wait();
    const keeper = actor.groveKeeper;
    const curtains = curtainsOn(state, floor.id);
    const inShelter = inClearing(curtains, actor.pos.x, actor.pos.y);
    const visiting = partyInGrove(state, floor);
    const retreating = keeper.retreating === true || hpPercent(state, actor) < BASELINE_FLEE_PERCENT;
    const foes = visibleEnemies(state, actor, ctx.cache).filter((e) => insideGrove(floor, e.pos));
    const paths = keeperGrid(state, floor);
    for (const id of floor.entities) {
      const other = state.entities[id];
      if (other?.actor === undefined || other.actor.hp <= 0 || other.id === actor.id) continue;
      const i = other.pos.y * paths.width + other.pos.x;
      if (paths.cost[i] !== 0) paths.cost[i] = (paths.cost[i] ?? 0) + 8;
    }
    const travel = (goals: readonly Pos[], detail: string) => followMap(ctx, paths, buildGoalMap(paths, goals), detail);
    if (!visiting || retreating) {
      const retreat = travel([keeper.home], 'returning to the clearing');
      if (retreat?.request.id === 'move' || retreat?.request.id === 'swap' || inShelter || !visiting) return retreat ?? wait();
      // A cornered keeper still defends itself if it cannot move toward shelter.
      const adjacent = foes.find((e) => distance(e.pos, actor.pos) === 1);
      return adjacent === undefined ? (retreat ?? wait()) : attack(actor.pos, adjacent.pos);
    }
    const foe = foes[0];
    if (foe !== undefined) {
      if (distance(foe.pos, actor.pos) === 1) return attack(actor.pos, foe.pos);
      const goals = DIRS_8.map((d) => ({ x: foe.pos.x + d.x, y: foe.pos.y + d.y }));
      const pursuit = travel(goals, 'closing on a predator');
      if (pursuit !== null) return pursuit;
    }

    const patrolOrder = [...grove.patrol.slice(keeper.patrolAt), ...grove.patrol.slice(0, keeper.patrolAt)];
    for (const goal of patrolOrder) {
      const patrol = travel([goal], 'patrolling the ring');
      if (patrol !== null) return patrol;
    }
    return wait();
  },
  describe: () => 'tend the Grove',
});

function attack(from: Pos, to: Pos) {
  return { request: { id: 'attack' as const, dir: { x: to.x - from.x, y: to.y - from.y } }, detail: 'defending the Grove', goal: to };
}

registerInvariant('floors.groveKeepers', (state) =>
  Object.values(state.entities).flatMap((entity) => {
    if (!isGroveKeeper(entity)) return [];
    const floor = getFloor(state, entity.floor);
    const inGrove = floor.section?.grove !== undefined && insideGrove(floor, entity.pos);
    return inGrove && entity.actor.faction === 'party' && !state.party.includes(entity.id) && entity.ai !== undefined
      ? [] : [`keeper ${entity.id} is not a friendly Grove resident`];
  }),
);
