// Worker for tools/parallel.ts, which bundles it with the harness (ETH-352): it is not run from
// source, since a worker thread has no TypeScript loader. Takes { seed, options }, replies with the result.
import { parentPort } from 'node:worker_threads';
import { runSeed } from './headless.ts';

parentPort.on('message', ({ seed, options }) => {
  try {
    parentPort.postMessage({ seed, result: runSeed(seed, options) });
  } catch (error) {
    parentPort.postMessage({ seed, error: error instanceof Error ? error.stack ?? error.message : String(error) });
  }
});
