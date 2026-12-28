/**
 * AI rules and stance verdicts for mid-run cursed modifier bargains (ETH-105):
 * - Player answer to prompt `curse:<floor>:<x,y>` wins when set (`'accept'` or `'refuse'`).
 * - Otherwise the party lead's stance decides: **Reckless** always accepts, **Plunder** accepts
 *   when the party's combined HP is >= 70% (`SECTION_HEALTHY_PERCENT`), and **Steady**, **Cautious**,
 *   **Delve** and **Fall back** leave them alone.
 * - Safety rules (fleeing, combat, healing, floor cap, heading out) always sit higher in the baseline.
 */
import { CURSED_MODIFIER_ENCOUNTER_IDS, curseEntryOf, curseStanceName, SECTION_HEALTHY_PERCENT } from '../../content';
import type { Pos } from '../../core';
import { stanceOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, ConditionDef, Rule, RuleActionDef } from '../ai/types';
import { exactPartyHpShare } from '../combat/rules';
import { getMemory } from '../perception';
import { promptAnswer, promptId } from '../prompts/answers';
import type { ActorEntity, RunState } from '../state';
import { cursedOfferAt } from './cursedEncounters';
import { resolveUse } from './encounterRules';
import { hasUses } from './encounters';
import { headingOut, partyLead } from './rules';

/** Distance walked for an accepted cursed bargain: farther when the player explicitly clicked Accept. */
export const CURSE_STANCE_DETOUR = 12;
export const CURSE_PLAYER_DETOUR = 30;

/**
 * Whether `actor`'s party accepts the cursed bargain at `pos` on `actor.floor`, and why.
 * `stanceOnly` ignores any player prompt answer so the prompt UI can display the stance's own choice.
 */
export function curseVerdict(
  state: RunState,
  actor: ActorEntity,
  pos: Pos,
  stanceOnly = false,
): { accept: boolean; reason: string } {
  const answer = stanceOnly ? undefined : promptAnswer(state, promptId('curse', actor.floor, pos));
  if (answer === 'accept') return { accept: true, reason: 'your choice' };
  if (answer === 'refuse') return { accept: false, reason: 'your choice' };
  const lead = (partyLead(state, actor.floor) ?? actor) as AiActor;
  const stance = lead.ai === undefined ? 'tactic.steady' : stanceOf(lead);
  const name = curseStanceName(stance);
  const entry = curseEntryOf(stance);
  if (entry === 'always') return { accept: true, reason: `${name} accepts cursed bargains` };
  if (entry === 'never') return { accept: false, reason: `${name} leaves cursed bargains alone` };
  const share = exactPartyHpShare(state) ?? 0;
  return share >= SECTION_HEALTHY_PERCENT
    ? { accept: true, reason: `${name} accepts cursed bargains at ${SECTION_HEALTHY_PERCENT}% HP or more` }
    : {
        accept: false,
        reason: `${name} accepts cursed bargains at ${SECTION_HEALTHY_PERCENT}% HP or more, and the party has ${Math.floor(share)}%`,
      };
}

/** Remembered, unused cursed modifier encounters on `actor.floor` that the party accepts right now. */
function acceptedCursedSites(state: RunState, actor: ActorEntity): { pos: Pos; encounter: string; playerAsked: boolean }[] {
  if (headingOut(state)) return [];
  const memory = getMemory(state, actor.floor);
  const { width } = memory.terrain;
  const out: { pos: Pos; encounter: string; playerAsked: boolean }[] = [];
  for (const key of Object.keys(memory.features)) {
    const i = Number(key);
    const part = memory.features[i]?.feature;
    if (part?.kind !== 'encounter' || !hasUses(part) || !CURSED_MODIFIER_ENCOUNTER_IDS.includes(part.encounter)) continue;
    const pos = { x: i % width, y: Math.floor(i / width) };
    if (cursedOfferAt(state, actor.floor, pos) === null) continue;
    if (!curseVerdict(state, actor, pos).accept) continue;
    const playerAsked = promptAnswer(state, promptId('curse', actor.floor, pos)) === 'accept';
    out.push({ pos, encounter: part.encounter, playerAsked });
  }
  return out;
}

export const COND_CURSE_BARGAIN = defineCondition({
  id: 'cond.curse_bargain',
  name: 'Accepted cursed bargain is known',
  description: 'True while the party has seen an unused cursed modifier bargain that you or its stance chose to accept.',
  parse: noParams,
  evaluate({ state, actor }) {
    const sites = acceptedCursedSites(state, actor);
    if (sites.length === 0) return { ok: false, detail: '' };
    return { ok: true, detail: sites.some((s) => s.playerAsked) ? 'an accepted cursed bargain waits' : 'the stance accepts a cursed bargain' };
  },
  describe: () => 'an accepted cursed bargain is known',
});

export const ACT_TAKE_CURSE = defineRuleAction({
  id: 'act.take_curse',
  name: 'Accept a cursed bargain',
  description: 'Walk to a remembered cursed modifier encounter that you or the party’s stance accepted, and use it.',
  parse: noParams,
  resolve(ctx) {
    const sites = acceptedCursedSites(ctx.state, ctx.actor);
    if (sites.length === 0) return null;
    const kinds = [...new Set(sites.map((s) => s.encounter))];
    const playerAsked = sites.some((s) => s.playerAsked);
    const allowed = new Set(sites.map((s) => `${s.pos.x},${s.pos.y}`));
    return resolveUse(
      ctx,
      { kinds, maxDetour: playerAsked ? CURSE_PLAYER_DETOUR : CURSE_STANCE_DETOUR },
      (x, y) => allowed.has(`${x},${y}`),
    );
  },
  describe: () => 'walk to an accepted cursed bargain and take it',
});

/** Spliced into the baseline after `BOUNTY_BASELINE`, indexed past all existing baseline rows. */
export const CURSE_BASELINE: readonly [Rule] = [
  { condition: { id: COND_CURSE_BARGAIN.id }, action: { id: ACT_TAKE_CURSE.id }, enabled: true },
];

export const CURSE_CONDITIONS: readonly ConditionDef[] = [COND_CURSE_BARGAIN];
export const CURSE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_TAKE_CURSE];
