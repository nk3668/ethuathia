/**
 * The record of the party's visit to an open bonus section (ETH-376, docs/ARCHITECTURE.md "Bonus
 * sections"): whether one is wanted, who is awaited, going in, giving up and ending it.
 * `checkSectionVisit` (called from `ruleDecide`) makes every change of stage but the one on opening
 * the gate (`onGateOpened`, from `openGate`). The rules that act on it are in `sectionVisitRules.ts`,
 * stages in `sectionBar.ts`, and what the party knows and its stance says in `sectionVerdict.ts`.
 * It also holds what the rules share with it: the unexplored ground inside and the step that
 * collects the reward.
 */
import { BONUS_SECTIONS, ENCOUNTERS, leavesItems, sectionEntryOf } from '../../content';
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { skirtCaches } from '../ai/cacheAvoid';
import { aiPathGrid, frontier } from '../ai/navigate';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor, AiCtx, Resolved } from '../ai/types';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { registerInvariant } from '../invariants';
import { getMemory } from '../perception';
import { resolvePickUpOn } from '../items/rules';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';
import { ambushThreatened } from './ambushHold';
import { isBottomFloor } from './dungeon';
import { openedSectionTest } from './openedSection';
import { strikeDecline } from './sectionChallenge';
import { floorNetBudget, gatheringAt, headingOut, knownStairs, partyLead, partyOnFloor, turnsOnFloor } from './rules';
import { leadPossessed, setVisitStage, visitStage } from './sectionBar';
import { ACT_USE_SECTION_REWARD, rewardWithinReach } from './sectionReward';
import { threatsInSight } from './sectionHunt';
import { challengeStands, chartedGate, doneWithReward, rememberedRewardAt, sectionVerdict, usedRewardAt } from './sectionVerdict';
import type { KnownGate } from './sectionVerdict';

export const VISIT_ACTION_ID = 'act.visit_section';

/**
 * What the bottom floor does about an enemy in sight before a visit.
 * @internal Exported for `sectionVisitRules.ts`.
 */
export const AWAIT_ACTION_ID = 'act.await_section';

export type SectionVisitEvent =
  /** The party, gathered at the open gate, goes into the section. */
  | { type: 'sectionEntered'; actor: EntityId; section: string; floor: FloorId; pos: Pos }
  /** The lead's stance wants no more of the section once its reward is used (ETH-383); `reason` says so. */
  | { type: 'sectionLeft'; actor: EntityId; section: string; reason: string; floor: FloorId; pos: Pos }
  /** The party stops trying: `actor` fled out of it (for the rest of the run), or it got nowhere. */
  | { type: 'sectionGivenUp'; actor: EntityId; section: string; reason: 'fled' | 'stuck'; floor: FloorId; pos: Pos };

/**
 * The party's lead on `floorId`, when it has an AI part (every adventurer does).
 * @internal Exported for `sectionVisitRules.ts`.
 */
export function aiLead(state: RunState, floorId: FloorId): AiActor | null {
  const lead = partyLead(state, floorId);
  return lead?.ai === undefined ? null : (lead as AiActor);
}

const overstayed = (state: RunState, lead: AiActor): boolean => turnsOnFloor(state, lead.floor) >= floorNetBudget(state, lead);

/**
 * Where the party gathers. Only for a floor whose gate the party knows.
 * @internal Exported for `sectionVisitRules.ts`.
 */
export const approachOf = (state: RunState, floorId: FloorId): Pos => (getFloor(state, floorId).section as { approach: Pos }).approach;

/**
 * Who the gathering still waits for: living members on the floor, but the player's own and those already inside.
 * @internal Exported for `sectionVisitRules.ts`.
 */
export function awaited(state: RunState, floorId: FloorId): ActorEntity[] {
  const inside = openedSectionTest(getFloor(state, floorId));
  return gatheringAt(state, floorId, approachOf(state, floorId)).missing.filter((m) => m.ai?.possessed !== true && inside?.(m.pos.x, m.pos.y) !== true);
}

/**
 * The frontier inside the open section: its tiles, tunnel and gate the actor could plan to enter
 * that have an unseen neighbor. A stance steering round a cache does so here too.
 * @internal Exported for `sectionVisitRules.ts`.
 */
export function sectionFrontier(ctx: AiCtx, paths: PathGrid): Pos[] {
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
 * @internal Exported for `sectionVisitRules.ts`.
 */
export function collectReward(ctx: AiCtx, gate: KnownGate): Resolved | null {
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
