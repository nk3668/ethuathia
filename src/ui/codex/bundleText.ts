/**
 * Plain-words summaries of a bundle's stat changes and triggers, shared by the Codex renderers for
 * enchantments, affixes and artifacts (ETH-044, ETH-045).
 */
import { GEAR_TYPE_INFO, STATUSES } from '../../content';
import type { Bundle, Effect, EnchantTarget } from '../../content';
import { bundleStatsText } from '../../sim';
import type { CodexField } from './types';
import { alliesText, effectText as statusEffectText } from './renderers/status';

/** Both forms are fixed. Cleansing also unlocks the slot (ETH-463). */
export function bargainFields(bound: Bundle, cleansed: Bundle): CodexField[] {
  return [
    { label: 'While cursed', value: bundleStatsText([bound]) ?? '', key: true,
      hint: 'Locks the slot while worn. These changes replace the usual curse penalty.' },
    { label: 'After cleansing', value: bundleStatsText([cleansed]) ?? '', key: true,
      hint: 'Uncursing frees the slot and leaves only this bonus from the bargain.' },
  ];
}

/** A gear target (a category or a gear type) as the Codex words it. */
export function targetLabel(target: EnchantTarget): string {
  if (target === 'weapon') return 'Weapons';
  if (target === 'armor') return 'Armor';
  if (target === 'jewelry') return 'Jewelry';
  return GEAR_TYPE_INFO[target].label;
}

function effectSummary(effect: Effect): string {
  switch (effect.kind) {
    case 'heal':
      return `heals ${effect.amount} HP`;
    case 'damage':
      return `deals ${effect.amount} damage`;
    case 'applyStatus':
      return `${STATUSES.has(effect.status) ? STATUSES.get(effect.status).name : effect.status} (${effect.turns} turns)`;
    case 'identify':
      return effect.scope === 'all' ? 'identifies all carried items' : 'identifies an item';
    case 'uncurse':
      return effect.scope === 'all' ? 'uncurses all items' : 'uncurses worn gear';
    case 'pushBack':
      return `knocks back ${effect.tiles} tiles`;
    case 'pull':
      return `drags up to ${effect.tiles} tiles closer`;
    case 'ward':
      return `grants Warded (${effect.amount} shield, ${effect.turns} turns)${alliesText(effect.alliesWithin)}`;
    case 'hatch':
    case 'createZone':
    case 'removeStatus':
    case 'revealStairs':
    case 'restoreMp':
    case 'cutCooldowns':
    case 'revive':
    case 'arc':
      return statusEffectText(effect);
  }
}

function triggerSummaryOf(bundle: Bundle): string | null {
  const triggers = bundle.triggers ?? [];
  if (triggers.length === 0) return null;
  return triggers
    .map((t) => {
      const base = t.on === 'trigger.hit' ? 'On hit' : t.on === 'trigger.struck' ? 'When struck' : t.on === 'trigger.kill' ? 'On a kill' : t.on;
      const when = t.adjacentOnly === true ? `${base} from an adjacent tile` : base;
      const unless = t.unlessStatus === undefined ? '' : ` unless ${t.unlessStatus.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' or ')}`;
      const hurt = t.belowHpPct === undefined ? '' : ` while below ${t.belowHpPct}% HP`;
      const against = t.otherStatus === undefined ? '' : ` against a ${t.otherStatus.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' or ')} foe`;
      return `${when}: ${t.effects.map(effectSummary).join(', ')}${against}${unless}${hurt}`;
    })
    .join('; ');
}

/** The bundle's stat changes and triggers as separate phrases: `["+1 Damage", "On hit: poisoned (4 turns)"]`. Empty when it changes nothing. */
export function bundleEffectText(bundle: Bundle): string[] {
  const stats = bundleStatsText([bundle]);
  const trigger = triggerSummaryOf(bundle);
  return [stats, trigger].filter((p): p is string => p !== null);
}
