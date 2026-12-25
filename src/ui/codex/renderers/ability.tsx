/** Codex view of class abilities (ETH-037): what one does, whom it aims at, what it costs and when the AI uses it. */
import { ABILITIES, abilityTagsText, ITEMS, MONSTER_TEMPLATES, MONSTERS, scaleText, unreachedContent, usedWhenText } from '../../../content';
import type { AbilityDef, AbilityEffect } from '../../../content';
import { defineCodexRenderer } from '../types';
import { effectText } from './status';

const TARGET_TEXT: Readonly<Record<NonNullable<AbilityDef['target']>, string>> = {
  self: 'Yourself',
  ally: 'One ally in reach',
  fallenAlly: 'One adjacent fallen ally',
  alliesAround: 'Every ally around you',
  enemy: 'One foe in reach',
  enemiesAround: 'Every foe around you',
  tile: 'A tile in sight',
};

const TRIGGER_TEXT: Readonly<Record<NonNullable<AbilityDef['trigger']>, string>> = {
  kill: 'When the holder kills a foe',
  allyWouldFall: 'When any lethal damage would drop an ally within reach (a blow, a poison tick)',
  selfWouldFall: 'When any lethal damage would drop the holder (a blow, a poison tick), even while Stunned or Silenced',
};

/** One effect entry in words: "heals 3 plus half of Wits (to the target)". */
function entryText(e: AbilityEffect): string {
  const base = effectText(e.effect);
  const spread = e.spread === undefined ? '' : ` (varies by up to ${e.spread})`;
  const scale = e.scale === undefined ? '' : ` ${scaleText(e.scale)}`;
  const toTarget =
    e.effect.to === 'other' && e.effect.kind !== 'pushBack' && e.effect.kind !== 'pull' && e.effect.kind !== 'createZone'
      ? e.splashOnly === true
        ? ' (to every other foe around the target, not the target itself)'
        : ' (to the target)'
      : '';
  return `${base}${scale}${spread}${toTarget}`;
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** The blow in words: "A ranged attack with your weapon, +2 accuracy, +2 damage". */
function strikeText(strike: NonNullable<AbilityDef['strike']>): string {
  const changes = [
    ...(strike.accuracy === undefined || strike.accuracy === 0 ? [] : [`${signed(strike.accuracy)} accuracy`]),
    ...(strike.damage === undefined || strike.damage === 0 ? [] : [`${signed(strike.damage)} damage`]),
  ];
  const how = strike.weapon === 'natural' ? 'A ranged attack with its own accuracy and damage' : `A ${strike.weapon} attack with your weapon`;
  return `${how}${changes.length === 0 ? '' : `, ${changes.join(', ')}`}`;
}

/** The monsters and templates that have the ability (ETH-228). */
function usersOf(id: string): string[] {
  const unreached = unreachedContent();
  // An ability the party can meet doesn't name a monster it can't yet (ETH-414).
  const named = (m: string) => unreached.has(id) || !unreached.has(m);
  return [
    ...MONSTERS.all().filter((m) => m.abilities?.includes(id) === true && named(m.id)).map((m) => m.name),
    ...MONSTER_TEMPLATES.all().filter((t) => t.abilities?.includes(id) === true).map((t) => `${t.prefix ?? t.suffix ?? t.name} monsters`),
  ];
}

function costText(def: AbilityDef): string {
  const parts: string[] = [];
  if (def.mp !== undefined && def.mp > 0) parts.push(`${def.mp} MP`);
  if (def.reagent !== undefined) parts.push(`1 ${ITEMS.has(def.reagent) ? ITEMS.get(def.reagent).name : def.reagent}`);
  parts.push(def.cooldown === 0 ? 'no cooldown' : `${def.cooldown}-turn cooldown`);
  return parts.join(', ');
}

export default defineCodexRenderer({
  registry: ABILITIES,
  label: 'Abilities',
  order: 12,
  hint: 'Take a class that has it into the dungeon and see it used.',
  group: (def) => abilityTagsText(def.abilityTags.slice(0, 1)),
  fields: (def) => [
    { label: 'Tags', value: abilityTagsText(def.abilityTags), hint: 'What tactics such as Healer or Controller look for.', key: true },
    ...(def.trigger === undefined
      ? [{ label: 'Aims at', value: TARGET_TEXT[def.target ?? 'self'], hint: 'Who the ability is used on.', key: true }]
      : [{ label: 'Fires', value: TRIGGER_TEXT[def.trigger], hint: 'A triggered ability is never chosen: it fires by itself, once off cooldown. It does nothing while its holder is Silenced (cannot use abilities) or Stunned.', key: true }]),
    { label: 'Cost', value: costText(def), hint: 'Cooldowns count the user’s own turns. MP comes back slowly, faster while resting.', key: true },
    ...(def.range === undefined
      ? []
      : [
          {
            label: 'Range',
            value: def.range === 'weapon' ? 'The wielded weapon’s' : `${def.range} ${def.range === 1 ? 'tile' : 'tiles'}`,
            hint: 'Tiles away, diagonals count one.',
          },
        ]),
    ...(def.radius === undefined
      ? []
      : [{ label: 'Radius', value: def.radius === 'sight' ? 'Everyone in sight' : `${def.radius} tiles`, hint: 'How far around the user or target it reaches.' }]),
    ...(def.strike === undefined ? [] : [{ label: 'Weapon blow', value: strikeText(def.strike), hint: 'Hits and misses like an ordinary attack, then the effects follow.', key: true }]),
    ...(def.effects.length === 0 ? [] : [{ label: 'Effects', value: def.effects.map(entryText).join('; '), hint: 'In the order they happen.', key: true }]),
    ...(def.intercept === undefined ? [] : [{ label: 'Saves', value: `Leaves ${def.trigger === 'selfWouldFall' ? 'the holder' : 'the ally'} at ${def.intercept.leaveAt} HP`, hint: 'The blow is cut down so they stay on their feet.' }]),
    ...(def.oncePerFloor === true ? [{ label: 'Limit', value: 'Once on each floor', hint: 'On top of the cooldown, it works once per floor.' }] : []),
    ...(usersOf(def.id).length === 0 ? [] : [{ label: 'Used by', value: usersOf(def.id).join(', '), hint: 'The monsters and monster variants that have this ability.' }]),
    ...(def.trigger === undefined ? [{ label: 'Used when', value: usedWhenText(def.useWhen), hint: 'The conditions the AI checks before using it on its own.' }] : []),
  ],
});
