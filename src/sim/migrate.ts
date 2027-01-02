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

interface LooseTacticAi {
  rules: { action: { id: string }; option?: string }[];
  memory: Record<'intent' | 'dropped', { rule: { set: string; index: number } } | null>;
}

/**
 * 78 -> 79 (ETH-389): Delve gained a first row, `act.pick_up` ahead of its ways down. It goes before a saved actor's
 * first Delve row, written as `buildTacticRules` made it then (key order included: `core.tactics` compares the text),
 * and the remembered references to the rows from there on move up with them.
 */
export function addDelvePickUpRow(ai: LooseTacticAi): void {
  const delve = ai.rules.filter((r) => r.option === 'tactic.delve');
  if (delve.length === 0 || delve.some((r) => r.action.id === 'act.pick_up')) return;
  const at = ai.rules.findIndex((r) => r.option === 'tactic.delve');
  const row = { condition: { id: 'cond.delve_ready', params: { percent: 25 } }, action: { id: 'act.pick_up' }, enabled: true, option: 'tactic.delve' };
  ai.rules.splice(at, 0, row);
  for (const entry of [ai.memory.intent, ai.memory.dropped]) {
    if (entry?.rule.set === 'own' && entry.rule.index >= at) entry.rule.index++;
  }
}

/**
 * 79 -> 80 (ETH-473): Delve gained a fountain row, `cond.delve_fountain -> act.use_encounter`, right after
 * `act.pick_up` and ahead of its ways down. Key order matches `buildTacticRules` (`core.tactics` compares the text),
 * and remembered `own` references from the insertion point on move up by one.
 */
export function addDelveFountainRow(ai: LooseTacticAi): void {
  const delve = ai.rules.filter((r) => r.option === 'tactic.delve');
  if (delve.length === 0 || delve.some((r) => r.action.id === 'act.use_encounter')) return;
  const pickUp = ai.rules.findIndex((r) => r.option === 'tactic.delve' && r.action.id === 'act.pick_up');
  const at = pickUp >= 0 ? pickUp + 1 : ai.rules.findIndex((r) => r.option === 'tactic.delve');
  const row = {
    condition: { id: 'cond.delve_fountain', params: { percent: 25 } },
    action: { id: 'act.use_encounter', params: { kinds: ['encounter.fountain'], maxDetour: 12 } },
    enabled: true,
    option: 'tactic.delve',
  };
  ai.rules.splice(at, 0, row);
  for (const entry of [ai.memory.intent, ai.memory.dropped]) {
    if (entry?.rule.set === 'own' && entry.rule.index >= at) entry.rule.index++;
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
