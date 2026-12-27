/**
 * Run-state migrations: a state written at an older `STATE_VERSION` is brought up one version at a
 * time by `deserialize`. A step works on the parsed plain data, so it names no current types.
 */
import { MONSTERS } from '../content';
import { monsterAiRules } from './combat/monsters';
import { spawnMp } from './combat/overlay';

interface LooseEntity {
  def?: string;
  actor?: { hp?: number; mp?: number; cooldowns?: Record<string, number> };
  ai?: { rules?: unknown[] };
  stats?: { base?: Record<string, number> };
  monster?: Parameters<typeof monsterAiRules>[1];
}

/**
 * 49 -> 50 (ETH-228): monsters gained an MP pool. A living monster saved before it has no
 * `stats.base.mp` and 0 MP, so a support could never cast. Give each monster whose def has a pool
 * that pool, full, as a new spawn has it.
 */
export function migrate49to50(state: { entities?: Record<string, LooseEntity> }): void {
  for (const entity of Object.values(state.entities ?? {})) {
    if (entity.monster === undefined || entity.actor === undefined || entity.stats?.base === undefined) continue;
    if (entity.def === undefined || !MONSTERS.has(entity.def) || (entity.actor.hp ?? 0) <= 0) continue;
    const def = MONSTERS.get(entity.def);
    if (def.stats.mp === undefined || entity.stats.base.mp !== undefined) continue;
    entity.stats.base.mp = def.stats.mp;
    entity.actor.mp = spawnMp(def, entity.monster.overlay);
  }
}

/**
 * 50 -> 51 (ETH-229): the dungeon graph gained `strata`. A run saved before it has none, which
 * stays "no strata": the dungeon's own ecology and floor type apply throughout.
 */
export function migrate50to51(state: { dungeon?: { strata?: unknown[] } }): void {
  if (state.dungeon !== undefined && state.dungeon.strata === undefined) state.dungeon.strata = [];
}

/** The ability the Lantern cap used before it was re-themed (ETH-042); a saved cooldown on it is dropped. */
const REMOVED_ABILITIES: readonly string[] = ['ability.m_spore_flash'];

/**
 * 51 -> 52 (ETH-042): monster families and the new monster actions. A living monster saved before
 * it has the old rule set and the old pool: give it the rules of its role and its group state as a
 * new spawn would have them (so a caster gets the hex, blast and keep-distance rules and a support
 * the ward rule), the MP pool its def has now (the Lantern cap and the Shroudweaver gained one),
 * and drop a saved cooldown on an ability that no longer exists.
 */
export function migrate51to52(state: { entities?: Record<string, LooseEntity> }): void {
  for (const entity of Object.values(state.entities ?? {})) {
    if (entity.monster === undefined || entity.actor === undefined || entity.def === undefined || !MONSTERS.has(entity.def)) continue;
    if ((entity.actor.hp ?? 0) <= 0) continue;
    const def = MONSTERS.get(entity.def);
    if (entity.ai !== undefined) entity.ai.rules = monsterAiRules(def, entity.monster);
    if (def.stats.mp !== undefined && entity.stats?.base !== undefined && entity.stats.base.mp === undefined) {
      entity.stats.base.mp = def.stats.mp;
      entity.actor.mp = spawnMp(def, entity.monster.overlay);
    }
    if (entity.actor.cooldowns !== undefined) {
      entity.actor.cooldowns = Object.fromEntries(Object.entries(entity.actor.cooldowns).filter(([id]) => !REMOVED_ABILITIES.includes(id)));
    }
  }
}

interface LooseFeature {
  kind?: string;
  draughts?: string[];
}

interface LooseRule {
  action?: { id?: string; params?: unknown };
}

/** A fountain part before encounters (ETH-116) as an encounter part. */
function fountainToEncounter(holder: { feature?: LooseFeature }): void {
  if (holder.feature?.kind !== 'fountain') return;
  const rolled = holder.feature.draughts ?? [];
  holder.feature = { kind: 'encounter', encounter: 'encounter.fountain', usesLeft: rolled.length, used: 0, rolled } as LooseFeature;
}

/**
 * 58 -> 59 (ETH-116): fountains became encounters. Fountain parts on floors and in the party's
 * memory are rewritten, as are saved `act.drink_fountain` rules, a remembered or dropped goal that
 * names it, and a queued `drink`.
 */
export function migrate58to59(state: {
  entities?: Record<string, { feature?: LooseFeature; actor?: { queued?: { id?: string } }; ai?: { rules?: LooseRule[]; memory?: { intent?: { action?: string } | null; dropped?: { action?: string } | null } } }>;
  memory?: Record<string, { features?: Record<string, { feature?: LooseFeature }> }>;
}): void {
  const renamed = { id: 'act.use_encounter', params: { kinds: ['encounter.fountain'] } };
  for (const entity of Object.values(state.entities ?? {})) {
    fountainToEncounter(entity);
    if (entity.actor?.queued?.id === 'drink') entity.actor.queued.id = 'interact';
    for (const rule of entity.ai?.rules ?? []) {
      if (rule.action?.id === 'act.drink_fountain') rule.action = { id: renamed.id, params: { kinds: [...renamed.params.kinds] } };
    }
    for (const goal of [entity.ai?.memory?.intent, entity.ai?.memory?.dropped]) {
      if (goal?.action === 'act.drink_fountain') goal.action = renamed.id;
      else if (goal?.action === 'drink') goal.action = 'interact';
    }
  }
  for (const floor of Object.values(state.memory ?? {})) {
    for (const remembered of Object.values(floor.features ?? {})) fountainToEncounter(remembered);
  }
}

/**
 * 60 -> 61 (ETH-300): `track.fragments` joined the run trackers. A run saved before it has earned
 * none. The guild's Lost Charts and the drops settled are optional, so they need nothing.
 */
export function migrate60to61(state: { domains?: { run?: { trackers?: Record<string, unknown> } } }): void {
  const trackers = state.domains?.run?.trackers;
  if (trackers !== undefined) trackers['track.fragments'] ??= { fragments: 0, found: [] };
}

/** v76 (ETH-225): a carried objective might have been completed and lost before depth was recorded. */
export function migrate75to76(state: {
  dungeon?: { nodes?: Record<string, { depth: number }> };
  domains?: {
    floors?: { deepest?: number };
    quests?: { objectives?: { owner: { kind: string; id: string }; spec: { kind: string; from?: number; depth?: number } }[] };
    run?: { trackers?: Record<string, { unknownFirstDepth?: string[] }> };
  };
}): void {
  const tracker = state.domains?.run?.trackers?.['track.contracts'];
  if (tracker === undefined) return;
  const deepest = state.domains?.floors?.deepest ?? 1;
  const bottom = Math.max(deepest, ...Object.values(state.dungeon?.nodes ?? {}).map((node) => node.depth));
  const unknownFirstDepth = (state.domains?.quests?.objectives ?? []).flatMap(({ owner, spec }) => {
    if (owner.kind !== 'contract') return [];
    if (spec.kind === 'gather' && deepest >= (spec.from ?? 1)) return [owner.id];
    if (spec.kind === 'recover' && deepest >= Math.min(spec.depth ?? bottom, bottom)) return [owner.id];
    return [];
  });
  if (unknownFirstDepth.length > 0) tracker.unknownFirstDepth = unknownFirstDepth;
}
