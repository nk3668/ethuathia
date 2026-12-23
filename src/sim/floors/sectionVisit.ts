/**
 * The party's visit to an open bonus section (ETH-376, docs/ARCHITECTURE.md "Bonus sections"):
 * setting off, gathering at the gate, going in and leaving. `checkSectionVisit` (called from
 * `ruleDecide`) makes every change of stage but the one on opening the gate (`onGateOpened`, from
 * `openGate`); `cond.section_visit` and `act.visit_section` only read. Stages are in
 * `sectionBar.ts`, and what the party knows and its stance says in `sectionVerdict.ts`.
 */
import { BONUS_SECTIONS, CAUTIOUS_WORN_PERCENT, ENCOUNTERS, FEATURES, leavesItems, sectionEntryOf, STANCE_CAUTIOUS } from '../../content';
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { skirtCaches } from '../ai/cacheAvoid';
import { aiPathGrid, frontier } from '../ai/navigate';
import { stanceOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { partyHpShare } from '../combat/rules';
import { avoidThreats } from '../combat/threat';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { registerInvariant } from '../invariants';
import { getMemory } from '../perception';
import { CONDITIONS } from '../registries';
import { resolvePickUpOn } from '../items/rules';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';
import { ambushThreatened } from './ambushHold';
import { isBottomFloor } from './dungeon';
import { openedSectionTest } from './openedSection';
import { challengerOf, strikeDecline } from './sectionChallenge';
import { floorNetBudget, gatheringAt, headingOut, knownStairs, names, partyLead, partyOnFloor, turnsOnFloor } from './rules';
import { leadPossessed, setVisitStage, visitStage } from './sectionBar';
import { ACT_USE_SECTION_REWARD, REWARD_RULE, rewardWithinReach } from './sectionReward';
import { huntForSection, threatsInSight } from './sectionHunt';
import { challengeStands, chartedGate, doneWithReward, rememberedRewardAt, sectionVerdict, usedRewardAt } from './sectionVerdict';
import type { KnownGate } from './sectionVerdict';
import { besideTiles, walkTo } from './sectionWalk';

export const VISIT_ACTION_ID = 'act.visit_section';
/** What the bottom floor does about an enemy in sight before a visit. */
const AWAIT_ACTION_ID = 'act.await_section';

export type SectionVisitEvent =
  /** The party, gathered at the open gate, goes into the section. */
  | { type: 'sectionEntered'; actor: EntityId; section: string; floor: FloorId; pos: Pos }
  /** The lead's stance wants no more of the section once its reward is used (ETH-383); `reason` says so. */
  | { type: 'sectionLeft'; actor: EntityId; section: string; reason: string; floor: FloorId; pos: Pos }
  /** The party stops trying: `actor` fled out of it (for the rest of the run), or it got nowhere. */
  | { type: 'sectionGivenUp'; actor: EntityId; section: string; reason: 'fled' | 'stuck'; floor: FloorId; pos: Pos };

/** The party's lead on `floorId`, when it has an AI part (every adventurer does). */
function aiLead(state: RunState, floorId: FloorId): AiActor | null {
  const lead = partyLead(state, floorId);
  return lead?.ai === undefined ? null : (lead as AiActor);
}

const overstayed = (state: RunState, lead: AiActor): boolean => turnsOnFloor(state, lead.floor) >= floorNetBudget(state, lead);

/** Where the party gathers. Only for a floor whose gate the party knows. */
const approachOf = (state: RunState, floorId: FloorId): Pos => (getFloor(state, floorId).section as { approach: Pos }).approach;

/** Who the gathering still waits for: living members on the floor, but the player's own and those already inside. */
function awaited(state: RunState, floorId: FloorId): ActorEntity[] {
  const inside = openedSectionTest(getFloor(state, floorId));
  return gatheringAt(state, floorId, approachOf(state, floorId)).missing.filter((m) => m.ai?.possessed !== true && inside?.(m.pos.x, m.pos.y) !== true);
}

/**
 * The frontier inside the open section: its tiles, tunnel and gate the actor could plan to enter
 * that have an unseen neighbor. A stance steering round a cache does so here too.
 */
function sectionFrontier(ctx: AiCtx, paths: PathGrid): Pos[] {
  const { state, actor } = ctx;
  const inside = openedSectionTest(getFloor(state, actor.floor));
  if (inside === null) return [];
  const seen = getMemory(state, actor.floor).terrain.cells;
  const { width, height, cost } = paths;
  const tiles: Pos[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (cost[y * width + x] === 0 || !inside(x, y)) continue;
      const open = DIRS_8.some(({ x: dx, y: dy }) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < width && ny < height && seen[ny * width + nx] === 0;
      });
      if (open) tiles.push({ x, y });
    }
  }
  return skirtCaches(ctx, tiles, paths).tiles;
}

/** Whether the actor can walk to any of `goals`. */
function reachable(ctx: AiCtx, paths: PathGrid, goals: readonly Pos[]): boolean {
  return goals.length > 0 && buildGoalMap(paths, goals).get(ctx.actor.pos.x, ctx.actor.pos.y) !== UNREACHABLE;
}

/**
 * Whether the reward is still worth staying for, as far as `ctx.actor` can tell (ETH-383). Not once
 * stuck detection has dropped the walk to it, so a reward nobody gets to does not hold the party.
 */
function rewardAhead(ctx: AiCtx): boolean {
  return !gotNowhere(ctx.state, ctx.actor.floor, ACT_USE_SECTION_REWARD.id) && rewardWithinReach(ctx);
}

/** The gate is open, the reward claimed, and the lead's stance goes into sections and then leaves. */
function claimedAndLeaving(state: RunState, floorId: FloorId): boolean {
  const gate = chartedGate(state, floorId);
  const lead = aiLead(state, floorId);
  if (gate === null || !gate.open || lead === null || lead.ai.possessed === true) return false;
  return sectionEntryOf(stanceOf(lead)) !== 'never' && doneWithReward(state, lead, gate.section) !== null;
}

/**
 * The gate the party would set off for, enemies aside: remembered and charted, the lead not the
 * player's and its stance for going in, inside the floor's turn limit, a known way to the gate, and
 * the stairs down known (on the bottom floor, nothing left to explore).
 */
function wantedGate(ctx: AiCtx): { gate: KnownGate; lead: AiActor } | null {
  const { state, actor } = ctx;
  const floorId = actor.floor;
  if (headingOut(state) || visitStage(state, floorId) !== undefined) return null;
  const gate = chartedGate(state, floorId);
  if (gate === null) return null;
  const lead = aiLead(state, floorId);
  if (lead === null || lead.ai.possessed === true || overstayed(state, lead) || !sectionVerdict(state, lead, gate.section).enter) return null;
  const bottom = isBottomFloor(state, floorId);
  if (!bottom && knownStairs(state, floorId, 'down') === null) return null;
  const leadCtx: AiCtx = { state, actor: lead };
  const paths = aiPathGrid(leadCtx);
  if (!reachable(leadCtx, paths, [approachOf(state, floorId)])) return null;
  // The section is still barred here, so this is the main floor's frontier.
  if (bottom && reachable(leadCtx, paths, frontier(leadCtx, paths))) return null;
  return { gate, lead };
}

/** True while a section is wanted, gathered for or visited: nobody sets out to leave the floor. */
export function sectionPending(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  const stage = visitStage(state, actor.floor);
  if (stage === 'gathering' || stage === 'inside') return !headingOut(state) && !leadPossessed(state, actor.floor);
  return wantedGate(ctx) !== null;
}

/** Whether `actor` may open the gate for the party: its visit is gathering and nobody is awaited. */
export function mayOpenForVisit(state: RunState, actor: ActorEntity): boolean {
  const floorId = actor.floor;
  return (
    state.party.includes(actor.id) && visitStage(state, floorId) === 'gathering' && !headingOut(state) && !leadPossessed(state, floorId) && awaited(state, floorId).length === 0
  );
}

function enter(state: RunState, actor: ActorEntity, section: string, emit: Emit): void {
  setVisitStage(state, actor.floor, 'inside');
  emit({ type: 'sectionEntered', actor: actor.id, section, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** `openGate` by a party member that was gathering goes straight in. */
export function onGateOpened(state: RunState, actor: ActorEntity, section: string, emit: Emit): void {
  if (actor.ai?.possessed !== true && visitStage(state, actor.floor) === 'gathering') enter(state, actor, section, emit);
}

function giveUp(state: RunState, actor: ActorEntity, reason: 'fled' | 'stuck', emit: Emit): void {
  const section = getFloor(state, actor.floor).section?.type as string;
  setVisitStage(state, actor.floor, reason === 'fled' ? 'fled' : 'done');
  emit({ type: 'sectionGivenUp', actor: actor.id, section, reason, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/**
 * A member fleeing in the section is marked (`AiMemory.sectionFlight`); if its next decision finds
 * it outside, it got out and the party gives the section up. Recovering inside drops the mark.
 */
function watchFlight({ state, actor }: AiCtx, emit: Emit): void {
  const memory = actor.ai.memory;
  const inside = openedSectionTest(getFloor(state, actor.floor))?.(actor.pos.x, actor.pos.y) === true;
  if (memory.sectionFlight === actor.floor && !inside && visitStage(state, actor.floor) !== 'fled') giveUp(state, actor, 'fled', emit);
  if (inside && memory.fleeing !== null) memory.sectionFlight = actor.floor;
  else delete memory.sectionFlight;
}

/** True once waiting or stuck detection has dropped `action` for someone on the floor. */
function gotNowhere(state: RunState, floorId: FloorId, action: string): boolean {
  return partyOnFloor(state, floorId).some((m) => {
    const dropped = m.ai?.memory.dropped;
    return dropped !== null && dropped !== undefined && dropped.action === action && dropped.floor === floorId && state.turn < dropped.until;
  });
}

/**
 * A step for `ctx.actor` toward what the used reward left beside it, or `null` once it wants, can
 * carry and can reach none of it. Collecting that is part of claiming the reward (ETH-305).
 */
function collectReward(ctx: AiCtx, gate: KnownGate): Resolved | null {
  // A reward that goes into the pack leaves nothing: what lies by it is ordinary loot.
  const { outcome, choices } = ENCOUNTERS.get(gate.section.reward);
  if (![...(outcome === undefined ? [] : [outcome]), ...(choices ?? []).map((c) => c.outcome)].some(leavesItems)) return null;
  const at = usedRewardAt(ctx.state, ctx.actor.floor, gate.section);
  return at === null ? null : resolvePickUpOn(ctx, (x, y) => Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) <= 1);
}

/** Whether anyone the AI plays on the floor still has some of that to collect. */
const rewardLeftBehind = (state: RunState, floorId: FloorId, gate: KnownGate): boolean =>
  partyOnFloor(state, floorId).some((m) => m.ai !== undefined && m.ai.possessed !== true && collectReward({ state, actor: m as AiActor }, gate) !== null);

/** Moves the visit on before `ctx.actor` picks a rule. Costs next to nothing on a floor with no section. */
export function checkSectionVisit(ctx: AiCtx, emit: Emit): void {
  const { state, actor } = ctx;
  const floorId = actor.floor;
  // Only a shortcut: with no section there is no gate, stage or flight to watch.
  if (getFloor(state, floorId).section === undefined) {
    delete actor.ai.memory.sectionFlight;
    return;
  }
  watchFlight(ctx, emit);
  const stage = visitStage(state, floorId);
  if (stage === 'done' || stage === 'fled') return;

  if (stage === undefined) {
    // Claimed by the player before anyone set off, under a stance that leaves then: nothing is left
    // to visit, and the errands behind the gate are the party's to run (`visitBar`).
    if (claimedAndLeaving(state, floorId)) {
      setVisitStage(state, floorId, 'done');
      return;
    }
    const wanted = wantedGate(ctx);
    // Waited too long for an enemy to be gone on the bottom floor: leave the section and go home.
    if (wanted !== null && gotNowhere(state, floorId, AWAIT_ACTION_ID)) {
      giveUp(state, actor, 'stuck', emit);
      return;
    }
    if (wanted === null || threatsInSight(state, floorId).length > 0) return;
    // Opened and explored already (by the player): there is nothing to set off for.
    if (wanted.gate.open) {
      const leadCtx: AiCtx = { state, actor: wanted.lead };
      const paths = aiPathGrid(leadCtx);
      if (!reachable(leadCtx, paths, sectionFrontier(leadCtx, paths)) && !rewardAhead(leadCtx) && !challengeStands(state, floorId, wanted.gate.section)) {
        setVisitStage(state, floorId, 'done');
        return;
      }
    }
    setVisitStage(state, floorId, 'gathering');
  } else {
    const lead = aiLead(state, floorId);
    if (lead === null) return;
    if (headingOut(state) || overstayed(state, lead)) {
      setVisitStage(state, floorId, 'done');
      return;
    }
    if (sectionEntryOf(stanceOf(lead)) === 'never') {
      // Called off before anyone went in, it may be taken up again.
      setVisitStage(state, floorId, stage === 'gathering' ? undefined : 'done');
      return;
    }
    if (gotNowhere(state, floorId, VISIT_ACTION_ID) || gotNowhere(state, floorId, AWAIT_ACTION_ID)) {
      giveUp(state, actor, 'stuck', emit);
      return;
    }
  }

  if (leadPossessed(state, floorId)) return;
  const gate = chartedGate(state, floorId);
  const lead = aiLead(state, floorId);
  if (gate === null || lead === null) return;
  const claimed = doneWithReward(state, lead, gate.section);
  if (claimed !== null) {
    const gathering = visitStage(state, floorId) === 'gathering';
    // The visit isn't over while what the reward left is still to be picked up.
    if (!gathering && rewardLeftBehind(state, floorId, gate)) return;
    setVisitStage(state, floorId, 'done');
    // Claimed before anyone went in (by the player), there was no visit to leave.
    if (!gathering) {
      emit({ type: 'sectionLeft', actor: actor.id, section: gate.section.id, reason: claimed, floor: floorId, pos: { x: actor.pos.x, y: actor.pos.y } });
    }
    return;
  }
  if (visitStage(state, floorId) === 'gathering') {
    if (gate.open && awaited(state, floorId).length === 0) enter(state, actor, gate.section.id, emit);
    return;
  }
  const paths = aiPathGrid(ctx);
  // Enemies from the section's ambush can stand in the only way to the reward: the visit isn't over for that.
  if (!reachable(ctx, paths, sectionFrontier(ctx, paths)) && !rewardAhead(ctx) && !ambushThreatened(state, floorId) && !challengeStands(state, floorId, gate.section)) {
    setVisitStage(state, floorId, 'done');
    // A challenge left unanswered says why (ETH-308).
    const declined = rememberedRewardAt(state, floorId, gate.section, false) === null ? null : strikeDecline(state, lead, gate.section);
    if (declined !== null) {
      const reason = `the ${ENCOUNTERS.get(gate.section.reward).name.toLowerCase()} is left alone: ${declined.reason}`;
      emit({ type: 'sectionLeft', actor: actor.id, section: gate.section.id, reason, floor: floorId, pos: { x: actor.pos.x, y: actor.pos.y } });
    }
  }
}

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

registerInvariant('floors.sectionVisit', (state) => {
  const problems: string[] = [];
  for (const [floorId, stage] of Object.entries(state.domains.floors.sectionVisits ?? {})) {
    const say = (why: string) => problems.push(`section visit on "${floorId}": ${why}`);
    const section = state.floors[floorId]?.section;
    if (section === undefined || !BONUS_SECTIONS.has(section.type)) say('the floor has no section');
    else if (!['gathering', 'inside', 'done', 'fled'].includes(stage)) say(`unknown stage "${String(stage)}"`);
    else if (stage === 'inside' && section.stored !== undefined) say('the party is inside a section that was never opened');
  }
  for (const entity of Object.values(state.entities)) {
    const flight = entity.ai?.memory.sectionFlight;
    if (flight !== undefined && state.floors[flight]?.section === undefined) problems.push(`actor ${entity.id} is marked fleeing a section on "${flight}", which has none`);
  }
  return problems;
});
