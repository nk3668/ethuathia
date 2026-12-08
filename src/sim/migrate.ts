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
