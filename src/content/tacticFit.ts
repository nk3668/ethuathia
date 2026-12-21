/**
 * Class fit for tactics (ETH-038, CLAUDE.md §5.2). Two kinds of fit, both read off the option:
 *
 * - **Class-only** (`requires.classes`): only an adventurer of a listed class may take it.
 * - **Talent-gated**: some talent grants the option (`{ kind: 'tactic', tactic }`, `talents.ts`), so
 *   only an adventurer who holds a rank in one of those talents may take it. A talent's tree
 *   belongs to one class, so this is class-only too, and a rebuild that drops the node drops the
 *   option. There is no second field on the option: the grant is the one source of truth, the
 *   way the Library's `unlock` grants are for locked options.
 * - **Good fit** (`favors`): anyone may take it; an adventurer of a listed class who has it
 *   picked gets its small `bonus` (a stat modifier named "Good fit: <option>").
 *
 * Every place that accepts picks asks `tacticFitProblem`, so the rules are the same in the
 * pickers, `setTactics`, `createRun`, loadouts and saved builds.
 */
import { CLASSES } from './classes';
import type { Modifier } from './bundles';
import type { TacticDef } from './tactics';
import { TACTICS } from './tactics';
import { TALENTS } from './talents';
import type { TalentDef } from './talents';

/** Who is picking: their class and the talent ranks they hold (none, for a default build). */
export interface TacticWielder {
  readonly classId: string;
  readonly talents?: Readonly<Record<string, number>>;
}

export interface FitProblem {
  readonly reason: 'wrongClass' | 'needsTalent';
  /** Plain words for a tooltip or a skip note: "Berserker is for the Reaver only." */
  readonly text: string;
  /** Short form for a picker label: "Reaver only" or "needs the Bulwark talent". */
  readonly label: string;
  /** For `needsTalent`: the talents that grant the option. */
  readonly talents?: readonly TalentDef[];
}

function className(id: string): string {
  return CLASSES.has(id) ? CLASSES.get(id).name : id;
}

/** The talents that grant option `id`. */
export function talentsGranting(id: string): TalentDef[] {
  return TALENTS.all().filter((t) => t.grants.some((g) => g.kind === 'tactic' && g.tactic === id));
}

/** The class names an option is limited to, or `[]` when any class may take it. */
export function classOnlyNames(def: TacticDef): string[] {
  return (def.requires?.classes ?? []).map(className);
}

/**
 * Why `who` can't take `def`, or `null` if they can. Class first, then the talent. Never throws.
 * `who.talents` left out counts as no talents.
 */
export function tacticFitProblem(def: TacticDef, who: TacticWielder): FitProblem | null {
  const classes = def.requires?.classes;
  if (classes !== undefined && !classes.includes(who.classId)) {
    const names = classes.map(className).join(' or ');
    return { reason: 'wrongClass', text: `${def.name} is for the ${names} only.`, label: `${names} only` };
  }
  const granting = talentsGranting(def.id);
  if (granting.length > 0 && !granting.some((t) => (who.talents?.[t.id] ?? 0) > 0)) {
    const names = granting.map((t) => t.name).join(' or ');
    return { reason: 'needsTalent', text: `${def.name} needs the ${names} talent.`, label: `needs the ${names} talent`, talents: granting };
  }
  return null;
}

/** A `picksProblems` check for `who`: the fit problem text of an option, or `null`. */
export function fitChecker(who: TacticWielder): (def: TacticDef) => string | null {
  return (def) => tacticFitProblem(def, who)?.text ?? null;
}

/** The good-fit bonus `def` gives `classId`, or `[]` when it isn't a good fit for them. */
export function fitBonus(def: TacticDef, classId: string): readonly Modifier[] {
  return (def.favors ?? []).filter((f) => f.classes.includes(classId)).flatMap((f) => f.bonus);
}

/** True if `def` is a good fit for `classId`. */
export function isFavored(def: TacticDef, classId: string): boolean {
  return fitBonus(def, classId).length > 0;
}

const FIT_STAT_LABELS: Readonly<Record<string, string>> = {
  hp: 'max HP',
  mp: 'MP',
  mpRecovery: 'MP recovery',
  statusResist: 'status resistance',
  trapSpot: 'trap spotting',
  forceDoor: 'force doors',
};

/** "+1 accuracy, +1 evasion": the bonus `def` gives `classId`, in words, for tooltips and the log. */
export function bonusText(def: TacticDef, classId: string): string {
  return fitBonus(def, classId)
    .map((m) => `${m.value >= 0 ? '+' : ''}${m.value} ${FIT_STAT_LABELS[m.stat] ?? m.stat}`)
    .join(', ');
}

/** The class names `def` is a good fit for (any bonus entry), in order, without repeats. */
export function favoredNames(def: TacticDef): string[] {
  return [...new Set((def.favors ?? []).flatMap((f) => f.classes))].map(className);
}

/** Every good-fit option on `picks` for `classId`, in axis order (role, range, focus, then the first favored habit): one per axis. */
export function favoredPicks(picks: { role: string; range: string; focus: string; habits: readonly string[] }, classId: string): TacticDef[] {
  const out: TacticDef[] = [];
  for (const id of [picks.role, picks.range, picks.focus]) {
    if (TACTICS.has(id) && isFavored(TACTICS.get(id), classId)) out.push(TACTICS.get(id));
  }
  const habit = picks.habits.find((id) => TACTICS.has(id) && isFavored(TACTICS.get(id), classId));
  if (habit !== undefined) out.push(TACTICS.get(habit));
  return out;
}

/**
 * Content-wide fit problems, as problem lines: every class has at least one class-only option
 * (its own way to play). Spans classes and options, so `checkContent` runs it (like
 * `untrainedLootProblems`). A class's default build is checked in `CLASS_KIND` through `fitChecker`.
 */
export function tacticFitContentProblems(classes: readonly { id: string }[]): string[] {
  const problems: string[] = [];
  for (const c of classes) {
    if (!TACTICS.all().some((t) => t.requires?.classes?.includes(c.id))) problems.push(`class "${c.id}": has no class-only tactic option`);
  }
  return problems;
}
