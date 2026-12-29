/**
 * Command-line argument parsing and usage help for `tools/sim.ts` (and `int` helper shared with `tools/run-soak.ts`).
 */
import { parseArgs } from 'node:util';
import { BONUS_SECTION_CHANCE, CLASSES, CONTRACTS, configEliteBonus, configLootMagic, DEFAULT_FORMATION, MAX_LOOT_MAGIC, DUNGEONS, FLOOR_HALLS, FLOOR_TYPES, ITEMS, MAX_HABITS, maxOmenRank, OMENS, RACES } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import type { StartStock } from '../../src/sim';
import { habitSlotsOf, partySize } from '../../src/meta';
import {
  buildHeadlessProfile,
  CAP_WINDOW,
  DEFAULT_TURN_CAP,
  defaultJobs,
  HEADLESS_PRESETS,
  HEADLESS_RULES_PRESETS,
  MAX_JOBS,
  MAX_PARTY,
} from './config';
import type { HeadlessPreset, HeadlessRulesPreset } from './config';
import { PARTY_SWEEP_MIN_RATIO } from './summary';
import { parseClassList, parseHabits, parseLoadout, parseTacticOption, parseTacticsMode, parseTalents } from './tacticsArgs';
import type { TacticsMode } from './tactics';
import { parseForks, parseRoutePreference, parseRouteTypes } from './forks';
import type { RoutePreference } from '../../src/content';

export interface SimArgs {
  /** Run party sizes 1 to `MAX_PARTY` and check the win-rate ordering (`--party-sweep`, ETH-145). */
  partySweep: boolean;
  /** Print the runs-to-afford table for every town node at this report's income (`--pacing`, ETH-161). */
  pacing: boolean;
  /** Record stuck events per rule and print the breakdown (`--stuck-by-rule`, ETH-330). */
  stuckByRule: boolean;
  /** Generate floors with the test bonus section (`--test-section`, ETH-302). */
  testSection: boolean;
  /** Also give the guild the test section's chart, so the party visits it (`--open-test-section`, ETH-376). */
  openTestSection: boolean;
  /**
   * `none` builds no bonus sections (`--bonus-sections none`, ETH-383): the T0 identity setting. `all` forces every type.
   * `null` for the game's live chance, or every type with `--test-section` (ETH-406).
   */
  bonusSections: 'all' | 'none' | null;
  /** Give the guild every live section type's chart, so parties visit them (`--open-sections`, ETH-383). */
  openSections: boolean;
  /** `false` builds floors without traps (`--no-traps`, ETH-046): the T0 identity setting for a ref from before them. */
  traps: boolean;
  /** `false` builds floors without bounty givers (`--no-bounty-encounters`, ETH-030): the T0 identity setting. */
  bountyEncounters: boolean;
  /** `false` builds floors without mid-run cursed modifiers (`--no-cursed-modifiers`, ETH-105): the T0 identity setting. */
  cursedModifiers: boolean;
  /** `false` builds floors without spore beds (`--no-spore-beds`, ETH-325): the T0 identity setting for a ref from before them. */
  sporeBeds: boolean;
  /** `false` runs without legendary effects and their artifacts (`--no-legendaries`, ETH-351): the T0 identity setting. */
  legendaries: boolean;
  /** `false` opens no decision prompts (`--no-prompts`, ETH-226): the T0 identity setting. Nothing answers them either way. */
  prompts: boolean;
  /** Alternate strata for this run (`--forks`, ETH-297). `null` for the dungeon's own. */
  forks: Record<string, string> | null;
  /** What the party takes at every fork (`--route-preference`, ETH-298). `null` for the lead's stance. */
  routePreference: RoutePreference | null;
  /** The route types of the two branches at every fork (`--route-types`, ETH-413). `null` for the rolled ones. */
  forkRouteTypes: [string, string] | null;
  /** The first seed. */
  from: number;
  /** How many seeds (one run each) to run. */
  seeds: number;
  cap: number;
  /** Whether `cap` is an extendable default (no `--cap`, deep dungeon or standalone floor type larger than `floor.halls`; ETH-329, ETH-347). */
  capExtends: boolean;
  party: number;
  preset: HeadlessPreset;
  upgrades: string[];
  /** Whether owned opt-in nodes (ETH-187) count as switched on (`--opt-ins on|off`). Default on: a sweep that names one wants it. */
  optIns: boolean;
  rules: HeadlessRulesPreset;
  /** Class of every adventurer (`--class`, ETH-160); null is the Vanguard. */
  classId: string | null;
  /** Race of every adventurer (`--race`, ETH-160); null is the Human. */
  raceId: string | null;
  /** Omens switched on, each at a rank (`--omens id:rank,...`, ETH-186). They need not be unlocked. */
  omens: OmenSelection[];
  /** Added to the chance a monster rolls elite traits (`--elite-bonus`, ETH-052). 0 changes nothing. */
  eliteBonus: number;
  /** The Cartographer's fork scouting (`--fork-scouting`, ETH-417): 1 or 2 as in `RunConfig.forkScouting`, 0 for none. */
  forkScouting: 0 | 1 | 2;
  /** Ranks of Prospector's Eye on floor loot (`--loot-magic`, ETH-190). 0 changes nothing. */
  lootMagic: number;
  /** Reagents packed into the run (`--supplies item:qty,...`, ETH-173). */
  supplies: StartStock[];
  /** The one contract every run takes (`--contract`, ETH-093); null is the default, Recover the relic. */
  contract: string | null;
  /** The dungeon every run descends into (`--dungeon`, ETH-230); null is the Old Delve. */
  dungeon: string | null;
  /** Every floor is built from this floor type (`--floor-type`, ETH-250); null leaves the dungeon's own. */
  floorType: string | null;
  /** The party stance every adventurer starts with (`--stance`, ETH-071); null is Steady. */
  stance: string | null;
  /** The party formation every adventurer starts with (`--formation`, ETH-151); null uses the default. */
  formation: string | null;
  /** Field the Prepare screen's random party per seed (`--recruits`, ETH-178); `party` is its size. */
  recruits: boolean;
  /** The habits every adventurer carries (`--habit ID,ID,...`, ETH-194); empty is none. */
  habits: string[];
  /** The role every adventurer plays (`--role`, ETH-195); null is each class's own. */
  role: string | null;
  /** The range every adventurer plays (`--range`, ETH-165); null is each class's own. */
  range: string | null;
  /** The focus every adventurer plays (`--focus`, ETH-165); null is each class's own. */
  focus: string | null;
  /** Habit slots for the run (`--habit-slots`, ETH-165); null is the profile's (1 to start). */
  habitSlots: number | null;
  /** `none`: the plain baseline AI; `defaults`: each class's default build (`--tactics`, ETH-165). */
  tactics: TacticsMode;
  /** A shipped loadout the party fields (`--loadout`, ETH-165); null is none. */
  loadout: string | null;
  /** A fixed mixed party, member *i* being class *i* (`--classes`, ETH-165); null is one shared class. */
  classes: string[] | null;
  /** Run one line per tactics configuration (`--tactics-sweep`, ETH-165). */
  tacticsSweep: boolean;
  /** Shared or `;`-separated per-slot talent build specs (`--talents`, ETH-088). */
  talents: string | null;
  /** Worker threads to run seeds on (`--jobs`); 1 is a serial run. Doesn't change the results. */
  jobs: number;
  /** Write the report as JSON to this file (`--json`). */
  json: string | null;
  /** Compare with the report in this file (`--baseline`). */
  baseline: string | null;
  /** Compare with the same run on this git ref (`--compare`). */
  compare: string | null;
  help: boolean;
}

export const USAGE = `Usage: npm run sim -- [--seeds N] [--from S] [--cap T] [--party P]
                      [--preset fresh|progressed] [--upgrades id1,id2,...] [--rules baseline|cautious] [--opt-ins on|off]
                      [--class ID | --race ID | --recruits] [--contract ID] [--dungeon ID | --floor-type ID] [--omens id:rank,...] [--elite-bonus X] [--loot-magic N] [--fork-scouting N] [--supplies ITEM:QTY,...]
                      [--classes ID,ID,...] [--tactics none|defaults] [--loadout ID] [--stance ID] [--formation ID]
                      [--role ID] [--range ID] [--focus ID] [--habit ID,ID,...] [--habit-slots N] [--talents SPEC]
                      [--party-sweep] [--tactics-sweep] [--pacing] [--stuck-by-rule] [--test-section] [--open-test-section] [--bonus-sections all|none] [--open-sections]
                      [--forks STRATUM:ALTERNATE,...] [--route-preference NAME] [--route-types USUAL,ALTERNATE]
                      [--jobs N] [--json FILE] [--compare REF | --baseline FILE]

Runs N seeded runs headlessly, each until the party settles on the bottom floor or the cap is
hit, and reports per seed the turns taken, the depth reached, how much of the last floor was
explored and the final state hash, then the turns per floor. Seeds that hit the step cap, settle
above the bottom or trigger stuck detection are listed at the end.

  --seeds N               how many seeds to run (default 10)
  --from S                the first seed (default 1)
  --cap T                 steps allowed per run, a hard budget (default ${DEFAULT_TURN_CAP}). Without --cap, a dungeon deeper than 12 floors
                          or a standalone --floor-type larger than floor.halls extends its default while the party keeps reaching new floors
                          (see --dungeon, --floor-type), so a cap means a stall
  --party P               adventurers in the party, 1 to ${MAX_PARTY} (default from preset/upgrades, 1 when fresh)
  --preset NAME           profile preset: fresh (default) or progressed
  --upgrades ID1,ID2,...  comma-separated upgrade node ids to apply (e.g. upgrade.hardy_recruits,upgrade.contract_bounty)
                          id*N takes rank N of a ranked node; a trailing ! attaches a node behind a closed tier
  --rules NAME            behavior rule preset: baseline (default) or cautious
  --opt-ins on|off        whether owned opt-in upgrades (e.g. the Mystery Crate) are switched on (default on)
  --legacy-casters        put the Lantern cap and the Shroudweaver back to their plain bolts (ETH-042), to compare per-seed metrics with a build from before it (state hashes differ)
  --class ID              class of every adventurer, e.g. outrider or class.outrider (default vanguard)
  --race ID               race of every adventurer, e.g. fenling or race.fenling (default human)
  --contract ID           the contract every run takes, e.g. cold_anvil or contract.cold_anvil (default recover_relic)
  --dungeon ID            the dungeon every run descends into, e.g. underfold or dungeon.underfold (default the Old Delve).
                          Without --cap, a dungeon deeper than 12 floors gets ${DEFAULT_TURN_CAP} x its deepest depth / 6 steps (25000 for the Underfold).
                          At that budget a run that reached a new deepest floor (or, on the way out, a new shallowest one) in the last ${CAP_WINDOW} steps keeps going in ${CAP_WINDOW}-step chunks, up to 1.5x the budget;
                          it reads cap only after a window with no such progress, or at the ceiling (flagged "out of steps while progressing")
  --floor-type ID         build every floor of the run from one floor type, e.g. fortress or floor.fortress_vast, in an Old Delve with no strata.
                          Without --cap, a layout larger than floor.halls (${FLOOR_HALLS.size.w}x${FLOOR_HALLS.size.h}) gets ${DEFAULT_TURN_CAP} x area / floor.halls area steps
                          (17100 for flooded_vast, 18400 for fortress_vast), rounded to 100, and extends in ${CAP_WINDOW}-step chunks up to 1.5x while reaching new floors.
                          Compare against --floor-type halls on the same seeds. Can not be combined with --dungeon
  --omens ID:RANK,...     Omens switched on, each at a rank, e.g. deep_surge:3,omen.cursed_hoards:2 (default none). They need
                          not be unlocked in the town, so a sweep can measure one in isolation
  --elite-bonus X         add X (0 to 0.5, default 0) to the chance a monster rolls elite traits, where the dungeon already rolls
                          them (never on Danger 1-2), so a sweep can measure elite frequency; 0 changes nothing
  --fork-scouting N       Cartographer fork scouting (ETH-417): 1 for Waymark Rubbings, 2 for Field Gazetteer too
                          (default 0, neither)
  --loot-magic N          give the run N ranks (0 to ${MAX_LOOT_MAGIC}, default 0) of Prospector's Eye's better floor loot,
                          whether or not the node is in the town yet
  --supplies ITEM:QTY,... Reagents packed into the run, e.g. calling_salt:3 or item.calling_salt:2 (default none)
  --classes ID,ID,...     field a fixed mixed party: member i is class i, e.g. vanguard,lorekeeper,reaver,outrider. The
                          list's length is the party size (--party must agree), and the report adds the per-class
                          breakdown (not with --class or --recruits; --race still applies to every member)

Tactics (named on the command line they need not be unlocked in the Library, so one option can be measured alone):
  --tactics MODE          defaults (each class's default build, the default) or none (every adventurer plays the neutral
                          picks with no habits: the plain baseline AI)
  --loadout ID            field a shipped loadout, e.g. bold or loadout.bold: its stance, formation and slot i for party
                          member i, applied the way the Prepare screen does (options it skips are printed above the report).
                          The per-axis flags below override it
  --stance ID             the party stance every adventurer starts with, e.g. delve or tactic.delve (default steady)
  --formation ID          the party formation every adventurer starts with, e.g. loose or tactic.stick_together (default ${DEFAULT_FORMATION})
  --role ID               give every adventurer one role, e.g. controller or tactic.controller (default: each class's own)
  --range ID              give every adventurer one range, e.g. back_line (default: each class's own)
  --focus ID              give every adventurer one focus, e.g. strongest (default: each class's own)
  --habit ID,ID,...       give every adventurer these habits, e.g. treasure_hunter or tactic.treasure_hunter,finisher (default none).
                          At most the habit slots; two exclusive habits are an error
  --habit-slots N         habit slots for the run, 1 to ${MAX_HABITS} (default: the profile's, 1 to start), so a sweep can try
                          2 or 3 habits without buying the slot nodes
  --talents SPEC[;SPEC...]
                          talent build for every adventurer (or per slot separated by ';'):
                          none, random, random:N (a build rolled from the run seed at Mastery
                          level N, as a random recruit's is), or id[:rank],...
                          (e.g. random:40 or vanguard_iron_skin:3,vanguard_steadfast:2)
  --tactics-sweep         run one line per tactics configuration on the same seeds, party and preset: --tactics none, the
                          class defaults, each shipped loadout, each stance and each formation, with win rate, depth,
                          deaths, stuck and turn-cap runs, return-trip deaths and the win-rate change against the class
                          defaults. With --party-sweep it runs the configuration x party size grid as one table. Not with
                          --tactics, --loadout, --stance, --formation, --role, --range, --focus or --habit, nor with --compare, --baseline or --json
  --recruits              field the party the Prepare screen gives a new player: random recruits from the
                          available classes and races, drawn from each seed (--party sets the size), and add
                          a per-class and per-race breakdown to the report (not with --class or --race)
  --party-sweep           run party sizes 1 to ${MAX_PARTY} (or 1 to the --classes length) on the same seeds and preset, print win rate and
                          level per size, and warn when win rate does not rise with party size or party
                          ${MAX_PARTY} wins less than ${PARTY_SWEEP_MIN_RATIO}x as often as solo (--party is ignored; not with
                          --compare, --baseline or --json)
  --pacing                after the report, print how many runs at its mean banked Renown and Trophies
                          each town node takes to afford (cumulative, cheapest first per tier band)
  --test-section          register the test bonus section (ETH-302), so a floor of each dungeon gets one. Nothing opens it without --open-test-section
  --open-test-section     --test-section, and the party holds its chart, so it visits the section (ETH-376)
  --bonus-sections MODE   which bonus sections are built: all or none (none for a T0 identity comparison, ETH-383).
                          Without it each type has the game's ${Math.round(BONUS_SECTION_CHANCE * 100)}% chance, or all with --test-section (ETH-406).
                          A --compare ref from before ETH-406 built all by default, so give the flag to compare like with like
  --open-sections         the guild holds every live section type's chart, so parties visit them (ETH-383). Not the test section
  --no-spore-beds         floors have no spore beds (ETH-325; none for a T0 identity comparison). Without it they do, as in the game
  --no-prompts            no decision prompts (ETH-226; none for a T0 identity comparison). Without it they open, as in the game
  --no-traps              floors have no traps (ETH-046; none for a T0 identity comparison). Without it they do, as in the game
  --no-bounty-encounters  floors have no bounty givers (ETH-030; none for a T0 identity comparison). Without it they do, as in the game
  --no-cursed-modifiers   floors have no cursed modifier bargains (ETH-105; none for a T0 identity comparison). Without it they do, as in the game
  --no-legendaries        no unique legendary effects or their artifacts (ETH-351; none for a T0 identity comparison). Without it they are in, as in the game
  --forks PAIRS           give strata an alternate that runs beside them, as STRATUM:ALTERNATE ids (ETH-297). Never the
                          first or last stratum, never two in a row. none turns a dungeon’s own forks off
  --route-preference NAME stance, usual, alternate or a route type id: what the party takes at a fork (default stance)
  --route-types A,B       the route types of the usual and the alternate branch at every fork, as two different route.* ids
                          (ETH-413; default: rolled from each run's seed)
  --stuck-by-rule         after the report, print the stuck events grouped by rule and action, floor, stratum and floor size
                          and type, with the seeds behind each row, and a separate table of the notices that are not stuck
                          events (recovery rest, zone tolerated, zone hold ended, floor net). The records also go in --json. With --compare
                          the base ref runs it too and each row shows base -> new (a base that predates the flag says so).
                          Counts only stuck events; the default report and state hashes are unchanged. Not with --party-sweep or --tactics-sweep
  --jobs N                worker threads to run seeds on, 1 to ${MAX_JOBS} (default: CPU cores - 1; 1 runs
                          serially). The report is identical for any N. Lower it to leave CPU free
  --json FILE             also write the report as JSON, to keep as a baseline
  --compare REF           run the same seeds on git ref REF (e.g. origin/main, or merge-base for the
                          merge base with origin/main) and print a before/after table of the report
                          metrics
  --baseline FILE         print the before/after table against a report saved with --json
  --help                  show this text`;

function parsePreset(raw: string | undefined): HeadlessPreset {
  if (raw === undefined) return 'fresh';
  if ((HEADLESS_PRESETS as readonly string[]).includes(raw)) return raw as HeadlessPreset;
  throw new Error(`--preset must be one of ${HEADLESS_PRESETS.join(', ')}, got "${raw}"`);
}

function parseRulesPreset(raw: string | undefined): HeadlessRulesPreset {
  if (raw === undefined) return 'baseline';
  if ((HEADLESS_RULES_PRESETS as readonly string[]).includes(raw)) return raw as HeadlessRulesPreset;
  throw new Error(`--rules must be one of ${HEADLESS_RULES_PRESETS.join(', ')}, got "${raw}"`);
}

/** Resolves `--class` / `--race`: a full id or the part after the dot. Throws a readable `Error` listing the choices. */
function parseContentId(flag: string, kind: 'class' | 'race', raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const registry = kind === 'class' ? CLASSES : RACES;
  const id = raw.includes('.') ? raw : `${kind}.${raw}`;
  if (registry.has(id)) return id;
  throw new Error(`${flag} "${raw}" is not a ${kind}. Available: ${registry.all().map((d) => d.id).join(', ')}`);
}

/** Reads `--elite-bonus`: a number from 0 to the most `RunConfig.eliteBonus` allows (default 0). */
export function parseEliteBonus(raw: string | undefined): number {
  if (raw === undefined) return 0;
  const value = Number(raw);
  if (raw.trim() === '' || Number.isNaN(value)) throw new Error(`--elite-bonus must be a number from 0 to 0.5, got "${raw}"`);
  try {
    return configEliteBonus(value);
  } catch (e) {
    throw new Error(`--elite-bonus: ${(e as Error).message}`, { cause: e });
  }
}

/** Reads `--bonus-sections`: `all` or `none`, `null` when not given. */
export function parseBonusSections(raw: string | undefined): 'all' | 'none' | null {
  if (raw === undefined) return null;
  if (raw !== 'all' && raw !== 'none') throw new Error(`--bonus-sections must be all or none, got "${raw}"`);
  return raw;
}

/** Reads `--fork-scouting`: 0, 1 or 2 (default 0). */
export function parseForkScouting(raw: string | undefined): 0 | 1 | 2 {
  if (raw === undefined) return 0;
  if (raw !== '0' && raw !== '1' && raw !== '2') throw new Error(`--fork-scouting must be 0, 1 or 2, got "${raw}"`);
  return Number(raw) as 0 | 1 | 2;
}

/** Reads `--loot-magic`: the ranks `RunConfig.lootMagic` allows (default 0). */
export function parseLootMagic(raw: string | undefined): number {
  if (raw === undefined) return 0;
  try {
    return configLootMagic(raw.trim() === '' ? Number.NaN : Number(raw));
  } catch (e) {
    throw new Error(`--loot-magic: ${(e as Error).message}`, { cause: e });
  }
}

/** Reads `--omens`: `id:rank` pairs, an id with or without the `omen.` prefix and a rank from 1 to the Omen's top rank. */
export function parseOmens(raw: string | undefined): OmenSelection[] {
  if (raw === undefined) return [];
  if (raw.trim() === '') throw new Error('--omens must be a comma-separated list of id:rank, e.g. deep_surge:3');
  const seen = new Set<string>();
  return raw.split(',').map((part) => {
    const [name, rankText, ...extra] = part.trim().split(':');
    const rank = Number(rankText);
    if (name === undefined || name === '' || rankText === undefined || extra.length > 0) throw new Error(`--omens entry "${part}" must look like id:rank`);
    const id = name.includes('.') ? name : `omen.${name}`;
    if (!OMENS.has(id)) throw new Error(`--omens "${name}" is not an Omen. Available: ${OMENS.all().map((d) => d.id).join(', ')}`);
    const top = maxOmenRank(OMENS.get(id));
    if (!Number.isInteger(rank) || rank < 1 || rank > top) throw new Error(`--omens rank for ${id} must be a whole number from 1 to ${top}, got "${rankText}"`);
    if (seen.has(id)) throw new Error(`--omens names ${id} twice`);
    seen.add(id);
    return { id, rank };
  });
}

/** Reads `--supplies`: `item:qty` pairs, an id with or without the `item.` prefix and a positive whole quantity. */
export function parseSupplies(raw: string | undefined): StartStock[] {
  if (raw === undefined) return [];
  if (raw.trim() === '') throw new Error('--supplies must be a comma-separated list of item:qty, e.g. calling_salt:3');
  const available = ITEMS.all()
    .filter((d) => d.category === 'reagent')
    .map((d) => d.id)
    .join(', ');
  const seen = new Set<string>();
  return raw.split(',').map((part) => {
    const [name, qtyText, ...extra] = part.trim().split(':');
    if (name === undefined || name === '' || qtyText === undefined || qtyText.trim() === '' || extra.length > 0) {
      throw new Error(`--supplies entry "${part}" must look like item:qty`);
    }
    const id = name.includes('.') ? name : `item.${name}`;
    if (!ITEMS.has(id) || ITEMS.get(id).category !== 'reagent') {
      throw new Error(`--supplies "${name}" is not a reagent. Available: ${available}`);
    }
    const qty = Number(qtyText);
    if (!Number.isSafeInteger(qty) || qty < 1) {
      throw new Error(`--supplies quantity for ${id} must be a positive whole number, got "${qtyText}"`);
    }
    if (seen.has(id)) throw new Error(`--supplies names ${id} twice`);
    seen.add(id);
    return { item: id, qty };
  });
}

/** Resolves `--floor-type`: a full id or the part after the dot (ETH-250). */
function parseFloorType(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `floor.${raw}`;
  if (FLOOR_TYPES.has(id)) return id;
  throw new Error(`--floor-type "${raw}" is not a floor type. Available: ${FLOOR_TYPES.all().map((f) => f.id).join(', ')}`);
}

/** Resolves `--dungeon`: a full id or the part after the dot (ETH-230). */
function parseDungeon(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `dungeon.${raw}`;
  if (DUNGEONS.has(id)) return id;
  throw new Error(`--dungeon "${raw}" is not a dungeon. Available: ${DUNGEONS.all().map((d) => d.id).join(', ')}`);
}

/**
 * The default `--cap` for a run in `dungeon` or standalone `floorType` (ETH-230, ETH-347). `DEFAULT_TURN_CAP` was tuned
 * for the Old Delve's 9 to 12 `floor.halls` (64x32) floors and stays for any dungeon up to 12 floors deep and any
 * standalone floor type up to `floor.halls` in area. A deeper dungeon gets `DEFAULT_TURN_CAP x depth.max / 6` (25,000 for
 * the Underfold), and a larger standalone floor type gets `DEFAULT_TURN_CAP x area / floor.halls area` (17,100 for
 * `floor.flooded_vast`, 18,400 for `floor.fortress_vast`), both rounded to the nearest 100 steps.
 */
export function defaultCapFor(dungeon: string | null, floorType: string | null = null): number {
  if (floorType !== null) {
    const { w, h } = FLOOR_TYPES.get(floorType).size;
    const ratio = (w * h) / (FLOOR_HALLS.size.w * FLOOR_HALLS.size.h);
    return ratio <= 1 ? DEFAULT_TURN_CAP : Math.round((DEFAULT_TURN_CAP * ratio) / 100) * 100;
  }
  if (dungeon === null) return DEFAULT_TURN_CAP;
  const { max } = DUNGEONS.get(dungeon).depth;
  return max <= 12 ? DEFAULT_TURN_CAP : Math.round((DEFAULT_TURN_CAP * max) / 6 / 100) * 100;
}

/** Resolves `--contract`: a full id or the part after the dot. */
function parseContract(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `contract.${raw}`;
  if (CONTRACTS.has(id)) return id;
  throw new Error(`--contract "${raw}" is not a contract. Available: ${CONTRACTS.all().map((d) => d.id).join(', ')}`);
}

function parseUpgradeList(raw: string | undefined): string[] {
  if (raw === undefined) return [];
  if (raw.trim() === '') throw new Error('--upgrades must be a comma-separated list of upgrade ids');
  const ids = raw.split(',').map((part) => part.trim());
  if (ids.some((id) => id === '')) throw new Error('--upgrades must not contain empty upgrade ids');
  return ids;
}

/** Reads the command line. Throws an `Error` with a readable message on a bad argument. */
export function parseSimArgs(argv: readonly string[]): SimArgs {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      seeds: { type: 'string', short: 'n' },
      from: { type: 'string' },
      cap: { type: 'string' },
      party: { type: 'string' },
      preset: { type: 'string' },
      upgrades: { type: 'string' },
      rules: { type: 'string' },
      'opt-ins': { type: 'string' },
      class: { type: 'string' },
      race: { type: 'string' },
      contract: { type: 'string' },
      dungeon: { type: 'string' },
      'floor-type': { type: 'string' },
      stance: { type: 'string' },
      formation: { type: 'string' },
      omens: { type: 'string' },
      'elite-bonus': { type: 'string' },
      'loot-magic': { type: 'string' },
      'fork-scouting': { type: 'string' },
      supplies: { type: 'string' },
      recruits: { type: 'boolean' },
      habit: { type: 'string' },
      'habit-slots': { type: 'string' },
      role: { type: 'string' },
      range: { type: 'string' },
      focus: { type: 'string' },
      tactics: { type: 'string' },
      loadout: { type: 'string' },
      classes: { type: 'string' },
      talents: { type: 'string' },
      'tactics-sweep': { type: 'boolean' },
      'party-sweep': { type: 'boolean' },
      pacing: { type: 'boolean' },
      'stuck-by-rule': { type: 'boolean' },
      'test-section': { type: 'boolean' },
      'open-test-section': { type: 'boolean' },
      'bonus-sections': { type: 'string' },
      'open-sections': { type: 'boolean' },
      'no-traps': { type: 'boolean' },
      'no-bounty-encounters': { type: 'boolean' },
      'no-cursed-modifiers': { type: 'boolean' },
      'no-spore-beds': { type: 'boolean' },
      'no-legendaries': { type: 'boolean' },
      'no-prompts': { type: 'boolean' },
      forks: { type: 'string' },
      'route-preference': { type: 'string' },
      'route-types': { type: 'string' },
      jobs: { type: 'string' },
      json: { type: 'string' },
      compare: { type: 'string' },
      baseline: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.compare !== undefined && values.baseline !== undefined) {
    throw new Error('Use --compare or --baseline, not both');
  }
  if (values.recruits === true && (values.class !== undefined || values.race !== undefined)) {
    throw new Error('--recruits fields random classes and races, so it can not be combined with --class or --race');
  }
  const preset = parsePreset(values.preset);
  const upgrades = parseUpgradeList(values.upgrades);
  const rules = parseRulesPreset(values.rules);
  const profile = buildHeadlessProfile(preset, upgrades);
  const classes = parseClassList(values.classes);
  if (classes !== null) {
    if (values.class !== undefined || values.recruits === true) throw new Error('--classes names each member\'s class, so it can not be combined with --class or --recruits');
    if (values.party !== undefined && int('--party', values.party, 1, 1, MAX_PARTY) !== classes.length) {
      throw new Error(`--classes names ${classes.length} classes, so the party has ${classes.length} members, not --party ${values.party}`);
    }
  }
  if (values.tactics === 'none' && values.loadout !== undefined) {
    throw new Error('--tactics none plays the neutral picks, so it can not be combined with --loadout (which would replace them)');
  }
  const tacticsFlags = ['tactics', 'loadout', 'stance', 'formation', 'role', 'range', 'focus', 'habit', 'habit-slots', 'tactics-sweep'] as const;
  const named = tacticsFlags.filter((flag) => values[flag] !== undefined && values[flag] !== false);
  if (rules === 'cautious' && named.length > 0) {
    throw new Error(`--rules cautious replaces every tactic rule row, so it can not be combined with ${named.map((f) => `--${f}`).join(', ')}`);
  }
  const habitSlots = values['habit-slots'] === undefined ? null : int('--habit-slots', values['habit-slots'], 1, 1, MAX_HABITS);
  const parsedTalents = parseTalents(values.talents);
  const dungeon = parseDungeon(values.dungeon);
  const floorType = parseFloorType(values['floor-type']);
  if (dungeon !== null && floorType !== null) throw new Error('--floor-type builds its own stratum-less dungeon, so it can not be combined with --dungeon');
  const partySweep = values['party-sweep'] ?? false;
  const party = classes?.length ?? int('--party', values.party, partySize(profile), 1, MAX_PARTY);
  if (partySweep && parsedTalents !== null && parsedTalents.length > 1) {
    throw new Error('--talents has multiple ;-separated builds, so it can not be combined with --party-sweep (which varies party size)');
  }
  if (!partySweep && parsedTalents !== null && parsedTalents.length > 1 && parsedTalents.length !== party) {
    throw new Error(`--talents names ${parsedTalents.length} builds, so the party has ${parsedTalents.length} members, not ${party}`);
  }
  const defaultCap = defaultCapFor(dungeon, floorType);
  return {
    seeds: int('--seeds', values.seeds, 10, 1),
    from: int('--from', values.from, 1, 0),
    cap: int('--cap', values.cap, defaultCap, 1),
    capExtends: values.cap === undefined && defaultCap > DEFAULT_TURN_CAP,
    party,
    preset,
    upgrades,
    optIns: parseOnOff('--opt-ins', values['opt-ins']),
    rules,
    classId: parseContentId('--class', 'class', values.class),
    raceId: parseContentId('--race', 'race', values.race),
    contract: parseContract(values.contract),
    dungeon,
    floorType,
    stance: parseTacticOption('--stance', 'stance', values.stance),
    formation: parseTacticOption('--formation', 'formation', values.formation),
    omens: parseOmens(values.omens),
    eliteBonus: parseEliteBonus(values['elite-bonus']),
    lootMagic: parseLootMagic(values['loot-magic']),
    forkScouting: parseForkScouting(values['fork-scouting']),
    supplies: parseSupplies(values.supplies),
    recruits: values.recruits ?? false,
    habits: parseHabits(values.habit, habitSlots ?? habitSlotsOf(profile)),
    habitSlots,
    role: parseTacticOption('--role', 'role', values.role),
    range: parseTacticOption('--range', 'range', values.range),
    focus: parseTacticOption('--focus', 'focus', values.focus),
    tactics: parseTacticsMode(values.tactics),
    loadout: parseLoadout(values.loadout),
    classes,
    talents: values.talents ?? null,
    tacticsSweep: values['tactics-sweep'] ?? false,
    partySweep,
    pacing: values.pacing ?? false,
    stuckByRule: values['stuck-by-rule'] ?? false,
    testSection: (values['test-section'] ?? false) || (values['open-test-section'] ?? false),
    openTestSection: values['open-test-section'] ?? false,
    bonusSections: parseBonusSections(values['bonus-sections']),
    openSections: values['open-sections'] ?? false,
    traps: !(values['no-traps'] ?? false),
    bountyEncounters: !(values['no-bounty-encounters'] ?? false),
    cursedModifiers: !(values['no-cursed-modifiers'] ?? false),
    sporeBeds: !(values['no-spore-beds'] ?? false),
    legendaries: !(values['no-legendaries'] ?? false),
    prompts: !(values['no-prompts'] ?? false),
    forks: parseForks(values.forks),
    routePreference: parseRoutePreference(values['route-preference']),
    forkRouteTypes: parseRouteTypes(values['route-types']),
    jobs: int('--jobs', values.jobs, defaultJobs(), 1, MAX_JOBS),
    json: values.json ?? null,
    compare: values.compare ?? null,
    baseline: values.baseline ?? null,
    help: values.help ?? false,
  };
}

/** Reads an `on`/`off` option, `on` when absent. */
function parseOnOff(flag: string, raw: string | undefined): boolean {
  if (raw === undefined || raw === 'on') return true;
  if (raw === 'off') return false;
  throw new Error(`${flag} must be on or off, got "${raw}"`);
}

/** Reads a whole-number option, or `fallback` when absent. Throws a readable `Error` when out of range. */
export function int(name: string, raw: string | undefined, fallback: number, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be a whole number from ${min}${max === Number.MAX_SAFE_INTEGER ? ' up' : ` to ${max}`}, got "${raw}"`);
  }
  return n;
}
