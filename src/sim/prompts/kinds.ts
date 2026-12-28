/**
 * The table of prompt kinds (ETH-226, docs/ARCHITECTURE.md "Decision prompts"): when each kind of
 * moment asks, when it has passed, its two choices, and what the party's stance would do and why.
 * Everything reads the party's memory only, and changes nothing. A new kind needs more than its entry here:
 * docs/ARCHITECTURE.md lists it all.
 */
import { choiceTempers, CURSED_MODIFIER_ENCOUNTER_IDS, ENCOUNTERS, leavesItems, ROUTE_TYPES, sectionEntryOf, sectionStanceName, STRATA } from '../../content';
import type { BonusSectionDef, EncounterDef } from '../../content';
import type { Pos } from '../../core';
import { stanceOf, stanceParamOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import { getFloor } from '../entities';
import { plannedRoute } from '../floors/routeChoice';
import { forkView } from '../floors/routeOrder';
import type { ForkView } from '../floors/routeOrder';
import { floorOverstay, headingOut, partyLead, partyOnFloor } from '../floors/rules';
import { leadPossessed, visitStage } from '../floors/sectionBar';
import { strikeDecline } from '../floors/sectionChallenge';
import { chartedGate, doneWithReward, rememberedRewardAt, sectionVerdict, usedRewardAt } from '../floors/sectionVerdict';
import { temperChoice } from '../floors/temper';
import { cursedOfferAt } from '../floors/cursedEncounters';
import { curseVerdict } from '../floors/curseRules';
import { hasUses } from '../floors/encounters';
import { getMemory } from '../perception';
import type { FloorId, RunState } from '../state';
import { promptAnswer, promptId } from './answers';
import type { PromptKind, PromptRecord } from './answers';

export interface PromptChoice {
  id: string;
  label: string;
  /** What choosing it does, for its tooltip. */
  hint: string;
}

/** A prompt's two choices and the stance's own, as the player reads them. */
export interface PromptFace {
  title: string;
  choices: PromptChoice[];
  stance: NonNullable<PromptRecord['stance']>;
  /** The signs as read on this prompt's fork floor, regardless of the floor on screen. */
  forkBranches?: ForkView['branches'];
}

/** Where a moment is: its floor, and a cache's marker. */
export interface PromptSite {
  floor: FloorId;
  at?: Pos;
}

export interface PromptKindDef {
  readonly kind: PromptKind;
  /** The moments on `floor`, where the party stands, that are to be asked about now. */
  find(state: RunState, floor: FloorId): PromptSite[];
  /**
   * `null` while the moment at `site` still stands, else what came of it: the choice that
   * happened, or none where neither did or another log line says it.
   */
  passed(state: RunState, site: PromptSite): { choice?: string } | null;
  face(state: RunState, site: PromptSite): PromptFace | null;
}

/** The floor's lead, when it has an AI part (every adventurer does). */
function aiLead(state: RunState, floor: FloorId): AiActor | null {
  const lead = partyLead(state, floor);
  return lead?.ai === undefined ? null : (lead as AiActor);
}

/** Whether anything on `floor` is to be asked: not while heading out, while the player controls the lead, or with nobody there. */
function askable(state: RunState, floor: FloorId): boolean {
  return !headingOut(state) && !leadPossessed(state, floor) && aiLead(state, floor) !== null;
}

/** True once nothing more can happen at a moment on `floor`: the party is heading out, or has moved on. */
const left = (state: RunState, floor: FloorId): boolean => headingOut(state) || partyOnFloor(state, floor).length === 0;

const FORK: PromptKindDef = {
  kind: 'fork',
  find(state, floor) {
    // A route fixed on Prepare isn't asked about; its staircases can still be ordered.
    const preference = state.config.routePreference;
    if (preference === 'usual' || preference === 'alternate') return [];
    return askable(state, floor) && forkView(state, floor) !== undefined ? [{ floor }] : [];
  },
  passed(state, { floor }) {
    const taken = state.dungeon.routes?.[floor];
    if (taken !== undefined) return { choice: taken };
    return left(state, floor) ? {} : null;
  },
  face(state, { floor }) {
    const fork = forkView(state, floor);
    const lead = aiLead(state, floor);
    if (fork === undefined || lead === null) return null;
    // What would be taken with no order.
    const unordered = state.dungeon.routeOrders === undefined ? state : { ...state, dungeon: { ...state.dungeon, routeOrders: {} } };
    const plan = plannedRoute(unordered, floor);
    return {
      title: 'Route at the fork',
      forkBranches: fork.branches,
      choices: (['usual', 'alternate'] as const).map((route, i) => {
        const sign = fork.branches[i as 0 | 1];
        const name = STRATA.has(sign.stratum) ? STRATA.get(sign.stratum).name : sign.stratum;
        return {
          id: route,
          label: `${name} · ${ROUTE_TYPES.get(sign.routeType).name}${sign.fails === undefined ? '' : ' · fails your contract'}`,
          hint: `The party takes the stairs to ${name}. The other staircase collapses.`,
        };
      }),
      stance:
        plan.reason === undefined
          ? { choice: plan.route, reason: `${sectionStanceName(stanceOf(lead))} takes the usual stratum` }
          : // `routeChosen` gives this reason when the stairs are taken.
            { choice: plan.route, reason: plan.reason, said: true },
    };
  },
};

/** The floor's charted gate and its lead, or `null`. */
function gateAt(state: RunState, floor: FloorId) {
  if (getFloor(state, floor).section === undefined) return null;
  const gate = chartedGate(state, floor);
  const lead = aiLead(state, floor);
  return gate === null || lead === null ? null : { gate, lead };
}

const REACH: PromptKindDef = {
  kind: 'reach',
  find(state, floor) {
    const stage = visitStage(state, floor);
    if ((stage !== undefined && stage !== 'gathering') || !askable(state, floor)) return [];
    const at = gateAt(state, floor);
    if (at === null || floorOverstay(state, at.lead) !== null || doneWithReward(state, at.lead, at.gate.section) !== null) return [];
    return [{ floor }];
  },
  passed(state, { floor }) {
    const stage = visitStage(state, floor);
    if (stage === 'inside') return { choice: 'go' };
    if (stage === 'done' || stage === 'fled' || headingOut(state)) return {};
    const at = gateAt(state, floor);
    if (at !== null && doneWithReward(state, at.lead, at.gate.section) !== null) return {};
    return partyOnFloor(state, floor).length === 0 ? { choice: 'pass' } : null;
  },
  face(state, { floor }) {
    const at = gateAt(state, floor);
    if (at === null) return null;
    const verdict = sectionVerdict(state, at.lead, at.gate.section, true);
    return {
      title: at.gate.section.name,
      choices: [
        { id: 'go', label: 'Go in', hint: 'The party goes in once it knows the stairs down, or on the lowest floor once it has explored the rest.' },
        { id: 'pass', label: 'Pass', hint: 'The party leaves the Reach unexplored.' },
      ],
      stance: { choice: verdict.enter ? 'go' : 'pass', reason: verdict.reason },
    };
  },
};

/** The section's reward as a prompt asks about it, a stone that calls a fight or an anvil's choice, else `null`. */
function rewardDef(section: BonusSectionDef): EncounterDef | null {
  const def = ENCOUNTERS.get(section.reward);
  if (section.challenge === true) return def;
  return (def.choices ?? []).some((c) => choiceTempers(c.outcome) !== null && !leavesItems(c.outcome)) ? def : null;
}

const REWARD: PromptKindDef = {
  kind: 'reward',
  find(state, floor) {
    if (visitStage(state, floor) !== 'inside' || !askable(state, floor)) return [];
    const at = gateAt(state, floor);
    if (at === null || rewardDef(at.gate.section) === null) return [];
    return rememberedRewardAt(state, floor, at.gate.section, false) === null ? [] : [{ floor }];
  },
  passed(state, { floor }) {
    const gate = chartedGate(state, floor);
    // The anvil's own line says what was tempered and why.
    if (gate !== null && usedRewardAt(state, floor, gate.section) !== null) return gate.section.challenge === true ? { choice: 'strike' } : {};
    return visitStage(state, floor) !== 'inside' || left(state, floor) ? {} : null;
  },
  face(state, { floor }) {
    const at = gateAt(state, floor);
    if (at === null) return null;
    const { gate, lead } = at;
    const def = rewardDef(gate.section);
    if (def === null) return null;
    if (gate.section.challenge === true) {
      const declined = strikeDecline(state, lead, gate.section, true);
      const stance = stanceOf(lead);
      // As `strikeDecline` has it: only here does "Go in" at the Reach decide the stone.
      const sent = sectionEntryOf(stance) === 'never' && promptAnswer(state, promptId('reach', floor)) === 'go';
      return {
        title: def.name,
        choices: [
          { id: 'strike', label: 'Strike', hint: 'Calls the champion. Nobody strikes while someone is below the HP they flee at.' },
          { id: 'leave', label: 'Leave alone', hint: 'The stone is not struck.' },
        ],
        stance:
          declined === null
            ? { choice: 'strike', reason: sent ? `you sent the party in, and ${sectionStanceName(stance)} has no rule for the stone` : sectionVerdict(state, lead, gate.section, true).reason }
            : { choice: 'leave', reason: declined.reason },
      };
    }
    const taken = temperChoice(state, lead, def, true);
    if (taken === null) return null;
    return {
      title: def.name,
      choices: (def.choices ?? []).map((c) => ({ id: c.id, label: c.label, hint: c.description ?? c.label })),
      stance: { choice: taken.id, reason: taken.why },
    };
  },
};

const CACHE: PromptKindDef = {
  kind: 'cache',
  find(state, floor) {
    if (!askable(state, floor)) return [];
    const memory = getMemory(state, floor);
    const { width } = memory.terrain;
    const sites: PromptSite[] = [];
    for (const key of Object.keys(memory.features)) {
      const i = Number(key);
      const feature = memory.features[i]?.feature;
      if (feature?.kind === 'cache' && !feature.open) sites.push({ floor, at: { x: i % width, y: Math.floor(i / width) } });
    }
    return sites;
  },
  passed(state, { floor, at }) {
    const memory = getMemory(state, floor);
    const { x, y } = at as Pos;
    const feature = memory.features[y * memory.terrain.width + x]?.feature;
    if (feature?.kind !== 'cache' || feature.open) return { choice: 'go' };
    if (headingOut(state)) return {};
    return partyOnFloor(state, floor).length === 0 ? { choice: 'around' } : null;
  },
  face(state, { floor }) {
    const lead = aiLead(state, floor);
    if (lead === null) return null;
    const avoids = stanceParamOf(lead, 'avoidCache', 0) > 0;
    const name = sectionStanceName(stanceOf(lead));
    return {
      title: 'Guarded cache',
      choices: [
        { id: 'go', label: 'Go for it', hint: 'The party explores the cache’s room like any other.' },
        { id: 'around', label: 'Steer around', hint: 'The party keeps out of the cache’s room, unless it is the only way on.' },
      ],
      stance: { choice: avoids ? 'around' : 'go', reason: avoids ? `${name} steers around guarded caches` : `${name} doesn’t steer around guarded caches` },
    };
  },
};

const CURSE: PromptKindDef = {
  kind: 'curse',
  find(state, floor) {
    if (!askable(state, floor)) return [];
    const memory = getMemory(state, floor);
    const { width } = memory.terrain;
    const sites: PromptSite[] = [];
    for (const key of Object.keys(memory.features)) {
      const i = Number(key);
      const feature = memory.features[i]?.feature;
      if (feature?.kind === 'encounter' && hasUses(feature) && CURSED_MODIFIER_ENCOUNTER_IDS.includes(feature.encounter)) {
        sites.push({ floor, at: { x: i % width, y: Math.floor(i / width) } });
      }
    }
    return sites;
  },
  passed(state, { floor, at }) {
    const memory = getMemory(state, floor);
    const { x, y } = at as Pos;
    const feature = memory.features[y * memory.terrain.width + x]?.feature;
    if (feature?.kind !== 'encounter' || !hasUses(feature)) return { choice: 'accept' };
    if (headingOut(state)) return {};
    return partyOnFloor(state, floor).length === 0 ? { choice: 'refuse' } : null;
  },
  face(state, { floor, at }) {
    const lead = aiLead(state, floor);
    if (lead === null || at === undefined) return null;
    const offer = cursedOfferAt(state, floor, at);
    if (offer === null) return null;
    const verdict = curseVerdict(state, lead, at, true);
    const bonusPct = Math.round(offer.rewardBonus * 100);
    const verb = `${offer.verb.charAt(0).toUpperCase()}${offer.verb.slice(1)}`;
    const featureName = ENCOUNTERS.has(offer.encounter) ? ENCOUNTERS.get(offer.encounter).name.toLowerCase() : offer.title.toLowerCase();
    return {
      title: offer.title,
      choices: [
        {
          id: 'accept',
          label: `${verb} (+${bonusPct}% rewards)`,
          hint: `${offer.effectText} Rewards +${bonusPct}% for the rest of the run.`,
        },
        {
          id: 'refuse',
          label: 'Leave alone',
          hint: `The party leaves the ${featureName} untouched.`,
        },
      ],
      stance: { choice: verdict.accept ? 'accept' : 'refuse', reason: verdict.reason },
    };
  },
};

export const PROMPT_KINDS: Readonly<Record<PromptKind, PromptKindDef>> = { fork: FORK, reach: REACH, reward: REWARD, cache: CACHE, curse: CURSE };
