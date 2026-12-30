/**
 * Codex view of items (ETH-061): grouped by category, with weight, value and what using one does;
 * for weapons and armor (ETH-043) the slot, base type and stats while worn.
 */
import { abilityTagsHint, abilityTagsText, attributeDef, CLASSES, EQUIP_SLOT_INFO, gearFamily, GEAR_FAMILY_INFO, GEAR_TYPE_INFO, isAppearanceCategory, isJunk, isThrown, ITEM_CATEGORIES, ITEM_CATEGORY_INFO, ITEM_STATE_INFO, ITEMS, STATUSES, THROW_RANGE, UNARMED_ATTRIBUTE } from '../../../content';
import type { Effect, ItemDef } from '../../../content';
import { bundleStatsText, DAMAGE_FORMULA } from '../../../sim';
import type { CodexField } from '../types';
import { defineCodexRenderer } from '../types';
import { alliesText, effectText as statusEffectText } from './status';

function effectText(effect: Effect): string {
  switch (effect.kind) {
    case 'heal':
      return `heals ${effect.amount} HP`;
    case 'damage':
      return `deals ${effect.amount} damage`;
    case 'applyStatus':
      return `${STATUSES.has(effect.status) ? STATUSES.get(effect.status).name : effect.status} for ${effect.turns} turns`;
    case 'identify':
      return effect.scope === 'all' ? 'identifies all carried items' : 'identifies an unidentified item';
    case 'uncurse':
      return effect.scope === 'all' ? 'uncurses all items' : 'uncurses worn gear';
    case 'pushBack':
      return `knocks back ${effect.tiles} tiles`;
    case 'pull':
      return `drags up to ${effect.tiles} tiles closer`;
    case 'ward':
      return `grants Warded (${effect.amount} shield for ${effect.turns} turns)${alliesText(effect.alliesWithin)}`;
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

/** One effect of a thrown item, worded for its target: "makes the target Stunned for 2 turns", "deals 3 damage to the target". */
function thrownEffectText(effect: Effect): string {
  switch (effect.kind) {
    case 'heal':
      return `heals the target for ${effect.amount} HP`;
    case 'damage':
      return `deals ${effect.amount} damage to the target`;
    case 'applyStatus':
      return `makes the target ${effectText(effect)}`;
    default:
      return `${effectText(effect)} (the target's)`;
  }
}

/** What using the item does, or `null` if it can't be used. */
function usedText(def: ItemDef): string | null {
  const effects = def.bundle?.effects ?? [];
  return effects.length === 0 ? null : effects.map(effectText).join(', ');
}

/** The attribute a weapon's damage scales with (ETH-082), as a Codex field; nothing for other gear. */
function scalingFields(def: ItemDef): CodexField[] {
  const attribute = def.gear === undefined ? undefined : GEAR_TYPE_INFO[def.gear.type].scalesWith;
  if (attribute === undefined) return [];
  const name = attributeDef(attribute).name;
  const unarmed = attributeDef(UNARMED_ATTRIBUTE).name;
  const rule = `Damage +${DAMAGE_FORMULA.perPoint} per point of ${name} above ${DAMAGE_FORMULA.from} (damage totals are rounded to whole numbers in combat)`;
  return [
    {
      label: 'Scales with',
      value: name,
      hint:
        attribute === UNARMED_ATTRIBUTE
          ? `${rule}, the same as fighting bare-handed.`
          : `${rule}, in place of ${unarmed}, which bare hands use. Adventurers weigh it by their own ${name} when choosing a weapon.`,
      key: true,
    },
  ];
}

/** The range and hands of a ranged or two-handed weapon (ETH-208); nothing for other gear. */
function handsFields(def: ItemDef): CodexField[] {
  if (def.gear === undefined) return [];
  const type = GEAR_TYPE_INFO[def.gear.type];
  const out: CodexField[] = [];
  if (type.range !== undefined) {
    out.push({
      label: 'Range',
      value: `${type.range} tiles`,
      hint:
        `Shoots a foe in sight up to ${type.range} tiles away (less if the wielder sees less); no ammunition. Creatures in between don’t block the shot. ` +
        'Against an adjacent foe it is at −2 accuracy. Adventurers wield it when their Range pick is Back line or Keep away, and a melee weapon otherwise.',
      key: true,
    });
  }
  if (type.twoHanded === true) {
    out.push({ label: 'Hands', value: 'Two-handed', hint: 'Takes the off hand as well, so no shield is worn with it. Adventurers never put it on over a shield.', key: true });
  }
  return out;
}

/** Which classes are trained with a weapon or armor's family (ETH-035); nothing for gear everyone wears. */
function trainingFields(def: ItemDef): CodexField[] {
  const family = gearFamily(def);
  if (family === undefined) return [];
  const trained = CLASSES.all().filter((c) => c.proficiencies.includes(family)).map((c) => c.name);
  return [
    {
      label: 'Trained',
      value: `${GEAR_FAMILY_INFO[family].label}: ${trained.length === 0 ? 'no class' : trained.join(', ')}`,
      hint: 'Classes trained with this kind of gear get all of its bonuses. Anyone else gets half of each (flat ones rounded down) and keeps its drawbacks in full; a race can shift that by one step.',
      key: true,
    },
  ];
}

/** Slot, base type and stats of a weapon, piece of armor or jewelry; nothing for other items. */
function gearFields(def: ItemDef): CodexField[] {
  if (def.gear === undefined) return [];
  const type = GEAR_TYPE_INFO[def.gear.type];
  const slots = type.slots.map((s) => EQUIP_SLOT_INFO[s]);
  const where = slots.length === 1 ? (slots[0]?.label ?? '') : `${slots.map((s) => s.label).join(' or ')}`;
  const slotText = slots.length === 1 ? (slots[0]?.description ?? '') : `Fits any of ${slots.length} slots: ${where.toLowerCase()}.`;
  return [
    {
      label: 'Worn',
      value: `${where} · ${type.label}`,
      hint: `${slotText} ${type.description} One item per slot: putting on another packs this one away.`,
      key: true,
    },
    {
      label: 'Stats',
      value: bundleStatsText(def.bundle === undefined ? [] : [def.bundle]) ?? 'None',
      hint: 'What it adds to the wearer’s stats while worn. Adventurers put on gear that is at least as good in every stat and better in one.',
      key: true,
    },
    ...scalingFields(def),
    ...handsFields(def),
    ...trainingFields(def),
    {
      label: 'Gear orders',
      value: 'Put on or take off from the pack',
      hint: 'Click an adventurer’s party card, open Gear in their details and press Equip or Take off, no possessing needed: they do it on their next turn, and it spends that turn. The AI keeps what you chose (tick "Keep for the run"; untick it and the AI changes it only for something strictly better), or press "Let the AI decide" to hand it back. A cursed item still locks its slot, and an unidentified one is put on at your own risk.',
    },
  ];
}

export default defineCodexRenderer({
  registry: ITEMS,
  label: 'Items',
  order: 40,
  hint: 'Spot one in the dungeon, pick it up or use it.',
  group: (def) => ITEM_CATEGORY_INFO[def.category].label,
  fields: (def) => {
    const use = usedText(def);
    return [
      {
        label: 'Kind',
        value: ITEM_CATEGORY_INFO[def.category].label,
        hint: isJunk(def) ? 'Junk: adventurers leave it where it lies.' : `One of ${ITEM_CATEGORIES.length} kinds of item.`,
        key: true,
      },
      ...gearFields(def),
      ...(use === null
        ? []
        : isThrown(def)
          ? [
              {
                label: 'When thrown',
                value: (def.bundle?.effects ?? []).map(thrownEffectText).join(', '),
                hint: `Thrown at an enemy in sight up to ${THROW_RANGE} tiles away. It never misses and is used up.`,
                key: true,
              },
              {
                label: 'Gear orders',
                value: 'Throw from the pack',
                hint: `You can order an adventurer to throw this at the nearest enemy or one you pick, without possessing them: press Throw or Throw at nearest in the pack in their details (click their party card). It spends their next turn and runs whatever their habits say. With no enemy in sight (within ${THROW_RANGE} tiles) a nearest-enemy order waits until one comes into view; a picked enemy that is gone by then is replaced by the nearest one.`,
              },
            ]
          : [{ label: 'When used', value: use, hint: 'What using one does. It is used up. Press Use in the pack in an adventurer’s details to order it on their next turn, no possessing needed; it spends that turn, runs whatever their habits say, and an unidentified one shows what it is only once used.', key: true }]),
      ...((def.abilityTags ?? []).length === 0
        ? []
        : [
            {
              label: 'Works as',
              value: abilityTagsText(def.abilityTags),
              hint: `What tactics and the AI treat it as. ${abilityTagsHint(def.abilityTags)}`,
              key: true,
            },
          ]),
      { label: 'Weight', value: def.weight, hint: 'Counts against the carrier’s Carry stat. Over it, what is worth least for its weight gets dropped.' },
      { label: 'Value', value: def.value, hint: 'Worth of one. For its weight, it decides what an adventurer keeps when its pack is full.', key: use === null && def.gear === undefined },
      ...((def.stack ?? 1) > 1 ? [{ label: 'Stacks', value: `up to ${def.stack}`, hint: 'How many share one pack slot.' }] : []),
      ...(def.category === 'potion' || def.category === 'scroll'
        ? [{ label: 'Hidden blessing', value: 'Copies stack whatever they hide', hint: ITEM_STATE_INFO.mixedStacks }]
        : []),
      ...(def.gear !== undefined || def.category === 'potion'
        ? [
            {
              label: 'Handing over',
              value: 'Gear and potions can pass between packs',
              hint: 'With the Smithy’s Bucket Brigade: when the party reaches a new floor, adventurers pass gear and potions between their packs at the stairs, up to 2 items to each, free of turns. Mid-floor, one can hand an item to an ally standing next to them, which takes a turn. They do it on their own for gear an ally can use better and for surplus they would drop; you can order it from the pack in their details. Scrolls, food and the rest stay with their carrier.',
            },
            {
              label: 'Party stash',
              value: 'Gear and potions can go in the shared stash',
              hint: 'With the Smithy’s Quartermaster’s Cache: the party keeps a shared stash as roomy as all their packs together. Anyone can put gear and potions in, take them out, wear a piece or drink a potion from it, each as a turn and with no ally needing to be near. Putting in and wearing wait for a calm moment; drinking works in a fight. What is left is sold when the party leaves, and a wipe sells it at half price. Scrolls, food and the rest stay in packs.',
            },
          ]
        : []),
      ...(def.gear !== undefined || isAppearanceCategory(def.category)
        ? [
            {
              label: 'States',
              value: def.gear !== undefined ? 'Enchantable · Blessed / Cursed' : 'Unidentified · Blessed / Cursed',
              hint: `${ITEM_STATE_INFO.enchanted} ${ITEM_STATE_INFO.blessed} ${ITEM_STATE_INFO.cursed} ${ITEM_STATE_INFO.unidentified}`,
            },
          ]
        : []),
    ];
  },
});
