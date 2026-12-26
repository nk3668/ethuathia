/** Codex view of traps (ETH-046): what each does, how hard it is to spot and how the party deals with one. */
import { STATUSES, TRAP_DISARM_PATIENCE, TRAP_NOTICE_REACH, TRAPS } from '../../../content';
import type { TrapDef } from '../../../content';
import { defineCodexRenderer } from '../types';

function effectLine(def: TrapDef): string {
  const e = def.effect;
  if (e.kind === 'damage') return `${e.from}% of maximum HP, rising to ${e.to}% by Danger ${e.toDanger}`;
  if (e.kind === 'status') return `${STATUSES.get(e.status).name} for ${e.turns} turns`;
  return `Wakes sleepers and draws monsters within ${e.radius} tiles. A sleeper’s pack wakes with it`;
}

export default defineCodexRenderer({
  registry: TRAPS,
  label: 'Traps',
  order: 87,
  hint: 'Find or spring a trap to learn about it.',
  glyph: (def) => def.glyph,
  fields: (def) => [
    { label: 'Effect', value: effectLine(def), hint: 'What it does to whoever springs it. Each trap works once.', key: true },
    { label: 'Found from', value: `Danger ${def.minDanger}`, hint: 'The lowest floor Danger this trap is set on. No trap lies on the first floor.', key: true },
    {
      label: 'Spotting difficulty',
      value: String(def.difficulty),
      hint: `Taken from an adventurer’s Trap spotting when they notice it within ${TRAP_NOTICE_REACH} tiles, or search for it.`,
    },
    {
      label: 'Dealing with it',
      value: 'Walked round, or disarmed if it blocks the way',
      hint:
        `The adventurer with the best Disarm on the floor tries once, and a failure springs it on them. If they can’t get there within ` +
        `${TRAP_DISARM_PATIENCE} turns, whoever is held up tries. Monsters set one off only when shoved or pulled onto it, and one it kills is a kill for whoever did that.`,
    },
  ],
});
