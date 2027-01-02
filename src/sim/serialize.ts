/**
 * Turning a `RunState` into a string and back, for saves and for sending a run between hosts.
 *
 * The format is JSON. Grids (`GridBuffer`s) are written as `{ "$grid": GridData }`, the
 * run-length encoding from core, and read back into typed arrays. Any grid anywhere in the state
 * is handled this way, so new grids need no serializer changes.
 */
import { assertPlainData, Grid, hashText, isGridBuffer, isRngState } from '../core';
import type { GridData } from '../core';
import { clearFloorFleeMemory } from './ai/fleeMemory';
import { restoreBaselineMemory } from './ai/engine';
import { addDelveFountainRow, addDelvePickUpRow, migrate49to50, migrate50to51, migrate51to52, migrate58to59, migrate60to61 } from './migrate';
import { RNG_STREAMS, STATE_VERSION } from './state';
import type { RunState } from './state';

const GRID_TAG = '$grid';

/**
 * The state as a string. Throws if the state is not plain data (see `findNonPlain`), naming the
 * offending path, since such a state would not load back the same.
 */
export function serialize(state: RunState): string {
  assertPlainData(state, 'Run state');
  return JSON.stringify(state, replacer);
}

function replacer(_key: string, value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  if (isGridBuffer(value)) return { [GRID_TAG]: Grid.wrap(value).toData() };
  if (ArrayBuffer.isView(value)) {
    throw new TypeError('Run state has a typed array outside a grid; only GridBuffer cells may be typed arrays');
  }
  if (Object.hasOwn(value, GRID_TAG)) {
    throw new TypeError(`Run state has an object with a "${GRID_TAG}" key, which is reserved for grids`);
  }
  return value;
}

function reviver(_key: string, value: unknown): unknown {
  if (typeof value === 'object' && value !== null && Object.hasOwn(value, GRID_TAG)) {
    return Grid.fromData((value as Record<string, GridData>)[GRID_TAG] as GridData).toBuffer();
  }
  return value;
}

/**
 * Reads a state written by `serialize`. Throws on malformed text, a different `STATE_VERSION`
 * (only versions from 49 up are migrated, see `migrate.ts`), bad RNG state or a corrupt grid.
 */
export function deserialize(text: string): RunState {
  const state = JSON.parse(text, reviver) as unknown;
  if (typeof state !== 'object' || state === null || Array.isArray(state)) {
    throw new TypeError('Run state text does not hold an object');
  }
  const loose = state as { version?: unknown };
  // A state one version behind is migrated in place (ETH-228); older ones are refused.
  if (loose.version === 49) {
    migrate49to50(state as Parameters<typeof migrate49to50>[0]);
    loose.version = 50;
  }
  // 50 -> 51 (ETH-229): the dungeon graph gained `strata`.
  if (loose.version === 50) {
    migrate50to51(state as Parameters<typeof migrate50to51>[0]);
    loose.version = 51;
  }
  // 51 -> 52 (ETH-042): living monsters get the new rules, MP pools and ability set.
  if (loose.version === 51) {
    migrate51to52(state as Parameters<typeof migrate51to52>[0]);
    loose.version = 52;
  }
  // 52 -> 53 (ETH-097): monsters gained an optional `asleep`. A monster saved before it is awake, which is how it loads: nothing to rewrite.
  if (loose.version === 52) loose.version = 53;
  // 53 -> 54 (ETH-215): `AiPart.order` and `ItemInstance.chosen` are optional and absent unless the player gave a gear order: nothing to rewrite.
  if (loose.version === 53) loose.version = 54;
  // 54 -> 55 (ETH-216): `RunConfig.handover`, `AiPart.give` and `AiPart.gives` are optional and absent unless the node is owned and the player gave an order: nothing to rewrite.
  if (loose.version === 54) loose.version = 55;
  // 55 -> 56 (ETH-244): `AiPart.order` gained a `use` kind, only present after a use order: nothing to rewrite.
  if (loose.version === 55) loose.version = 56;
  // 56 -> 57 (ETH-245): `ItemsState.stash`, `RunConfig.stash`, `AiPart.stashOrders` and the `stash`/`unstash`/`equipStash` and stash `use` order kinds are optional and absent unless the node is owned and the player gave an order: nothing to rewrite.
  if (loose.version === 56) loose.version = 57;
  // 57 -> 58 (ETH-246): the `throw` order kind on `AiPart.order` is optional and absent unless the player gave one: nothing to rewrite.
  if (loose.version === 57) loose.version = 58;
  // 58 -> 59 (ETH-116): fountains became encounters.
  if (loose.version === 58) {
    migrate58to59(state as Parameters<typeof migrate58to59>[0]);
    loose.version = 59;
  }
  // 59 -> 60 (ETH-302): floors gained an optional `section`. Floors already built have none, and stay as they are.
  if (loose.version === 59) loose.version = 60;
  // 60 -> 61 (ETH-300): the `track.fragments` tracker.
  if (loose.version === 60) {
    migrate60to61(state as Parameters<typeof migrate60to61>[0]);
    loose.version = 61;
  }
  // 61 -> 62 (ETH-303): the `gate` feature part. A gate is only made when it is first seen, so a saved run
  // has none yet: one it remembers as rock gets its gate the next time the tile is in view.
  if (loose.version === 61) loose.version = 62;
  // 62 -> 63 (ETH-297): route forks. Every new field is absent without a fork, and an older run has none: it keeps its straight line.
  if (loose.version === 62) loose.version = 63;
  // 63 -> 64 (ETH-298): the test stand-in `RunConfig.forkRoute` became `routePreference`.
  if (loose.version === 63) {
    const config = (state as { config?: { forkRoute?: string; routePreference?: string } }).config;
    if (config?.forkRoute !== undefined) {
      config.routePreference = config.forkRoute;
      delete config.forkRoute;
    }
    loose.version = 64;
  }
  // 64 -> 65 (ETH-418): route orders. `dungeon.routeOrders` is absent until the player gives one, so there is nothing to rewrite.
  if (loose.version === 64) loose.version = 65;
  // 65 -> 66 (ETH-416): a monster's `hatched` and `hatches` are optional, and no earlier run has a monster that hatches.
  if (loose.version === 65) loose.version = 66;
  // 66 -> 67 (ETH-417): `RunConfig.forkScouting` is absent without the Cartographer's nodes, and an older run has neither.
  if (loose.version === 66) loose.version = 67;
  // 67 -> 68 (ETH-067): `floors.leash` and a monster's `hunter` and `regenBeat` are optional, and no earlier run has a Short Leash or Thriving Dark.
  if (loose.version === 67) loose.version = 68;
  // 68 -> 69 (ETH-427): the missing track.depth exponent preserves the original awards.
  if (loose.version === 68) loose.version = 69;
  // 69 -> 70 (ETH-046): `Floor.traps`, `Floor.trapWork`, the `trap` feature part and `RunConfig.traps` are optional,
  // and a run saved before them has no traps and gets none on floors it builds later.
  if (loose.version === 69) loose.version = 70;
  // 70 -> 71 (ETH-029): `RunConfig.bounties`, the quests slice's `bounties`, an objective's `seen` and `track.bounties` are
  // optional, and a run saved before them has no bounties.
  if (loose.version === 70) loose.version = 71;
  // 71 -> 72 (ETH-325): the spore bed terrain code and `RunConfig.sporeBeds` are new. A run saved before them has
  // no beds and gets none on floors it builds later.
  if (loose.version === 71) loose.version = 72;
  // 72 -> 73 (ETH-030): `RunConfig.bountyEncounters`, a found bounty's `found` mark and an objective's `after` are
  // optional, and a run saved before them has no bounty givers, also on floors it builds later.
  if (loose.version === 72) loose.version = 73;
  // 73 -> 74 (ETH-351): `RunConfig.legendaries` and `ItemInstance.spent` are optional, and a run saved before them has no
  // legendary effects, also on floors it builds later.
  if (loose.version === 73) loose.version = 74;
  // 74 -> 75 (ETH-226): the prompts domain. A run saved before it has no `RunConfig.prompts` and asks nothing.
  if (loose.version === 74) {
    const domains = (state as { domains?: { prompts?: object } }).domains;
    if (domains !== undefined) domains.prompts ??= {};
    loose.version = 75;
  }
  // 75 -> 76 (ETH-310): opened Groves keep their legacy encounter. The join hook handles unopened Groves.
  if (loose.version === 75) loose.version = 76;
  // 76 -> 77 (ETH-141): preserve pre-rebalance quotes, including unannounced quests.
  // The depth tracker already carries the original curve (no per-floor override).
  if (loose.version === 76) {
    const domains = (state as Partial<RunState>).domains;
    const contracts = domains?.run?.trackers?.['track.contracts'];
    const quests = domains?.quests;
    const config = (state as Partial<RunState>).config;
    const mayFindBounty = config?.dungeonId === 'dungeon.underfold' && config.bountyEncounters;
    if ((quests?.contracts?.length || quests?.bounties?.length || mayFindBounty) && contracts && typeof contracts === 'object') {
      Object.assign(contracts, { legacyRewards: true });
    }
    loose.version = 77;
  }
  // 77 -> 78 (ETH-105): `StatsState.eclipsePhase`, `StatsState.cursesTaken`, and `RunConfig.cursedModifiers` are optional and absent on older saves.
  if (loose.version === 77) loose.version = 78;
  // 78 -> 79 (ETH-373): the old cycle may predate the last stairs. Its floor cannot be inferred.
  // The same version gives Delve its new first row (ETH-389).
  if (loose.version === 78) {
    for (const entity of Object.values((state as RunState).entities)) {
      if (entity.ai === undefined) continue;
      clearFloorFleeMemory(entity.ai.memory, entity.floor);
      addDelvePickUpRow(entity.ai);
    }
    loose.version = 79;
  }
  // 79 -> 80 (ETH-473): Delve gained a fountain detour row right after `act.pick_up` and ahead of its ways down.
  if (loose.version === 79) {
    for (const entity of Object.values((state as RunState).entities)) {
      if (entity.ai === undefined) continue;
      addDelveFountainRow(entity.ai);
    }
    loose.version = 80;
  }
  // 80 -> 81 (ETH-068): `FallenRecord.best` is optional. A body saved before it still wears its gear,
  // so the next step records it: nothing to rewrite.
  if (loose.version === 80) loose.version = 81;
  // 81 -> 82 (ETH-123): companions are optional actor parts; old actors need no changes.
  if (loose.version === 81) loose.version = 82;
  const { version, rng } = state as Partial<RunState>;
  if (version !== STATE_VERSION) {
    throw new Error(`Run state version ${String(version)} is not the current version ${STATE_VERSION}`);
  }
  for (const stream of RNG_STREAMS) {
    if (!isRngState(rng?.[stream])) throw new TypeError(`Run state has a bad "${stream}" RNG state`);
  }
  restoreBaselineMemory(state as RunState);
  return state as RunState;
}

/**
 * A short fingerprint of the whole state: the hash of `serialize(state)`. Two states with the same
 * hash are, for all practical purposes, the same run at the same moment, so determinism tests and
 * the headless run report compare these rather than whole saves (docs/ARCHITECTURE.md §10).
 */
export function stateHash(state: RunState): string {
  return hashText(serialize(state));
}
