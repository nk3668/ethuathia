/**
 * How a monster's rule set reads in the Codex, from the rule actions it can take. The role rule
 * sets list every spell rule (a rule is skipped by a monster with no such ability), so a phrase
 * about a spell is only given when the monster has an ability of that kind.
 */
import { ABILITIES, isBlastAbility, isBoltAbility, isCleanseAbility, isHatchAbility, isHexAbility, isSpurAbility, isWardAbility, isZoneAbility, monsterAbilityIds, monsterRules } from '../../content';
import type { AbilityDef, MonsterDef } from '../../content';

/** The phrase for each rule action, and the ability kind it needs (none: the rule alone is enough). */
const PHRASES: readonly { action: string; text: string; needs?: (a: AbilityDef) => boolean }[] = [
  { action: 'act.hold_still', text: 'hangs still until it is hurt or sees an adventurer close by' },
  { action: 'act.flee', text: 'runs when badly hurt' },
  { action: 'act.hatch', text: 'hatches help in a fight', needs: isHatchAbility },
  { action: 'act.mend_ally', text: 'mends hurt kin', needs: (a) => a.abilityTags.includes('heal') },
  { action: 'act.bolster_ally', text: 'spurs on kin in a fight', needs: isSpurAbility },
  { action: 'act.cast_bolt', text: 'attacks from range', needs: isBoltAbility },
  { action: 'act.blast_area', text: 'blasts a spread of adventurers', needs: isBlastAbility },
  { action: 'act.hex_foe', text: 'hexes an adventurer from afar', needs: isHexAbility },
  { action: 'act.ward_ally', text: 'shields kin in a fight', needs: isWardAbility },
  { action: 'act.absolve_ally', text: 'frees kin of curses and holds', needs: isCleanseAbility },
  { action: 'act.lay_zone', text: 'lays a lasting cloud or patch over adventurers', needs: isZoneAbility },
  { action: 'act.keep_distance', text: 'keeps its distance while its spell recovers', needs: (a) => isBlastAbility(a) || isHexAbility(a) || isZoneAbility(a) },
  { action: 'act.fall_back', text: 'steps back out of reach' },
  { action: 'act.attack_adjacent', text: 'fights whoever is next to it' },
  { action: 'act.surround', text: 'spreads out around its prey' },
  { action: 'act.approach_enemy', text: 'closes in on adventurers it sees' },
  { action: 'act.hang_back', text: 'hangs back behind its kin' },
  { action: 'act.wander', text: 'roams otherwise' },
];

export function behaviorText(def: MonsterDef): string {
  const actions = new Set(monsterRules(def).map((r) => r.action.id));
  const abilities = monsterAbilityIds(def).filter((id) => ABILITIES.has(id)).map((id) => ABILITIES.get(id));
  const parts = PHRASES.filter((p) => actions.has(p.action) && (p.needs === undefined || abilities.some(p.needs))).map((p) => p.text);
  const text = parts.join(', ');
  return text === '' ? 'Keeps to itself' : text.charAt(0).toUpperCase() + text.slice(1);
}