/**
 * Vanguard talent trees (ETH-200): Bulwark, Warlord and Breaker (79 spendable points across
 * 38 nodes), matching `docs/design/m4-classes.html`.
 */
import { TREE_VANGUARD_BREAKER, VANGUARD_BREAKER_TALENTS } from './vanguardBreaker';
import { TREE_VANGUARD_BULWARK, VANGUARD_BULWARK_TALENTS } from './vanguardBulwark';
import { TREE_VANGUARD_WARLORD, VANGUARD_WARLORD_TALENTS } from './vanguardWarlord';

export * from './vanguardBulwark';
export * from './vanguardWarlord';
export * from './vanguardBreaker';

export const VANGUARD_TALENT_TREES = [TREE_VANGUARD_BULWARK, TREE_VANGUARD_WARLORD, TREE_VANGUARD_BREAKER] as const;

export const VANGUARD_TALENTS = [
  ...VANGUARD_BULWARK_TALENTS,
  ...VANGUARD_WARLORD_TALENTS,
  ...VANGUARD_BREAKER_TALENTS,
] as const;
