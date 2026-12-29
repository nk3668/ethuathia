/**
 * `npm run sim -- --seeds N`: runs N seeded dungeons headlessly and prints the report from
 * `tools/headless.ts`. `--json FILE` also saves the report; `--compare REF` and `--baseline FILE`
 * print a before/after table (`tools/compare.ts`). Run with `tsx`, which loads the TypeScript
 * sources directly. Everything happens on this machine; nothing is fetched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { formatComparison, makeReport, parseReport, resolveCompareRef, runRef } from './compare';
import type { SimReport } from './compare';
import {
  bankedFragments,
  buildHeadlessProfile,
  CAP_CEILING_FACTOR,
  formatPacing,
  formatReport,
  formatSpawns,
  formatStuckComparison,
  formatStuckReport,
  stuckSweepConflict,
  loadoutNote,
  headlessParty,
  parseSimArgs,
  runOptionsOf,
  sectionPlacementText,
  summarizeReport,
  sweepConflicts,
  tacticsOptionsOf,
  USAGE,
} from './headless';
import type { SimArgs } from './headless';
import { runPartySweep, runSeedsParallel, runTacticsSweep, sweepSizes } from './parallel';
import { forksText } from './headless/forks';

/** The party and setup flags that shape every line of a run or sweep, for its header. */
function setupDetails(args: SimArgs): string[] {
  return [
    ...(args.recruits ? ['random recruits'] : []),
    ...(args.forks === null ? [] : [`forks ${forksText(args.forks)}`]),
    ...(args.routePreference === null ? [] : [`route preference ${args.routePreference}`]),
    ...(args.forkRouteTypes === null ? [] : [`route types ${args.forkRouteTypes.join(',')}`]),
    ...(args.classes === null ? [] : [`classes ${args.classes.join(',')}`]),
    ...(args.classId === null ? [] : [`class ${args.classId}`]),
    ...(args.raceId === null ? [] : [`race ${args.raceId}`]),
    ...(args.contract === null ? [] : [`contract ${args.contract}`]),
    ...(args.dungeon === null ? [] : [`dungeon ${args.dungeon}`]),
    ...(args.floorType === null ? [] : [`floor type ${args.floorType}`]),
    ...(args.omens.length === 0 ? [] : [`omens ${args.omens.map((o) => `${o.id}:${o.rank}`).join(',')}`]),
    ...(args.eliteBonus > 0 ? [`elite bonus ${args.eliteBonus}`] : []),
    ...(args.lootMagic > 0 ? [`loot magic rank ${args.lootMagic}`] : []),
    ...(args.forkScouting > 0 ? [`fork scouting ${args.forkScouting}`] : []),
    ...(args.upgrades.length === 0 ? [] : [`upgrades ${args.upgrades.join(',')}`]),
    ...(args.optIns ? [] : ['opt-ins off']),
    ...(args.habitSlots === null ? [] : [`habit slots ${args.habitSlots}`]),
    ...(args.talents === null ? [] : [`talents ${args.talents}`]),
    `bonus sections ${sectionPlacementText(args)}`,
  ];
}

async function main(rawArgv: readonly string[]): Promise<number> {
  // --legacy-casters (ETH-042) is read here, not by the argument parser: it only sets an environment switch
  // that the run and its worker threads read (tools/legacyCasters.ts), so it never enters a report's arguments.
  const argv = rawArgv.filter((a) => a !== '--legacy-casters');
  if (argv.length !== rawArgv.length) process.env.ETH_LEGACY_CASTERS = '1';
  let args: SimArgs;
  try {
    args = parseSimArgs(argv);
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
    return 2;
  }
  if (args.help) {
    console.log(USAGE);
    return 0;
  }

  const sweeping = args.partySweep || args.tacticsSweep;
  const stuckConflict = stuckSweepConflict(args);
  if (stuckConflict !== null) {
    console.error(`${stuckConflict}\n\n${USAGE}`);
    return 2;
  }
  if (sweeping && (args.compare !== null || args.baseline !== null || args.json !== null)) {
    console.error(`${args.tacticsSweep ? '--tactics-sweep' : '--party-sweep'} prints its own table and can't be combined with --compare, --baseline or --json

${USAGE}`);
    return 2;
  }
  const conflict = args.tacticsSweep ? sweepConflicts(args) : null;
  if (conflict !== null) {
    console.error(`${conflict}\n\n${USAGE}`);
    return 2;
  }
  if (args.tacticsSweep) {
    const sizes = args.partySweep ? sweepSizes(args) : [args.party];
    console.log(
      `Tactics sweep: seeds ${args.from}-${args.from + args.seeds - 1}, preset ${args.preset}, rules ${args.rules}, cap ${args.cap}, ` +
        (args.partySweep ? `party sizes ${sizes[0]}-${sizes.at(-1)}` : `party of ${args.party}`) +
        setupDetails(args).map((d) => `, ${d}`).join('') +
        '\n',
    );
    const started = performance.now();
    console.log(await runTacticsSweep(args, sizes));
    console.log(`\nRan in ${((performance.now() - started) / 1000).toFixed(2)} s on ${args.jobs} job${args.jobs === 1 ? '' : 's'}.`);
    return 0;
  }
  if (args.partySweep) {
    console.log(`Party sweep: seeds ${args.from}-${args.from + args.seeds - 1}, preset ${args.preset}, rules ${args.rules}, cap ${args.cap}, bonus sections ${sectionPlacementText(args)}\n`);
    const started = performance.now();
    console.log(await runPartySweep(args));
    console.log(`\nRan in ${((performance.now() - started) / 1000).toFixed(2)} s on ${args.jobs} job${args.jobs === 1 ? '' : 's'}.`);
    return 0;
  }

  let before: SimReport | null = null;
  let label = 'before';
  const warnings: string[] = [];
  try {
    if (args.baseline !== null) {
      before = parseReport(readFileSync(args.baseline, 'utf8'), args.baseline);
      label = 'baseline';
    } else if (args.compare !== null) {
      const resolved = resolveCompareRef(args.compare);
      if (resolved.warning !== null) {
        console.warn(resolved.warning);
        warnings.push(resolved.warning);
      }
      const target =
        resolved.baseRef !== null
          ? `${resolved.label} (${resolved.sha.slice(0, 7)}, with ${resolved.baseRef})`
          : resolved.label;
      console.log(`Running the same seeds on ${target} for the baseline...`);
      before = runRef(resolved, args, args.stuckByRule);
      label = resolved.label;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }

  const last = args.from + args.seeds - 1;
  const details = [
    `seeds ${args.from}-${last}`,
    `party of ${args.party}`,
    `cap ${args.cap} steps per run${args.capExtends ? ` (extends to ${Math.floor(args.cap * CAP_CEILING_FACTOR)})` : ''}`,
    `preset ${args.preset}`,
    `rules ${args.rules}`,
    ...setupDetails(args),
    ...(args.tactics === 'none' ? ['tactics none'] : []),
    ...(args.loadout === null ? [] : [`loadout ${args.loadout}`]),
    ...(args.stance === null ? [] : [`stance ${args.stance}`]),
    ...(args.formation === null ? [] : [`formation ${args.formation}`]),
    ...(args.role === null ? [] : [`role ${args.role}`]),
    ...(args.range === null ? [] : [`range ${args.range}`]),
    ...(args.focus === null ? [] : [`focus ${args.focus}`]),
    ...(args.habits.length === 0 ? [] : [`habits ${args.habits.join(',')}`]),
  ].join(', ');
  console.log(`Headless run: ${details}\n`);
  const fielded = runOptionsOf(args, args.party).party;
  const note = loadoutNote(tacticsOptionsOf(args), fielded ?? headlessParty(args.party), buildHeadlessProfile(args.preset, args.upgrades), fielded !== undefined);
  if (note !== null) console.log(`${note}\n`);
  const started = performance.now();
  const results = await runSeedsParallel(
    args.from,
    args.seeds,
    runOptionsOf(args, args.party),
    args.jobs,
  );
  const seconds = (performance.now() - started) / 1000;
  console.log(formatReport(results, args.cap));
  const spawnText = formatSpawns(results);
  if (spawnText !== '') console.log(`
${spawnText}`);
  if (args.stuckByRule) console.log(`\n${formatStuckReport(results)}`);
  if (args.pacing) {
    const s = summarizeReport(results);
    console.log('');
    const fragments = results.map(bankedFragments).filter((n): n is number => n !== null);
    const fragmentsMean = fragments.reduce((a, b) => a + b, 0) / Math.max(1, fragments.length);
    console.log(formatPacing({ renown: s.renownBankedMean ?? 0, trophies: s.trophiesBankedMean ?? 0, fragments: fragmentsMean }));
  }
  console.log(`\nRan in ${seconds.toFixed(2)} s on ${args.jobs} job${args.jobs === 1 ? '' : 's'} (about ${((seconds * Math.min(args.jobs, results.length)) / Math.max(1, results.length)).toFixed(1)} s of wall time per run per job).`);

  const report: SimReport = { ...makeReport(args, results), sections: sectionPlacementText(args) };
  if (args.json !== null) {
    writeFileSync(args.json, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Report written to ${args.json}.`);
  }
  if (before !== null) {
    let table: string;
    try {
      table = formatComparison(before, report, { before: label, after: 'this' }, warnings);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
    console.log(`\nComparison (${label} -> this checkout):\n`);
    console.log(table);
    if (args.stuckByRule) console.log(`\n${formatStuckComparison(before.results, report.results, { before: label, after: 'this' })}`);
  }
  return 0;
}

process.exitCode = await main(process.argv.slice(2));
