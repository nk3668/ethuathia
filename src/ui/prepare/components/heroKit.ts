/** The kit line of a party row: what this slot's adventurer carries into the run. */
import { gearSlots, isTwoHanded, ITEMS, STAMPS, weaponRange } from '../../../content';
import type { ClassDef, StampId } from '../../../content';
import { kitIdsFor, startingPicks, weaponKindForRange } from '../../../sim';
import type { RunConfig } from '../../../sim';
import { kitLine } from '../../codex/attributeText';

/** " (ranged, 6 tiles, two-handed)" for a ranged or two-handed weapon in a kit, in words (ETH-208); empty for anything else. */
function handsText(id: string): string {
  if (!ITEMS.has(id)) return '';
  const item = ITEMS.get(id);
  const range = weaponRange(item);
  const parts = [...(range === undefined ? [] : ['ranged', `${range} tiles`]), ...(isTwoHanded(item) ? ['two-handed'] : [])];
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

export interface KitOptions {
  /** The run's start perks from owned upgrades (`upgradeStartConfig`). */
  readonly start: Pick<RunConfig, 'kitTier' | 'kitEnchant' | 'trinket'>;
  /** Forge Stamps are owned. */
  readonly stamps: boolean;
  readonly stamp: StampId | undefined;
  /** The slot's own Range pick, which decides the wielded weapon. */
  readonly ownRange: string | undefined;
}

export function heroKitText(cls: ClassDef, { start, stamps, stamp, ownRange }: KitOptions): string {
  if (cls.kit === undefined) return '';
  if (!start.kitTier && !start.kitEnchant && start.trinket !== true && !stamps) return kitLine(cls.kit);
  const ids = kitIdsFor(cls.id, { tier: start.kitTier, trinket: start.trinket });
  const isMain = (id: string) => ITEMS.has(id) && gearSlots(ITEMS.get(id)).includes('mainHand');
  // The weapon worn is the one the slot's Range pick wants, as `createRun` gives the kit; the other kind rides in the pack.
  const wield = weaponKindForRange(startingPicks(cls.id, {}, ownRange === undefined ? {} : { range: ownRange }).range) ?? 'melee';
  const mains = ids.filter(isMain);
  const wornMain = mains.length > 1 ? (mains.find((id) => (weaponRange(ITEMS.get(id)) !== undefined ? 'ranged' : 'melee') === wield) ?? mains[0]) : mains[0];
  const weaponIdx = ids.findIndex((id) => id === wornMain);
  const defenseIdx = ids.findIndex((id) => ITEMS.has(id) && ITEMS.get(id).category === 'armor');
  return ids
    .map((id, idx) => {
      const name = ITEMS.has(id) ? ITEMS.get(id).name : id;
      const plus = (idx === weaponIdx && start.kitEnchant?.includes('weapon') === true) || (idx === defenseIdx && start.kitEnchant?.includes('defense') === true);
      const marked = stamps && stamp !== undefined && ((idx === weaponIdx && STAMPS[stamp].piece === 'weapon') || (idx === defenseIdx && STAMPS[stamp].piece === 'defense'));
      return `${name}${plus ? ' +1' : ''}${marked ? ` (${stamp})` : ''}${handsText(id)}`;
    })
    .join(', ');
}
