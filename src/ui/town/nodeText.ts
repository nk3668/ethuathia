/** Wording shared by the Town tree's node, tooltip and detail card. */
import { maxRank, START_PERK_INFO } from '../../content';
import type { UpgradeGrant, UpgradeNodeDef } from '../../content';
import { describeGrant, formatCurrencies } from '../../meta';
import type { Currencies, NodeStatus } from '../../meta';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** A rank or tier as a Roman numeral (1 to 10); larger numbers fall back to digits. */
export function roman(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

/** How each status is named next to the node (never by color alone, VISUAL-DESIGN §5.2). */
export const STATUS_TEXT: Readonly<Record<NodeStatus, string>> = {
  owned: 'Owned',
  available: 'Available',
  expensive: 'Too expensive',
  locked: 'Locked',
  excluded: 'Not chosen',
};

/** A fee in words: "no fee" when it is zero. */
export function feeText(fee: Currencies): string {
  const text = formatCurrencies(fee);
  return text === 'nothing' ? 'no fee' : `a fee of ${text}`;
}

/** Compact category badge for one-time upgrades (ranked nodes show `rank/max` instead). */
export function nodeKindTag(node: UpgradeNodeDef): 'Opt-in' | 'Unlock' | 'Perk' | null {
  if (maxRank(node) > 1) return null;
  if (node.optIn === true) return 'Opt-in';
  if (node.grants.some((g) => g.kind === 'unlock' || g.kind === 'capacity')) return 'Unlock';
  return 'Perk';
}

function shortGrant(grant: UpgradeGrant): string {
  if (grant.kind === 'start') {
    const p = grant.start;
    switch (p.perk) {
      case 'know':
        return `Identify all ${START_PERK_INFO[p.category].name}s`;
      case 'enchant':
        return `Starting ${START_PERK_INFO[p.piece].name} +1`;
      case 'tier':
        return `Tier-1 starting ${START_PERK_INFO[p.piece].name}`;
      case 'trinket':
        return 'Wear class trinket';
      case 'stamps':
        return 'Forge Stamp on kit';
      case 'salvage':
        return 'Scrap excess gear for Trophies';
      case 'handover':
        return 'Pass gear between allies';
      case 'stash':
        return 'Shared party stash';
      case 'crate':
        return 'Sealed crate at start';
      case 'stock':
        return `Start with ${p.qty}× item`;
    }
  }
  const text = describeGrant(grant, 1)
    .replace(/ for each adventurer/g, '')
    .replace(/ for the run/g, '')
    .replace(/ in a fight \(turns\)/g, '')
    .replace(/ chance \(%\)/g, '%');
  return text;
}

/** Crisp 1-line effect summary for a Town tree node card (ETH-384). */
export function shortNodeEffect(node: UpgradeNodeDef): string {
  const summary = node.grants.map(shortGrant).join(' · ');
  return maxRank(node) > 1 ? `${summary} / rank` : summary;
}
