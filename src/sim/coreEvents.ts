/**
 * The core domain's events: turns, movement, doors, the AI trace and rejected input
 * (docs/ARCHITECTURE.md §2.4 and Contracts). Feature domains declare theirs in their own
 * `src/sim/<domain>/index.ts`; `events.ts` joins them all into `SimEventBody`.
 */
import type { Pos } from '../core';
import { FEATURE_DOOR } from '../content';
import type { TacticAxis } from '../content';
import type { RuleRef } from './ai/types';
import { defineChronicleKind, momentAt } from './run/chronicle';
import type { ChronicleKind, ChronicleRules } from './run/chronicle';
import type { DiscoveryRules } from './run/codex';
import type { EventNames } from './combat';
import type { EntityId, FloorId } from './state';

/** Who a throw order aims at (ETH-246): a picked enemy, the nearest one in sight, or the first one that comes into sight (held). */
export type ThrowOrderAim = { mode: 'nearest' } | { mode: 'held' } | { mode: 'target'; target: EntityId; targetDef: string; names?: EventNames };

/** What each core event carries. `emit` adds the `turn`. */
export type CoreEvent =
  /** An actor spent its turn doing nothing. */
  | { type: 'waited'; actor: EntityId }
  /** An actor stepped from one tile to a neighboring one on the same floor. */
  | { type: 'moved'; actor: EntityId; from: Pos; to: Pos }
  /** A party member stepped from dry ground into deep water at `pos` (ETH-249). The log says it once per run. */
  | { type: 'waded'; actor: EntityId; floor: FloorId; pos: Pos }
  /** A party member stepped, or was put, onto a spore bed from firm ground (ETH-325). The log says it once per run. */
  | { type: 'sporeBedCrossed'; actor: EntityId; floor: FloorId; pos: Pos }
  /**
   * A fire vent set `actor` alight, or `actor` stepped onto one at `pos` (ETH-311). It names the vent as the cause
   * of the Burning that follows. `visible: false` when the party can't see it.
   */
  | { type: 'ventScorched'; actor: EntityId; actorDef?: string; floor: FloorId; pos: Pos; visible?: false; names?: EventNames }
  /**
   * Two party members traded places: `actor` stepped from `from` to `to`, and `other`, who stood
   * on `to`, stepped back onto `from`.
   */
  | { type: 'swapped'; actor: EntityId; other: EntityId; from: Pos; to: Pos }
  /** An actor opened the door entity `door`, which stands at `pos`. */
  | { type: 'doorOpened'; actor: EntityId; actorDef?: string; door: EntityId; pos: Pos; visible?: false; names?: EventNames }
  /**
   * An actor's chosen action could not be done, for `reason`. The actor waits instead, so a bad
   * decision still costs a turn and can never stall the scheduler.
   */
  | { type: 'actionFailed'; actor: EntityId; actorDef?: string; action: string; reason: string; visible?: false; names?: EventNames }
  /**
   * The AI trace: the decision engine took `rule` for `actor`. `condition` and `action` are the
   * rule's condition and rule action ids, `detail` is the readable reason, e.g.
   * "Explore: heading for unexplored ground 6 turns away", and `skipped` lists any earlier rules
   * whose condition held that chose to pass (ETH-094).
   */
  | { type: 'ruleFired'; actor: EntityId; rule: RuleRef; condition: string; action: string; detail: string; skipped?: readonly string[] }
  /**
   * Stuck detection: `actor` neither moved nor saw anything new for `turns` decisions while
   * following `rule` (rule action `action`), so that goal is dropped for a while. `detail` says so.
   * `floor` and `pos` are where it got stuck (a highlight's place, ARCHITECTURE Contracts).
   */
  | {
      type: 'stuck';
      actor: EntityId;
      rule: RuleRef;
      action: string;
      turns: number;
      detail: string;
      floor: FloorId;
      pos: Pos;
    }
  /**
   * `actor` stopped dodging a damage-free harmful ground zone `zone` (a Thurifer's censer smoke) after stepping out of it
   * and back in over and over, for `turns` turns (ETH-323). `rule` is the `act.leave_zone` rule that kept firing; `detail`
   * says so in words. Not a `stuck` event: nothing was stuck, so it does not count as stuck detection.
   */
  | { type: 'zoneTolerated'; actor: EntityId; rule: RuleRef; zone: string; turns: number; detail: string; floor: FloorId; pos: Pos }
  /**
   * `actor` fled the same trouble over and over without recovering and now rests for up to `turns` turns (ETH-189, ETH-382).
   * `rule` is the `act.rest` line; `detail` says so in words. Not a `stuck` event: it is the rule working. Giving up on
   * getting past a foe is one.
   */
  | { type: 'recovering'; actor: EntityId; rule: RuleRef; turns: number; detail: string; floor: FloorId; pos: Pos }
  /**
   * `actor` waited `turns` turns outside a damaging ground zone `zone` (a Thornsower's Thornseed patch) that kept being laid, and now
   * walks through it (ETH-328). `rule` is the rule that waited; `detail` says so in words. Not a `stuck` event.
   */
  | { type: 'zoneHoldEnded'; actor: EntityId; rule: RuleRef; zone: string; turns: number; detail: string; floor: FloorId; pos: Pos }
  /**
   * `actor`'s floor ran past 1.5 times its turn budget with no kill and no new ground for `idle` turns (ETH-322): from here the
   * party heads for the stairs whatever flee or chase rule would hold it. `rule` is the `act.floor_net` line; `detail` says so
   * in words. Log only, like `zoneTolerated`: no highlight, no chronicle moment, not a `stuck` event.
   */
  | { type: 'floorBudgetSpent'; actor: EntityId; rule: RuleRef; dir: 'down' | 'up'; turns: number; budget: number; idle: number; detail: string; floor: FloorId; pos: Pos }
  /** The player took direct control of party member `actor` (ETH-066). */
  | { type: 'possessed'; actor: EntityId }
  /** The player handed party member `actor` back to the AI. */
  | { type: 'released'; actor: EntityId }
  /**
   * The player changed tactics (ETH-162): `actor` is the adventurer whose pick on `axis` changed,
   * or `null` for the party's stance or formation. `options` are the new option ids (several for habits).
   */
  | { type: 'tacticsSet'; actor: EntityId | null; axis: TacticAxis; options: string[] }
  /**
   * The player gave a gear order (ETH-215): `order` is what was ordered ('equip', 'unequip', 'cancel') or what changed
   * on an item's mark ('keep', 'free', 'release'). `item` is left out while its type is unknown; `name` is as `actor` sees it.
   */
  | { type: 'gearOrdered'; actor: EntityId; order: 'equip' | 'unequip' | 'use' | 'throw' | 'cancel' | 'keep' | 'free' | 'release'; item?: string; name?: string; replaced?: true; throwAt?: ThrowOrderAim }
  /** A picked throw target was gone on the turn, so `actor` throws at `to` instead (ETH-246). `why` is 'dead' or 'unseen'; the names are as the player knows them. */
  | { type: 'throwOrderRedirected'; actor: EntityId; from: EntityId; fromDef: string; to: EntityId; toDef: string; why: 'dead' | 'unseen'; names?: EventNames }
  /** A gear order no longer held on the adventurer's turn and was dropped without spending it (ETH-215). */
  | { type: 'gearOrderDropped'; actor: EntityId; note: string }
  /** The player ordered `actor` to hand something to `to` now (`now`), at the next stairs (`queue`), or took a queued give back (`unqueue`) (ETH-216). `item` is absent while its type is unknown. */
  | { type: 'giveOrdered'; actor: EntityId; to: EntityId; order: 'now' | 'queue' | 'unqueue' | 'cancel'; item?: string; name?: string; qty?: number }
  /** A give order can't be carried out (or waits for the next stairs): `note` says why (ETH-216). */
  | { type: 'giveDropped'; actor: EntityId; note: string }
  /**
   * The player gave a stash order (ETH-245): `order` is what was ordered now (`deposit`, `withdraw`, `equip`), queued for the next stairs
   * (`queueDeposit`, `queueWithdraw`) or taken back (`unqueue`). `item` is left out while its type is unknown; `name` is as `actor` sees it.
   */
  | { type: 'stashOrdered'; actor: EntityId; order: 'deposit' | 'withdraw' | 'equip' | 'queueDeposit' | 'queueWithdraw' | 'unqueue'; item?: string; name?: string; qty?: number; replaced?: true }
  /** A stash order can't be carried out (or waits for the next stairs): `note` says why (ETH-245). */
  | { type: 'stashOrderDropped'; actor: EntityId; note: string }
  /** A command was ignored. `command` is its `type`, or `"?"` if it had none. Nothing changed. */
  | { type: 'commandRejected'; command: string; reason: string };

/**
 * What the core events discover for the Codex (`run/codex.ts`). Each domain lists its own in its
 * `SimDomain.discoveries`.
 */
export const CORE_DISCOVERIES: DiscoveryRules = {
  doorOpened: (e) => (e.visible === false ? [] : [{ id: FEATURE_DOOR.id, mark: 'used' }]),
};

/** A run chronicle moment (ETH-120): an adventurer got stuck and dropped its goal. The least notable kind. */
export const CHRONICLE_STUCK = defineChronicleKind({ id: 'stuck', priority: 10 });

/** The core moment kinds, registered before every domain's. */
export const CORE_CHRONICLE_KINDS: readonly ChronicleKind[] = [CHRONICLE_STUCK];

/** Which core events are run chronicle moments (`run/chronicle.ts`). */
export const CORE_CHRONICLE: ChronicleRules = {
  stuck: (e) => momentAt(CHRONICLE_STUCK, e, [e.actor], [e.action]),
};
