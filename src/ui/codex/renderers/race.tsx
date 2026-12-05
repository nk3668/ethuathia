/** Codex view of adventurer races: attribute adjustments (ETH-033) and speed. */
import { RACES } from '../../../content';
import { aptitudeLine, attributeLine, traitDetails, traitLine, TRAINING_HINT, TRAITS_HINT } from '../attributeText';
import { trainingFields } from '../trainingField';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: RACES,
  label: 'Races',
  order: 20,
  hint: 'Take one into the dungeon to learn about it.',
  fields: (def) => [
    ...trainingFields(def.id),
    { label: 'Attributes', value: attributeLine(def.attributes, true), hint: "Added to the class's starting attributes.", key: true },
    { label: 'Aptitudes', value: aptitudeLine(def.aptitudes), hint: TRAINING_HINT, key: true },
    {
      label: 'Traits',
      value: traitLine(def.traits),
      hint: def.traits !== undefined && def.traits.length > 0 ? traitDetails(def.traits) : TRAITS_HINT,
      key: true,
    },
    { label: 'Speed', value: def.speed, hint: 'Energy gained each tick; 100 acts once a turn.', key: true },
  ],
});
