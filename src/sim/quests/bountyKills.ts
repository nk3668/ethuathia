/** Classify a slain monster only when a tracked bounty asks for the classification. */
import { eliteTierOfTemplates } from '../../content';
import { isBossDef } from '../combat/boss';
import { overlayOf } from '../combat/overlay';
import { floorStratumDef } from '../floors/stratum';
import type { ActorEntity, RunState } from '../state';

export function bountyKillFields(state: RunState, victim: ActorEntity): { bountyMiniBoss?: true; bountyElite?: true } {
  const asks = (field: string) => state.domains.quests.objectives.some(
    (o) => o.owner.kind === 'bounty' && o.status === 'active' && o.spec.kind === 'count' && o.spec.event === 'killed' && o.spec.match?.[field] === true,
  );
  const boss = asks('bountyMiniBoss') && floorStratumDef(state, victim.floor)?.miniBoss?.monster === victim.def;
  const elite = asks('bountyElite') && !isBossDef(victim.def) && eliteTierOfTemplates(overlayOf(victim)?.templates) > 0;
  return { ...(boss ? { bountyMiniBoss: true as const } : {}), ...(elite ? { bountyElite: true as const } : {}) };
}
