/**
 * Depth-ramped template probability and out-of-depth (OOD) Danger elevation (ETH-134).
 *
 * Pure helpers driven by `DungeonDef.encounters`: `templateRamp` keeps templates at 0% on
 * Danger 1–2 and ramps smoothly from Danger 3+, while `ood` grants a small chance (~5% from
 * Danger 3+) to elevate an encounter's Danger by `+2` when eligible deeper monsters exist.
 */
import type { Rng } from '../../core';
import { ecologyTagsOf, MONSTERS } from '../../content';
import type { DungeonDef, DungeonEcology, MonsterDef } from '../../content';
import type { FloorRisk } from '../gen/types';
import { defineChronicleKind } from '../run/chronicle';

/** Highlight and chronicle kind id when an out-of-depth monster is spotted. */
export const HIGHLIGHT_OOD_ID = 'oodSighted';

/** Run chronicle moment kind for spotting an out-of-depth monster (priority 35). */
export const CHRONICLE_OOD_SIGHTED = defineChronicleKind({ id: HIGHLIGHT_OOD_ID, priority: 35 });

function matchesEcology(def: MonsterDef, ecology?: DungeonEcology): boolean {
  if (ecology === undefined) return true;
  if (ecology.allowTags !== undefined && !ecology.allowTags.some((t) => ecologyTagsOf(def).includes(t))) return false;
  if (ecology.denyTags !== undefined && ecology.denyTags.some((t) => ecologyTagsOf(def).includes(t))) return false;
  return true;
}

/**
 * Resolves template spawn probability from `dungeon.encounters.templateRamp` at `danger`, or
 * returns `fallback` (clamped to `[0, 1]`, default `0`) when no ramp is configured.
 */
export function computeTemplateChance(dungeon: DungeonDef | undefined, danger: number, fallback = 0, risk?: FloorRisk): number {
  const ramp = dungeon?.encounters?.templateRamp;
  const bonus = risk?.eliteBonus ?? 0;
  if (ramp === undefined) {
    const base = Math.max(0, Math.min(1, fallback));
    return base > 0 && bonus > 0 ? Math.min(1, base + bonus) : base;
  }
  // Stalker's Ledger (ETH-186) reads the ramp as if the floor were deeper.
  const shifted = danger + (risk?.templateShift ?? 0);
  if (shifted < ramp.minDanger) return 0;
  const raw = ramp.base + (shifted - ramp.minDanger) * ramp.perDanger;
  const chance = Math.max(0, Math.min(1, Math.min(ramp.max, raw)));
  // The elite bonus (ETH-052) rides on a ramp that is already open, never opening one.
  return chance > 0 && bonus > 0 ? Math.min(1, chance + bonus) : chance;
}

/** What an out-of-depth roll settled. `ecology` is set only when the monster comes from somewhere else than the floor's own. */
export interface OodRoll {
  danger: number;
  ood: boolean;
  ecology?: DungeonEcology;
}

/**
 * Rolls out-of-depth Danger elevation from `dungeon.encounters.ood` using `rng`.
 *
 * Returns `{ danger, ood: false }` without drawing from `rng` when no OOD curve is set, `danger`
 * is below `ood.minDanger`, or `chance`/`boost` are non-positive. Only marks `ood: true` when
 * Danger actually shifts upward and at least one monster matching `dungeon.ecology` exists at that
 * elevated Danger. `deeperAt`, when given, answers that last question instead, and may name another
 * ecology to draw the monster from (ETH-413).
 */
export function computeOodDanger(
  dungeon: DungeonDef | undefined,
  danger: number,
  rng: Rng,
  risk?: FloorRisk,
  deeperAt?: (elevated: number) => { ecology?: DungeonEcology } | null,
): OodRoll {
  const ood = dungeon?.encounters?.ood;
  if (ood === undefined || danger + (risk?.templateShift ?? 0) < ood.minDanger || ood.chance <= 0 || ood.boost <= 0) {
    return { danger, ood: false };
  }
  if (!rng.chance(ood.chance * (risk?.oodMul ?? 1) + (risk?.oodBonus ?? 0))) return { danger, ood: false };
  const elevated = danger + ood.boost;
  if (elevated <= danger) return { danger, ood: false };
  if (deeperAt !== undefined) {
    const found = deeperAt(elevated);
    return found === null ? { danger, ood: false } : { danger: elevated, ood: true, ...found };
  }
  const hasMonster = MONSTERS.all().some(
    (def) =>
      def.handPlaced !== true &&
      elevated >= def.danger.min &&
      elevated <= def.danger.max &&
      def.danger.min > danger &&
      matchesEcology(def, dungeon?.ecology),
  );
  return hasMonster ? { danger: elevated, ood: true } : { danger, ood: false };
}
