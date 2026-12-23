/**
 * A sprung ambush holds back its section's reward (ETH-307): while anyone in the party sees an awake
 * threat, the party goes after it instead. Keyed on `BonusSectionDef.ambush`, so a section without
 * one is untouched, and so is an ambush not sprung yet: a foe seen beforehand doesn't keep the party
 * from walking in. Keeps no state.
 */
import { BONUS_SECTIONS } from '../../content';
import type { EncounterDef } from '../../content';
import type { AiActor, AiCtx, Resolved } from '../ai/types';
import { getFloor } from '../entities';
import type { FloorId, RunState } from '../state';
import { partyLead } from './rules';
import { visitStage } from './sectionBar';
import { huntForSection, threatsInSight } from './sectionHunt';

export function ambushThreatened(state: RunState, floorId: FloorId): boolean {
  const section = getFloor(state, floorId).section;
  if (section === undefined || section.ambush !== undefined || !BONUS_SECTIONS.has(section.type)) return false;
  return BONUS_SECTIONS.get(section.type).ambush !== undefined && threatsInSight(state, floorId).length > 0;
}

/**
 * `ctx.actor`'s part in dealing with them before the reward, for when `ambushThreatened`. `null` with
 * the visit already over: the reward just waits, and the floor's own rules run. `undefined` when no
 * threat in sight can be got at, so one out of reach doesn't bar the reward for good.
 */
export function fightAmbush(ctx: AiCtx, reward: EncounterDef): Resolved | null | undefined {
  const floorId = ctx.actor.floor;
  const lead = partyLead(ctx.state, floorId);
  if (lead?.ai === undefined) return undefined;
  const name = reward.name.toLowerCase();
  const hunt = huntForSection(ctx, lead as AiActor, name, `${reward.verb.gerund} the ${name}`);
  if (hunt === null) return undefined;
  return visitStage(ctx.state, floorId) === 'inside' ? hunt : null;
}
