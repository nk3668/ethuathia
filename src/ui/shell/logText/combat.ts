/** Log wording for the combat domain's events (`src/sim/combat/`). One entry per event type. */
import { ABILITIES, ARTIFACTS, contractFoes, eliteTierOfTemplates, FEATURE_COMPANION, FEATURE_GROUND_ZONE, FEATURE_GROVE_KEEPERS, findDef, isHatchAbility, ITEMS, monsterDisplayNameOf, MONSTER_TEMPLATES, MONSTERS, STATUSES, TRAPS } from '../../../content';
import {
  boltName as monsterBoltName,
  boltOfDef,
  HIGHLIGHT_BOSS_SLAIN_ID,
  HIGHLIGHT_ELITE_SIGHTED_ID,
  HIGHLIGHT_ELITE_SLAIN_ID,
  HIGHLIGHT_OOD_ID,
  isNearDeathBlow,
} from '../../../sim';
import type { ChronicleEntry, CombatEvent, DroppedLoot, EntityId, EventNames } from '../../../sim';
import { isBossDef } from '../../../sim/combat/boss';
import { defineHighlight, mention } from './types';
import { onFloor } from './types';
import type { LogPart, LogTextRecord, MomentTextRecord, NameOf } from './types';

/** The display name of a content def, or its id. */
function defName(id: string): string {
  return findDef(id)?.name ?? id;
}

/** " (Bully +2 damage)" for the conditional bonuses a blow got (ETH-218), or nothing. */
function bonusTail(bonuses: readonly { source: string; stat: string; amount: number }[] | undefined): string {
  if (bonuses === undefined || bonuses.length === 0) return '';
  return ` (${bonuses.map((b) => `${defName(b.source)} ${b.amount > 0 ? '+' : '−'}${Math.abs(b.amount)} ${b.stat}`).join(', ')})`;
}

/** A blow left an adventurer under a quarter of their HP. */
export const HIGHLIGHT_NEAR_DEATH = defineHighlight({
  id: 'nearDeath',
  label: 'An adventurer is near death',
  description: 'A blow left a party member with less than a quarter of their HP.',
});

/** A rare unique (Ethan) was met (ETH-109). */
export const HIGHLIGHT_RARE_MET = defineHighlight({
  id: 'rareMet',
  label: 'A rare foe is met',
  description: 'The party came across a one-of-a-kind creature that very few runs ever see.',
});

/** An out-of-depth monster was spotted far above its usual depth. */
export const HIGHLIGHT_OOD_SIGHTED = defineHighlight({
  id: HIGHLIGHT_OOD_ID,
  label: 'An out-of-depth monster is spotted',
  description: 'A party member caught sight of a creature prowling far above its usual depth.',
});

/**
 * Who an event is about: a monster as a mention of its kind ("the gloam rat", an Explain link),
 * with its templates when the event names it ("the venomous gloam rat", ETH-117) or by its own
 * name ("Vell the Unbowed"); anyone else by name. `capital` starts the sentence with a capital letter.
 */
export function who(id: EntityId, def: string, nameOf: NameOf, capital = false, names?: EventNames): LogPart[] {
  if (def === FEATURE_GROVE_KEEPERS.id) {
    const name = (names?.[id]?.name ?? 'Grove keeper').toLowerCase();
    return [capital ? 'The ' : 'the ', mention(def, name)];
  }
  if (!MONSTERS.has(def)) return [nameOf(id)];
  const shown = names?.[id];
  const kind = MONSTERS.get(def);
  // A unique's name is proper even when the event or an old moment doesn't say so (ETH-288).
  if (shown?.proper === true || kind.unique === true) return [mention(def, shown?.name ?? kind.name)];
  const name = (shown?.name ?? kind.name).toLowerCase();
  return [capital ? 'The ' : 'the ', mention(def, name)];
}

/** A chronicle moment's `shown` name (ETH-369) as the `names` that `who` reads, under `id`. */
function momentNames(id: EntityId, m: ChronicleEntry): EventNames | undefined {
  return m.shown === undefined ? undefined : { [id]: m.shown };
}

/** The monster of a moment's `ids[0]` as `who` words it: by its `shown` name, else its plain kind. */
function momentWho(id: EntityId, m: ChronicleEntry, nameOf: NameOf): LogPart[] {
  return who(id, m.ids[0] ?? '', nameOf, false, momentNames(id, m));
}

/** An elite in a moment. Without a `shown` name, its def and template ids name it, as before ETH-369. */
function eliteMention(m: ChronicleEntry): LogPart {
  const def = m.ids[0] ?? '';
  const unique = MONSTERS.has(def) && MONSTERS.get(def).unique === true;
  const name = m.shown?.name ?? (unique ? MONSTERS.get(def).name : monsterDisplayNameOf(def, { templates: m.ids.slice(1) }));
  return mention(def, m.shown?.proper === true || unique ? name : `the ${name.toLowerCase()}`);
}

/** What a boss is called after its name: a slay contract's foe (ETH-026) guards no way down, so it is no mini-boss. */
function bossTitle(def: string): string {
  return contractFoes().some((f) => f.monster === def) ? 'a contract’s foe' : 'a mini-boss';
}

/** How a sighting sentence ends: a unique's own wording, "a named foe that keeps its post" for a mini-boss, else a full stop. */
function sightingEnd(def: string): string {
  if (!MONSTERS.has(def)) return '.';
  const d = MONSTERS.get(def);
  if (d.unique !== true) return '.';
  return d.sighting !== undefined ? `${d.sighting}` : ', a named foe that keeps its post.';
}

/** An elite was spotted (ETH-052). */
export const HIGHLIGHT_ELITE_SIGHTED = defineHighlight({
  id: HIGHLIGHT_ELITE_SIGHTED_ID,
  label: 'An elite is spotted',
  description: 'A party member caught sight of a monster with special traits, which carries better loot.',
});

/** An elite fell (ETH-052). */
export const HIGHLIGHT_ELITE_SLAIN = defineHighlight({
  id: HIGHLIGHT_ELITE_SLAIN_ID,
  label: 'An elite is slain',
  description: 'The party killed a monster with special traits and took what it carried.',
});

/** A stratum mini-boss fell (ETH-052), or a slay contract's foe (ETH-026). */
export const HIGHLIGHT_BOSS_SLAIN = defineHighlight({
  id: HIGHLIGHT_BOSS_SLAIN_ID,
  label: 'A mini-boss or contract foe is slain',
  description: 'The party killed a mini-boss that guarded the way down, or the named foe of a slay contract.',
});

/** The first sentence of each trait an elite carries, for its sighting line ("Its bite or sting carries a venom…"). */
function traitSentences(templates: readonly string[] | undefined): string {
  return (templates ?? [])
    .filter((id) => MONSTER_TEMPLATES.has(id) && !MONSTER_TEMPLATES.get(id).tags.includes('omen'))
    .map((id) => MONSTER_TEMPLATES.get(id).description.split(/(?<=\.)\s/)[0] as string)
    .join(' ');
}

/** What a dying monster dropped (ETH-117), as the items log names items: ", dropping Ember blade and Mending draught ×2". */
function dropsText(drops: readonly DroppedLoot[] | undefined): LogPart[] {
  if (drops === undefined || drops.length === 0) return [];
  const parts: LogPart[] = [', dropping '];
  drops.forEach((d, i) => {
    if (i > 0) parts.push(i === drops.length - 1 ? ' and ' : ', ');
    parts.push(d.identified === false ? (d.name ?? 'an unidentified item') : mention(d.item, d.name), d.qty > 1 ? ` ×${d.qty}` : '');
  });
  return parts.filter((p) => p !== '');
}

/** A cause of death as a phrase: a monster, a status, or something unknown. */
function causeText(cause: string): LogPart[] {
  if (TRAPS.has(cause)) return ['killed by a ', mention(cause, TRAPS.get(cause).name.toLowerCase())];
  if (MONSTERS.has(cause)) return ['killed by a ', mention(cause, MONSTERS.get(cause).name.toLowerCase())];
  const def = findDef(cause);
  if (def !== undefined) return ['killed by ', mention(cause, def.name.toLowerCase())];
  return ['dead of their wounds'];
}

/** What a monster's bolt is called ("gob of bog-slime"), or "bolt". */
function boltName(def: string): string {
  const bolt = MONSTERS.has(def) ? boltOfDef(MONSTERS.get(def)) : undefined;
  return bolt === undefined ? 'bolt' : monsterBoltName(bolt);
}

/** A ranged weapon's name for the log ("Shortbow"; item names carry no article in the log). */
function weaponName(def: string): string {
  return ITEMS.has(def) ? ITEMS.get(def).name : 'a ranged weapon';
}

/** " with Shortbow" (an Explain link, as `thrown` links its item), or the monster's bolt, or nothing; `tail` follows a weapon only. */
function withWeapon(weapon: string | undefined, ranged: boolean | undefined, actorDef: string, tail: string): LogPart[] {
  if (weapon !== undefined) return [' with ', mention(weapon, weaponName(weapon)), ...(tail === '' ? [] : [tail])];
  return ranged === true ? [` with a ${boltName(actorDef)}`] : [];
}

export const COMBAT_LOG_TEXT: LogTextRecord<CombatEvent> = {
  attacked: {
    category: 'combat',
    highlight: HIGHLIGHT_NEAR_DEATH,
    // The same test as the sim's chronicle rule, so the log and the chronicle agree (ETH-120).
    highlightWhen: isNearDeathBlow,
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true, e.names),
      e.weapon === undefined ? ' hits ' : ' shoots ',
      ...who(e.target, e.targetDef, nameOf, false, e.names),
      ...withWeapon(e.weapon, e.ranged, e.actorDef, ''),
      ` for ${e.damage} (${e.hp}/${e.maxHp} HP left)${bonusTail(e.bonuses)}.`,
    ],
  },
  missed: {
    category: 'combat',
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true, e.names),
      e.weapon === undefined ? ' misses ' : ' shoots at ',
      ...who(e.target, e.targetDef, nameOf, false, e.names),
      ...withWeapon(e.weapon, e.ranged, e.actorDef, ' and misses'),
      '.',
    ],
  },
  // "Mira throws Thunderpod at the gloam rat." (ETH-195; item names carry no article elsewhere in the log either: "quaffs Mending draught")
  thrown: {
    category: 'combat',
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true, e.names),
      ' throws ',
      mention(e.item, e.name),
      ' at ',
      ...who(e.target, e.targetDef, nameOf, false, e.names),
      '.',
    ],
  },
  companionJoined: {
    category: 'combat',
    text: (e) => [mention(FEATURE_COMPANION.id, e.name), ' joins the party’s side.'],
  },
  companionLeft: {
    category: 'combat',
    text: (e) => [mention(FEATURE_COMPANION.id, e.name), ' leaves.'],
  },
  // A monster's death. A party member's is the run domain's `fell` line.
  died: {
    category: 'combat',
    // "The venomous gloam rat dies, dropping an Ember blade." / "Vell the Unbowed dies." (ETH-117)
    text: (e, nameOf) => e.companion !== undefined ? [mention(FEATURE_COMPANION.id, e.name), ' falls.'] : [
      ...(e.proper === true ? [mention(e.def, e.name)] : ['The ', mention(e.def, e.name.toLowerCase())]),
      ...(eliteTierOfTemplates(e.templates) > 0 ? [', an elite,'] : isBossDef(e.def) ? [`, ${bossTitle(e.def)},`] : []),
      e.def === 'feature.grove_keepers' ? ' falls' : ' dies',
      ...(MONSTERS.has(e.def) && MONSTERS.get(e.def).deathNote !== undefined ? [MONSTERS.get(e.def).deathNote as string] : []),
      ...(e.killer === null || TRAPS.has(e.cause)
        ? [', ', ...causeText(e.cause)]
        : STATUSES.has(e.cause)
          ? [' from ', mention(e.cause, STATUSES.get(e.cause).name), ' inflicted by ', ...who(e.killer, e.killerDef ?? '', nameOf, false, e.names)]
          : []),
      ...dropsText(e.drops),
      '.',
    ],
  },
  killed: {
    category: 'combat',
    // Already said by `died` (a monster) or by the killing blow's `attacked` line and the run
    // domain's `fell` (an adventurer). This event is for trackers (kills, Trophies) and the Codex.
    quiet: true,
    text: (e, nameOf) => [...who(e.killer, e.killerDef, nameOf, true, e.names), ' kills ', ...who(e.victim, e.victimDef, nameOf, false, e.names), '.'],
  },
  monsterSighted: {
    category: 'discovery',
    highlight: HIGHLIGHT_OOD_SIGHTED,
    highlightWhen: (e) => e.ood === true,
    text: (e, nameOf) => [
      `${nameOf(e.actor)} spots `,
      ...who(e.monster, e.def, nameOf, false, e.names),
      e.ood === true
        ? ' — far above its usual depth!'
        : eliteTierOfTemplates(e.templates) > 0
          ? `, an elite${e.asleep === true ? ', asleep' : ''}. ${traitSentences(e.templates)}`
          : e.asleep === true && sightingEnd(e.def) === '.'
            ? ', asleep.'
            : sightingEnd(e.def),
    ],
  },
  // A sleeper woke (ETH-097): "The gloam rat wakes as Mira passes too close, and 2 of its kin with it."
  monsterWoke: {
    category: 'combat',
    text: (e, nameOf) => {
      if (e.cause === 'zone') {
        return [
          mention(FEATURE_GROUND_ZONE.id, e.zoneName),
          ' wakes ',
          ...who(e.monster, e.def, nameOf, false, e.names),
          e.kin === 1 ? ' and its packmate!' : e.kin > 1 ? ' and its packmates!' : '!',
        ];
      }
      const cause =
        e.cause === 'proximity' && e.by !== undefined
          ? ` as ${nameOf(e.by)} passes too close`
          : e.cause === 'clatter'
            ? ' at the clatter of a trap'
            : e.cause === 'noise'
            ? ' at the noise of the fight'
            : e.cause === 'damage'
              ? ' under the blow'
              : e.cause === 'ally'
                ? ' as its kin stir'
                : '';
      const kin = e.kin > 0 ? `, and ${e.kin} of its kin with it` : '';
      return [...who(e.monster, e.def, nameOf, true, e.names), ` wakes${cause}${kin}.`];
    },
  },
  // The party's rally on a boss or a tier 2 elite (ETH-238): "Rallying on Foreman Dunmarrow: waiting for Mira."
  bossRally: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => {
      const foe = who(e.foe, e.def, nameOf, false, e.names);
      const other = e.other === undefined ? '' : nameOf(e.other);
      switch (e.phase) {
        case 'gather':
          return ['Rallying on ', ...foe, e.other === undefined ? ': the party is in place.' : `: waiting for ${other}.`];
        case 'engaged':
          return ['The party is gathered: taking on ', ...foe, ' together.'];
        case 'gaveUp':
          return ['Rally on ', ...foe, ` gave up after ${e.turns ?? 0} turns: engaging with whoever is here.`];
        case 'calledOff':
          return ['Rally on ', ...foe, e.other === undefined ? ' called off: nowhere left to hold back.' : ` called off: ${other} is under attack.`];
      }
    },
  },
  // A blow on a sleeper (ETH-097): "Mira strikes the gloam rat in its sleep: the blow always hits and does double damage."
  ambushStrike: {
    category: 'combat',
    text: (e, nameOf) => [
      `${nameOf(e.actor)} strikes `,
      ...who(e.target, e.targetDef, nameOf, false, e.names),
      ' in its sleep: the blow always hits and does double damage.',
    ],
  },
  // An ability used (ETH-037): "Mira casts Mend on Bram.", "Bram uses Shield Bash on the gloam rat.", "Mira casts Mending Circle on 3 allies."
  abilityUsed: {
    category: 'combat',
    // A hatch is told by its own `hatched` line, which names only what is in sight (ETH-416). Unseen casts stay quiet (ETH-422).
    quietWhen: (e) => e.visible === false || (ABILITIES.has(e.ability) && isHatchAbility(ABILITIES.get(e.ability))),
    text: (e, nameOf) => {
      const def = ABILITIES.has(e.ability) ? ABILITIES.get(e.ability) : undefined;
      const others = e.targets.filter((t) => t !== e.actor);
      const zoneEffect = def?.effects.find((entry) => entry.effect.kind === 'createZone')?.effect;
      const zoneAffects = zoneEffect?.kind === 'createZone' ? zoneEffect.affects : undefined;
      const groupNoun =
        def?.target === 'tile'
          ? zoneAffects === 'foes'
            ? 'foes'
            : zoneAffects === 'both'
              ? 'creatures'
              : 'allies'
          : def?.target === 'enemiesAround' || def?.target === 'enemy'
            ? 'foes'
            : 'allies';
      const onWhom: LogPart[] =
        e.targets.length === 1 && others.length === 1
          ? [' on ', ...(e.targetDef === undefined ? [nameOf(others[0] as EntityId)] : who(others[0] as EntityId, e.targetDef, nameOf, false, e.names))]
          : e.targets.length > 1
            ? [` on ${e.targets.length} ${groupNoun}`]
            : [];
      return [...who(e.actor, e.actorDef, nameOf, true, e.names), ` ${(def?.mp ?? 0) > 0 ? 'casts' : 'uses'} `, mention(e.ability, def?.name), ...onWhom, '.'];
    },
  },
  // A monster ran out of MP (ETH-228): "The Grave cantor's bone-knit falters: it is spent."
  monsterSpent: {
    category: 'combat',
    text: (e, nameOf) => {
      const name = ABILITIES.has(e.ability) ? ABILITIES.get(e.ability).name : 'chant';
      return [...who(e.actor, e.actorDef, nameOf, true, e.names), `’s ${name.charAt(0).toLowerCase()}${name.slice(1)} falters: it is spent.`];
    },
  },
  // A legendary's effect (ETH-351), in the words of its own def: "Bram’s Cinderfork forks across to the ash rat."
  legendaryFired: {
    category: 'combat',
    text: (e, nameOf) => {
      const def = ARTIFACTS.has(e.artifact) ? ARTIFACTS.get(e.artifact) : undefined;
      const line = def?.legendary?.line ?? `{name}’s ${defName(e.artifact)} answers.`;
      return line.split(/(\{name\}|\{other\}|\{item\})/).flatMap((piece): LogPart[] => {
        if (piece === '{name}') return who(e.actor, e.actorDef, nameOf, true, e.names);
        if (piece === '{other}') return e.other === undefined || e.otherDef === undefined ? ['another foe'] : who(e.other, e.otherDef, nameOf, false, e.names);
        return piece === '' ? [] : [piece];
      });
    },
  },
  // An item's save (ETH-351): "Hushcord parts a knot: Bram stays standing on 30 HP. Its save is used up."
  fatalSaved: {
    category: 'combat',
    text: (e, nameOf) => [mention(e.artifact, defName(e.artifact)), ` parts a knot: ${nameOf(e.actor)} stays standing on ${e.hp} HP. Its save is used up.`],
  },
  // A triggered ability fired by itself (ETH-037): "Bram’s Last Bastion keeps an ally on their feet."
  abilityTriggered: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => {
      const def = ABILITIES.has(e.ability) ? ABILITIES.get(e.ability) : undefined;
      const tail =
        def?.trigger === 'allyWouldFall' ? ' keeps an ally on their feet.' : def?.trigger === 'selfWouldFall' ? ' keeps them on their feet.' : ' answers the kill.';
      return [`${nameOf(e.actor)}’s `, mention(e.ability, def?.name), tail];
    },
  },
  // A kill shortened a cooldown (ETH-218): "Mira’s Shield Bash is 3 turns closer to ready after the kill."
  cooldownCut: {
    category: 'combat',
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true),
      '’s ',
      mention(e.ability, ABILITIES.has(e.ability) ? ABILITIES.get(e.ability).name : undefined),
      e.source !== undefined
        ? e.left === 0
          ? ` is ready again (${defName(e.source)}).`
          : ` is ${e.turns} ${e.turns === 1 ? 'turn' : 'turns'} closer to ready (${defName(e.source)}).`
        : e.left === 0
          ? ' is ready again after the kill.'
          : ` is ${e.turns} ${e.turns === 1 ? 'turn' : 'turns'} closer to ready after the kill.`,
    ],
  },
  // An effect gave MP back (ETH-203): "Mira regains 7 MP (Clarity)."
  mpRestored: {
    category: 'combat',
    text: (e, nameOf) => [...who(e.actor, e.actorDef, nameOf, true), ` regains ${e.amount} MP (${defName(e.source)}).`],
  },
  // A conditional bonus changed an ability's amount (ETH-218): "Mira’s Mend gains +3 healing (Triage)."
  bonusApplied: {
    category: 'combat',
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true),
      '’s ',
      mention(e.ability, ABILITIES.has(e.ability) ? ABILITIES.get(e.ability).name : undefined),
      e.amount >= 0 ? ` gains +${e.amount} ${e.stat} (${defName(e.source)}).` : ` loses ${Math.abs(e.amount)} ${e.stat} (${defName(e.source)}).`,
    ],
  },
  pushedBack: {
    category: 'combat',
    text: (e, nameOf) => {
      const subject = who(e.actor, e.actorDef, nameOf, true, e.names);
      return [...subject, e.tiles === 0 ? ' holds its ground.' : ` is knocked back ${e.tiles} ${e.tiles === 1 ? 'tile' : 'tiles'}.`];
    },
  },
  // A monster brought out another (ETH-416). Whichever of the two is out of sight goes unnamed.
  hatched: {
    category: 'combat',
    text: (e, nameOf) => {
      const brood = e.broodDef !== undefined && MONSTERS.has(e.broodDef) ? MONSTERS.get(e.broodDef).name : undefined;
      const young: LogPart[] = brood === undefined || e.broodDef === undefined ? ['something'] : [`${/^[aeiou]/i.test(brood) ? 'an' : 'a'} `, mention(e.broodDef, brood)];
      if (e.actor === undefined || e.actorDef === undefined) {
        const [article, ...rest] = young;
        return [`${String(article).charAt(0).toUpperCase()}${String(article).slice(1)}`, ...rest, ' hatches.'];
      }
      // The approved line names the kind as the Codex does ("The Husk nurse"); an elite's own name stands.
      const kind = MONSTERS.has(e.actorDef) ? MONSTERS.get(e.actorDef).name : undefined;
      const user = who(e.actor, e.actorDef, nameOf, true, e.names).map((part) =>
        kind !== undefined && typeof part !== 'string' && 'label' in part && part.label === kind.toLowerCase() ? mention(e.actorDef as string, kind) : part,
      );
      return [...user, ' hatches ', ...young, '.'];
    },
  },
  pulled: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => {
      const subject = who(e.actor, e.actorDef, nameOf, true, e.names);
      const puller: LogPart[] = e.byDef === undefined ? ['something in the dark'] : who(e.by, e.byDef, nameOf, false, e.names);
      if (e.tiles === 0) {
        const lead: LogPart[] = e.byDef === undefined ? ['Something in the dark'] : who(e.by, e.byDef, nameOf, true, e.names);
        return [...lead, ' can’t pull ', ...who(e.actor, e.actorDef, nameOf, false, e.names), '.'];
      }
      return [...subject, ` is dragged ${e.tiles} ${e.tiles === 1 ? 'tile' : 'tiles'} toward `, ...puller, '.'];
    },
  },
  recovered: { category: 'combat', quiet: true, text: (e, nameOf) => `${nameOf(e.actor)} catches their breath (+${e.amount} HP).` },
  fleeFailed: {
    category: 'combat',
    text: (e, nameOf) => [`${nameOf(e.actor)} tries to break away, but `, ...who(e.enemy, e.enemyDef, nameOf, false, e.names), ` holds them back (Flee ${e.chance}%).`],
  },
  guarded: {
    category: 'combat',
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef, nameOf, true, e.names),
      ' steps in to guard ',
      ...who(e.protected, e.protectedDef, nameOf, false, e.names),
      ' from ',
      ...who(e.attacker, e.attackerDef, nameOf, false, e.names),
      '.',
    ],
  },
  corpseConsumed: {
    category: 'combat',
    text: (e, nameOf) => [
      `${nameOf(e.actor)} consumes `,
      ...(e.proper === true ? [mention(e.monsterDef, e.monsterName)] : ['the ', mention(e.monsterDef, e.monsterName.toLowerCase())]),
      `’s remains, restoring ${e.healed} HP.`,
    ],
  },
  zoneCreated: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e) => [
      mention(FEATURE_GROUND_ZONE.id, e.name),
      ` covers the ground for ${e.turns} ${e.turns === 1 ? 'turn' : 'turns'}.`,
    ],
  },
  zoneExpired: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e) => [mention(FEATURE_GROUND_ZONE.id, e.name), ' fades away.'],
  },
};

/** How the combat domain's chronicle moments read (ETH-120). */
export const COMBAT_MOMENT_TEXT: MomentTextRecord = {
  nearDeath: {
    kind: HIGHLIGHT_NEAR_DEATH,
    category: 'combat',
    // "Mira was left with 2 HP by the gloam rat on floor 3."
    // An item's save (ETH-351) reads "Hushcord saved Mira from death on floor 19."
    text: (m, nameOf) =>
      ARTIFACTS.has(m.ids[0] ?? '')
        ? [mention(m.ids[0] as string, ARTIFACTS.get(m.ids[0] as string).name), ` saved ${nameOf(m.actors[0] ?? 0)} from death${onFloor(m.depth)}.`]
        : [`${nameOf(m.actors[0] ?? 0)} was left with ${m.amount ?? 0} HP by `, ...momentWho(m.actors[1] ?? 0, m, nameOf), `${onFloor(m.depth)}.`],
  },
  rareMet: {
    kind: HIGHLIGHT_RARE_MET,
    category: 'discovery',
    // "Mira met Ethan on floor 3."
    text: (m, nameOf) => [`${m.actors[0] === undefined ? 'The party' : nameOf(m.actors[0])} met `, ...momentWho(m.actors[1] ?? 0, m, nameOf), `${onFloor(m.depth)}.`],
  },
  // "Mira spotted the venomous gloam rat, an elite, on floor 3."
  eliteSighted: {
    kind: HIGHLIGHT_ELITE_SIGHTED,
    category: 'discovery',
    text: (m, nameOf) => [
      `${m.actors[0] === undefined ? 'The party' : nameOf(m.actors[0])} spotted `,
      eliteMention(m),
      `, an elite${onFloor(m.depth)}.`,
    ],
  },
  // "Mira felled the venomous gloam rat, an elite, on floor 3."
  eliteSlain: {
    kind: HIGHLIGHT_ELITE_SLAIN,
    category: 'combat',
    text: (m, nameOf) => [
      `${m.actors[0] === undefined ? 'The party' : nameOf(m.actors[0])} felled `,
      eliteMention(m),
      `, an elite${onFloor(m.depth)}.`,
    ],
  },
  // "Mira slew Foreman Dunmarrow, a mini-boss, on floor 4."; a contract's foe is called that.
  bossSlain: {
    kind: HIGHLIGHT_BOSS_SLAIN,
    category: 'combat',
    text: (m, nameOf) => [
      `${m.actors[0] === undefined ? 'The party' : nameOf(m.actors[0])} slew `,
      mention(m.ids[0] ?? '', monsterDisplayNameOf(m.ids[0] ?? '')),
      `, ${bossTitle(m.ids[0] ?? '')}${onFloor(m.depth)}.`,
    ],
  },
  oodSighted: {
    kind: HIGHLIGHT_OOD_SIGHTED,
    category: 'discovery',
    // "Mira spotted the basalt giant far above its usual depth on floor 5."
    text: (m, nameOf) => [
      `${m.actors[0] === undefined ? 'The party' : nameOf(m.actors[0])} spotted `,
      ...momentWho(m.actors[1] ?? 0, m, nameOf),
      ` far above its usual depth${onFloor(m.depth)}.`,
    ],
  },
};
