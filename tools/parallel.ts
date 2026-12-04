/**
 * Runs headless seeds on a pool of worker threads (ETH-152, docs/ARCHITECTURE.md §11.4).
 * A seed's result depends only on the seed and the options, so workers share nothing: each one takes
 * a seed, runs it with `runSeed` and posts the `SeedResult` back. Results are stored by seed, so the
 * returned array is in seed order whatever order the workers finish in, and `--jobs 1` and
 * `--jobs N` give identical reports. `jobs <= 1` runs serially in this thread.
 */
import { Worker } from 'node:worker_threads';
import { formatPartySweep, completeRunArgs, formatTacticsSweep, MAX_PARTY, partySweepRow, runOptionsOf, runSeeds, sweepConfigs, tacticsSweepRow, withDeltas } from './headless';
import type { HeadlessOptions, PartialRunArgs, SeedResult, SimArgs } from './headless';

interface Reply {
  seed: number;
  result?: SeedResult;
  error?: string;
}

/** Runs `count` seeds from `from` on up to `jobs` worker threads. Results are in seed order. */
export async function runSeedsParallel(
  from: number,
  count: number,
  options: HeadlessOptions,
  jobs: number,
): Promise<SeedResult[]> {
  const size = Math.min(jobs, count);
  if (size <= 1) return runSeeds(from, count, options);

  const results = new Array<SeedResult>(count);
  const workers: Worker[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      let next = 0;
      let done = 0;
      const give = (worker: Worker): void => {
        if (next < count) worker.postMessage({ seed: from + next++, options });
      };
      for (let i = 0; i < size; i++) {
        const worker = new Worker(new URL('./parallel-worker.mjs', import.meta.url));
        workers.push(worker);
        worker.on('message', (reply: Reply) => {
          if (reply.result === undefined) {
            reject(new Error(`Seed ${reply.seed} failed in a worker: ${reply.error ?? 'unknown error'}`));
            return;
          }
          results[reply.seed - from] = reply.result;
          done++;
          if (done === count) resolve();
          else give(worker);
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (done < count) reject(new Error(`A harness worker exited early (code ${code}).`));
        });
        give(worker);
      }
    });
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
  return results;
}

/** The party sizes a sweep covers: 1 to `MAX_PARTY`, or 1 to the length of a fixed `--classes` list. */
export function sweepSizes(args: { classes?: readonly string[] | null }): number[] {
  const top = args.classes?.length ?? MAX_PARTY;
  return Array.from({ length: top }, (_, i) => i + 1);
}

/** The arguments a sweep reads: what a run needs, plus the seeds and workers. */
export type SweepArgs = PartialRunArgs & Pick<SimArgs, 'from' | 'seeds' | 'jobs'>;

/** `--party-sweep`: runs party sizes 1 to `MAX_PARTY` on the pool, one size after another, and returns the table text. */
export async function runPartySweep(args: SweepArgs): Promise<string> {
  const rows = [];
  for (const size of sweepSizes(args)) {
    const results = await runSeedsParallel(args.from, args.seeds, runOptionsOf(completeRunArgs(args), size), args.jobs);
    rows.push(partySweepRow(size, results));
  }
  return formatPartySweep(rows);
}

/**
 * `--tactics-sweep`: runs each tactics configuration (`sweepConfigs`) on the same seeds at each of
 * `sizes`, and returns the table text. The per-axis flags (a role, a habit) hold on every line.
 */
export async function runTacticsSweep(args: SweepArgs, sizes: readonly number[]): Promise<string> {
  const rows = [];
  for (const size of sizes) {
    for (const config of sweepConfigs()) {
      const results = await runSeedsParallel(args.from, args.seeds, { ...runOptionsOf(completeRunArgs(args), size), ...config.options }, args.jobs);
      rows.push(tacticsSweepRow(config.label, size, results));
    }
  }
  return formatTacticsSweep(withDeltas(rows), sizes.length > 1);
}
