/** Codex view of dungeon features: doors, stairs and, later, altars, graves and fountains. */
import { anyForks, cursedModifierByFeature, DUNGEONS, FEATURE_BLACK_WELL, FEATURE_COLLAPSED_STAIRS, FEATURES } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: FEATURES,
  label: 'Dungeon features',
  order: 80,
  hint: 'Come across one in the dungeon.',
  // Rubble only forks leave behind (ETH-297): not listed until a dungeon has one, unless already found.
  visible: (def, profile) => def.id !== FEATURE_COLLAPSED_STAIRS.id || profile.codex.entries[def.id] !== undefined || anyForks(DUNGEONS.all()),
  fields: (def) => {
    // Every Reach's gate (ETH-226).
    if (def.tags.includes('gate')) {
      return [{ label: 'Going in', value: 'Once your guild has the chart, you are asked whether the party goes in. Unanswered, its stance decides.' }];
    }
    if (def.id === FEATURE_BLACK_WELL.id) {
      return [
        { label: 'Rarity', value: 'Uncommon', key: true },
        { label: 'Effect', value: 'Raises one rolled Omen by up to 2 ranks (to its maximum) for the rest of the run.', key: true },
        { label: 'Reward', value: 'Matches the new Omen rank bonus added to the run’s single reward multiplier.', key: true },
        { label: 'Tactics', value: 'On sight, a prompt asks whether to drink or leave it alone. Unanswered, the party lead’s stance decides.' },
      ];
    }
    const curse = cursedModifierByFeature(def.id);
    if (curse !== undefined) {
      return [
        { label: 'Rarity', value: curse.rarity === 'ultra-rare' ? 'Ultra-rare' : 'Rare', key: true },
        { label: 'Curse', value: curse.name, key: true },
        { label: 'Effect', value: curse.summary, key: true },
        { label: 'Reward', value: `+${Math.round(curse.reward * 100)}% reward multiplier for the rest of the run.`, key: true },
        { label: 'Tactics', value: 'On sight, a prompt asks whether to accept or leave it alone. Unanswered, the party lead’s stance decides.' },
      ];
    }
    return [];
  },
});
