/**
 * Targeting types and readiness for possessed casting, shooting, and throwing (ETH-206). Where
 * an adventurer can aim lives in `targetSight.ts`, and judging a cursor in `targetEval.ts`.
 */
import { ABILITIES, isThrown, ITEMS, STATUSES, THROW_RANGE, weaponRange } from '../../content';
import type { Pos } from '../../core';
import type {
  AbilityView,
  ActionRequest,
  ActorView,
  EntityId,
  FloorId,
  ItemView,
  PartyMemberView,
  Snapshot,
} from '../../sim';

export type TargetingSource =
  | { kind: 'cast'; abilityId: string; slot?: number }
  // `order` (ETH-246): the pick is a throw order for this non-possessed adventurer, not a possessed throw.
  | { kind: 'throw'; packIndex: number; itemDef: string; itemName: string; order?: { who: string } }
  | { kind: 'shoot'; weaponDef: string; weaponName: string };

export function isThrowOrder(
  source: TargetingSource,
): source is Extract<TargetingSource, { kind: 'throw' }> & { order: { who: string } } {
  return source.kind === 'throw' && source.order !== undefined;
}

export type TargetMode = 'enemy' | 'ally' | 'fallenAlly' | 'tile' | 'areaSelf';

export interface TargetingState {
  actor: EntityId;
  floor: FloorId;
  source: TargetingSource;
  mode: TargetMode;
  range: number;
  radius: number;
  cursor: Pos;
  /** Hotkey that opened this targeting state; pressing it again confirms. */
  hotkey?: { code: string; shift?: boolean };
}

export type PaletteState =
  | null
  | { kind: 'abilities'; actor: EntityId; selectedIndex: number }
  | { kind: 'throw'; actor: EntityId; selectedIndex: number }
  | { kind: 'interact'; actor: EntityId; selectedIndex: number };

export type ShootInfo =
  | { ok: true; weaponDef: string; weaponName: string; range: number }
  | { ok: false; reason: string; packRangedName?: string };

export interface ThrowableEntry {
  index: number;
  item: ItemView;
}

export type AreaTone = 'helpful' | 'harmful' | 'mixed';

export interface CursorEvaluation {
  valid: boolean;
  reason?: string;
  targetActor?: ActorView;
  /** The fallen party member a `fallenAlly` cursor is on (a body is not an actor on the floor view). */
  targetBody?: PartyMemberView;
  affected: ActorView[];
  warnings: string[];
  areaTiles: Pos[];
  areaTone: AreaTone;
  request?: ActionRequest;
}

/** Active (non-triggered) abilities in card order. */
export function activeAbilities(member: PartyMemberView): AbilityView[] {
  return member.abilities.filter((a) => !a.triggered);
}

/** Name of the silencing status on `actorId`, or `null` if not silenced. */
export function silencingStatusOn(snap: Snapshot, actorId: EntityId): string | null {
  const statuses = snap.domains.stats.members[actorId]?.statuses ?? [];
  for (const s of statuses) {
    if (STATUSES.has(s.status) && STATUSES.get(s.status).disables === 'abilities') {
      return STATUSES.get(s.status).name;
    }
  }
  return null;
}

/**
 * Plain-English reason `view` cannot be cast right now, or `null` when it can. It is the sim's own
 * `castBlocker`, computed into the snapshot, so a new rule there (a reagent, say) shows here at once.
 */
export function abilityBlocker(view: AbilityView): string | null {
  return view.blocker ?? null;
}

/** Whether `member` has a ranged weapon wielded to shoot, plus its effective range. */
export function shootInfo(snap: Snapshot, member: PartyMemberView): ShootInfo {
  const pack = snap.domains.items.members[member.id];
  const main = pack?.equipped.find((w) => w.slot === 'mainHand');
  if (main !== undefined && ITEMS.has(main.def) && weaponRange(ITEMS.get(main.def)) !== undefined) {
    const base = weaponRange(ITEMS.get(main.def)) ?? 0;
    const bonus = snap.domains.stats.members[member.id]?.stats.range?.value ?? 0;
    return { ok: true, weaponDef: main.def, weaponName: main.name, range: base + bonus };
  }
  const carried = pack?.items.find((item) => ITEMS.has(item.def) && weaponRange(ITEMS.get(item.def)) !== undefined);
  return {
    ok: false,
    reason:
      carried === undefined
        ? 'No ranged weapon in hand'
        : `No ranged weapon in hand (${carried.name} is in the pack — equip it first)`,
    ...(carried === undefined ? {} : { packRangedName: carried.name }),
  };
}

/** Carried flasks that can be thrown (`throw` action). */
export function throwableEntries(snap: Snapshot, memberId: EntityId): ThrowableEntry[] {
  const items = snap.domains.items.members[memberId]?.items ?? [];
  const out: ThrowableEntry[] = [];
  items.forEach((item, index) => {
    if (item.throwable === true || (ITEMS.has(item.def) && isThrown(ITEMS.get(item.def)))) {
      out.push({ index, item });
    }
  });
  return out;
}

/** Label of the action currently being targeted. */
export function targetingLabel(source: TargetingSource): string {
  switch (source.kind) {
    case 'cast':
      return ABILITIES.has(source.abilityId) ? ABILITIES.get(source.abilityId).name : source.abilityId;
    case 'throw':
      return isThrowOrder(source) ? `Ordering ${source.order.who}: throw ${source.itemName}` : `Throw ${source.itemName}`;
    case 'shoot':
      return `Shoot (${source.weaponName})`;
  }
}

export { THROW_RANGE };
