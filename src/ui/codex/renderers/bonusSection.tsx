/**
 * Bonus section types (ETH-302) have no Codex section of their own: nothing in play shows one yet, and
 * the gates that lead to them bring their own entries (ETH-303).
 */
import { BONUS_SECTIONS } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: BONUS_SECTIONS,
  label: 'Bonus sections',
  order: 240,
  hidden: true,
});
