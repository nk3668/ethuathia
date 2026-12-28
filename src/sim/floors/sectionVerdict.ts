/**
 * What the party knows of a floor's bonus section and what its stance says about it (ETH-376).
 * Everything starts from the party's memory of the gate: nothing here, and nothing in
 * `sectionVisit.ts` or `sectionVisitRules.ts`, reads `Floor.section` for a gate nobody has seen. Changes nothing.
 */
import { BONUS_SECTIONS, SECTION_ELDER_GROVE, SECTION_HEALTHY_PERCENT, sectionAfterOf, sectionEntryOf, sectionStanceName } from '../../content';
import type { BonusSectionDef } from '../../content';
import type { Pos } from '../../core';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import { exactPartyHpShare, hpPercent } from '../combat/rules';
import { getFloor } from '../entities';
import { getMemory, knownFeatures } from '../perception';
import { promptAnswer, promptId } from '../prompts/answers';
import type { FloorId, RunState } from '../state';
import { hasUses } from './encounters';
import { openedSectionTest } from './openedSection';
import { leadPossessed, visitStage } from './sectionBar';

export interface KnownGate {
  pos: Pos;
  section: BonusSectionDef;
  open: boolean;
}

/** The gate the party knows of (seen, or on a survey's map, ETH-307) on `floorId` and holds the chart for, or `null`. */
export function chartedGate(state: RunState, floorId: FloorId): KnownGate | null {
  // Only a shortcut: a floor without a section has no gate to remember.
  if (getFloor(state, floorId).section === undefined) return null;
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  const features = knownFeatures(memory);
  for (const key of Object.keys(features)) {
    const i = Number(key);
    const part = features[i]?.feature;
    if (part?.kind !== 'gate') continue;
    if (state.config.openSections?.includes(part.section) !== true || !BONUS_SECTIONS.has(part.section)) return null;
    return { pos: { x: i % width, y: Math.floor(i / width) }, section: BONUS_SECTIONS.get(part.section), open: part.open };
  }
  return null;
}

/** Where the party remembers `section`'s reward, used or not as `used` asks, or `null`. */
export function rememberedRewardAt(state: RunState, floorId: FloorId, section: BonusSectionDef, used: boolean): Pos | null {
  const inside = openedSectionTest(getFloor(state, floorId));
  if (inside === null) return null;
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  for (const key of Object.keys(memory.features)) {
    const i = Number(key);
    const part = memory.features[i]?.feature;
    if (part?.kind === 'encounter' && part.encounter === section.reward && hasUses(part) !== used && inside(i % width, Math.floor(i / width))) return { x: i % width, y: Math.floor(i / width) };
  }
  return null;
}

/** Where the party remembers `section`'s reward with no uses left, whoever used it (ETH-383), or `null`. */
export function usedRewardAt(state: RunState, floorId: FloorId, section: BonusSectionDef): Pos | null {
  if (section.id === SECTION_ELDER_GROVE.id) {
    const grove = getFloor(state, floorId).section?.grove;
    if (grove !== undefined) return grove.claimAt ?? null;
  }
  return rememberedRewardAt(state, floorId, section, true);
}

/**
 * Whether the fight `section`'s reward called is still on (ETH-308): a monster carrying its prize
 * lives on the floor. Read from the monster itself; the party was told it came, and is told when it dies.
 */
export function challengeStands(state: RunState, floorId: FloorId, section: BonusSectionDef): boolean {
  return (
    section.challenge === true &&
    getFloor(state, floorId).entities.some((id) => {
      const e = state.entities[id];
      return e?.monster?.prize !== undefined && (e.actor?.hp ?? 0) > 0;
    })
  );
}

/** Why `lead`'s stance wants nothing more of `section` now that its reward is used, or `null` while it does (ETH-383). */
export function doneWithReward(state: RunState, lead: AiActor, section: BonusSectionDef): string | null {
  const stance = stanceOf(lead);
  if (sectionAfterOf(stance) !== 'leave') return null;
  if (section.id === SECTION_ELDER_GROVE.id && getFloor(state, lead.floor).section?.grove?.lossKnown === true) return 'The keepers have fallen';
  if (usedRewardAt(state, lead.floor, section) === null || challengeStands(state, lead.floor, section)) return null;
  return `${sectionStanceName(stance)} leaves once the reward is claimed`;
}

/**
 * Whether the party goes into `section` now, and why: the player's answer to the prompt there
 * (ETH-226), else `lead`'s stance. `stanceOnly` asks what the stance alone would do.
 */
export function sectionVerdict(state: RunState, lead: AiActor, section: BonusSectionDef, stanceOnly = false): { enter: boolean; reason: string; brief?: string } {
  const stance = stanceOf(lead);
  const name = sectionStanceName(stance);
  const entry = sectionEntryOf(stance);
  const answer = stanceOnly ? undefined : promptAnswer(state, promptId('reach', lead.floor));
  if (answer === 'pass') return { enter: false, reason: 'your choice' };
  if (answer === undefined && entry === 'never') return { enter: false, reason: `${name} never goes in` };
  const claimed = doneWithReward(state, lead, section);
  if (claimed !== null) return { enter: false, reason: claimed };
  if (answer === 'go') return { enter: true, reason: 'your choice' };
  if (entry === 'always') return { enter: true, reason: `${name} always goes in` };
  const line = `${SECTION_HEALTHY_PERCENT}%`;
  if (section.heals === true) {
    const hurt = state.party.some((id) => {
      const e = state.entities[id];
      return e?.actor !== undefined && e.actor.hp > 0 && e.floor === lead.floor && hpPercent(state, e as AiActor) < SECTION_HEALTHY_PERCENT;
    });
    return hurt
      ? { enter: true, reason: `${name} goes in while someone is below ${line} HP` }
      : { enter: false, reason: `${name} goes in only while someone is below ${line} HP` };
  }
  const share = exactPartyHpShare(state) ?? 0;
  return share >= SECTION_HEALTHY_PERCENT
    ? { enter: true, reason: `${name} goes in at ${line} HP or more` }
    : { enter: false, reason: `${name} goes in at ${line} HP or more, and the party has ${Math.floor(share)}%`, brief: `${name} goes in at ${line} HP or more` };
}

/**
 * The trace note for leaving a floor past a section the party could go into but won't:
 * "Heading down, so passing the Test Hall (Delve never goes in)". `null` when there is nothing
 * to pass. `going` is what the party is doing instead.
 */
export function passNote(state: RunState, actor: AiActor, going: string): string | null {
  const floorId = actor.floor;
  if (state.domains.run.leaving !== null) return null;
  const gate = chartedGate(state, floorId);
  if (gate === null || visitStage(state, floorId) !== undefined || leadPossessed(state, floorId)) return null;
  const lead = state.party.map((id) => state.entities[id]).find((e) => e?.actor !== undefined && e.actor.hp > 0 && e.floor === floorId);
  if (lead?.ai === undefined) return null;
  const { enter, reason } = sectionVerdict(state, lead as AiActor, gate.section);
  return enter ? null : `${going}, so passing the ${gate.section.name} (${reason})`;
}
