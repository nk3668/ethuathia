/**
 * Using the reward of the bonus section being visited (ETH-383, docs/ARCHITECTURE.md "Bonus
 * sections"): `BonusSectionDef.reward`, walked to and used as any encounter is (`resolveUse`). Only
 * on a visit, and only from the party's memory. What comes after is the stance's
 * (`sectionVerdict.ts`, `checkSectionVisit`).
 */
import { ENCOUNTERS, sectionEntryOf } from '../../content';
import type { EncounterDef } from '../../content';
import { stanceOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, ConditionDef, ResolveResult, Rule, RuleActionDef } from '../ai/types';
import { avoidThreats } from '../combat/threat';
import { zoneHold } from '../combat/zoneHold';
import { getFloor } from '../entities';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import { ambushThreatened, fightAmbush } from './ambushHold';
import { canReachUsable, knowsUsable, resolveUse } from './encounterRules';
import { openedSectionTest } from './openedSection';
import { holdStrike, strikeDecline } from './sectionChallenge';
import { holdLocked } from './sectionLock';
import { headingOut, partyLead } from './rules';
import { visitBar, visitStage } from './sectionBar';
import { chartedGate } from './sectionVerdict';
import type { KnownGate } from './sectionVerdict';

/**
 * The reward `ctx.actor` may go for, and the section's tiles: the visit is `inside`, or `done` where
 * an errand may still be run (`visitBar`, which also covers a possessed lead, a fled section and
 * heading out), the lead's stance goes into sections, and the party remembers the reward unused.
 */
function wantedReward({ state, actor }: AiCtx): { def: EncounterDef; inside: (x: number, y: number) => boolean; gate: KnownGate; lead: AiActor } | null {
  const floorId = actor.floor;
  const stage = visitStage(state, floorId);
  if ((stage !== 'inside' && stage !== 'done') || headingOut(state) || visitBar(state, actor, 'errand') !== null) return null;
  const inside = openedSectionTest(getFloor(state, floorId));
  const gate = chartedGate(state, floorId);
  const lead = partyLead(state, floorId);
  if (inside === null || gate === null || lead?.ai === undefined || sectionEntryOf(stanceOf(lead as AiActor)) === 'never') return null;
  if (!knowsUsable(state, actor, [gate.section.reward], inside)) return null;
  return { def: ENCOUNTERS.get(gate.section.reward), inside, gate, lead: lead as AiActor };
}

/**
 * Whether there is still a reward for `ctx.actor` to get to: the party remembers it unused behind
 * the open gate, and there is a way to it on the grid the walk there takes. `checkSectionVisit`
 * keeps a visit going while this holds.
 */
export function rewardWithinReach(ctx: AiCtx): boolean {
  const inside = openedSectionTest(getFloor(ctx.state, ctx.actor.floor));
  const gate = chartedGate(ctx.state, ctx.actor.floor);
  const lead = partyLead(ctx.state, ctx.actor.floor);
  if (inside === null || gate === null) return false;
  // A challenge the party declines is not one to stay for (ETH-308).
  if (lead?.ai !== undefined && strikeDecline(ctx.state, lead as AiActor, gate.section) !== null) return false;
  return canReachUsable(ctx, [gate.section.reward], inside, avoidThreats);
}

/** "Open the chest". */
function labelOf({ verb, name }: EncounterDef): string {
  const text = `${verb.base} the ${name.toLowerCase()}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** True during a visit while the party knows the section's reward is still to be had. */
export const COND_SECTION_REWARD = defineCondition({
  id: 'cond.section_reward',
  name: 'A Reach’s reward is known',
  description: 'True on a visit to an open gate while the party has seen the reward behind it and not yet used it.',
  parse: noParams,
  evaluate: (ctx) => ({ ok: wantedReward(ctx) !== null, detail: '' }),
  describe: () => 'the Reach’s reward is known',
});

/**
 * Cohesion comes first, as for exploring the section: a straggler is left to `act.regroup`, next in
 * the baseline. Only while that has somewhere to take it: with the floor explored it stands down, and
 * a straggler left with nothing to do would turn the party for home before the reward is reached.
 */
function regroups(ctx: AiCtx): boolean {
  return CONDITIONS.get('cond.party_scattered').evaluate(ctx, undefined).ok && RULE_ACTIONS.get('act.regroup').resolve(ctx, undefined) !== null;
}

/** Walk to the section's reward and use it. */
export const ACT_USE_SECTION_REWARD = defineRuleAction({
  id: 'act.use_section_reward',
  name: 'Claim a Reach’s reward',
  description: 'On a visit, walk to the reward behind the gate and use it. What the party does afterwards is up to its stance.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const reward = wantedReward(ctx);
    if (reward === null) return null;
    // A reward that calls a fight (ETH-308) is used only when the party is ready for it.
    if (reward.gate.section.challenge === true) {
      const held = holdStrike(ctx, reward.lead, reward.gate.section, reward.def);
      if (held !== undefined) return held === null || 'skipped' in held ? held : { ...held, label: labelOf(reward.def) };
    }
    // A locked reward (ETH-312): to it, and fight what keeps it shut.
    const locked = holdLocked(ctx, reward.lead, reward.gate.section, reward.def);
    if (locked !== undefined) return locked === null || 'skipped' in locked ? locked : { ...locked, label: labelOf(reward.def) };
    // Ahead of cohesion: the hunt keeps the party together itself.
    if (ambushThreatened(ctx.state, ctx.actor.floor)) {
      const fight = fightAmbush(ctx, reward.def);
      if (fight !== undefined) return fight === null ? null : { ...(zoneHold(ctx, fight) ?? fight), label: labelOf(reward.def) };
    }
    // A challenge's gathering is its own, and done by now.
    if (reward.gate.section.challenge !== true && regroups(ctx)) return null;
    // Clear of remembered threats and of ground that hurts, as the walk through the section is.
    const use = resolveUse(ctx, { kinds: [reward.def.id] }, reward.inside, avoidThreats);
    if (use === null || !('request' in use)) return use;
    return { ...(zoneHold(ctx, use) ?? use), label: labelOf(reward.def) };
  },
  describe: () => 'claim the Reach’s reward',
});

/** The baseline's row for it, the third of `SECTION_BASELINE`. */
export const REWARD_RULE: Rule = { condition: { id: COND_SECTION_REWARD.id }, action: { id: ACT_USE_SECTION_REWARD.id }, enabled: true };

export const REWARD_CONDITIONS: readonly ConditionDef[] = [COND_SECTION_REWARD];
export const REWARD_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_USE_SECTION_REWARD];
