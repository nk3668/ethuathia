/**
 * Encounters (ETH-116) have no Codex section of their own: each one is met as the feature it
 * points at (`feature.tsx`), so this kind is left out of the tab.
 */
import { ENCOUNTERS } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: ENCOUNTERS,
  label: 'Encounters',
  order: 230,
  hidden: true,
});
