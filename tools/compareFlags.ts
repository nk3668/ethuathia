/**
 * The tactics flags in `--compare` (ETH-165): which of them a run asked for, how they go into a
 * report's arguments and the base ref's command line, and whether the base ref's harness knows
 * them. A flag the base ref doesn't know stops the comparison with an error: dropping it silently
 * would compare two different setups.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReportArgs } from './compare';
import { forksText } from './headless/forks';

/** `[flag, value]` for each route fork flag `args` sets (ETH-297). */
export function forkFlags(args: ReportArgs): [string, string][] {
  const out: [string, string][] = [];
  if (args.forks != null) out.push(['--forks', forksText(args.forks)]);
  if (args.routePreference != null) out.push(['--route-preference', args.routePreference]);
  if (args.forkRouteTypes != null) out.push(['--route-types', args.forkRouteTypes.join(',')]);
  return out;
}

/** `[flag, value]` for each tactics-related flag `args` sets, in command-line order. */
export function tacticsFlags(args: ReportArgs): [string, string][] {
  const out: [string, string][] = [];
  if (args.classes != null) out.push(['--classes', args.classes.join(',')]);
  if (args.contract != null) out.push(['--contract', args.contract]);
  if (args.tactics === 'none') out.push(['--tactics', 'none']);
  if (args.loadout != null) out.push(['--loadout', args.loadout]);
  if (args.stance != null) out.push(['--stance', args.stance]);
  if (args.formation != null) out.push(['--formation', args.formation]);
  if (args.role != null) out.push(['--role', args.role]);
  if (args.range != null) out.push(['--range', args.range]);
  if (args.focus != null) out.push(['--focus', args.focus]);
  if (args.habits !== undefined && args.habits.length > 0) out.push(['--habit', args.habits.join(',')]);
  if (args.habitSlots != null) out.push(['--habit-slots', String(args.habitSlots)]);
  if (args.talents != null) out.push(['--talents', args.talents]);
  return out;
}

/** The report-argument form of `tacticsFlags`: only what was set, so a plain run's report is unchanged. */
export function tacticsReportArgs(args: ReportArgs): Partial<ReportArgs> {
  return {
    ...(args.classes != null ? { classes: [...args.classes] } : {}),
    ...(args.contract != null ? { contract: args.contract } : {}),
    ...(args.tactics === 'none' ? { tactics: 'none' as const } : {}),
    ...(args.loadout != null ? { loadout: args.loadout } : {}),
    ...(args.stance != null ? { stance: args.stance } : {}),
    ...(args.formation != null ? { formation: args.formation } : {}),
    ...(args.role != null ? { role: args.role } : {}),
    ...(args.range != null ? { range: args.range } : {}),
    ...(args.focus != null ? { focus: args.focus } : {}),
    ...(args.habits !== undefined && args.habits.length > 0 ? { habits: [...args.habits] } : {}),
    ...(args.habitSlots != null ? { habitSlots: args.habitSlots } : {}),
    ...(args.talents != null ? { talents: args.talents } : {}),
  };
}

function fileText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

/** Whether the harness checked out at `dir` lists `flag` (as a whole flag, so `--tactics` is not `--tactics-sweep`) in its usage text. */
export function flagSupported(dir: string, flag: string): boolean {
  const escaped = flag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`${escaped}(?![\\w-])`);
  return [join(dir, 'tools', 'headless', 'args.ts'), join(dir, 'tools', 'headless.ts')].some((file) => pattern.test(fileText(file)));
}

/**
 * The flags `args` uses that the harness at `dir` doesn't know. A habit list of two or more also
 * needs the list form (`--habit ID,ID`), which older harnesses, taking one habit, don't have, and
 * `--forks none` (ETH-298) is a value an older `--forks` refuses.
 */
export function unsupportedFlags(dir: string, args: ReportArgs): string[] {
  const missing = [...forkFlags(args), ...tacticsFlags(args)]
    .map(([flag]) => flag)
    .filter((flag) => !flagSupported(dir, flag));
  const listNeeded = (args.habits?.length ?? 0) > 1 && !missing.includes('--habit') && !fileText(join(dir, 'tools', 'headless', 'args.ts')).includes('--habit ID,ID');
  const noneNeeded =
    args.forks != null && forksText(args.forks) === 'none' && !missing.includes('--forks') && !fileText(join(dir, 'tools', 'headless', 'args.ts')).includes('none turns a dungeon');
  return [...missing, ...(listNeeded ? ['--habit with a list'] : []), ...(noneNeeded ? ['--forks none'] : [])];
}

/** The error `--compare` stops with when the base ref's harness doesn't know flags this run uses. */
export function unsupportedMessage(label: string, missing: readonly string[]): string {
  return (
    `${label}'s harness doesn't know ${missing.join(', ')}, so --compare can't run the same setup on it. ` +
    `Compare against a newer ref, or drop ${missing.length === 1 ? 'that flag' : 'those flags'}.`
  );
}
