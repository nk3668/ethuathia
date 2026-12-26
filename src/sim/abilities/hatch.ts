/**
 * The `hatch` effect (ETH-416): a monster brings out another on a free tile beside it, in its group and already
 * alert. What is brought out pays nothing when it dies (`MonsterPart.hatched`), is never an elite and carries
 * nothing. It draws no random number: the tile is the first free one in `DIRS_8` order.
 */
import { DIRS_8, Grid } from '../../core';
import type { Pos } from '../../core';
import type { AbilityDef, Effect } from '../../content';
import { actorAt, featureAt, getFloor } from '../entities';
import { PURSUIT_MEMORY_TURNS } from '../combat/groupAi';
import { nextGroupId, spawnMonster } from '../combat/monsters';
import { namesOf } from '../combat/overlay';
import { visibleEnemies } from '../combat/rules';
import { partyVisible } from '../perception';
import { isSheltered } from '../shelter';
import { isFirmGround } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import type { EffectHandler } from '../stats/types';

type HatchEffect = Extract<Effect, { kind: 'hatch' }>;

/** The first free tile beside `user`: firm ground, with no actor, no feature and no shelter. */
function hatchTile(state: RunState, user: ActorEntity): Pos | null {
  const terrain = Grid.wrap(getFloor(state, user.floor).terrain);
  for (const d of DIRS_8) {
    const pos = { x: user.pos.x + d.x, y: user.pos.y + d.y };
    if (!terrain.inBounds(pos.x, pos.y) || !isFirmGround(terrain.get(pos.x, pos.y))) continue;
    if (actorAt(state, user.floor, pos) !== undefined || featureAt(state, user.floor, pos) !== undefined) continue;
    if (!isSheltered(state, user.floor, pos)) return pos;
  }
  return null;
}

/** Why `def` can't hatch for `user` now, or `null`. An ability with no `hatch` effect is never blocked here. */
export function hatchBlocker(state: RunState, user: ActorEntity, def: AbilityDef): string | null {
  for (const { effect } of def.effects) {
    if (effect.kind !== 'hatch') continue;
    if (user.monster === undefined) return `${def.name} is not something an adventurer can do`;
    if ((user.monster.hatches ?? 0) >= effect.limit) return `${def.name} has nothing left to bring out`;
    if (hatchTile(state, user) === null) return `${def.name} needs a free tile beside its user`;
  }
  return null;
}

function partySees(state: RunState, floor: FloorId, pos: Pos): boolean {
  const { width } = getFloor(state, floor).terrain;
  return partyVisible(state, floor).cells[pos.y * width + pos.x] === 1;
}

export const EFFECT_HATCH: EffectHandler<'hatch'> = {
  kind: 'hatch',
  run(ctx, target, effect: HatchEffect) {
    const { state, emit } = ctx;
    const user = target as ActorEntity;
    const part = user.monster;
    if (part === undefined || (part.hatches ?? 0) >= effect.limit) return;
    const pos = hatchTile(state, user);
    if (pos === null) return;
    // Both need a group for the alert to be shared and followed, so a lone user starts one.
    part.groupId ??= nextGroupId(state, user.floor);
    const enemy = visibleEnemies(state, user)[0];
    const alert = part.alert ?? (enemy === undefined ? undefined : { pos: { x: enemy.pos.x, y: enemy.pos.y }, untilTurn: state.turn + PURSUIT_MEMORY_TURNS });
    const brood = spawnMonster(state, effect.monster, user.floor, pos, undefined, {
      groupId: part.groupId,
      hatched: true,
      // A Short Leash hunter's brood hunts with it, and pays no more than it does (ETH-067).
      ...(part.hunter === true ? { hunter: true as const } : {}),
      ...(alert === undefined ? {} : { alert }),
    }) as ActorEntity;
    part.hatches = (part.hatches ?? 0) + 1;
    // Only what the party can see is named, so the event gives away neither the other.
    const sawUser = partySees(state, user.floor, user.pos);
    const sawBrood = partySees(state, user.floor, pos);
    if (!sawUser && !sawBrood) return;
    emit({
      type: 'hatched',
      floor: user.floor,
      ...(sawUser ? { actor: user.id, actorDef: user.def } : {}),
      ...(sawBrood ? { brood: brood.id, broodDef: brood.def, pos: { x: pos.x, y: pos.y } } : {}),
      // The ability's Codex entry names both, so it is carried, and discovered, only with both in sight.
      ...(sawUser && sawBrood ? { ability: ctx.source } : {}),
      ...namesOf(...(sawUser ? [user] : []), ...(sawBrood ? [brood] : [])),
    });
  },
};
