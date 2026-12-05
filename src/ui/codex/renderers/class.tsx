/** Codex view of adventurer classes: their starting attributes (ETH-033) and level-up rolls (ETH-034, ETH-110). */
import { ABILITIES, ATTRIBUTE_IDS, attributeDef, CLASSES } from '../../../content';
import { attributeHint, attributeLine, familyList, growthLine, KIT_HINT, kitLine, SUPPLIES_HINT, TRAINING_HINT, xpSourcesText } from '../attributeText';
import { MASTERY_HELP } from '../../shell/masteryText';
import { trainingFields } from '../trainingField';
import { defineCodexRenderer } from '../types';

/** How leveling works, for the growth field's tooltip. */
const GROWTH_HINT =
  'Points each attribute may gain at every level-up, rolled once per level: a range, and a percentage when the ' +
  `gain is only a chance. ${xpSourcesText()}`;

export default defineCodexRenderer({
  registry: CLASSES,
  label: 'Classes',
  order: 10,
  hint: 'Take one into the dungeon to learn about it.',
  fields: (def) => [
    ...trainingFields(def.id),
    { label: 'Attributes', value: attributeLine(def.attributes), hint: 'Starting attributes, before the race adjusts them.', key: true },
    { label: 'Growth per level', value: growthLine(def.growth), hint: GROWTH_HINT, key: true },
    { label: 'Trained with', value: familyList(def.proficiencies), hint: TRAINING_HINT, key: true },
    ...(def.kit === undefined ? [] : [{ label: 'Starting kit', value: kitLine(def.kit), hint: KIT_HINT, key: true }]),
    ...(def.supplies === undefined ? [] : [{ label: 'Supplies', value: kitLine(def.supplies), hint: SUPPLIES_HINT, key: true }]),
    ...(def.abilities === undefined || def.abilities.length === 0
      ? []
      : [{ label: 'Abilities', value: def.abilities.map((id) => (ABILITIES.has(id) ? ABILITIES.get(id).name : id)).join(', '), hint: 'Used on its own by the baseline AI, or when a tactic asks for its tag.', key: true }]),
    {
      label: 'Class Mastery',
      value: 'Guild-wide level; every run adds XP',
      hint: MASTERY_HELP,
    },
    ...ATTRIBUTE_IDS.map((a) => ({ label: attributeDef(a).name, value: def.attributes[a], hint: attributeHint(a) })),
  ],
});
