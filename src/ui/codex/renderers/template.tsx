/** Codex view of monster templates (ETH-117): the variants a monster can come in, such as Venomous or Swift. */
import { BONUS_SECTIONS, eliteLootText, HOARDING_TEMPLATE_ID, MONSTER_TEMPLATES, ROLE_INFO } from '../../../content';
import type { MonsterTemplateDef } from '../../../content';
import { defineCodexRenderer } from '../types';
import { abilityRows } from './monsterAbilityRows';
import { bundleText, changeText } from './status';

/** Its stat changes and traits in words: "Speed ×1.3", "on a hit: applies Poisoned for 4 turns to the other". */
function effectText(def: MonsterTemplateDef): string {
  const parts: string[] = [];
  for (const [stat, value] of Object.entries(def.stats?.add ?? {})) parts.push(changeText(stat, 'add', value));
  for (const [stat, value] of Object.entries(def.stats?.mul ?? {})) parts.push(changeText(stat, 'mul', value));
  if (def.bundle !== undefined) parts.push(bundleText(def.bundle));
  return parts.length > 0 ? parts.join('; ') : 'No change to its numbers';
}

function foundOn(def: MonsterTemplateDef): string {
  if (def.section !== undefined && BONUS_SECTIONS.has(def.section)) return `Only in the ${BONUS_SECTIONS.get(def.section).name}`;
  return def.families === undefined ? 'Any monster' : def.families.map((f) => f.replace(/_/g, ' ')).join(', ');
}

export default defineCodexRenderer({
  registry: MONSTER_TEMPLATES,
  label: 'Monster variants',
  order: 31,
  hint: 'See a monster that carries it.',
  fields: (def) => [
    { label: 'Name', value: [def.prefix, '…', def.suffix].filter((p) => p !== undefined).join(' '), hint: 'How it changes the monster’s name.' },
    { label: 'Effect', value: effectText(def), hint: 'What it adds to the monster, at full strength.', key: true },
    ...(def.role === undefined
      ? []
      : [{ label: 'Fights as', value: ROLE_INFO[def.role].name, hint: ROLE_INFO[def.role].description, key: true }]),
    ...abilityRows(def.abilities ?? []),
    {
      label: 'Threat',
      value: `×${def.threatMul}`,
      hint: 'Multiplies the monster’s threat, so killing it is worth more Trophies and XP.',
      key: true,
    },
    {
      label: 'Better loot',
      value: `Tier ${def.lootTier}: ${eliteLootText(def.lootTier)}${def.id === HOARDING_TEMPLATE_ID ? ' It always carries one extra find as well.' : ''}`,
      hint: 'A monster with this trait is an elite, drawn on the map with a short underline under its letter. The highest tier among its traits sets what it carries and drops where it dies, unidentified. Return-trip surges, respawn waves, and reinforcing groups never roll shared or dungeon-exclusive artifacts. Tier 0 is the plain table.',
      key: true,
    },
    {
      label: 'Found on',
      value: foundOn(def),
      hint: 'The kinds of monster it can appear on.',
    },
  ],
});
