/**
 * Codex view of monsters (ETH-060, ETH-091): their numbers, their role (ETH-040), where they live,
 * how they behave, and their lore and drops. Revealed in kill-count tiers:
 * - 1 kill (`killTiersFor(def).basics`): basic stats (Role, HP, Damage, Speed, Found on).
 * - 10 kills (`killTiersFor(def).stats`): full stats (Accuracy, Evasion, Armor, abilities,
 *   Threat, Crowds, Behavior, Variants met).
 * - 50 kills (`killTiersFor(def).lore`): full lore (`def.description`) and drops (`Drops`).
 */
import { BONUS_SECTIONS, CONTRACTS, eliteLootText, FAMILIES, killTiersFor, MINI_BOSS_LOOT_TIER, MONSTER_TRIAL_CHAMPION, MONSTERS, rareTierNote, ROLE_INFO, STRATA, TRIAL_CHAMPION_ABOVE, TRIAL_FRAGMENTS, TRIAL_MASTERY, TRIAL_XP_PER_DEPTH } from '../../../content';
import type { MonsterDef } from '../../../content';
import { FOE_LOOT_TIER, trophiesForKill } from '../../../sim';
import { defineCodexRenderer } from '../types';
import type { CodexField } from '../types';
import { VariantsMet } from '../VariantsMet';
import { behaviorText } from '../behaviorText';
import { abilityRows } from './monsterAbilityRows';
import { bundleText, effectText } from './status';

function dangerText(def: MonsterDef): string {
  return def.danger.max >= 99 ? `Danger ${def.danger.min}+` : `Danger ${def.danger.min}–${def.danger.max}`;
}

/** The stratum of the slay contract (ETH-026) that names `def` as its foe, or `undefined`. */
const contractStratum = (def: MonsterDef): string | undefined => CONTRACTS.all().find((c) => c.foe?.monster === def.id)?.foe?.stratum;

/** Where a unique stands: the stratum whose last floor it guards (ETH-041), its contract's (ETH-026), else a generic line. */
function postText(def: MonsterDef): string {
  if (def.rare !== undefined) return `Very rarely (about ${Math.round(def.rare.chance * 100)}% of runs), on any floor from ${def.rare.depth.min} down.`;
  const contract = contractStratum(def);
  if (contract !== undefined) return `Only while its contract is taken, somewhere in ${STRATA.get(contract).name.replace(/^The /, 'the ')}.`;
  const stratum = STRATA.all().find((s) => s.miniBoss?.monster === def.id);
  return stratum === undefined ? 'Placed by hand.' : `Guards the last floor of ${stratum.name}.`;
}

/** Where a section's own monster is found (ETH-387): its Danger band says nothing about that. */
function sectionField(section: string, minKills: number): CodexField {
  const name = BONUS_SECTIONS.has(section) ? BONUS_SECTIONS.get(section).name : section;
  return {
    label: 'Found on',
    value: `Only in the ${name}; grows with the floor`,
    hint: 'It is met in that Reach and nowhere else. The deeper the floor, the stronger it is: the numbers here are the ones it starts from.',
    minKills,
  };
}

/** The ground a monster leaves where it falls, in words (ETH-414). */
function deathZoneText({ name, radius, turns, effects }: NonNullable<MonsterDef['onDeath']>): string {
  const lasts = `${turns} ${turns === 1 ? 'turn' : 'turns'}`;
  return `Leaves ${name}: radius ${radius}, ${lasts}. On adventurers inside, it ${effects.map(effectText).join(' and ')}.`;
}

function dropsText(def: MonsterDef): string {
  const trophies = trophiesForKill(def.threat);
  const trophyWord = trophies === 1 ? '1 Trophy' : `${trophies} Trophies`;
  // A section's own monster is scaled to the floor, so it pays at least what its own threat does (ETH-387).
  const kill = def.section === undefined ? `${trophyWord} on kill` : `At least ${trophyWord} on kill`;
  const band = def.section === undefined ? ` (${dangerText(def).toLowerCase()})` : '';
  if (def.id === MONSTER_TRIAL_CHAMPION.id) return `${kill}; it carries no gear.`;
  return `${kill}; variant and elite kin drop carried floor loot${band}.`;
}

export default defineCodexRenderer({
  registry: MONSTERS,
  label: 'Monsters',
  order: 30,
  hint: 'See or slay one in the dungeon.',
  killTiers: (def) => {
    const tiers = killTiersFor(def);
    return [
      { kills: tiers.basics, label: 'basics' },
      { kills: tiers.stats, label: 'full stats' },
      { kills: tiers.lore, label: 'lore and drops' },
    ];
  },
  loreKills: (def) => killTiersFor(def).lore,
  tierNote: rareTierNote,
  group: (def) => (FAMILIES.has(def.family) ? FAMILIES.get(def.family).plural : 'Other'),
  fields: (def) => {
    const tiers = killTiersFor(def);
    return [
      { label: 'Family', value: FAMILIES.has(def.family) ? FAMILIES.get(def.family).name : def.family, hint: 'The kind of creature it is. Dungeons favor some families over others.', minKills: tiers.basics },
      { label: 'Role', value: ROLE_INFO[def.role].name, hint: def.rules === undefined ? ROLE_INFO[def.role].description : 'Fights its own way: see Behavior.', key: true, minKills: tiers.basics },
      { label: 'HP', value: def.stats.hp, hint: 'Hit points when unhurt.', key: true, minKills: tiers.basics },
      {
        label: 'Damage',
        value: `1–3 + ${def.stats.damage}`,
        hint: 'What a blow that lands does, before the target’s armor (never below 1).',
        key: true,
        minKills: tiers.basics,
      },
      { label: 'Accuracy', value: def.stats.accuracy, hint: 'Each point adds 5% to its chance to hit, against your evasion.', minKills: tiers.stats },
      { label: 'Evasion', value: def.stats.evasion, hint: 'Each point takes 5% off your chance to hit it.', minKills: tiers.stats },
      { label: 'Armor', value: def.stats.armor, hint: 'Softens each physical blow that lands on it (8 armor halves damage, minimum 1).', minKills: tiers.stats },
      { label: 'Speed', value: def.stats.speed, hint: 'Energy gained each tick; 100 acts once a turn.', key: true, minKills: tiers.basics },
      ...(def.stats.mp === undefined
        ? []
        : [
            {
              label: 'Magic',
              value: `${def.stats.mp} MP`,
              hint: 'What its abilities spend. It starts full, and recovers slowly only while no enemy is in sight, so a healer runs dry in a long fight.',
              minKills: tiers.stats,
            },
          ]),
      ...abilityRows(def.abilities ?? [], tiers.stats),
      ...(def.bundle === undefined
        ? []
        : [{ label: 'Traits', value: bundleText(def.bundle), hint: 'Innate abilities and passives of this kind.', minKills: tiers.stats }]),
      ...(def.onDeath === undefined
        ? []
        : [
            {
              label: 'When it dies',
              value: deathZoneText(def.onDeath),
              hint: 'Ground left where it falls, however it dies. It acts each turn on the adventurers in it, never on other monsters, and they step out by themselves when free to move.',
              minKills: tiers.stats,
            },
          ]),
      ...(def.unique === true
        ? [
            { label: 'Named foe', value: 'Yes', hint: 'One of a kind: it stands only once in a run, called by its own name, and is never met as a wandering monster.', key: true, minKills: tiers.basics },
            ...(def.boss === true
              ? [
                  {
                    label: 'Boss',
                    value: 'Yes',
                    hint: 'The major fight of its stratum. On the map it is a bold crimson letter inside four corner brackets, and a sleeping one still shows them. A party using the Rally on bosses formation holds back, gathers and takes it on together; the pre-fight meal is eaten for it too.',
                    key: true,
                    minKills: tiers.basics,
                  },
                ]
              : []),
            def.section === undefined
              ? {
                  label: 'Found on',
                  value: postText(def),
                  hint: contractStratum(def) === undefined ? 'Where it waits. It guards the way down and keeps a guard of its own.' : 'Where it waits. It keeps a post there and a guard of its own.',
                  minKills: tiers.basics,
                }
              : sectionField(def.section, tiers.basics),
            ...(def.rare === undefined && def.section === undefined
              ? [
                  contractStratum(def) === undefined
                    ? { label: 'Better loot', value: `Tier ${MINI_BOSS_LOOT_TIER}: ${eliteLootText(MINI_BOSS_LOOT_TIER)}`, hint: 'A stratum’s mini-boss carries the best table in the dungeon, unidentified, and drops it where it dies. It may also roll separately for a dungeon exclusive when eligible; a named artifact replaces its gear slot and keeps only its own fixed properties.', minKills: tiers.stats }
                    : { label: 'Better loot', value: `Tier ${FOE_LOOT_TIER}: ${eliteLootText(FOE_LOOT_TIER, { exclusive: false })}`, hint: 'A contract’s foe carries good gear, unidentified, and drops it where it dies. It can roll a shared named artifact when one is available, never a dungeon’s own artifact.', minKills: tiers.stats },
                ]
              : []),
          ]
        : [def.section === undefined ? { label: 'Found on', value: dangerText(def), hint: 'The Danger range it appears in.', minKills: tiers.basics } : sectionField(def.section, tiers.basics)]),
      ...(def.id === MONSTER_TRIAL_CHAMPION.id
        ? [
            {
              label: 'Prize',
              value: `${TRIAL_XP_PER_DEPTH} XP per floor of depth, ${TRIAL_MASTERY} Mastery, ${TRIAL_FRAGMENTS} Chart Fragments`,
              hint: `Called ${TRIAL_CHAMPION_ABOVE} Danger above the floor. An elite, so a party using Rally on bosses gathers for it, but it carries no gear. Its death pays, from any cause: the XP to each living member on its floor, the Mastery to each class at run end, both before the guild’s bonuses.`,
              minKills: tiers.basics,
            },
          ]
        : []),
      { label: 'Threat', value: def.threat, hint: 'How dangerous it is. Kills of it are weighed by this.', minKills: tiers.stats },
      {
        label: 'Crowds',
        value: def.sharesTile === true ? 'Yes' : 'No',
        hint: 'Small folk and swarms can share a tile with others of their sort; everyone else needs a tile of their own.',
        minKills: tiers.stats,
      },
      {
        label: 'Sleeps',
        value: def.dormant === true ? 'Dormant until roused' : def.handPlaced === true || def.restless === true ? 'Never' : 'Sometimes',
        hint: def.dormant === true
          ? 'It stands dormant, drawn as a z on the map. Footsteps and nearby fights never wake it: only taking damage does, which wakes its partner too, or the bell of its Reach, which wakes them all. A blow on it while dormant always hits for double damage.'
          : 'Some groups of its kind are found asleep, and a sleeper is drawn as a z on the map. A sleeper wakes when someone passes too close (less likely with Finesse and Light-footed), when a fight breaks out nearby, or when it is hurt. A blow on a sleeper always hits for double damage.',
        minKills: tiers.basics,
      },
      { label: 'Behavior', value: behaviorText(def), hint: 'The rules it follows each turn.', minKills: tiers.stats },
      {
        label: 'Variants met',
        value: <VariantsMet monster={def.id} />,
        hint: 'Monster variants (Venomous, Swift, …) seen on this kind so far.',
        minKills: tiers.stats,
      },
      {
        label: 'Drops',
        value: dropsText(def),
        hint: 'Trophies and carried loot left behind when slain.',
        minKills: tiers.lore,
      },
    ];
  },
});
