/** Codex view of dungeon features: doors, stairs and, later, altars, graves and fountains. */
import { anyForks, DUNGEONS, FEATURE_COLLAPSED_STAIRS, FEATURES } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: FEATURES,
  label: 'Dungeon features',
  order: 80,
  hint: 'Come across one in the dungeon.',
  // Rubble only forks leave behind (ETH-297): not listed until a dungeon has one, unless already found.
  visible: (def, profile) => def.id !== FEATURE_COLLAPSED_STAIRS.id || profile.codex.entries[def.id] !== undefined || anyForks(DUNGEONS.all()),
  // Every Reach's gate (ETH-226).
  fields: (def) =>
    def.tags.includes('gate')
      ? [{ label: 'Going in', value: 'Once your guild has the chart, you are asked whether the party goes in. Unanswered, its stance decides.' }]
      : [],
});
