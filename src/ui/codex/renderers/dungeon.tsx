/** Codex view of dungeon variants (ETH-064): depth and floor type. Known once listed, and a dungeon behind a milestone is not listed. */
import { DUNGEONS, sendsRoused } from '../../../content';
import type { DungeonDef } from '../../../content';
import { dungeonDifficulty, isMilestoneOpen } from '../../../meta';
import {
  PARTY_SIZE_BUDGET_STEP,
  RETURN_SURGE_PARTY_COUNT_STEP,
  RETURN_SURGE_PARTY_TEMPLATE_STEP,
  returnSurgeParty,
  ROUSED_ACCURACY_PER_DANGER,
  ROUSED_DAMAGE_PER_DANGER,
  ROUSED_DANGER_PER_ARMOR,
  ROUSED_HP_PER_DANGER,
} from '../../../sim';
import { dungeonFloorLayout } from '../../dungeonLayout';
import { defineCodexRenderer } from '../types';

function difficultyValue(def: DungeonDef): string {
  const { label, tier, tierCount } = dungeonDifficulty(def);
  return `${label} (${tier} of ${tierCount})`;
}

/** What the climb out does to monsters themselves: only a dungeon with a Roused share (`surge.localShare`) scales any. */
function surgeStrength(def: DungeonDef): string {
  if (!sendsRoused(def)) return "No monster's base stats grow, but a few more of them are marked variants.";
  const share = def.encounters?.surge?.localShare ?? 0;
  return (
    `A few more monsters are marked variants. About ${Math.round(share * 100)}% of the groups are Roused. ` +
    'They are monsters of that floor, strengthened by how much deeper the party went. ' +
    'For each point of Danger between that floor and the deepest floor reached, a Roused monster gains ' +
    `+${ROUSED_HP_PER_DANGER} HP, +${ROUSED_DAMAGE_PER_DANGER} damage and +${ROUSED_ACCURACY_PER_DANGER} accuracy, ` +
    `and +1 armor for every ${ROUSED_DANGER_PER_ARMOR} points. The other groups are pursuers from the deep. ` +
    'If the party turns back before the bottom, they come from the last floors it reached. ' +
    'If it reached the bottom, they come from the deepest strata.'
  );
}

export default defineCodexRenderer({
  registry: DUNGEONS,
  label: 'Dungeons',
  order: 65,
  alwaysKnown: true,
  // A dungeon behind a milestone stays out of sight, as in the Prepare picker (ETH-230, ETH-295).
  visible: (def, profile) => def.unlock === undefined || isMilestoneOpen(profile, def.id),
  fields: (def) => {
    const layout = dungeonFloorLayout(def);
    return [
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
          `A party of 4 meets ${Math.round((returnSurgeParty(4).countMul - 1) * 100)}% more monsters. Members lost on the way up shrink the surges still to come. ${surgeStrength(def)}`,
      },
      { label: 'Floors', value: layout.label, hint: layout.hint, key: true },
    ];
  },
});
