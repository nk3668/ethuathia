/**
 * Talent bundles, Mastery overflow HP, and state invariants (ETH-088).
 */
import { CLASSES, MASTERY_OVERFLOW_HP, TALENT_OUTRIDER_TRAILWISE, TALENTS, talentBuildProblems } from '../../content';
import { visibleEnemies } from '../combat/rules';
import type { ActorEntity, EntityId } from '../state';
import { registerInvariant } from '../invariants';
import type { BundleSource, StatProvider } from './types';

/**
 * Visits each adventurer's own self-scope talent bundles (once per spent rank so `groupStatParts`
 * collapses multi-rank nodes into `"Iron Skin ×3"`), and for every party-faction actor visits active
 * `party`-scope aura talent bundles from every living member in `state.party`.
 */
export const SOURCE_TALENTS: BundleSource = {
  id: 'stats.talents',
  visit(state, entity, visit) {
    const hasStatus = (status: string, fromId?: EntityId) =>
      entity.stats?.statuses.some(
        (s) => s.status === status && (fromId === undefined || (s.by === undefined ? entity.id === fromId : s.by.id === fromId)),
      ) === true;
    const isParty = entity.actor?.faction === 'party';
    const isFoe = entity.actor !== undefined && entity.actor.faction !== 'party' && entity.actor.faction !== 'neutral';

    const selfTalents = entity.adventurer?.talents;
    if (selfTalents !== undefined) {
      for (const [id, rank] of Object.entries(selfTalents)) {
        if (rank <= 0 || !TALENTS.has(id)) continue;
        const def = TALENTS.get(id);
        for (const grant of def.grants) {
          if (grant.kind === 'bundle' && (grant.scope ?? 'self') === 'self') {
            for (let r = 0; r < rank; r++) visit(grant.bundle, def.id, 1);
          } else if (grant.kind === 'statusMod' && grant.scope === 'self' && hasStatus(grant.status, grant.bySelf === true ? entity.id : undefined)) {
            for (let r = 0; r < rank; r++) visit({ modifiers: grant.modifiers }, def.id, 1);
          }
        }
      }
    }
    if (!isParty && !isFoe) return;
    for (const memberId of state.party) {
      const ally = state.entities[memberId];
      if (ally?.actor === undefined || ally.actor.hp <= 0) continue;
      const allyTalents = ally.adventurer?.talents;
      if (allyTalents === undefined) continue;
      for (const [id, rank] of Object.entries(allyTalents)) {
        if (rank <= 0 || !TALENTS.has(id)) continue;
        const def = TALENTS.get(id);
        for (const grant of def.grants) {
          if (grant.kind === 'bundle') {
            if (isParty && (grant.scope === 'party' || (grant.scope === 'allies' && ally.id !== entity.id))) {
              for (let r = 0; r < rank; r++) visit(grant.bundle, def.id, 1);
            }
          } else if (grant.kind === 'statusMod') {
            const scopeMatches = (grant.scope === 'party' && isParty) || (grant.scope === 'foes' && isFoe);
            if (scopeMatches && hasStatus(grant.status, grant.bySelf === true ? ally.id : undefined)) {
              for (let r = 0; r < rank; r++) visit({ modifiers: grant.modifiers }, def.id, 1);
            }
          }
        }
      }
    }
  },
};

/** Adds `+1` max HP per Class Mastery level above 40 to every adventurer of that class. */
export const PROVIDER_MASTERY_OVERFLOW: StatProvider = {
  id: 'stats.mastery_overflow',
  contribute(_state, entity, stat, sink) {
    if (stat !== 'hp') return;
    const a = entity.adventurer;
    const overflow = a?.masteryOverflow ?? 0;
    if (a === undefined || overflow <= 0) return;
    const className = CLASSES.has(a.classId) ? CLASSES.get(a.classId).name : a.classId;
    sink('add', overflow * MASTERY_OVERFLOW_HP, a.classId, `${className} Mastery (+${overflow})`);
  },
};

/** Speed gained per rank of Trailwise while no foe is in sight (ETH-201). */
export const TRAILWISE_SPEED_PER_RANK = 0.1;

/**
 * Trailwise (ETH-201): +10% speed per rank while no foe is in sight, the same calm test as MP recovery.
 * Ranks add (1.1, 1.2, 1.3). Only an adventurer holding the node does any work.
 */
export const PROVIDER_TRAILWISE: StatProvider = {
  id: 'stats.trailwise',
  contribute(state, entity, stat, sink) {
    if (stat !== 'speed') return;
    const rank = entity.adventurer?.talents?.[TALENT_OUTRIDER_TRAILWISE.id] ?? 0;
    if (rank <= 0 || entity.actor === undefined || entity.actor.hp <= 0) return;
    if (visibleEnemies(state, entity as ActorEntity).length > 0) return;
    sink('mul', 1 + TRAILWISE_SPEED_PER_RANK * rank, TALENT_OUTRIDER_TRAILWISE.id, `${TALENT_OUTRIDER_TRAILWISE.name} (rank ${rank})`);
  },
};

registerInvariant('stats.talents', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const a = e.adventurer;
    if (a === undefined) continue;
    if (a.talents !== undefined) {
      if (Object.keys(a.talents).length === 0) {
        problems.push(`actor ${e.id} has an empty talents object`);
      } else {
        for (const p of talentBuildProblems(a.classId, a.talents)) {
          problems.push(`actor ${e.id} (${a.name}): ${p}`);
        }
      }
    }
    if (a.masteryOverflow !== undefined && (!Number.isSafeInteger(a.masteryOverflow) || a.masteryOverflow < 1)) {
      problems.push(`actor ${e.id} (${a.name}) has invalid masteryOverflow ${String(a.masteryOverflow)}`);
    }
  }
  return problems;
});
