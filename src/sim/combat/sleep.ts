
/**
 * Sleeping monsters and stealth (ETH-097): which room groups start asleep, what wakes them and what
 * waking does. The tactics that meet a sleeper (Ambusher, Light-footed) are in `sleepRules.ts`.
 *
 * - A **sleeper** is a monster with `MonsterPart.asleep`. Its rule list starts with `cond.asleep ->
 *   act.sleep`, so it takes no action, and it is not an enemy to the party (`hostilesOnFloor`): the
 *   baseline leaves it alone unless it blocks the way or is a contract or bounty target.
 * - **Wake checks.** At the sleeper's own turn start each party member within `SLEEP_WAKE_RADIUS`
 *   rolls against `wakeChance` (closer is likelier, cut by the member's `stealth`, Finesse); any
 *   fight within `NOISE_RADIUS` gives it a flat `NOISE_WAKE_CHANCE`; any damage wakes it. Rolls use
 *   the combat stream and only happen while a sleeper has someone in range, so a floor with no
 *   sleepers draws nothing.
 * - **Dormant** sleepers (`MonsterPart.dormant`, ETH-306) get no wake check and draw nothing:
 *   only damage or the bell wakes them (`wakeDormant`).
 * - **Allies.** A monster that wakes wakes its whole group, and the group is alerted like any other.
 * - **Generation.** `assignSleepers` runs after the room squads are placed, on a stream of its own
 *   (`sleep/<floor>`), so switching sleeping off (`sleepChance` 0) leaves every other draw as it was.
 *   Only whole room groups sleep: never patrols, out-of-depth spawns, hand-placed defs (uniques and
 *   mini-bosses) or `restless` defs.
 */
import { Rng } from '../../core';
import { DEFAULT_SLEEP_CHANCE, MONSTERS } from '../../content';
import { stealthBonusOf } from '../ai/habitParams';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import type { FloorDraft } from '../gen/types';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { broadcastAlert } from './groupAi';
import { distance } from './rules';
import { isAsleep, isDormant, SLEEP_RULE_IDS, sleepRule, wakeUp } from './wake';

/** Party members this close (tiles) to a sleeper roll to wake it each of its turns. */
export const SLEEP_WAKE_RADIUS = 6;
/** The chance, before stealth, that a member next to a sleeper wakes it on one roll. */
export const WAKE_ADJACENT_CHANCE = 0.2;
/** How much the chance drops for each tile of distance past the first. */
export const WAKE_PER_TILE = 0.03;
/** The least a roll can fall to: even a master of stealth can sneeze. */
export const WAKE_MIN_CHANCE = 0.01;
/** A fight (a blow, a spell, a zone's bite) this close (tiles) to a sleeper gives it a roll. */
export const NOISE_RADIUS = 8;
/** The chance a fight within `NOISE_RADIUS` wakes a sleeper. Stealth does not help: fights are loud. */
export const NOISE_WAKE_CHANCE = 0.25;
/** A blow on a sleeper always hits and does this many times the damage (`strike`). */
export const AMBUSH_DAMAGE_MUL = 2;

/** The chance that one party member at `gap` tiles with `stealth` (percent) wakes a sleeper on one roll. */
export function wakeChance(gap: number, stealth: number): number {
  const raw = Math.max(0, WAKE_ADJACENT_CHANCE - WAKE_PER_TILE * (gap - 1));
  return Math.max(WAKE_MIN_CHANCE, raw * (1 - Math.min(100, Math.max(0, stealth)) / 100));
}

/** The stealth, in percent, `member` brings to a wake roll: its stat and any Light-footed bonus. */
export function stealthOf(state: RunState, member: ActorEntity): number {
  return statValue(state, member, 'stealth') + stealthBonusOf(member);
}

/**
 * A sleeper's turn start: each living party member on its floor within `SLEEP_WAKE_RADIUS` rolls
 * once, nearest first. The first success wakes it and its group, and alerts them to that member.
 */
export function sleepTurn(state: RunState, sleeper: ActorEntity, emit: Emit): void {
  if (isDormant(sleeper)) return;
  const near = state.party
    .map((id) => state.entities[id])
    .filter((e): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0 && e.floor === sleeper.floor && distance(e.pos, sleeper.pos) <= SLEEP_WAKE_RADIUS)
    .sort((a, b) => distance(a.pos, sleeper.pos) - distance(b.pos, sleeper.pos) || a.id - b.id);
  if (near.length === 0) return;
  const rng = new Rng(state.rng.combat);
  for (const member of near) {
    if (!rng.chance(wakeChance(distance(member.pos, sleeper.pos), stealthOf(state, member)))) continue;
    wakeUp(state, sleeper, 'proximity', emit, member);
    broadcastAlert(state, sleeper, member.pos);
    return;
  }
}

/**
 * A fight at `pos` on `floor`: each sleeper within `NOISE_RADIUS` rolls `NOISE_WAKE_CHANCE`, in id
 * order, skipping one already woken by an earlier roll's group. Called once per blow, non-strike cast or flask impact.
 */
export function makeNoise(state: RunState, floor: string, pos: { x: number; y: number }, emit: Emit, by: Entity): void {
  let rng: Rng | undefined;
  for (const id of getFloor(state, floor).entities) {
    const e = state.entities[id];
    if (e === undefined || !isAsleep(e) || isDormant(e) || e.actor === undefined || e.actor.hp <= 0 || distance(e.pos, pos) > NOISE_RADIUS) continue;
    rng ??= new Rng(state.rng.combat);
    if (!rng.chance(NOISE_WAKE_CHANCE)) continue;
    wakeUp(state, e, 'noise', emit, by);
    broadcastAlert(state, e as ActorEntity, pos);
  }
}

// ---------------------------------------------------------------------------------------------
// Generation

/** The pieces of a freshly built monster `assignSleepers` reads and changes. */
type Spawn = FloorDraft['spawns'][number];

/** True if the group may sleep: every member is a room-group monster, in depth, and not hand-placed or restless. */
function groupMaySleep(members: readonly Spawn[]): boolean {
  return members.every((s) => {
    const m = s.monster;
    if (m === undefined || m.homeRoom === undefined || m.patrol !== undefined || m.ood === true) return false;
    if (!MONSTERS.has(s.def)) return false;
    const def = MONSTERS.get(s.def);
    return def.handPlaced !== true && def.unique !== true && def.restless !== true;
  });
}

/**
 * Puts some of a floor's room groups to sleep (`sleepChance` each, in group order, one draw per
 * eligible group). Draws only from `rng`, a stream of the floor's own.
 */
export function assignSleepers(draft: FloorDraft, rng: Rng): void {
  const chance = draft.risk?.noSleep === true ? 0 : (draft.dungeon?.encounters?.sleepChance ?? DEFAULT_SLEEP_CHANCE);
  if (chance <= 0) return;
  const groups = new Map<number, Spawn[]>();
  for (const s of draft.spawns) {
    const id = s.monster?.groupId;
    if (id !== undefined) groups.set(id, [...(groups.get(id) ?? []), s]);
  }
  for (const id of [...groups.keys()].sort((a, b) => a - b)) {
    const members = groups.get(id) as Spawn[];
    if (!groupMaySleep(members) || !rng.chance(chance)) continue;
    for (const s of members) {
      (s.monster as { asleep?: true }).asleep = true;
      s.ai?.rules.unshift(sleepRule());
    }
  }
}

/** The stream `assignSleepers` draws from for floor `floorId`, or `undefined` for a draft built without a seed (a bare test). */
export function sleepRng(draft: FloorDraft): Rng | undefined {
  return draft.seed === undefined || draft.floorId === undefined ? undefined : Rng.seeded(draft.seed, `sleep/${draft.floorId}`);
}

// ---------------------------------------------------------------------------------------------
// Invariant

/** Sleepers are living monsters with no alert on them. */
export function sleepInvariantProblems(state: RunState): string[] {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    if (e.monster?.dormant !== undefined && (e.monster.dormant !== true || e.monster.asleep !== true)) {
      problems.push(`monster ${e.id} is dormant but not asleep`);
    }
    const doing = e.monster?.dormant === true ? e.ai?.memory.intent?.action : undefined;
    if (doing !== undefined && doing !== SLEEP_RULE_IDS.action) problems.push(`monster ${e.id} is dormant but chose ${doing}`);
    if (e.monster?.asleep === undefined) continue;
    if (e.monster.asleep !== true) problems.push(`monster ${e.id} has asleep ${String(e.monster.asleep)}`);
    if (e.actor === undefined || e.actor.hp <= 0) problems.push(`monster ${e.id} sleeps but is dead`);
    if (e.monster.alert !== undefined) problems.push(`monster ${e.id} sleeps with an alert on it`);
    if (e.ai?.rules[0]?.action.id !== SLEEP_RULE_IDS.action) problems.push(`monster ${e.id} sleeps without the sleep rule first`);
  }
  return problems;
}
