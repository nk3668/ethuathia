/**
 * The conditions and rule actions of a section visit (ETH-376): gathering at the gate, going in,
 * exploring and waiting, and the baseline's rows for them. They only read the visit's record
 * (`sectionVisit.ts`).
 */
import { CAUTIOUS_WORN_PERCENT, ENCOUNTERS, FEATURES, STANCE_CAUTIOUS } from '../../content';
import type { Pos } from '../../core';
import { aiPathGrid } from '../ai/navigate';
import { stanceOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { partyHpShare } from '../combat/rules';
import { avoidThreats } from '../combat/threat';
import { getFloor } from '../entities';
import { CONDITIONS } from '../registries';
import type { FloorId, RunState } from '../state';
import { isBottomFloor } from './dungeon';
import { openedSectionTest } from './openedSection';
import { challengerOf } from './sectionChallenge';
import { gatheringAt, headingOut, names, partyLead, partyOnFloor } from './rules';
import { leadPossessed, visitStage } from './sectionBar';
import { REWARD_RULE } from './sectionReward';
import { huntForSection, threatsInSight } from './sectionHunt';
import { challengeStands, chartedGate, doneWithReward, sectionVerdict, usedRewardAt } from './sectionVerdict';
import type { KnownGate } from './sectionVerdict';
import { aiLead, approachOf, AWAIT_ACTION_ID, awaited, collectReward, sectionFrontier, sectionPending, VISIT_ACTION_ID } from './sectionVisit';
import { besideTiles, walkTo } from './sectionWalk';

const besides = (a: Pos, b: Pos): boolean => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;

const wait = (detail: string): Resolved => ({ request: { id: 'wait' }, detail, idle: true });

/** Walk to the gate, wait there for the others, and open it once nobody is awaited. */
function gather(ctx: AiCtx, gate: KnownGate): Resolved {
  const { state, actor } = ctx;
  const gateName = FEATURES.get(gate.section.gate).name.toLowerCase();
  const approach = approachOf(state, actor.floor);
  const missing = awaited(state, actor.floor);
  const inside = openedSectionTest(getFloor(state, actor.floor));
  const here = gatheringAt(state, actor.floor, approach).gathered.some((g) => g.id === actor.id) || inside?.(actor.pos.x, actor.pos.y) === true;
  const paths = aiPathGrid(ctx);
  // Waits rather than give way to a later rule (the way home, say): waiting stuck detection bounds it.
  const stalled = wait(`can’t get to the ${gateName} yet`);
  if (!here) return walkTo(ctx, [approach], paths, (away) => `heading for the ${gateName}, ${away}`) ?? stalled;
  if (missing.length > 0) return wait(`waiting at the ${gateName} for ${names(missing)}`);
  if (besides(actor.pos, gate.pos)) {
    return { request: { id: 'openGate', dir: { x: gate.pos.x - actor.pos.x, y: gate.pos.y - actor.pos.y } }, detail: `everyone is here, opening the ${gateName}` };
  }
  // Someone already at the gate opens it; otherwise step up to it.
  if (partyOnFloor(state, actor.floor).some((m) => m.ai?.possessed !== true && besides(m.pos, gate.pos))) return wait(`waiting for the ${gateName} to be opened`);
  return walkTo(ctx, besideTiles(paths, gate.pos), paths, (away) => `stepping up to the ${gateName}, ${away}`) ?? stalled;
}

/** Explore the section, keeping the lead's goal so the party takes one corridor together (ETH-145). */
function exploreSection(ctx: AiCtx, gate: KnownGate): Resolved | null {
  const { state, actor } = ctx;
  // Cohesion comes first, as on any floor: `act.regroup`, next in the baseline, brings a straggler in.
  if (CONDITIONS.get('cond.party_scattered').evaluate(ctx, undefined).ok) return null;
  const paths = aiPathGrid(ctx);
  // Wounded with no healing: steer clear of where the last threat was seen (ETH-148), as exploring does.
  const avoiding = avoidThreats(ctx, paths);
  const goals = sectionFrontier(ctx, paths);
  if (goals.length === 0) return challengeStands(state, actor.floor, gate.section) ? awaitChallenger(ctx, gate) : null;
  const intent = partyLead(state, actor.floor)?.ai?.memory.intent;
  const goal = intent?.action === VISIT_ACTION_ID ? intent.goal : undefined;
  const shared = goal !== undefined && goals.some((g) => g.x === goal.x && g.y === goal.y) ? [goal] : goals;
  const detail = (away: string) => `exploring the ${gate.section.name}, ${away}`;
  const walk = walkTo(ctx, shared, paths, detail) ?? (shared === goals ? null : walkTo(ctx, goals, paths, detail));
  return walk === null || avoiding === null ? walk : { ...walk, skipped: avoiding };
}

/**
 * All of the section is seen and what its challenge called still lives, out of sight
 * (ETH-308): go back to where it was called and wait. Waiting stuck detection bounds that, and then
 * the visit is given up.
 */
function awaitChallenger(ctx: AiCtx, gate: KnownGate): Resolved | null {
  const { state, actor } = ctx;
  const at = usedRewardAt(state, actor.floor, gate.section);
  const lead = aiLead(state, actor.floor);
  if (at === null || lead === null) return null;
  const hunt = huntForSection(ctx, lead, gate.section.name, 'leaving');
  if (hunt !== null) return hunt;
  const waiting = wait(`waiting in the ${gate.section.name} for ${challengerOf(gate.section)}`);
  if (gatheringAt(state, actor.floor, at).gathered.some((g) => g.id === actor.id)) return waiting;
  const paths = aiPathGrid(ctx);
  const name = ENCOUNTERS.get(gate.section.reward).name.toLowerCase();
  return walkTo(ctx, besideTiles(paths, at), paths, (away) => `going back to the ${name}, ${away}`) ?? waiting;
}

/** True while the party is gathering for a section or is in one. */
export const COND_SECTION_VISIT = defineCondition({
  id: 'cond.section_visit',
  name: 'Visiting a Reach',
  description: 'True while the party is gathering at an open gate or exploring what is behind it.',
  parse: noParams,
  evaluate({ state, actor }) {
    const no = { ok: false, detail: '' };
    const stage = visitStage(state, actor.floor);
    if ((stage !== 'gathering' && stage !== 'inside') || headingOut(state) || leadPossessed(state, actor.floor)) return no;
    const gate = chartedGate(state, actor.floor);
    const lead = aiLead(state, actor.floor);
    if (gate === null || lead === null) return no;
    const verdict = sectionVerdict(state, lead, gate.section);
    // HP was checked on setting off and isn't again.
    return { ok: true, detail: verdict.enter ? verdict.reason : 'seeing the visit through' };
  },
  describe: () => 'visiting a Reach',
});

/** Gather at the gate, open it and explore what is behind it. */
export const ACT_VISIT_SECTION = defineRuleAction({
  id: VISIT_ACTION_ID,
  name: 'Reach',
  description:
    'Gather the party at an open gate, go in together and explore what is behind it. Whether the party goes at all is ' +
    'up to its stance. It leaves when everything there has been seen and its reward used or out of reach, once the reward is claimed ' +
    'and what it left picked up if the stance then leaves, when the floor’s turn limit runs out or when the party turns for home.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const stage = visitStage(state, actor.floor);
    const gate = chartedGate(state, actor.floor);
    if (gate === null || headingOut(state) || leadPossessed(state, actor.floor)) return null;
    if (stage === 'gathering') return gather(ctx, gate);
    if (stage !== 'inside') return null;
    const lead = aiLead(state, actor.floor);
    // A stance that leaves once the reward is claimed only collects what it left.
    if (lead !== null && doneWithReward(state, lead, gate.section) !== null) return collectReward(ctx, gate);
    return exploreSection(ctx, gate);
  },
  describe: () => 'visit the open Reach',
});

/** True while a section is wanted, gathered for or visited (`sectionPending`). */
export const COND_SECTION_PENDING = defineCondition({
  id: 'cond.section_pending',
  name: 'A Reach to visit',
  description: 'True while the party means to visit an open gate or is on a visit.',
  parse: noParams,
  evaluate: (ctx) => ({ ok: sectionPending(ctx), detail: '' }),
  describe: () => 'a Reach to visit',
});

/** Whether a Cautious lead's party is at or below the combined HP it turns for home at (`cond.party_worn`'s share). */
function worn(state: RunState, floorId: FloorId): boolean {
  const lead = aiLead(state, floorId);
  return lead !== null && stanceOf(lead) === STANCE_CAUTIOUS.id && (partyHpShare(state) ?? 100) <= CAUTIOUS_WORN_PERCENT;
}

/**
 * Keeps the bottom floor's way home back while a section is wanted: with an enemy in sight the party
 * can't set off and has nowhere else to go, and retreating would end the run. It goes after the
 * enemy (`sectionHunt.ts`), or waits if there is no way to it. The floor's turn limit and stuck
 * detection bound it.
 */
export const ACT_AWAIT_SECTION = defineRuleAction({
  id: AWAIT_ACTION_ID,
  name: 'Reach',
  description:
    'On the explored bottom floor, with an enemy in sight keeping the party from an open gate: go after it together, ' +
    'or wait if there is no way to it, rather than head home past the gate. Fighting, fleeing, healing and every ' +
    'way home come first, and the floor’s turn limit ends it.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const floorId = actor.floor;
    const gate = chartedGate(state, floorId);
    if (gate === null) return null;
    // At its own retreat line a Cautious party goes home, though `cond.party_worn` can't fire with a foe in sight.
    if (visitStage(state, floorId) === undefined && worn(state, floorId)) return null;
    const foe = threatsInSight(state, floorId).length > 0;
    // Only before setting off: once gathering, the party does not turn back to chase.
    if (foe && visitStage(state, floorId) === undefined && isBottomFloor(state, floorId)) {
      const lead = aiLead(state, floorId);
      const hunt = lead === null ? null : huntForSection(ctx, lead, gate.section.name);
      if (hunt !== null) return hunt;
    }
    return wait(foe ? `an enemy is in sight, waiting to visit the ${gate.section.name}` : `waiting to visit the ${gate.section.name}`);
  },
  describe: () => 'go after the enemy in the way of the open Reach',
});

/**
 * The baseline's section rows, which the engine puts in ahead of `act.regroup` and ahead of the
 * bottom floor's `act.retreat_run` (ETH-376). The reward's row (ETH-383) is last here, so the others
 * keep their indexes, and is evaluated just before the visit's.
 */
export const SECTION_BASELINE: readonly [Rule, Rule, Rule] = [
  { condition: { id: 'cond.section_visit' }, action: { id: VISIT_ACTION_ID }, enabled: true },
  { condition: { id: 'cond.section_pending' }, action: { id: AWAIT_ACTION_ID }, enabled: true },
  REWARD_RULE,
];

export const SECTION_CONDITIONS: readonly ConditionDef[] = [COND_SECTION_VISIT, COND_SECTION_PENDING];
export const SECTION_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_VISIT_SECTION, ACT_AWAIT_SECTION];
