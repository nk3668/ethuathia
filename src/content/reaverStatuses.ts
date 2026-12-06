/**
 * The one status of the Reaver's Dread tree (ETH-202): Shaken, which Menace adds through the Hollowed
 * talent. Plain data: a stat bundle that refreshes when reapplied.
 */
import { defineStatus } from './statuses';

export const STATUS_SHAKEN = defineStatus({
  id: 'status.shaken',
  name: 'Shaken',
  description: 'Nerve gone hollow: −1 accuracy, so blows go astray more often. Reapplying refreshes the duration.',
  hint: 'A tremor in the sword arm that spoils the aim.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: -1 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '~', color: '#b78fd6' },
});
