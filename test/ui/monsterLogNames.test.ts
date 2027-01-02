/**
 * ETH-391: monster names in status, door, vent, trap, and every other log line.
 * Uses a `nameOf` that knows only the party (matching `LogPanel.tsx`), failing on any `#id`.
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_GROVE_KEEPERS, MONSTERS, STATUSES } from '../../src/content';
import {
  CODEX_TRACKER,
  createRun,
  getEntity,
  moveEntity,
  performAction,
  spawnMonster,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, EntityId, SimEvent, SimEventType } from '../../src/sim';
import { applyStatus, absorbShield, inSight, removeStatus, tickStatuses } from '../../src/sim/stats/statuses';
import { describe as describeEvent, LOG_TEXT, logLines } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const PARTY_ONLY = (id: EntityId): string => (id === 1 ? 'Mira' : id === 2 ? 'Bram' : `#${id}`);
const MONSTER_ID = 74;
const PLAIN = 'monster.gloam_rat';
const AT = { turn: 1, floor: 'd1', pos: { x: 2, y: 1 } };
const RULE = { set: 'baseline' as const, index: 0 };

const UNIQUE_DEF = MONSTERS.all().find((m) => m.unique === true)?.id ?? PLAIN;

const ZERO_REWARDS = { renown: 0, trophies: 0, favor: 0, fragments: 0 };
const SIGN = { stratum: 'stratum.damp_crypt', routeType: 'route.standard' };

/** One representative event for every `SimEventType`. Monster-capable events use `MONSTER_ID` (74). */
const SAMPLE_EVENTS: Readonly<Record<SimEventType, SimEvent>> = {
  // Core
  moved: { type: 'moved', turn: 1, actor: 1, from: { x: 1, y: 1 }, to: { x: 2, y: 1 } },
  waited: { type: 'waited', turn: 1, actor: 1 },
  waded: { type: 'waded', ...AT, actor: 1 },
  sporeBedCrossed: { type: 'sporeBedCrossed', ...AT, actor: 1 },
  ventScorched: { type: 'ventScorched', ...AT, actor: MONSTER_ID, actorDef: PLAIN },
  swapped: { type: 'swapped', turn: 1, actor: 1, other: 2, from: { x: 1, y: 1 }, to: { x: 2, y: 1 } },
  doorOpened: { type: 'doorOpened', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, door: 9, pos: { x: 3, y: 1 } },
  actionFailed: { type: 'actionFailed', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, action: 'move', reason: 'blocked' },
  ruleFired: { type: 'ruleFired', turn: 1, actor: 1, rule: RULE, condition: 'cond.always', action: 'act.wait', detail: 'Waiting' },
  stuck: { type: 'stuck', ...AT, actor: 1, rule: RULE, action: 'act.explore', turns: 5, detail: 'Stuck' },
  zoneTolerated: { type: 'zoneTolerated', ...AT, actor: 1, rule: RULE, zone: 'Smoke', turns: 10, detail: 'Ignoring smoke' },
  recovering: { type: 'recovering', ...AT, actor: 1, rule: RULE, turns: 10, detail: 'Resting' },
  zoneHoldEnded: { type: 'zoneHoldEnded', ...AT, actor: 1, rule: RULE, zone: 'Thorns', turns: 5, detail: 'Crossing thorns' },
  floorBudgetSpent: { type: 'floorBudgetSpent', ...AT, actor: 1, rule: RULE, dir: 'down', turns: 100, budget: 60, idle: 20, detail: 'Heading down' },
  possessed: { type: 'possessed', turn: 1, actor: 1 },
  released: { type: 'released', turn: 1, actor: 1 },
  tacticsSet: { type: 'tacticsSet', turn: 1, actor: 1, axis: 'stance', options: [] },
  gearOrdered: { type: 'gearOrdered', turn: 1, actor: 1, order: 'cancel' },
  throwOrderRedirected: { type: 'throwOrderRedirected', turn: 1, actor: 1, from: MONSTER_ID, fromDef: PLAIN, to: 75, toDef: PLAIN, why: 'dead' },
  gearOrderDropped: { type: 'gearOrderDropped', turn: 1, actor: 1, note: 'gone' },
  giveOrdered: { type: 'giveOrdered', turn: 1, actor: 1, to: 2, order: 'cancel' },
  giveDropped: { type: 'giveDropped', turn: 1, actor: 1, note: 'full' },
  stashOrdered: { type: 'stashOrdered', turn: 1, actor: 1, order: 'unqueue' },
  stashOrderDropped: { type: 'stashOrderDropped', turn: 1, actor: 1, note: 'full' },
  commandRejected: { type: 'commandRejected', turn: 1, command: 'bad', reason: 'no' },

  // Stats
  statusApplied: { type: 'statusApplied', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.stunned', turns: 1, potency: 1, mode: 'new' },
  statusSighted: { type: 'statusSighted', turn: 1, actor: 1, status: 'status.stunned' },
  shieldAbsorbed: { type: 'shieldAbsorbed', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.warded', amount: 3, remaining: 4, source: 'actor.adventurer' },
  statusExpired: { type: 'statusExpired', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.stunned' },
  statusRemoved: { type: 'statusRemoved', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.poisoned', source: 'ability.mend' },
  statusResisted: { type: 'statusResisted', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.stunned', by: 'status.steadied' },
  turnLost: { type: 'turnLost', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.stunned' },
  regrowthHeld: { type: 'regrowthHeld', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, status: 'status.burning' },
  healed: { type: 'healed', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, amount: 4, source: 'status.regenerating' },
  damaged: { type: 'damaged', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, amount: 2, source: 'status.burning' },
  xpGained: { type: 'xpGained', turn: 1, actor: 1, classId: 'class.vanguard', amount: 5, xp: 5, reason: 'kill', source: PLAIN },
  leveledUp: { type: 'leveledUp', ...AT, actor: 1, name: 'Mira', classId: 'class.vanguard', level: 2, gains: {} },
  runModifierAdded: { type: 'runModifierAdded', turn: 1, key: 'k', source: { id: 'omen.gloom', label: 'Gloom' }, scope: 'party' },
  runModifierRemoved: { type: 'runModifierRemoved', turn: 1, key: 'k', source: { id: 'omen.gloom', label: 'Gloom' }, reason: 'expired' },
  eclipseShifted: { type: 'eclipseShifted', turn: 1, phase: 'eclipse' },

  // Combat
  companionJoined: { type: 'companionJoined', ...AT, companion: MONSTER_ID, def: PLAIN, kind: 'pet', leader: 1, name: "Mira's gloam rat" },
  companionLeft: { type: 'companionLeft', ...AT, companion: MONSTER_ID, def: PLAIN, kind: 'pet', leader: 1, name: "Mira's gloam rat" },
  attacked: { type: 'attacked', ...AT, actor: MONSTER_ID, actorDef: PLAIN, target: 1, targetDef: 'actor.adventurer', damage: 2, hp: 5, maxHp: 7 },
  missed: { type: 'missed', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, target: 1, targetDef: 'actor.adventurer' },
  thrown: { type: 'thrown', ...AT, actor: 1, actorDef: 'actor.adventurer', target: MONSTER_ID, targetDef: PLAIN, item: 'item.thunderpod' },
  died: { type: 'died', ...AT, actor: MONSTER_ID, def: PLAIN, name: 'Gloam rat', cause: 'status.poisoned', killer: 75, killerDef: PLAIN },
  killed: { type: 'killed', ...AT, killer: MONSTER_ID, killerDef: PLAIN, byParty: false, victim: 75, victimDef: PLAIN, threat: 1 },
  monsterSighted: { type: 'monsterSighted', ...AT, actor: 1, monster: MONSTER_ID, def: PLAIN },
  monsterWoke: { type: 'monsterWoke', ...AT, monster: MONSTER_ID, def: PLAIN, cause: 'proximity', by: 1, kin: 0 },
  bossRally: { type: 'bossRally', ...AT, actor: 1, foe: MONSTER_ID, def: PLAIN, phase: 'gather', other: 2 },
  ambushStrike: { type: 'ambushStrike', ...AT, actor: 1, actorDef: 'actor.adventurer', target: MONSTER_ID, targetDef: PLAIN },
  abilityUsed: { type: 'abilityUsed', ...AT, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.mend', targets: [2] },
  monsterSpent: { type: 'monsterSpent', ...AT, actor: MONSTER_ID, actorDef: PLAIN, ability: 'ability.m_bone_knit' },
  legendaryFired: { type: 'legendaryFired', ...AT, actor: 1, actorDef: 'actor.adventurer', artifact: 'artifact.emberbrand', other: MONSTER_ID, otherDef: PLAIN },
  fatalSaved: { type: 'fatalSaved', ...AT, actor: 1, actorDef: 'actor.adventurer', artifact: 'artifact.emberbrand', hp: 1, healed: 1 },
  abilityTriggered: { type: 'abilityTriggered', ...AT, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.vanguard_last_bastion', other: 2 },
  cooldownCut: { type: 'cooldownCut', turn: 1, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.mend', turns: 1, left: 0 },
  mpRestored: { type: 'mpRestored', turn: 1, actor: 1, actorDef: 'actor.adventurer', amount: 3, source: 'ability.mend' },
  bonusApplied: { type: 'bonusApplied', turn: 1, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.mend', source: 'upgrade.warding_lore', stat: 'healing', amount: 2 },
  pushedBack: { type: 'pushedBack', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, from: { x: 1, y: 1 }, to: { x: 2, y: 1 }, tiles: 1, floor: 'd1', source: 'ability.mend' },
  hatched: { type: 'hatched', ...AT, actor: MONSTER_ID, actorDef: PLAIN, brood: 75, broodDef: PLAIN },
  pulled: { type: 'pulled', turn: 1, actor: MONSTER_ID, actorDef: PLAIN, by: 1, byDef: 'actor.adventurer', from: { x: 3, y: 1 }, to: { x: 2, y: 1 }, tiles: 1, floor: 'd1', source: 'ability.mend' },
  recovered: { type: 'recovered', turn: 1, actor: 1, amount: 2 },
  fleeFailed: { type: 'fleeFailed', ...AT, actor: 1, enemy: MONSTER_ID, enemyDef: PLAIN, chance: 30 },
  guarded: { type: 'guarded', ...AT, actor: MONSTER_ID, actorDef: PLAIN, protected: 75, protectedDef: PLAIN, attacker: 1, attackerDef: 'actor.adventurer' },
  corpseConsumed: { type: 'corpseConsumed', ...AT, actor: 1, monsterDef: PLAIN, monsterName: 'Gloam rat', healed: 3, hp: 6, maxHp: 8 },
  zoneCreated: { type: 'zoneCreated', ...AT, zoneId: 1, name: 'Fire', source: 'ability.mend', faction: 'party', affects: 'foes', disposition: 'harmful', radius: 1, turns: 3 },
  zoneExpired: { type: 'zoneExpired', ...AT, zoneId: 1, name: 'Fire', source: 'ability.mend', disposition: 'harmful' },

  // Floors & traps
  tookStairs: { type: 'tookStairs', turn: 1, actor: 1, from: 'd1', to: 'd2', dir: 'down', depth: 2, pos: { x: 2, y: 1 } },
  routeChosen: { type: 'routeChosen', turn: 1, actor: 1, floor: 'd2', stratum: 'stratum.damp_crypt', name: 'Damp Crypt', reason: 'closer' },
  routeOrdered: { type: 'routeOrdered', turn: 1, floor: 'd2', stratum: 'stratum.damp_crypt', name: 'Damp Crypt' },
  routeOrderCancelled: { type: 'routeOrderCancelled', turn: 1, floor: 'd2' },
  stairsCollapsed: { type: 'stairsCollapsed', ...AT, actor: 1 },
  forkSignsRead: { type: 'forkSignsRead', ...AT, actor: 1, usual: SIGN, alternate: SIGN },
  forkScouted: { type: 'forkScouted', turn: 1, usual: SIGN, alternate: SIGN },
  routeFollowed: { type: 'routeFollowed', turn: 1, floor: 'd2', depth: 2, routeType: 'route.standard', name: 'Damp Crypt' },
  floorEntered: { type: 'floorEntered', turn: 1, actor: 1, floor: 'd2', depth: 2, firstVisit: true, floorType: null },
  stratumEntered: { type: 'stratumEntered', turn: 1, floor: 'd2', depth: 2, stratum: 'stratum.damp_crypt', name: 'Damp Crypt' },
  leftDungeon: { type: 'leftDungeon', ...AT, actor: 1, party: [1] },
  gateSighted: { type: 'gateSighted', ...AT, actor: 1, feature: 9, section: 'section.vault' },
  gateOpened: { type: 'gateOpened', ...AT, actor: 1, feature: 9, section: 'section.vault' },
  sectionEntered: { type: 'sectionEntered', ...AT, actor: 1, section: 'section.vault' },
  sectionLeft: { type: 'sectionLeft', ...AT, actor: 1, section: 'section.vault', reason: 'left' },
  sectionGivenUp: { type: 'sectionGivenUp', ...AT, actor: 1, section: 'section.vault', reason: 'stuck' },
  floorCharted: { type: 'floorCharted', turn: 1, actor: 1, floor: 'd2', depth: 2 },
  floorMapped: { type: 'floorMapped', turn: 1, actor: 1, floor: 'd1', depth: 1 },
  ambushSprung: { type: 'ambushSprung', ...AT, actor: 1, section: 'section.vault', count: 2 },
  gateRefused: { type: 'gateRefused', ...AT, actor: 1, section: 'section.vault', reason: 'sealed' },
  groveOfferLost: { type: 'groveOfferLost', ...AT },
  encounterSighted: { type: 'encounterSighted', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers' },
  trapFound: { type: 'trapFound', ...AT, actor: 1, trap: 'trap.dart_slit', how: 'noticed' },
  trapSprung: { type: 'trapSprung', ...AT, actor: MONSTER_ID, actorDef: PLAIN, trap: 'trap.dart_slit' },
  trapDisarmed: { type: 'trapDisarmed', ...AT, actor: 1, trap: 'trap.dart_slit' },
  scenerySighted: { type: 'scenerySighted', ...AT, actor: 1, feature: 9, def: 'feature.door' },
  curtainSighted: { type: 'curtainSighted', ...AT, actor: 1, feature: 9, def: 'feature.curtain' },
  encounterUsed: { type: 'encounterUsed', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers', choice: 'take', left: 0 },
  tempered: { type: 'tempered', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers', item: 'item.iron_hatchet', name: '+1 Iron hatchet', enchant: 1 },
  temperSalvaged: { type: 'temperSalvaged', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers', gold: 5 },
  encounterGranted: { type: 'encounterGranted', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers', gold: 5, qty: 1 },
  encounterSpawned: { type: 'encounterSpawned', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers', count: 1 },
  encounterWoke: { type: 'encounterWoke', ...AT, actor: 1, feature: 9, encounter: 'encounter.grove_keepers' },
  encounterSpent: { type: 'encounterSpent', ...AT, feature: 9, encounter: 'encounter.grove_keepers' },
  stairsRevealed: { type: 'stairsRevealed', ...AT, actor: 1, source: 'talent.outrider_lay_of_the_land' },
  cursedBargainTaken: { type: 'cursedBargainTaken', ...AT, actor: 1, feature: 9, encounter: 'encounter.black_well', curse: 'curse.test', label: 'Dark Bargain', rewardBonus: 0.1, depth: 1 },
  dungeonStirred: { type: 'dungeonStirred', turn: 1, floor: 'd1', depth: 1 },
  floorTimeLow: { type: 'floorTimeLow', turn: 1, floor: 'd1', depth: 1, left: 10 },
  huntersArrived: { type: 'huntersArrived', turn: 1, floor: 'd1', depth: 1 },
  unquietArrived: { type: 'unquietArrived', turn: 1, floor: 'd1', depth: 1 },
  floorRespawned: { type: 'floorRespawned', turn: 1, floor: 'd1', depth: 1, count: 2, wave: 1 },

  // Items
  itemSighted: { type: 'itemSighted', ...AT, actor: 1, item: 'item.mending_draught', qty: 1 },
  pickedUp: { type: 'pickedUp', ...AT, actor: 1, item: 'item.mending_draught', qty: 1, value: 10 },
  goldPickedUp: { type: 'goldPickedUp', ...AT, actor: 1, item: 'item.gold', amount: 5 },
  dropped: { type: 'dropped', ...AT, actor: 1, item: 'item.mending_draught', qty: 1 },
  itemGiven: { type: 'itemGiven', ...AT, actor: 1, to: 2, item: 'item.mending_draught', qty: 1, how: 'hand', by: 'order' },
  itemStashed: { type: 'itemStashed', ...AT, actor: 1, item: 'item.mending_draught', qty: 1, used: 1, limit: 10, how: 'turn', by: 'order' },
  itemTaken: { type: 'itemTaken', ...AT, actor: 1, item: 'item.mending_draught', qty: 1, how: 'turn', by: 'order', use: 'quaff' },
  itemSalvaged: { type: 'itemSalvaged', ...AT, actor: 1, item: 'item.iron_cap', qty: 1, value: 10 },
  used: { type: 'used', ...AT, actor: 1, item: 'item.mending_draught' },
  potionIneffective: { type: 'potionIneffective', ...AT, actor: 1, item: 'item.mending_draught' },
  equipped: { type: 'equipped', ...AT, actor: 1, item: 'item.iron_hatchet', slot: 'mainHand', replaced: null },
  unequipped: { type: 'unequipped', ...AT, actor: 1, item: 'item.iron_hatchet', slot: 'mainHand' },
  itemIdentified: { type: 'itemIdentified', ...AT, actor: 1, item: 'item.iron_hatchet', name: 'Iron hatchet', was: 'hatchet', method: 'equip' },
  cacheSighted: { type: 'cacheSighted', ...AT, actor: 1 },
  cacheOpened: { type: 'cacheOpened', ...AT, actor: 1 },
  gearHeld: { type: 'gearHeld', ...AT, actor: 1, note: 'keeping' },
  itemUncursed: { type: 'itemUncursed', ...AT, actor: 1, item: 'item.iron_hatchet', name: 'Iron hatchet', slot: 'mainHand' },

  // Prompts
  promptOpened: { type: 'promptOpened', turn: 1, prompt: '1', kind: 'fork', floor: 'd1' },
  promptAnswered: { type: 'promptAnswered', turn: 1, prompt: '1', kind: 'fork', floor: 'd1', choice: 'left' },
  promptClosed: { type: 'promptClosed', turn: 1, prompt: '1', kind: 'fork', floor: 'd1', reason: 'expired' },

  // Quests
  bountiesTaken: { type: 'bountiesTaken', turn: 1, bounties: [] },
  bountyFound: { type: 'bountyFound', turn: 1, actor: 1, encounter: 'encounter.grove_keepers', bounty: 'bounty.test', target: 1, reward: ZERO_REWARDS },
  bountyProgress: { type: 'bountyProgress', turn: 1, bounty: 'bounty.test', current: 1, target: 2 },
  bountyCompleted: { type: 'bountyCompleted', turn: 1, bounty: 'bounty.test', actor: 1, reward: ZERO_REWARDS },
  branchCrossed: { type: 'branchCrossed', turn: 1, floor: 'd2', stratum: 'stratum.damp_crypt', routeType: 'route.standard' },
  contractsTaken: { type: 'contractsTaken', turn: 1, contracts: [] },
  contractProgress: { type: 'contractProgress', turn: 1, contract: 'contract.test', current: 1, target: 2 },
  contractCompleted: { type: 'contractCompleted', ...AT, contract: 'contract.test', actor: 1, reward: ZERO_REWARDS },
  contractLost: { type: 'contractLost', turn: 1, contract: 'contract.test' },
  contractFoeGivenUp: { type: 'contractFoeGivenUp', turn: 1, contract: 'contract.test', reason: 'budget', floor: 'd1' },
  contractImpossible: { type: 'contractImpossible', turn: 1, contract: 'contract.test' },
  contractGoodsDropped: { type: 'contractGoodsDropped', ...AT, actor: 1, item: 'item.mending_draught', qty: 1 },

  // Run
  runStarted: { type: 'runStarted', turn: 0, party: [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], depth: 3, floorType: null },
  kitIssued: { type: 'kitIssued', turn: 0, actor: 1, name: 'Mira', items: ['item.mending_draught'] },
  crateIssued: { type: 'crateIssued', turn: 0, actor: 1, name: 'Mira' },
  startKnown: { type: 'startKnown', turn: 0, categories: ['potion'] },
  prospecting: { type: 'prospecting', turn: 1, ranks: 1 },
  turnedBack: { type: 'turnedBack', turn: 1, reason: 'ordered', actor: 1 },
  fell: { type: 'fell', ...AT, actor: 1, name: 'Mira', depth: 1, killer: null },
  revived: { type: 'revived', ...AT, actor: 1, name: 'Mira', by: 2, source: 'ability.mend', hp: 5, maxHp: 10, depth: 1 },
  prizeWon: { type: 'prizeWon', ...AT, actor: 1, source: 'encounter.grove_keepers', def: PLAIN, xp: 10, mastery: 5 },
  fragmentsAwarded: { type: 'fragmentsAwarded', ...AT, amount: 5, source: 'encounter.grove_keepers', name: 'Grove keepers' },
  lostChartFound: { type: 'lostChartFound', ...AT, chart: 'chart.test', name: 'Lost Chart', monsterDef: PLAIN },
  earningsLost: { type: 'earningsLost', turn: 1, lost: ZERO_REWARDS, atRisk: ZERO_REWARDS, share: 0.25, depth: 1 },
  goldSettled: { type: 'goldSettled', turn: 1, gold: 10, trophies: 1, lost: false },
  itemsSettled: { type: 'itemsSettled', turn: 1, items: 1, value: 10, trophies: 1, lost: false },
  stashSettled: { type: 'stashSettled', turn: 1, items: 1, value: 10, trophies: 1 },
  suppliesSettled: { type: 'suppliesSettled', turn: 1, returned: {}, banked: {}, sold: {}, lost: {}, wipe: false },
  runEnded: { type: 'runEnded', turn: 1, outcome: 'retreat', cause: 'Left', depth: 1 },
};

describe('monster names across log text (ETH-391)', () => {
  it('words every event type with a party-only nameOf and never outputs #id', () => {
    expect(Object.keys(SAMPLE_EVENTS).sort()).toEqual(Object.keys(LOG_TEXT).sort());
    for (const [type, event] of Object.entries(SAMPLE_EVENTS)) {
      const { text } = describeEvent(event, PARTY_ONLY);
      expect(text, `${type}: ${text}`).not.toMatch(/#\d+/);
    }
  });

  it('names plain, altered, unique monsters, grove keepers, and keeps party wording unchanged', () => {
    const cases: { label: string; actor: EntityId; actorDef?: string; names?: Record<EntityId, { name: string; proper?: true }>; lead: string }[] = [
      { label: 'party', actor: 1, lead: 'Mira' },
      { label: 'plain monster', actor: MONSTER_ID, actorDef: PLAIN, lead: 'The gloam rat' },
      { label: 'altered monster', actor: MONSTER_ID, actorDef: PLAIN, names: { [MONSTER_ID]: { name: 'Venomous gloam rat' } }, lead: 'The venomous gloam rat' },
      { label: 'unique monster', actor: MONSTER_ID, actorDef: UNIQUE_DEF, names: { [MONSTER_ID]: { name: 'Vell the Unbowed', proper: true } }, lead: 'Vell the Unbowed' },
      { label: 'grove keeper', actor: MONSTER_ID, actorDef: FEATURE_GROVE_KEEPERS.id, names: { [MONSTER_ID]: { name: 'Grove keeper' } }, lead: 'The grove keeper' },
    ];

    for (const { label, actor, actorDef, names, lead } of cases) {
      const fields = { actor, ...(actorDef === undefined ? {} : { actorDef }), ...(names === undefined ? {} : { names }) };
      const events: { event: SimEvent; expected: string }[] = [
        { event: { type: 'statusApplied', turn: 1, ...fields, status: 'status.stunned', turns: 1, potency: 1, mode: 'new' }, expected: `${lead} is Stunned (1 turn).` },
        { event: { type: 'statusApplied', turn: 1, ...fields, status: 'status.bleeding', turns: 3, potency: 1, mode: 'stacked' }, expected: `${lead} is Bleeding again, stacking (3 turns).` },
        { event: { type: 'statusApplied', turn: 1, ...fields, status: 'status.burning', turns: 2, potency: 1, mode: 'refreshed' }, expected: `${lead} is Burning again, refreshed (2 turns).` },
        { event: { type: 'statusExpired', turn: 1, ...fields, status: 'status.stunned' }, expected: `${lead} is no longer Stunned.` },
        { event: { type: 'statusRemoved', turn: 1, ...fields, status: 'status.poisoned', source: 'ability.mend' }, expected: `${lead} is cured of Poisoned (Mend).` },
        { event: { type: 'statusResisted', turn: 1, ...fields, status: 'status.stunned', by: 'status.steadied' }, expected: `${lead} can't be Stunned right now: Steadied.` },
        { event: { type: 'statusResisted', turn: 1, ...fields, status: 'status.stunned', chance: 30 }, expected: `${lead} shrugs off Stunned.` },
        { event: { type: 'shieldAbsorbed', turn: 1, ...fields, status: 'status.warded', amount: 4, remaining: 6, source: 'actor.adventurer' }, expected: `${lead}’s Warded absorbs 4 damage (6 left).` },
        { event: { type: 'turnLost', turn: 1, ...fields, status: 'status.stunned' }, expected: `${lead} is Stunned and loses the turn.` },
        { event: { type: 'regrowthHeld', turn: 1, ...fields, status: 'status.burning' }, expected: `${lead} does not mend: Burning stops its regrowth.` },
        { event: { type: 'healed', turn: 1, ...fields, amount: 5, source: 'status.regenerating' }, expected: `${lead} heals 5 HP (Regenerating).` },
        { event: { type: 'damaged', turn: 1, ...fields, amount: 2, source: 'status.burning' }, expected: `${lead} loses 2 HP (Burning).` },
        { event: { type: 'ventScorched', ...AT, ...fields }, expected: `${lead} is scorched by a fire vent.` },
        { event: { type: 'doorOpened', turn: 1, ...fields, door: 9, pos: { x: 3, y: 1 } }, expected: `${lead} opens a door.` },
        { event: { type: 'actionFailed', turn: 1, ...fields, action: 'move', reason: 'blocked' }, expected: `${lead} can't move (blocked)` },
        { event: { type: 'trapSprung', ...AT, actor, actorDef: actorDef ?? 'actor.adventurer', trap: 'trap.dart_slit', ...(names === undefined ? {} : { names }) }, expected: `${lead} springs a dart slit.` },
        {
          event: { type: 'died', ...AT, actor: 99, def: PLAIN, name: 'Mossling', cause: 'status.poisoned', killer: actor, ...(actorDef === undefined ? {} : { killerDef: actorDef }), ...(names === undefined ? {} : { names }) },
          expected: `The mossling dies from Poisoned inflicted by ${lead.startsWith('The ') ? `t${lead.slice(1)}` : lead}.`,
        },
      ];
      for (const { event, expected } of events) {
        const { text } = describeEvent(event, PARTY_ONLY);
        expect(text, `${label} ${event.type}`).toBe(expected);
        expect(text, `${label} ${event.type}`).not.toMatch(/#\d+/);
      }
    }
  });

  it('names status-line newLine statuses without leaking #id', () => {
    const withNewLine = STATUSES.all().filter((s) => s.newLine !== undefined);
    for (const status of withNewLine) {
      const event: SimEvent = {
        type: 'statusApplied',
        turn: 1,
        actor: MONSTER_ID,
        actorDef: PLAIN,
        status: status.id,
        turns: 2,
        potency: 1,
        mode: 'new',
      };
      const { text } = describeEvent(event, PARTY_ONLY);
      expect(text, status.id).not.toMatch(/#\d+/);
      expect(text.toLowerCase(), status.id).toContain('gloam rat');
    }
  });

  it.each(['unseen monster', 'seen monster', 'party member'] as const)('logs a real poison tick and expiry for a %s only when observable', (subject) => {
    const floorText = ['############', '#@.....#...#', '#......#...#', '############'];
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const rat = spawnMonster(state, PLAIN, 'd1', { x: 3, y: 1 }) as ActorEntity;
    const target = subject === 'party member' ? hero : rat;
    const applier = target === hero ? rat : hero;
    const partyOnly = (id: EntityId) => (id === hero.id ? 'Mira' : `#${id}`);
    const applied: SimEvent[] = [];
    const emit = (e: object) => void applied.push({ ...e, turn: state.turn } as SimEvent);
    const label = target === hero ? 'Mira' : 'The gloam rat';
    applyStatus(state, target, 'status.warded', 3, emit, 1, false, undefined, 1);
    applyStatus(state, target, 'status.poisoned', 1, emit, 2, false, applier);
    expect(logLines(applied.map((event, seq) => ({ seq, event })), partyOnly).map((line) => line.text).join('\n')).toContain(`${label} is Poisoned`);

    if (subject === 'unseen monster') moveEntity(state, rat.id, 'd1', { x: 9, y: 1 });
    expect(inSight(state, target)).toBe(subject !== 'unseen monster');
    const hp = target.actor.hp;
    target.actor.energy = 100;
    const events = step(state, [], { decide: waitDecide });
    const ticks = events.filter((e) => (e.type === 'shieldAbsorbed' || e.type === 'damaged' || e.type === 'statusExpired') && e.actor === target.id);
    expect(ticks).toMatchObject([
      { type: 'shieldAbsorbed', amount: 1, remaining: 0, source: 'status.poisoned' },
      { type: 'damaged', amount: 1, source: 'status.poisoned' },
      { type: 'statusExpired', status: 'status.poisoned' },
    ]);
    const recovered = events.reduce((hpGained, event) => (
      event.type === 'recovered' && event.actor === target.id ? hpGained + event.amount : hpGained
    ), 0);
    expect(target.actor.hp).toBe(hp - 1 + recovered);
    expect(target.stats?.statuses.some((s) => s.status === 'status.poisoned' || s.status === 'status.warded')).toBe(false);
    const lines = logLines(ticks.map((event, seq) => ({ seq, event })), partyOnly).map((line) => line.text);
    if (subject === 'unseen monster') {
      for (const event of ticks) {
        expect(event).toHaveProperty('visible', false);
        expect(event).not.toHaveProperty('actorDef');
        expect(event).not.toHaveProperty('names');
      }
      expect(lines).toEqual([]);
    } else {
      expect(lines).toEqual([
        `${label}’s Warded absorbs 1 damage and shatters.`,
        `${label} loses 1 HP (Poisoned).`,
        `${label} is no longer Poisoned.`,
      ]);
    }
  });

  it('emits monster names on visible door openings and statuses, and hides unseen ones', () => {
    const open = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: ['########', '#@.+...#', '########'], monsters: false }, 1);
    const hero = getEntity(open, open.party[0] as EntityId) as ActorEntity;
    delete (hero as { ai?: unknown }).ai;
    step(open, []);
    const rat = spawnMonster(open, PLAIN, 'd1', { x: 4, y: 1 }, { templates: ['template.ember_touched'] }) as ActorEntity;
    const events: SimEvent[] = [];
    const emit = (e: object) => void events.push({ ...e, turn: 1 } as SimEvent);
    performAction(open, rat, { id: 'openDoor', dir: { x: -1, y: 0 } }, emit);
    applyStatus(open, rat, 'status.stunned', 1, emit, 1, false);
    applyStatus(open, rat, 'status.warded', 3, emit, 1, false, undefined, 10);
    absorbShield(rat, 4, emit, 'actor.adventurer', false, { actorDef: rat.def, names: { [rat.id]: { name: 'Ember-touched gloam rat' } } });
    removeStatus(open, rat, 'status.warded', emit);
    tickStatuses(open, rat, emit);
    const partyOnly = (id: EntityId) => (open.party.includes(id) ? 'Mira' : `#${id}`);
    const lines = logLines(events.map((event, seq) => ({ seq, event })), partyOnly).map((l) => l.text);
    expect(lines.some((t) => /The .*gloam rat opens a door\./.test(t))).toBe(true);
    expect(lines.some((t) => /The .*gloam rat is Stunned/.test(t))).toBe(true);
    expect(lines.some((t) => /The .*gloam rat is no longer Stunned\./.test(t))).toBe(true);
    expect(lines.every((t) => !/#\d+/.test(t))).toBe(true);

    // Unseen monster opening a door stays out of the log and Codex.
    const closed = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: ['##########', '#@.#..+..#', '##########'], monsters: false }, 1);
    const closedHero = getEntity(closed, closed.party[0] as EntityId) as ActorEntity;
    delete (closedHero as { ai?: unknown }).ai;
    step(closed, []);
    const hiddenRat = spawnMonster(closed, PLAIN, 'd1', { x: 7, y: 1 }) as ActorEntity;
    const hiddenEvents: SimEvent[] = [];
    performAction(closed, hiddenRat, { id: 'openDoor', dir: { x: -1, y: 0 } }, (e) => hiddenEvents.push({ ...e, turn: 1 } as SimEvent));
    const doorEvent = hiddenEvents.find((e) => e.type === 'doorOpened');
    expect(doorEvent).toMatchObject({ type: 'doorOpened', visible: false });
    expect(doorEvent).not.toHaveProperty('actorDef');
    expect(doorEvent).not.toHaveProperty('names');
    expect(logLines(hiddenEvents.map((event, seq) => ({ seq, event })), (id) => (closed.party.includes(id) ? 'Mira' : `#${id}`))).toEqual([]);
    expect(hiddenEvents.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).not.toHaveProperty(['feature.door']);
  });
});
