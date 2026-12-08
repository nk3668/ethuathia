/**
 * The two helpful statuses of the Lorekeeper's Insight tree (ETH-203): Foreseen (Foresight) and
 * Guided (Second Sight). Plain data: a stat bundle that refreshes when reapplied.
 */
import { defineStatus } from './statuses';

export const STATUS_FORESEEN = defineStatus({
  id: 'status.foreseen',
  name: 'Foreseen',
  description: 'The next blow is already half known: +2 evasion. Reapplying refreshes the duration.',
  hint: 'A warning whispered a heartbeat before the strike.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 2 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '?', color: '#9fd8ff' },
});

export const STATUS_GUIDED = defineStatus({
  id: 'status.guided',
  name: 'Guided',
  description: 'A steadying word at the shoulder: +2 accuracy. Reapplying refreshes the duration.',
  hint: 'A steady word that lines up the shot.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 2 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '>', color: '#d6c85a' },
});

export const STATUS_FRAIL = defineStatus({
  id: 'status.frail',
  name: 'Frail',
  description: 'Still shaking off the chill of the grave: −2 damage, −2 accuracy and −1 armor. Fades after 20 turns or upon leaving the floor.',
  hint: 'Pale and unsteady after being called back from death.',
  tags: ['debuff'],
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: -2 },
      { stat: 'accuracy', op: 'add', value: -2 },
      { stat: 'armor', op: 'add', value: -1 },
    ],
  },
  stacking: 'refresh',
  harmful: true,
  clearOnFloorChange: true,
  glyph: { ch: 'v', color: '#a8b5c4' },
});

/** The helpful statuses Unravel strips, and the ones its use-when looks for (Nate, 2026-12-06). */
export const UNRAVEL_STATUSES: readonly string[] = [
  'status.emboldened',
  'status.hasted',
  'status.warded',
  'status.fortified',
  'status.regenerating',
  'status.inspired',
];
