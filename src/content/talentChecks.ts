/**
 * Cross-node validation for talent trees, nodes, and default build sequences (ETH-088).
 */
import { ABILITIES } from './abilities';
import { CLASSES } from './classes';
import {
  MASTERY_TALENT_CAP,
  MAX_TALENT_ROWS,
  TALENT_TREES,
  talentMaxRank,
  talentRowGate,
} from './talents';
import type { TalentDef, TalentTreeDef } from './talents';

/** Counts points spent in `build` strictly in rows `< row` of `treeId`. */
export function pointsBelowRowWith(
  build: Readonly<Record<string, number>>,
  treeId: string,
  row: number,
  byId: ReadonlyMap<string, TalentDef>,
): number {
  let total = 0;
  for (const [id, rank] of Object.entries(build)) {
    if (rank <= 0) continue;
    const def = byId.get(id);
    if (def !== undefined && def.tree === treeId && def.row < row) total += rank;
  }
  return total;
}

/** Blocking reason if spending 1 point in `def` on top of `build` breaks a rule, or `null`. */
export function spendStepProblem(
  build: Readonly<Record<string, number>>,
  def: TalentDef,
  byId: ReadonlyMap<string, TalentDef>,
): string | null {
  const rank = build[def.id] ?? 0;
  const max = talentMaxRank(def);
  if (rank >= max) return `${def.name} is already at max rank (${max}).`;
  const earlier = pointsBelowRowWith(build, def.tree, def.row, byId);
  const gate = talentRowGate(def.row);
  if (earlier < gate) {
    const treeName = TALENT_TREES.has(def.tree) ? TALENT_TREES.get(def.tree).name : def.tree;
    return `Spend ${gate - earlier} more point${gate - earlier === 1 ? '' : 's'} in ${treeName} above row ${def.row} (needs ${gate}).`;
  }
  for (const reqId of def.requires ?? []) {
    if ((build[reqId] ?? 0) < 1) {
      const reqName = byId.get(reqId)?.name ?? reqId;
      return `Requires ${reqName}.`;
    }
  }
  if (def.exclusiveGroup !== undefined) {
    for (const other of byId.values()) {
      if (other.id !== def.id && other.exclusiveGroup === def.exclusiveGroup && (build[other.id] ?? 0) > 0) {
        return `Excluded by ${other.name} (pick one).`;
      }
    }
  }
  return null;
}

/** Structural validation across registered talent trees (at most 3 per class, unique `order` 0..2). */
export function checkTalentTrees(defs: readonly TalentTreeDef[]): string[] {
  const problems: string[] = [];
  const ordersByClass = new Map<string, Set<number>>();
  const countByClass = new Map<string, number>();
  for (const def of defs) {
    const count = (countByClass.get(def.classId) ?? 0) + 1;
    countByClass.set(def.classId, count);
    if (count > 3) problems.push(`talent tree "${def.id}": class "${def.classId}" already has 3 trees`);
    const seen = ordersByClass.get(def.classId) ?? new Set<number>();
    if (seen.has(def.order)) {
      problems.push(`talent tree "${def.id}": class "${def.classId}" already has a tree with order ${def.order}`);
    }
    seen.add(def.order);
    ordersByClass.set(def.classId, seen);
  }
  return problems;
}

/** Validates default spend sequences against `byId` talent definitions. */
export function checkTalentDefaultOrder(classId: string, order: readonly string[], byId: ReadonlyMap<string, TalentDef>): string[] {
  const problems: string[] = [];
  if (!CLASSES.has(classId)) {
    problems.push(`talentDefault "${classId}": unknown class "${classId}"`);
    return problems;
  }
  if (order.length > MASTERY_TALENT_CAP) {
    problems.push(`talentDefault "${classId}": has ${order.length} points (max ${MASTERY_TALENT_CAP})`);
  }
  const counts: Record<string, number> = {};
  const classTrees = new Set(TALENT_TREES.all().filter((t) => t.classId === classId).map((t) => t.id));
  order.forEach((id, index) => {
    const def = byId.get(id);
    if (def === undefined) {
      problems.push(`talentDefault "${classId}"[${index}]: unknown talent "${id}"`);
      return;
    }
    if (classTrees.size > 0 && !classTrees.has(def.tree)) {
      problems.push(`talentDefault "${classId}"[${index}]: talent "${id}" is in tree "${def.tree}", not one of "${classId}"'s trees`);
    }
    const problem = spendStepProblem(counts, def, byId);
    if (problem !== null) problems.push(`talentDefault "${classId}"[${index}]: "${id}": ${problem}`);
    counts[id] = (counts[id] ?? 0) + 1;
  });
  return problems;
}

function hasRequirementCycle(def: TalentDef, byId: ReadonlyMap<string, TalentDef>): boolean {
  const visited = new Set<string>();
  const stack = [...(def.requires ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    if (cur === def.id) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const node = byId.get(cur);
    if (node !== undefined) stack.push(...(node.requires ?? []));
  }
  return false;
}

/** Tree-wide structural checks across all `TalentDef` definitions (with optional default sequences). */
export function checkTalentsWithDefaults(defs: readonly TalentDef[], defaults: ReadonlyMap<string, readonly string[]>): string[] {
  const problems: string[] = [];
  const byId = new Map(defs.map((d) => [d.id, d]));
  const label = (d: TalentDef) => `talent "${d.id}"`;

  const cells = new Map<string, TalentDef>();
  for (const def of defs) {
    const cell = `${def.tree}/${def.row}/${def.column}`;
    const other = cells.get(cell);
    if (other !== undefined) {
      problems.push(`${label(def)}: row ${def.row} column ${def.column} in "${def.tree}" is already taken by "${other.id}"`);
    } else {
      cells.set(cell, def);
    }

    const max = talentMaxRank(def);
    if ((def.kind === 'ability' || def.kind === 'capstone') && max !== 1) {
      problems.push(`${label(def)}: kind "${def.kind}" must have maxRank 1 (has ${max})`);
    }
    if (def.row === MAX_TALENT_ROWS && def.kind !== 'capstone') {
      problems.push(`${label(def)}: row ${MAX_TALENT_ROWS} talents must have kind "capstone"`);
    }

    const seen = new Set<string>();
    (def.requires ?? []).forEach((id, i) => {
      if (seen.has(id)) problems.push(`${label(def)}: requires[${i}] lists "${id}" twice`);
      seen.add(id);
      const req = byId.get(id);
      if (req === undefined) return;
      if (req.tree !== def.tree) {
        problems.push(`${label(def)}: requires[${i}] "${id}" is in another tree ("${req.tree}")`);
      } else if (req.row > def.row) {
        problems.push(`${label(def)}: requires[${i}] "${id}" cannot be in a deeper row (it is row ${req.row}, this node is row ${def.row})`);
      }
    });
    if (hasRequirementCycle(def, byId)) problems.push(`${label(def)}: requires forms a cycle`);

    for (const [i, grant] of def.grants.entries()) {
      if (grant.kind === 'ability' && max !== 1) problems.push(`${label(def)}: grants[${i}] ability grant requires maxRank 1`);
      if (grant.kind !== 'abilityMod') continue;
      if (def.kind !== 'upgrade' && def.kind !== 'passive') {
        problems.push(`${label(def)}: grants[${i}] abilityMod is only allowed on upgrade or passive nodes`);
      }
      if (grant.radiusByRank !== undefined && grant.radiusByRank.length !== max) {
        problems.push(`${label(def)}: grants[${i}].radiusByRank length ${grant.radiusByRank.length} must match maxRank ${max}`);
      }
      if (grant.effectTurnsByRank !== undefined && grant.effectTurnsByRank.length !== max) {
        problems.push(`${label(def)}: grants[${i}].effectTurnsByRank length ${grant.effectTurnsByRank.length} must match maxRank ${max}`);
      }
      for (const abId of grant.abilities) {
        if (!ABILITIES.has(abId)) continue;
        const ab = ABILITIES.get(abId);
        if ((grant.strikeDamageAdd !== undefined || grant.strikeDamagePct !== undefined || grant.strikeAccuracyAdd !== undefined || grant.strikeAccuracyPct !== undefined) && ab.strike === undefined) {
          problems.push(`${label(def)}: grants[${i}] strike modifier targets "${abId}", which has no strike`);
        }
        if (
          (grant.effectTurnsAdd !== undefined || grant.effectTurnsByRank !== undefined) &&
          !ab.effects.some((e) => e.effect.kind === 'applyStatus' || e.effect.kind === 'ward' || e.effect.kind === 'createZone')
        ) {
          problems.push(`${label(def)}: grants[${i}] effectTurns modifier targets "${abId}", which has no duration effect`);
        }
        if (
          grant.statusPotencyAdd !== undefined &&
          !ab.effects.some(
            (e) =>
              e.effect.kind === 'applyStatus' ||
              (e.effect.kind === 'createZone' && e.effect.effects.some((z) => z.kind === 'applyStatus')),
          )
        ) {
          problems.push(`${label(def)}: grants[${i}].statusPotencyAdd targets "${abId}", which applies no status`);
        }
      }
    }
  }

  const groups = new Map<string, TalentDef[]>();
  for (const def of defs) {
    if (def.exclusiveGroup === undefined) continue;
    groups.set(def.exclusiveGroup, [...(groups.get(def.exclusiveGroup) ?? []), def]);
  }
  for (const [group, members] of groups) {
    const [first] = members;
    if (first === undefined) continue;
    if (members.length < 2) problems.push(`${label(first)}: pick-one group "${group}" needs at least 2 talents to choose between`);
    for (const m of members) {
      if (m.tree !== first.tree || m.row !== first.row) {
        problems.push(`${label(m)}: pick-one group "${group}" must share tree and row with "${first.id}"`);
      }
      if (m.row !== 3) problems.push(`${label(m)}: pick-one group "${group}" belongs in row 3 (is row ${m.row})`);
      if (talentMaxRank(m) !== 1) problems.push(`${label(m)}: pick-one node in "${group}" must have maxRank 1`);
    }
  }

  for (const [classId, order] of defaults) {
    if (order.some((id) => byId.has(id))) {
      problems.push(...checkTalentDefaultOrder(classId, order, byId));
    }
  }
  return problems;
}
