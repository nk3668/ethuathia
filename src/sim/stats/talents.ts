/**
 * Talent bundles, Mastery overflow HP, and state invariants (ETH-088).
 */
import { CLASSES, MASTERY_OVERFLOW_HP, TALENT_OUTRIDER_TRAILWISE, TALENTS, talentBuildProblems } from '../../content';
import type { Bundle } from '../../content';
import { visibleEnemies } from '../combat/rules';
import type { ActorEntity, Entity } from '../state';
import { registerInvariant } from '../invariants';
import type { BundleSource, StatProvider } from './types';

/** One talent grant ready to visit, `rank` times. `status` set: only while the entity carries it. */
interface CompiledGrant {
  readonly bundle: Bundle;
  readonly id: string;
  readonly rank: number;
  readonly status: string | null;
}

/** An aura grant: which members of the party, or their foes, it reaches. */
interface CompiledAura extends CompiledGrant {
  readonly scope: 'party' | 'allies' | 'foes';
}

interface CompiledTalents {
  /** `TALENTS.size` when compiled, so a talent registered later is picked up. */
  readonly known: number;
  /** The holder's own bonuses, in talent then grant order. */
  readonly self: readonly CompiledGrant[];
  /** What reaches others, in the same order. */
  readonly aura: readonly CompiledAura[];
}

/**
 * Each talents object is compiled once (ETH-352). A run never changes one in place (`createRun`
 * assigns a copy), and the key is the object, so a new one compiles afresh.
 */
const compiled = new WeakMap<Readonly<Record<string, number>>, CompiledTalents>();

function compileTalents(talents: Readonly<Record<string, number>>): CompiledTalents {
  const cached = compiled.get(talents);
  if (cached !== undefined && cached.known === TALENTS.size) return cached;
  const self: CompiledGrant[] = [];
  const aura: CompiledAura[] = [];
  for (const [talent, rank] of Object.entries(talents)) {
    if (rank <= 0 || !TALENTS.has(talent)) continue;
    const def = TALENTS.get(talent);
    for (const grant of def.grants) {
      if (grant.kind === 'bundle') {
        const scope = grant.scope ?? 'self';
        if (scope === 'self') self.push({ bundle: grant.bundle, id: def.id, rank, status: null });
        else if (scope === 'party' || scope === 'allies') aura.push({ bundle: grant.bundle, id: def.id, rank, status: null, scope });
      } else if (grant.kind === 'statusMod') {
        const bundle: Bundle = { modifiers: grant.modifiers };
        if (grant.scope === 'self') self.push({ bundle, id: def.id, rank, status: grant.status });
        else if (grant.scope === 'party' || grant.scope === 'foes') aura.push({ bundle, id: def.id, rank, status: grant.status, scope: grant.scope });
      }
    }
  }
  const out: CompiledTalents = { known: TALENTS.size, self, aura };
  compiled.set(talents, out);
  return out;
}

function hasStatus(entity: Entity, status: string): boolean {
  return entity.stats?.statuses.some((s) => s.status === status) === true;
}

/**
 * Visits each adventurer's own self-scope talent bundles (once per spent rank so `groupStatParts`
 * collapses multi-rank nodes into `"Iron Skin ×3"`), and for every party-faction actor visits active
 * `party`-scope aura talent bundles from every living member in `state.party`.
 */
export const SOURCE_TALENTS: BundleSource = {
  id: 'stats.talents',
  visit(state, entity, visit) {
    const isParty = entity.actor?.faction === 'party';
    const isFoe = entity.actor !== undefined && entity.actor.faction !== 'party' && entity.actor.faction !== 'neutral';

    const selfTalents = entity.adventurer?.talents;
    if (selfTalents !== undefined) {
      for (const grant of compileTalents(selfTalents).self) {
        if (grant.status !== null && !hasStatus(entity, grant.status)) continue;
        for (let r = 0; r < grant.rank; r++) visit(grant.bundle, grant.id, 1);
      }
    }
    if (!isParty && !isFoe) return;
    for (const memberId of state.party) {
      const ally = state.entities[memberId];
      if (ally?.actor === undefined || ally.actor.hp <= 0) continue;
      const allyTalents = ally.adventurer?.talents;
      if (allyTalents === undefined) continue;
      for (const grant of compileTalents(allyTalents).aura) {
        const reaches = grant.scope === 'foes' ? isFoe : isParty && (grant.scope === 'party' || ally.id !== entity.id);
        if (!reaches || (grant.status !== null && !hasStatus(entity, grant.status))) continue;
        for (let r = 0; r < grant.rank; r++) visit(grant.bundle, grant.id, 1);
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
