/**
 * The `HeadlessOptions` a command line asks for, for one party size. One place for the plain run,
 * `--party-sweep` and `--tactics-sweep`, so a flag (a stance, a loadout, a habit) can never reach
 * one and be dropped by another.
 */
import type { OmenSelection } from '../../src/content';
import type { StartStock } from '../../src/sim';
import { partyOptions } from './config';
import type { HeadlessOptions, HeadlessPreset, HeadlessRulesPreset } from './config';
import type { TacticsMode } from './tactics';
import type { RoutePreference } from '../../src/content';

/** The parts of `SimArgs` a run is built from. */
export interface RunArgs {
  cap: number;
  /** The cap is an extendable default (ETH-329). Absent means a hard budget. */
  capExtends?: boolean;
  preset: HeadlessPreset;
  upgrades: string[];
  optIns: boolean;
  rules: HeadlessRulesPreset;
  classId: string | null;
  raceId: string | null;
  recruits: boolean;
  classes: string[] | null;
  contract: string | null;
  dungeon: string | null;
  floorType: string | null;
  omens: OmenSelection[];
  eliteBonus: number;
  lootMagic: number;
  forkScouting: 0 | 1 | 2;
  supplies: StartStock[];
  tactics: TacticsMode;
  loadout: string | null;
  stance: string | null;
  formation: string | null;
  role: string | null;
  range: string | null;
  focus: string | null;
  habits: string[];
  habitSlots: number | null;
  talents: string | null;
  stuckByRule: boolean;
  testSection: boolean;
  openTestSection: boolean;
  bonusSections: 'all' | 'none' | null;
  openSections: boolean;
  /** Traps on the floors (ETH-046); on unless `--no-traps`. */
  traps: boolean;
  /** Bounty givers on the floors (ETH-030); on unless `--no-bounty-encounters`. */
  bountyEncounters: boolean;
  /** Cursed modifier bargains on the floors (ETH-105); on unless `--no-cursed-modifiers`. */
  cursedModifiers: boolean;
  /** Spore beds on the floors (ETH-325); on unless `--no-spore-beds`. */
  sporeBeds: boolean;
  /** Legendary effects (ETH-351); on unless `--no-legendaries`. */
  legendaries: boolean;
  /** Decision prompts (ETH-226); on unless `--no-prompts`. */
  prompts: boolean;
  forks: Record<string, string> | null;
  routePreference: RoutePreference | null;
  forkRouteTypes: [string, string] | null;
}

/** The tactics flags alone, as options (nothing for a flag left at its default). */
export function tacticsOptionsOf(args: Pick<RunArgs, 'tactics' | 'loadout' | 'stance' | 'formation' | 'role' | 'range' | 'focus' | 'habits' | 'habitSlots'>): HeadlessOptions {
  return {
    ...(args.tactics === 'none' ? { tactics: 'none' as const } : {}),
    ...(args.loadout === null ? {} : { loadout: args.loadout }),
    ...(args.stance === null ? {} : { stance: args.stance }),
    ...(args.formation === null ? {} : { formation: args.formation }),
    ...(args.role === null ? {} : { role: args.role }),
    ...(args.range === null ? {} : { range: args.range }),
    ...(args.focus === null ? {} : { focus: args.focus }),
    ...(args.habits.length === 0 ? {} : { habits: args.habits }),
    ...(args.habitSlots === null ? {} : { habitSlots: args.habitSlots }),
  };
}

/** The options for a run of `size` adventurers. */
export function runOptionsOf(args: RunArgs, size: number): HeadlessOptions {
  return {
    cap: args.cap,
    ...(args.capExtends === true ? { extendCap: true } : {}),
    ...partyOptions(size, args),
    preset: args.preset,
    upgrades: args.upgrades,
    optIns: args.optIns,
    rules: args.rules,
    ...(args.contract === null ? {} : { contracts: [args.contract] }),
    ...(args.dungeon === null ? {} : { dungeon: args.dungeon }),
    ...(args.floorType === null ? {} : { floorType: args.floorType }),
    ...tacticsOptionsOf(args),
    ...(args.talents === null ? {} : { talents: args.talents }),
    ...(args.omens.length === 0 ? {} : { omens: args.omens }),
    ...(args.eliteBonus > 0 ? { eliteBonus: args.eliteBonus } : {}),
    ...(args.lootMagic > 0 ? { lootMagic: args.lootMagic } : {}),
    ...(args.forkScouting === 0 ? {} : { forkScouting: args.forkScouting }),
    ...(args.supplies.length === 0 ? {} : { supplies: args.supplies }),
    ...(args.stuckByRule ? { stuckByRule: true } : {}),
    ...(args.testSection ? { testSection: true } : {}),
    ...(args.openTestSection ? { openTestSection: true } : {}),
    ...(args.bonusSections === null ? {} : { bonusSections: args.bonusSections }),
    ...(args.openSections ? { openSections: true } : {}),
    ...(args.traps ? { traps: true } : {}),
    ...(args.bountyEncounters ? { bountyEncounters: true } : {}),
    ...(args.cursedModifiers ? { cursedModifiers: true } : {}),
    ...(args.sporeBeds ? { sporeBeds: true } : {}),
    ...(args.legendaries ? { legendaries: true } : {}),
    ...(args.prompts ? { prompts: true } : {}),
    ...(args.forks === null ? {} : { forks: args.forks }),
    ...(args.routePreference === null ? {} : { routePreference: args.routePreference }),
    ...(args.forkRouteTypes === null ? {} : { forkRouteTypes: args.forkRouteTypes }),
  };
}

/** `RunArgs` with everything but the preset, upgrades, rules and cap optional (tests and other callers leave the rest at its default). */
export type PartialRunArgs = Pick<RunArgs, 'cap' | 'preset' | 'upgrades' | 'rules'> & Partial<Omit<RunArgs, 'cap' | 'preset' | 'upgrades' | 'rules'>>;

/** Fills in the defaults of a `PartialRunArgs`. */
export function completeRunArgs(args: PartialRunArgs): RunArgs {
  return {
    optIns: true,
    classId: null,
    raceId: null,
    recruits: false,
    classes: null,
    contract: null,
    dungeon: null,
    floorType: null,
    omens: [],
    eliteBonus: 0,
    lootMagic: 0,
    forkScouting: 0,
    supplies: [],
    tactics: 'defaults',
    loadout: null,
    stance: null,
    formation: null,
    role: null,
    range: null,
    focus: null,
    habits: [],
    habitSlots: null,
    talents: null,
    stuckByRule: false,
    testSection: false,
    openTestSection: false,
    bonusSections: null,
    openSections: false,
    traps: true,
    bountyEncounters: true,
    cursedModifiers: true,
    sporeBeds: true,
    legendaries: true,
    prompts: true,
    forks: null,
    routePreference: null,
    forkRouteTypes: null,
    ...args,
  };
}
