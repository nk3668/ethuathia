/** Talent trees: the Prepare screen shows the tree layout, so the Codex leaves tree defs hidden. */
import { TALENT_TREES } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: TALENT_TREES,
  label: 'Talent Trees',
  order: 205,
  hidden: true,
});
