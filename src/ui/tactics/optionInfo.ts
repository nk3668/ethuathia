/**
 * What the tactics pickers say about an option (ETH-196, CLAUDE.md §5.2): the ability tags it
 * uses, its fallback, why it is locked or blocked, and its axis labels. Pure, so the in-run panel
 * and the Prepare screen read the same text.
 *
 * An option names ability tags in its rows (`act.use_ability { tag: 'heal' }`), never a class, a
 * spell or an item, so the tags are read off the rows rather than stored a second time.
 */
import { ABILITY_TAG_INFO, bonusText, BUILDINGS, favoredNames, fitBonus, isAbilityTag, TACTICS, tacticFitProblem, UPGRADES } from '../../content';
import type { AbilityTag, TacticAxis, TacticDef, TacticWielder } from '../../content';

/** The axis names the pickers show. */
export const AXIS_LABEL: Readonly<Record<TacticAxis, string>> = {
  stance: 'Stance',
  formation: 'Formation',
  role: 'Role',
  range: 'Range',
  focus: 'Focus',
  habit: 'Habit',
};

/** The ability tags an option's rows ask for, in row order, without repeats. */
export function optionTags(def: TacticDef): AbilityTag[] {
  const tags: AbilityTag[] = [];
  for (const row of def.rows ?? []) {
    const tag = (row.action.params as { tag?: unknown } | undefined)?.tag;
    if (isAbilityTag(tag) && !tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

/** What an option does when the adventurer has nothing of its tags, or `null` if it uses none. */
export function fallbackText(def: TacticDef): string | null {
  const tags = optionTags(def);
  if (tags.length === 0) return null;
  const names = tags.map((t) => ABILITY_TAG_INFO[t].label.toLowerCase()).join(' or ');
  return `With no ${names} ability or item it says so in the AI trace and plays as normal.`;
}

/** True if the option has rule rows, so it fires as a decision and has a hit count. */
export function firesRows(def: TacticDef): boolean {
  return (def.rows ?? []).length > 0;
}

/** The upgrade node that unlocks option `id` and the building it sits in, or `undefined` if none does. */
export function unlockSource(id: string): { node: string; building: string } | undefined {
  const node = UPGRADES.all().find((n) => n.grants.some((g) => g.kind === 'unlock' && g.id === id));
  if (node === undefined) return undefined;
  return { node: node.name, building: BUILDINGS.has(node.building) ? BUILDINGS.get(node.building).name : node.building };
}

/** "Locked: unlocked by Library, Warding Lore I." */
export function lockText(id: string): string {
  const source = unlockSource(id);
  return source === undefined ? 'Locked.' : `Locked: bought as ${source.node} in the ${source.building}.`;
}

/** Why a habit can't join `chosen` (an exclusive pair), or `null` if it can. */
export function exclusiveReason(def: TacticDef, chosen: readonly string[]): string | null {
  const clash = (def.exclusiveWith ?? []).filter((id) => chosen.includes(id));
  if (clash.length === 0) return null;
  const names = clash.map((id) => (TACTICS.has(id) ? TACTICS.get(id).name : id)).join(', ');
  return `Can't be taken with ${names}.`;
}

/** The short reason `who` can't take `def` ("Reaver only", "needs the Bulwark talent"), or `null` if they can or it isn't known who. */
export function unfitLabel(def: TacticDef, who: TacticWielder | undefined): string | null {
  return who === undefined ? null : (tacticFitProblem(def, who)?.label ?? null);
}

/** The class line of an option's tooltip (ETH-038): who may take it, and who it is a good fit for with its bonus; `null` for an option for everyone with no bonus. */
export function fitLine(def: TacticDef, who?: TacticWielder): string | null {
  const parts: string[] = [];
  const unfit = who === undefined ? null : tacticFitProblem(def, who);
  if (unfit !== null) parts.push(unfit.text);
  else if (def.requires?.classes !== undefined) parts.push('Class-only: you can take it.');
  const favored = favoredNames(def);
  if (favored.length > 0) {
    const mine = who === undefined ? '' : bonusText(def, who.classId);
    parts.push(mine === '' ? `Good fit for the ${favored.join(' and ')}: a small bonus while it is picked.` : `Good fit for this class: ${mine} while it is picked.`);
  }
  return parts.length === 0 ? null : parts.join(' ');
}

/**
 * The text of an option as one `<option>`'s label: its name, and a locked marker with the reason; a class-only or
 * talent-gated option the adventurer can't take says why ("Reaver only") and a good fit says so with its bonus.
 */
export function optionLabel(def: TacticDef, locked: boolean, blocked: string | null, who?: TacticWielder): string {
  if (locked) {
    const source = unlockSource(def.id);
    return `🔒 ${def.name} (locked${source === undefined ? '' : `: ${source.node}`})`;
  }
  const unfit = unfitLabel(def, who);
  if (unfit !== null) return `${def.name} (${unfit})`;
  if (blocked === null && who !== undefined && fitBonus(def, who.classId).length > 0) return `${def.name} (good fit: ${bonusText(def, who.classId)})`;
  if (blocked === null) return def.name;
  const reason = blocked.replace(/\.$/, '');
  return `${def.name} (${reason.charAt(0).toLowerCase()}${reason.slice(1)})`;
}

/**
 * Stably sorts tactic dropdown options so available options always appear before locked or
 * otherwise unavailable ones (ETH-384).
 */
export function sortTacticOptions<T extends TacticDef>(
  options: readonly T[],
  isUnavailable: (def: T) => boolean,
): T[] {
  const open: T[] = [];
  const unavailable: T[] = [];
  for (const def of options) {
    if (isUnavailable(def)) unavailable.push(def);
    else open.push(def);
  }
  return [...open, ...unavailable];
}
