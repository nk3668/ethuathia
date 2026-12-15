/** Codex view of dungeon variants (ETH-064): depth and floor type. Known once listed, and a dungeon behind a milestone is not listed. */
import { DUNGEONS, findDef } from '../../../content';
import type { DungeonDef } from '../../../content';
import { dungeonDifficulty, isMilestoneOpen } from '../../../meta';
import { PARTY_SIZE_BUDGET_STEP, RETURN_SURGE_PARTY_COUNT_STEP, RETURN_SURGE_PARTY_TEMPLATE_STEP, returnSurgeParty } from '../../../sim';
import { defineCodexRenderer } from '../types';

function difficultyValue(def: DungeonDef): string {
  const { label, tier, tierCount } = dungeonDifficulty(def);
  return `${label} (${tier} of ${tierCount})`;
}

export default defineCodexRenderer({
  registry: DUNGEONS,
  label: 'Dungeons',
  order: 65,
  alwaysKnown: true,
  // A dungeon behind a milestone stays out of sight, as in the Prepare picker (ETH-230, ETH-295).
  visible: (def, profile) => def.unlock === undefined || isMilestoneOpen(profile, def.id),
  fields: (def) => [
    {
      label: 'Depth',
      value: def.depth.min === def.depth.max ? `${def.depth.min} ${def.depth.min === 1 ? 'floor' : 'floors'}` : `${def.depth.min}–${def.depth.max} floors`,
      hint: 'How many floors down the bottom lies.',
      key: true,
    },
    {
      label: 'Danger',
      value: def.danger.perFloor === 0 ? String(def.danger.start) : `${def.danger.start} (+${def.danger.perFloor}/floor)`,
      hint: 'Starting Danger rating and how fast threats escalate per floor.',
      key: true,
    },
    {
      label: 'Difficulty',
      value: difficultyValue(def),
      hint: dungeonDifficulty(def).detail,
    },
    {
      label: 'Crowding',
      value: PARTY_SIZE_BUDGET_STEP > 0 ? `+${Math.round(PARTY_SIZE_BUDGET_STEP * 100)}% monsters per extra adventurer` : 'None yet',
      hint:
        'A bigger party can face a slightly bigger monster threat budget on each floor: more monsters and packs, never stronger ones. ' +
        (PARTY_SIZE_BUDGET_STEP > 0 ? 'Every adventurer after the first adds this much.' : 'It is switched off for now while the game is balanced.'),
    },
    {
      label: 'Climb out',
      value: `+${Math.round(RETURN_SURGE_PARTY_COUNT_STEP * 100)}% monsters per living adventurer`,
      hint:
        'When the contracts are done and the party turns for the surface, the surge on each floor grows with the number of living adventurers ' +
        `after the first: +${Math.round(RETURN_SURGE_PARTY_COUNT_STEP * 100)}% monsters and +${Math.round(RETURN_SURGE_PARTY_TEMPLATE_STEP * 100)} points of variant chance each. ` +
        `A party of 4 meets ${Math.round((returnSurgeParty(4).countMul - 1) * 100)}% more monsters. Members lost on the way up shrink the surges still to come. No monster's base stats grow, but a few more of them are marked variants.`,
    },
    { label: 'Floors', value: findDef(def.floorType)?.name ?? def.floorType, hint: 'The kind of floor it is built from.', key: true },
  ],
});
