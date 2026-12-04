/**
 * Codex view of shipped starter loadouts and how saved party loadouts and adventurer builds work
 * (ETH-164). Starter loadouts use only starter tactics, so every entry is always known.
 */
import { LOADOUT_HELP, LOADOUTS, TACTICS } from '../../../content';
import type { AdventurerPicks, LoadoutDef } from '../../../content';
import { defineCodexRenderer } from '../types';

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

function slotSummary(slot: AdventurerPicks, index: number): string {
  const habits = slot.habits.length === 0 ? 'No habits' : slot.habits.map(tacticName).join(', ');
  return `${index + 1}: ${tacticName(slot.role)} · ${tacticName(slot.range)} · ${tacticName(slot.focus)} · ${habits}`;
}

export default defineCodexRenderer({
  registry: LOADOUTS,
  label: 'Loadouts',
  order: 67,
  alwaysKnown: true,
  fields: (def: LoadoutDef) => [
    {
      label: 'Stance',
      value: tacticName(def.stance),
      hint: 'Party stance applied across all party members.',
      key: true,
    },
    {
      label: 'Formation',
      value: tacticName(def.formation),
      hint: 'Party formation spacing applied across all party members.',
      key: true,
    },
    {
      label: 'Party slots',
      value: def.slots.map(slotSummary).join('; '),
      hint: 'Each slot maps to the matching party slot in order. Extra slots stay unused for smaller parties.',
      key: true,
    },
    {
      label: 'Saved loadouts',
      value: 'Party loadouts & adventurer builds',
      hint: LOADOUT_HELP.codex,
    },
  ],
});
