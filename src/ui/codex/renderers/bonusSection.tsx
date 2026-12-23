/**
 * Bonus section types (ETH-302) have no Codex section of their own: a party meets one through its gate
 * (ETH-303), and the gate and what lies behind it bring their own entries.
 */
import { BONUS_SECTIONS } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: BONUS_SECTIONS,
  label: 'Bonus sections',
  order: 240,
  hidden: true,
});
