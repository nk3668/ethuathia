/**
 * `buildRunConfig` (docs/ARCHITECTURE.md Â§6.3): profile and Prepare choices in, a checked
 * `RunConfig` out. The app's Descend, auto-restart and every later way of starting a run go
 * through it, so what the town bought always reaches the run.
 */
import {
  BONUS_SECTION_CHANCE,
  BONUS_SECTIONS,
  CLASSES,
  configLootMagic,
  configTrapLedger,
  CONTRACTS,
  forkConfigProblems,
  isBuildingQuest,
  isStampId,
  ITEMS,
  LOST_CHARTS,
  RACES,
  DUNGEON_OLD_DELVE,
  RUN_GATE_INFO,
  START_ENCHANT_PIECES,
  picksProblems,
  START_KNOWN_CATEGORIES,
  talentBuildProblems,
  townSupplyDef,
  upgradeBundle,
  upgradeRunGate,
} from '../../content';
import { Rng } from '../../core';
import { configDepth, configDungeon, hasBundle, omenModifiers, omenProblems, requirementProblems, runModifierListProblems, sectionConfigProblems, startingPicks, tacticPickProblems } from '../../sim';
import type { AdventurerConfig, RunConfig, RunModifierConfig } from '../../sim';
import { trophyRunModifiers } from '../bossTrophies';
import type { Profile } from '../profile';
import type { AdventurerRecord, Adventurers } from '../slices/adventurers';
import { milestoneRequirements } from '../milestones';
import { newRecord, setRecordTalents } from '../adventurers';
import { adoptBuild, kinNamed, resolveSlots } from '../roster';
import { deductSupplies } from '../supplies';
import { ownsTalentTrees, playableTalents } from '../talents';
import { ownedNodes, profileGrants, rankOf } from '../upgrades';
import { availableClasses } from './available';
import { bountyConfigProblems, rematchBounties } from './bounties';
import type { BuildCtx } from './choice';
import { CHOICE_ENTRIES } from './index';
import type { RunChoices } from './index';
import { withOptIns } from './optIns';
import { habitSlotsOf } from './habits';
import { fillParty, MAX_PARTY_SIZE, partySize } from './party';
import { upgradeStartConfig } from './startPerks';
import { plannedPartyMembers, resolveTownSupplies, supplyRoomFor } from './supplies';
import type { PartyMemberLike } from './supplies';
import { playablePicks } from './tacticPicks';

/** The RNG stream name recruits and other setup draws use, seeded from the run's seed. */
export const PREPARE_STREAM = 'prepare';

/**
 * The upgrade nodes whose party bundles every adventurer starts with: owned nodes with a
 * `bundle` grant of scope `party`, in purchase order. The sim attaches each by node id
 * (`bundleOf` reads the node's grants), so stat tooltips credit "Hardy Recruits". A ranked node
 * (ETH-172) is listed once per rank, so its bundle stacks.
 */
export function upgradePartyBundles(profile: Profile): string[] {
  return ownedNodes(profile)
    .filter((node) => upgradeBundle(node, 'party') !== undefined)
    .flatMap((node) => Array.from({ length: rankOf(profile, node.id) }, () => node.id));
}

/**
 * The run modifiers owned upgrades give (ETH-115): one per owned node with a `bundle` grant of
 * scope `run`, in purchase order, keyed and credited by the node (id and name) and carrying the
 * node's merged run-scope grants as its bundle. Scope `party`: an upgrade the player bought helps
 * the party, including allies outside the party roster. A ranked node (ETH-172) gets one per
 * rank, the first keyed by the node id and the rest `<id>#<rank>`, so they stack. A gated grant (`when`) carries its gate into the modifier.
 */
export function upgradeRunModifiers(profile: Profile): RunModifierConfig[] {
  return ownedNodes(profile)
    .filter((node) => upgradeBundle(node, 'run') !== undefined)
    .flatMap((node) => {
      // A gated node (ETH-187: Extraction Drills, Waymark Lanterns) only counts while its gate holds.
      const when = upgradeRunGate(node);
      return Array.from({ length: rankOf(profile, node.id) }, (_, i): RunModifierConfig => ({
        key: i === 0 ? node.id : `${node.id}#${i + 1}`,
        source: { id: node.id, label: when === undefined ? node.name : `${node.name}, ${RUN_GATE_INFO[when].name}` },
        scope: 'party',
        bundle: node.id,
        ...(when === undefined ? {} : { when }),
      }));
    });
}

/**
 * The run modifiers owned upgrades give through the `xpBonus` and `contractRewardBonus` capacities
 * (ETH-132: Guild Chronicles, Contract Bounty): one per owned node that has either, keyed and
 * credited by the node, with every rank summed. The percent becomes a fraction (10 is 0.1).
 */
export function upgradeBonusModifiers(profile: Profile): RunModifierConfig[] {
  const out: RunModifierConfig[] = [];
  for (const node of ownedNodes(profile)) {
    const ranks = rankOf(profile, node.id);
    const sum = (key: string) =>
      node.grants.reduce((total, g) => (g.kind === 'capacity' && g.key === key ? total + g.amount * ranks : total), 0);
    const xp = sum('xpBonus');
    const contract = sum('contractRewardBonus');
    if (xp === 0 && contract === 0) continue;
    out.push({
      key: `${node.id}:bonus`,
      source: { id: node.id, label: node.name },
      scope: 'party',
      ...(xp === 0 ? {} : { xpBonus: xp / 100 }),
      ...(contract === 0 ? {} : { contractBonus: contract / 100 }),
    });
  }
  return out;
}


/** The section types owned upgrades unlock (ETH-301), in purchase order, each once. */
export function openSectionsOf(profile: Profile): string[] {
  const ids = profileGrants(profile).flatMap(({ grant }) => (grant.kind === 'unlock' && BONUS_SECTIONS.has(grant.id) ? [grant.id] : []));
  return [...new Set(ids)];
}

/**
 * The run config for `choices` on this profile: each `RUN_CHOICES` section applies its choice in
 * order (random recruits draw from `seed`, so the same seed gives the same party), then the
 * owned upgrades' party bundles are added to `partyBundles`, their run-scope bundle grants
 * become run modifiers (`upgradeRunModifiers`, ETH-115) and their start perks and trade bonus
 * fill the item config fields (`upgradeStartConfig`, ETH-159). The requirements of locked
 * `metInRun` milestones go into `watchRequirements` (ETH-121). Throws a `RangeError` listing
 * the problems if the result fails `checkRunConfig`. Named slots are resolved first
 * (`resolveSlots`, ETH-068); `replay` is the last party, for a Rematch.
 */
export function buildRunConfig(profile: Profile, remembered: RunChoices, seed: number, replay?: RunConfig['party']): RunConfig {
  const config: RunConfig = { party: [] };
  const choices: RunChoices = { ...remembered, party: resolveSlots(profile, remembered.party) };
  const plannedParty = plannedPartyMembers(profile, choices.party.slots);
  const ctx: BuildCtx = { profile, seed, rng: Rng.seeded(seed, PREPARE_STREAM), config, plannedParty, ...(replay === undefined ? {} : { replay }) };
  for (const [key, section] of CHOICE_ENTRIES) section.apply(ctx, choices[key]);
  // Opt-in nodes count only when switched on (ETH-187); the sections above read the real profile.
  const active = withOptIns(profile, choices.optIns);
  const bundles = upgradePartyBundles(active);
  if (bundles.length > 0) config.partyBundles = [...(config.partyBundles ?? []), ...bundles];
  const mods = [...upgradeRunModifiers(active), ...upgradeBonusModifiers(active), ...trophyRunModifiers(profile)];
  if (mods.length > 0) config.runModifiers = [...(config.runModifiers ?? []), ...mods];
  // The Smithy's start perks and trade bonus (ETH-159), and the Cartographer's loot bonus (ETH-190).
  Object.assign(config, upgradeStartConfig(active));
  // The locked `metInRun` milestones' requirements, for `track.requirements` (ETH-121).
  const watch = milestoneRequirements(profile);
  if (watch.length > 0) config.watchRequirements = watch;
  // The Lost Charts the guild holds (ETH-300): none of them drops again.
  if (profile.lostCharts.owned.length > 0) config.ownedLostCharts = [...profile.lostCharts.owned];
  // The bonus sections the guild's access charts open (ETH-301).
  const openSections = openSectionsOf(profile);
  if (openSections.length > 0) config.openSections = openSections;
  // Which sections the run holds (ETH-406): each type on its own chance, whatever the guild can open.
  config.bonusSections = { chance: BONUS_SECTION_CHANCE };
  // Every run Prepare starts has traps (ETH-046); runs from before keep the config they were made with.
  config.traps = true;
  // And bounty givers (ETH-030), in the same way.
  config.bountyEncounters = true;
  // And spore beds in the strata that grow them (ETH-325).
  config.sporeBeds = true;
  // And legendary effects (ETH-351).
  config.legendaries = true;
  // And decision prompts (ETH-226): whether one pauses is the player's option, not the run's.
  config.prompts = true;
  // And rare mid-run cursed modifier encounters (ETH-105).
  config.cursedModifiers = true;
  // Habit slots (ETH-194): the sim refuses more habits than this.
  config.habitSlots = habitSlotsOf(profile);
  const problems = checkRunConfig(config);
  if (problems.length > 0) throw new RangeError(`Invalid run config: ${problems.join('; ')}`);
  return config;
}

/**
 * The party the Prepare screen's random fill gives `seed`: `size` recruits (default: the
 * profile's party size) from the profile's available classes and races, with names, drawn from
 * the `prepare` stream exactly as `buildRunConfig` draws them. For `size === partySize(profile)`
 * it is `buildRunConfig(profile, defaultRunChoices(), seed).party`. The sim harness's
 * `--recruits` uses it (ETH-178).
 */
export function recruitParty(profile: Profile, seed: number, size: number = partySize(profile)): AdventurerConfig[] {
  const config: RunConfig = { party: [] };
  fillParty({ profile, seed, rng: Rng.seeded(seed, PREPARE_STREAM), config }, [], size);
  return config.party;
}

/**
 * Starts a run (ETH-119): `buildRunConfig`, then gives every party member a record id. This is the
 * one place ids are issued, so every way of launching a run (Descend, Start next run, Rematch,
 * auto-restart, time-away catch-up) calls it and stores the returned profile. A slot that names an
 * adventurer (ETH-068) takes their record. `previous` is the last run's config, for a Rematch: open
 * slots replay who went, and a member who matches one of its party (same name, class and race,
 * whose record is still active: not fallen, retired or trimmed) keeps that record, so the same
 * adventurers carry on. Anyone else is a new recruit and gets a new record, born in this run, with
 * the build of a slot that picked their class. Records of runs never finished are cleared. Pure:
 * the profile is not changed in place, and `buildRunConfig` stays free of records.
 */
export function startRun(
  profile: Profile,
  remembered: RunChoices,
  seed: number,
  previous?: RunConfig,
): { profile: Profile; config: RunConfig } {
  const choices: RunChoices = { ...remembered, party: resolveSlots(profile, remembered.party) };
  const built = buildRunConfig(profile, choices, seed, previous?.party);
  const run = profile.history.totals.runs + 1;
  let adventurers = profile.adventurers;
  // Named adventurers are spoken for before anyone else's record is matched.
  const taken = new Set<string>(choices.party.slots.slice(0, built.party.length).flatMap((s) => (s.recordId === undefined ? [] : [s.recordId])));
  // A record's own tactics picks (ETH-162) go into the config; ones that can no longer be played
  // (an option the content dropped or one locked by an unowned Library node, ETH-163) are
  // omitted so the class's starter build applies. A build with more habits than the profile has
  // slots keeps its first ones (`playablePicks`, the one filter shared with the Prepare screen).
  const withPicks = (member: AdventurerConfig, id: string, slotIndex: number): AdventurerConfig => {
    const rec = adventurers.records[id];
    let next = member;
    const explicitSlot = choices.party.slots[slotIndex]?.classId === member.classId && choices.party.slots[slotIndex]?.talents !== undefined;
    if (!explicitSlot && ownsTalentTrees(profile) && rec?.talents !== undefined) {
      const storedTalents = playableTalents(profile, member.classId, rec.talents);
      const { talents: _drop, ...rest } = next;
      void _drop;
      next = Object.keys(storedTalents).length === 0 ? rest : { ...rest, talents: storedTalents };
    }
    // Picks come after talents: an option a talent gates (ETH-038) stays only while the adventurer still holds it.
    if (member.tactics === undefined) {
      const stored = rec?.tactics;
      if (stored !== undefined && picksProblems(stored).length === 0) {
        const tactics = playablePicks(profile, stored, { classId: member.classId, talents: next.talents ?? {} });
        if (tactics !== undefined) next = { ...next, tactics };
      }
    }
    return next;
  };
  const party = built.party.map((member, slotIndex) => {
    const named = choices.party.slots[slotIndex]?.recordId;
    if (named !== undefined) return withPicks({ ...member, recordId: named }, named, slotIndex);
    const same = previous?.party.find(
      (p) =>
        p.recordId !== undefined &&
        !taken.has(p.recordId) &&
        adventurers.records[p.recordId]?.status === 'active' &&
        p.name === member.name &&
        p.classId === member.classId &&
        p.raceId === member.raceId,
    );
    if (same?.recordId !== undefined) {
      taken.add(same.recordId);
      return withPicks({ ...member, recordId: same.recordId }, same.recordId, slotIndex);
    }
    const made = newRecord(adventurers, { name: member.name, classId: member.classId, raceId: member.raceId, born: run });
    adventurers = made.slice;
    // A random recruit's rolled talents (ETH-217) go on its new record, so a survivor joins the roster with them.
    const slotPick = choices.party.slots[slotIndex];
    const chosenClass = slotPick?.classId !== null && slotPick?.classId === member.classId;
    if (!chosenClass && member.talents !== undefined) adventurers = setRecordTalents(adventurers, made.record.id, member.talents);
    if (chosenClass && slotPick !== undefined) adventurers = adoptBuild(adventurers, made.record.id, slotPick);
    taken.add(made.record.id);
    return withPicks({ ...member, recordId: made.record.id }, made.record.id, slotIndex);
  });
  const config: RunConfig = { ...built, party };
  if (previous !== undefined) {
    // A Rematch keeps the last run's bounties, though the board has moved on (ETH-029).
    const bounties = rematchBounties(profile, previous, config);
    if (bounties.length > 0) config.bounties = bounties;
    else Reflect.deleteProperty(config, 'bounties');
    const openClasses = new Set(availableClasses(profile).map((d) => d.id));
    const rematchParty: PartyMemberLike[] = party.map((member, slotIndex) => {
      const pick = choices.party.slots[slotIndex];
      const chosen = pick !== undefined && pick.classId !== null && openClasses.has(pick.classId) && pick.classId === member.classId;
      return chosen ? member : { classId: null };
    });
    const townSupplies = resolveTownSupplies(profile, choices.supplies, rematchParty);
    const supplyRoom = supplyRoomFor(profile, townSupplies);
    if (townSupplies.length > 0) config.townSupplies = townSupplies;
    else Reflect.deleteProperty(config, 'townSupplies');
    if (Object.keys(supplyRoom).length > 0) config.supplyRoom = supplyRoom;
    else Reflect.deleteProperty(config, 'supplyRoom');
  }
  const supplies = deductSupplies(profile.supplies, config.townSupplies ?? []);
  adventurers = clearUnfinished(adventurers, new Set(party.map((m) => m.recordId)));
  return { profile: { ...profile, adventurers, supplies }, config };
}

/** Without the records of recruits whose run was never finished (ETH-068), except those going now. */
function clearUnfinished(slice: Adventurers, going: ReadonlySet<string | undefined>): Adventurers {
  const kin = kinNamed(slice);
  const stays = (r: AdventurerRecord) => r.status !== 'active' || r.history.runs > 0 || going.has(r.id) || kin.has(r.id);
  return { ...slice, records: Object.fromEntries(Object.entries(slice.records).filter(([, r]) => stays(r))) };
}

/** Problems with a run config, one line each, or an empty list if the sim can start it. */
export function checkRunConfig(config: RunConfig): string[] {
  const problems: string[] = [];
  if (config.party.length === 0) problems.push('the party is empty');
  if (config.party.length > MAX_PARTY_SIZE) problems.push(`the party has ${config.party.length} adventurers, at most ${MAX_PARTY_SIZE} may go`);
  config.party.forEach((m, i) => {
    if (m.name.trim() === '') problems.push(`party[${i}] has no name`);
    if (!CLASSES.has(m.classId)) problems.push(`party[${i}] has unknown class "${m.classId}"`);
    if (!RACES.has(m.raceId)) problems.push(`party[${i}] has unknown race "${m.raceId}"`);
    if (m.stamp !== undefined && !isStampId(m.stamp)) problems.push(`party[${i}] has unknown stamp "${m.stamp}"`);
    if (CLASSES.has(m.classId)) {
      for (const p of tacticPickProblems(startingPicks(m.classId, config.tactics, m.tactics), config.habitSlots, { classId: m.classId, talents: m.talents ?? {} })) problems.push(`party[${i}] has invalid tactics: ${p}`);
      if (m.talents !== undefined) {
        for (const p of talentBuildProblems(m.classId, m.talents)) problems.push(`party[${i}] has invalid talents: ${p}`);
      }
    }
    if (m.masteryOverflow !== undefined && (!Number.isSafeInteger(m.masteryOverflow) || m.masteryOverflow < 1)) {
      problems.push(`party[${i}] has invalid masteryOverflow "${String(m.masteryOverflow)}"`);
    }
  });
  for (const id of config.partyBundles ?? []) if (!hasBundle(id)) problems.push(`unknown party bundle "${id}"`);
  const omenIssues = omenProblems(config.omens);
  problems.push(...omenIssues);
  problems.push(...runModifierListProblems([...(config.runModifiers ?? []), ...(omenIssues.length === 0 ? omenModifiers(config.omens) : [])]));
  for (const piece of config.kitEnchant ?? []) {
    if (!START_ENCHANT_PIECES.includes(piece)) problems.push(`unknown kitEnchant piece "${String(piece)}"`);
  }
  for (const piece of config.kitTier ?? []) {
    if (!START_ENCHANT_PIECES.includes(piece)) problems.push(`unknown kitTier piece "${String(piece)}"`);
  }
  for (const cat of config.startKnown ?? []) {
    if (!START_KNOWN_CATEGORIES.includes(cat)) problems.push(`unknown startKnown category "${String(cat)}"`);
  }
  if (config.tradeBonus !== undefined && (!Number.isFinite(config.tradeBonus) || config.tradeBonus < 0)) {
    problems.push(`tradeBonus ${String(config.tradeBonus)} must be a finite number of 0 or more`);
  }
  for (const { item, qty } of config.startStock ?? []) {
    if (!ITEMS.has(item)) problems.push(`unknown starting item "${item}"`);
    else {
      const def = ITEMS.get(item);
      if (def.gear === undefined && def.category !== 'potion' && def.category !== 'flask' && def.category !== 'scroll' && def.category !== 'food' && def.category !== 'reagent') {
        problems.push(`starting item "${item}" cannot be kit (${def.category})`);
      }
    }
    if (!Number.isSafeInteger(qty) || qty < 1) problems.push(`starting item "${item}" has invalid quantity ${String(qty)}`);
  }
  for (const { item, qty } of config.townSupplies ?? []) {
    if (!ITEMS.has(item)) problems.push(`unknown town supply "${item}"`);
    else if (ITEMS.get(item).category !== 'reagent') problems.push(`town supply "${item}" is not a reagent`);
    if (!Number.isSafeInteger(qty) || qty < 1) problems.push(`town supply "${item}" has invalid quantity ${String(qty)}`);
  }
  if (config.supplyRoom !== undefined) {
    for (const [item, room] of Object.entries(config.supplyRoom)) {
      const def = townSupplyDef(item);
      if (def === undefined) problems.push(`unknown supplyRoom item "${item}"`);
      else if (!Number.isSafeInteger(room) || room < 0 || room > def.maxStock) {
        problems.push(`supplyRoom "${item}" (${String(room)}) must be an integer in 0..${def.maxStock}`);
      }
    }
  }
  const charts = config.ownedLostCharts ?? [];
  for (const id of charts) if (!LOST_CHARTS.has(id)) problems.push(`unknown Lost Chart "${id}"`);
  if (new Set(charts).size !== charts.length) problems.push('a Lost Chart is owned twice');
  const contracts = config.contracts ?? [];
  for (const id of contracts) if (!CONTRACTS.has(id)) problems.push(`unknown contract "${id}"`);
  if (new Set(contracts).size !== contracts.length) problems.push('a contract is taken twice');
  const dungeonId = config.dungeonId ?? DUNGEON_OLD_DELVE.id;
  problems.push(...bountyConfigProblems(config, DUNGEON_OLD_DELVE.id));
  for (const id of contracts) {
    const home = CONTRACTS.has(id) ? CONTRACTS.get(id).dungeon : undefined;
    if (home !== undefined && home !== dungeonId) problems.push(`contract "${id}" is only offered in dungeon "${home}", not "${dungeonId}"`);
  }
  if (contracts.filter((id) => CONTRACTS.has(id) && isBuildingQuest(CONTRACTS.get(id))).length > 1) problems.push('only one building quest may be taken per run');
  (config.watchRequirements ?? []).forEach((req, i) => {
    for (const problem of requirementProblems(req, 'run')) problems.push(`watchRequirements[${i}].${problem}`);
  });
  try {
    configLootMagic(config.lootMagic);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  try {
    configTrapLedger(config.trapLedger);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  try {
    configDepth(config);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  try {
    problems.push(...forkConfigProblems(configDungeon(config), config.forks, config.routePreference, config.forkRouteTypes, config.forkScouting));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!problems.includes(message)) problems.push(message);
  }
  problems.push(...sectionConfigProblems(config.openSections, config.bonusSections));
  return problems;
}
