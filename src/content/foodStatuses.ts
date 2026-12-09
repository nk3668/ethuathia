/**
 * Food buff statuses (ETH-054): the effect types a meal can grant. Each type is one status, so eating a
 * second meal of the same type renews that buff (the longer of the two times, and the stronger
 * potency) instead of stacking it, while meals of different types stack. A bigger meal is the same
 * status at a higher potency (`bundle` values scale by potency), which is how "the stronger value is
 * kept" works. Regeneration is `status.regenerating` in `statuses.ts`. Food is never required: no
 * status here punishes not eating.
 */
import { defineStatus } from './statuses';

const STACKING_NOTE = 'Another meal of this kind renews the time and keeps the stronger one; meals of different kinds stack.';

export const STATUS_HEARTY = defineStatus({
  id: 'status.hearty',
  name: 'Hearty',
  description: `Fed and fierce: deals 1 more damage with attacks (scaled by the meal's strength). ${STACKING_NOTE}`,
  hint: 'A full belly and a grin.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 'h', color: '#e0a35f' },
});

export const STATUS_THICK_SKINNED = defineStatus({
  id: 'status.thick_skinned',
  name: 'Thick-skinned',
  description: `A heavy meal toughens the hide: +1 armor (scaled by the meal's strength). ${STACKING_NOTE}`,
  hint: 'Feels sturdy as a stable door.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 't', color: '#c2a27a' },
});

export const STATUS_STEADY_NERVED = defineStatus({
  id: 'status.steady_nerved',
  name: 'Steady-nerved',
  description: `A bitter, settling meal: shrugs off 20% more of the turns of harmful statuses (scaled by the meal's strength). ${STACKING_NOTE}`,
  hint: 'Hands steady, stomach settled.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 20 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 's', color: '#9fc7a8' },
});

export const STATUS_LIGHT_FOOTED = defineStatus({
  id: 'status.light_footed',
  name: 'Light-footed',
  description: `Spiced and springy: +2 evasion (scaled by the meal's strength). ${STACKING_NOTE}`,
  hint: 'A lightness in the heels.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 2 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 'l', color: '#f0d77a' },
});
