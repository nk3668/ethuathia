/**
 * ETH-179: Briarfolk race traits, corpses (spawning, coexistence, decay, freeze, action, AI),
 * secrecy-safe healing-potion restriction (§11.6), and serialization round-trip.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITY_MEND,
  ABILITY_SECOND_WIND,
  FEATURE_CORPSE,
  ITEMS,
  MONSTERS,
  monsterLeavesCorpse,
  RACE_BRIARFOLK,
  RACE_TRAITS,
  raceHasTrait,
  ROLE_HEALER,
} from '../../src/content';
import {
  addToInventory,
  applyTactics,
  bestByTag,
  bestHealing,
  carriesHealingPotion,
  checkInvariants,
  chooseRule,
  CORPSE_DECAY_TURNS,
  corpseHealFor,
  corpsesOnFloor,
  createRun,
  defaultPicks,
  deserialize,
  ensureFloor,
  floorIdAt,
  getEntity,
  habitYields,
  isHealingPotion,
  killActor,
  partyCanConsumeCorpses,
  perceiveParty,
  performAction,
  serialize,
  snapshot,
  sourcesByTag,
  spawnMonster,
  stateHash,
  statValue,
  step,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AiActor, AiPart, EntityId, ItemInstance, RunConfig, RunState, SimEvent } from '../../src/sim';
import { describeTile, tileSubject } from '../../src/ui/map/scene';

const ROOM = [
  '###########',
  '#@........#',
  '#...{..+..#',
  '#......>..#',
  '###########',
];

const TWO_FLOORS = [ROOM, ['###########', '#@........#', '#...<.....#', '###########']];

const BRIAR = { name: 'Syl', classId: 'class.vanguard', raceId: RACE_BRIARFOLK.id };
const HUMAN = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

function setup(party: RunConfig['party'] = [BRIAR], floorTexts: string[][] = [ROOM], seed = 7) {
  const state = createRun({ party, depth: floorTexts.length, floorTexts, monsters: false }, seed);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  return { state, hero };
}

function act(state: RunState, hero: ActorEntity, action: Record<string, unknown>): SimEvent[] {
  return step(state, [{ type: 'playerAction', actor: hero.id, action: action as never }], { decide: waitDecide });
}

function sink(): (e: unknown) => void {
  const events: unknown[] = [];
  return (e) => events.push(e);
}

function killFoeAt(state: RunState, killer: ActorEntity, monsterDef: string, pos: { x: number; y: number }): ActorEntity {
  const foe = spawnMonster(state, monsterDef, killer.floor, pos) as ActorEntity;
  foe.actor.hp = 0;
  killActor(state, foe, sink(), { cause: 'actor.adventurer', killer });
  return foe;
}

describe('ETH-179 content: monster corpse rules and race traits', () => {
  it('marks living flesh monsters as leaving corpses and excludes undead, constructs, swarms, and basalt giant', () => {
    const noCorpse = MONSTERS.all()
      .filter((m) => !monsterLeavesCorpse(m))
      .map((m) => m.id)
      .sort();
    expect(noCorpse).toEqual([
      'monster.ashmite_swarm',
      'monster.ashwing_cloud',
      'monster.barkreaver',
      'monster.basalt_giant',
      'monster.bell_sentinel',
      'monster.brineveil',
      'monster.brinewife',
      'monster.cairn_axeman',
      'monster.captain_morrowless',
      'monster.cinder_flue',
      'monster.cinder_gnats',
      'monster.clinker_automaton',
      'monster.crypt_sentinel',
      'monster.cured_husk',
      'monster.dipper',
      'monster.dusk_stalker',
      'monster.grave_cantor',
      'monster.hanging_side',
      'monster.heartwood_sentry',
      'monster.hookhand',
      'monster.last_chandler',
      'monster.nan_tallowmere',
      'monster.needlefin_school',
      'monster.old_ironbole',
      'monster.orchard_queen',
      'monster.plinth_colossus',
      'monster.pollen_mites',
      'monster.provisioner',
      'monster.rattling_choir',
      'monster.sablewing_swarm',
      'monster.shoring_post_brace',
      'monster.shroudweaver',
      'monster.snuffer',
      'monster.spore_puff',
      'monster.tallowman',
      'monster.taper',
      'monster.thornsower',
      'monster.vigil_keeper',
      'monster.vigil_lector',
      'monster.vigil_warden',
      'monster.weeping_shade',
    ]);
    expect(MONSTERS.all().filter((m) => monsterLeavesCorpse(m))).toHaveLength(57);
    expect(RACE_TRAITS).toEqual(['no_healing_potions', 'consumes_corpses']);
    expect(raceHasTrait(RACE_BRIARFOLK.id, 'no_healing_potions')).toBe(true);
    expect(raceHasTrait(RACE_BRIARFOLK.id, 'consumes_corpses')).toBe(true);
    expect(raceHasTrait('race.human', 'consumes_corpses')).toBe(false);
    expect(raceHasTrait('race.unknown', 'consumes_corpses')).toBe(false);
  });
});

describe('ETH-179 corpses: spawning, coexistence, decay, action, and serialization', () => {
  it('spawns corpses only when a standing consumes_corpses party member is present and never for fallen party members', () => {
    const humanRun = setup([HUMAN]);
    expect(partyCanConsumeCorpses(humanRun.state)).toBe(false);
    killFoeAt(humanRun.state, humanRun.hero, 'monster.gloam_rat', { x: 2, y: 1 });
    expect(humanRun.state.domains.combat.corpses).toBeUndefined();
    expect(checkInvariants(humanRun.state)).toEqual([]);

    const briarRun = setup([BRIAR]);
    expect(partyCanConsumeCorpses(briarRun.state)).toBe(true);
    killFoeAt(briarRun.state, briarRun.hero, 'monster.gloam_rat', { x: 2, y: 1 });
    killFoeAt(briarRun.state, briarRun.hero, 'monster.crypt_sentinel', { x: 3, y: 1 });
    killFoeAt(briarRun.state, briarRun.hero, 'monster.basalt_giant', { x: 4, y: 1 });
    const corpses = corpsesOnFloor(briarRun.state, briarRun.hero.floor);
    expect(corpses).toHaveLength(1);
    expect(corpses[0]).toMatchObject({
      monsterDef: 'monster.gloam_rat',
      name: 'Gloam rat',
      pos: { x: 2, y: 1 },
      turnsLeft: CORPSE_DECAY_TURNS,
    });

    // Fallen party members stay in the run and never become consumable corpses.
    briarRun.hero.actor.hp = 0;
    killActor(briarRun.state, briarRun.hero, sink(), { cause: 'combat.unknown', killer: null });
    expect(corpsesOnFloor(briarRun.state, briarRun.hero.floor)).toHaveLength(1);
    expect(checkInvariants(briarRun.state)).toEqual([]);
  });

  it('coexists cleanly with doors, fountains, stairs, and multiple corpses on one tile', () => {
    const { state, hero } = setup([BRIAR]);
    killFoeAt(state, hero, 'monster.gloam_rat', { x: 4, y: 2 }); // fountain
    killFoeAt(state, hero, 'monster.pit_badger', { x: 4, y: 2 }); // stacked on same fountain tile
    killFoeAt(state, hero, 'monster.slate_hound', { x: 7, y: 2 }); // door
    killFoeAt(state, hero, 'monster.cavern_brute', { x: 7, y: 3 }); // stairs down

    const list = corpsesOnFloor(state, hero.floor);
    expect(list).toHaveLength(4);
    expect(checkInvariants(state)).toEqual([]);

    perceiveParty(state);
    const snap = snapshot(state);
    expect(snap.domains.combat.corpses).toHaveLength(4);
    expect(tileSubject(snap, { x: 4, y: 2 })).toBe(FEATURE_CORPSE.id);
    const info = describeTile(snap, { x: 4, y: 2 });
    expect(info?.things.some((t) => t.includes('Gloam rat corpse'))).toBe(true);
    expect(info?.things.some((t) => t.includes('Pit badger corpse'))).toBe(true);
    expect(info?.things.some((t) => t.includes('Fountain'))).toBe(true);
  });

  it('decays after 25 active-floor steps and freezes while the party is on another floor', () => {
    const { state, hero } = setup([BRIAR], TWO_FLOORS);
    killFoeAt(state, hero, 'monster.gloam_rat', { x: 3, y: 1 });
    expect(corpsesOnFloor(state, floorIdAt(1))[0]?.turnsLeft).toBe(CORPSE_DECAY_TURNS);

    for (let i = 0; i < 5; i++) step(state, [], { decide: waitDecide });
    expect(corpsesOnFloor(state, floorIdAt(1))[0]?.turnsLeft).toBe(CORPSE_DECAY_TURNS - 5);

    // Move hero to floor 2: floor 1 corpses freeze while floor 2 is active.
    const d2 = floorIdAt(2);
    ensureFloor(state, d2);
    hero.pos = { x: 7, y: 3 };
    act(state, hero, { id: 'stairs', dir: 'down' });
    const turnsBefore = corpsesOnFloor(state, floorIdAt(1))[0]?.turnsLeft as number;
    for (let i = 0; i < 10; i++) step(state, [], { decide: waitDecide });
    expect(corpsesOnFloor(state, floorIdAt(1))[0]?.turnsLeft).toBe(turnsBefore);

    // Return to floor 1 and wait out the remaining turns: corpse vanishes cleanly and omits array.
    hero.pos = { x: 4, y: 2 };
    act(state, hero, { id: 'stairs', dir: 'up' });
    const remaining = corpsesOnFloor(state, floorIdAt(1))[0]?.turnsLeft as number;
    for (let i = 0; i < remaining; i++) step(state, [], { decide: waitDecide });
    expect(state.domains.combat.corpses).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not decay corpses while the run waits for a possessed adventurer and ticks once per turn in multi-member parties', () => {
    const { state, hero } = setup([BRIAR]);
    killFoeAt(state, hero, 'monster.gloam_rat', { x: 5, y: 2 });
    const before = corpsesOnFloor(state, hero.floor)[0]?.turnsLeft;
    expect(before).toBe(CORPSE_DECAY_TURNS);

    step(state, [{ type: 'possess', actor: hero.id }]);
    const turn = state.turn;
    for (let i = 0; i < 10; i++) step(state, []);
    expect(state.turn).toBe(turn);
    expect(corpsesOnFloor(state, hero.floor)[0]?.turnsLeft).toBe(before);

    // Once the player acts, one turn passes and the corpse decays by 1.
    act(state, hero, { id: 'wait' });
    expect(corpsesOnFloor(state, hero.floor)[0]?.turnsLeft).toBe((before as number) - 1);
    expect(checkInvariants(state)).toEqual([]);

    // A 3-member party decays corpses once per game turn, not once per member.
    const trio = setup([BRIAR, { ...HUMAN, name: 'Bram' }, { ...HUMAN, name: 'Orin' }]);
    killFoeAt(trio.state, trio.hero, 'monster.gloam_rat', { x: 5, y: 2 });
    const turnStart = trio.state.turn;
    for (let i = 0; i < 4; i++) step(trio.state, [], { decide: waitDecide });
    const elapsed = trio.state.turn - turnStart;
    expect(elapsed).toBeGreaterThanOrEqual(3);
    expect(corpsesOnFloor(trio.state, trio.hero.floor)[0]?.turnsLeft).toBe(CORPSE_DECAY_TURNS - elapsed);
    expect(checkInvariants(trio.state)).toEqual([]);
  });

  it('preserves proper names on named monster corpses and in corpseConsumed events', () => {
    const { state, hero } = setup([BRIAR]);
    const named = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 1 }, { name: 'Grak', title: 'the Bold' }) as ActorEntity;
    named.actor.hp = 0;
    killActor(state, named, sink(), { cause: 'actor.adventurer', killer: hero });

    const corpse = corpsesOnFloor(state, hero.floor)[0];
    expect(corpse).toMatchObject({ name: 'Grak the Bold', proper: true });
    expect(snapshot(state).domains.combat.corpses?.[0]).toMatchObject({ name: 'Grak the Bold', proper: true });

    hero.actor.hp = Math.max(1, statValue(state, hero, 'hp') - 5);
    const consumed = act(state, hero, { id: 'consumeCorpse' }).find((e) => e.type === 'corpseConsumed');
    expect(consumed).toMatchObject({ monsterName: 'Grak the Bold', proper: true });
  });

  it('consumes from own or adjacent tile, prefers own tile then highest heal, and validates barriers', () => {
    const { state, hero } = setup([BRIAR]);
    expect(validateAction(state, hero, { id: 'consumeCorpse' })).toMatch(/no fresh body/i);

    killFoeAt(state, hero, 'monster.gloam_rat', { x: 2, y: 1 }); // adjacent to (1,1)
    expect(validateAction(state, hero, { id: 'consumeCorpse' })).toMatch(/full health/i);

    const maxHp = statValue(state, hero, 'hp');
    hero.actor.hp = maxHp - 15;
    killFoeAt(state, hero, 'monster.cavern_brute', { x: 1, y: 2 });
    hero.pos = { x: 1, y: 2 }; // own tile has brute corpse; rat corpse at (2, 1) is adjacent (distance 1)
    const ratHeal = corpsesOnFloor(state, hero.floor)[0]?.heal as number;
    const bruteHeal = corpsesOnFloor(state, hero.floor)[1]?.heal as number;
    expect(bruteHeal).toBeGreaterThan(ratHeal);

    const events = act(state, hero, { id: 'consumeCorpse' });
    const consumed = events.find((e) => e.type === 'corpseConsumed');
    expect(consumed).toMatchObject({ monsterDef: 'monster.cavern_brute', healed: Math.min(bruteHeal, 15) });
    expect(hero.actor.hp).toBe(maxHp - 15 + Math.min(bruteHeal, 15));
    expect(corpsesOnFloor(state, hero.floor)).toHaveLength(1);

    // Adjacent rat corpse can also be consumed without stepping onto it.
    if (hero.actor.hp >= maxHp) hero.actor.hp = maxHp - 3;
    const beforeSecond = hero.actor.hp;
    const second = act(state, hero, { id: 'consumeCorpse' }).find((e) => e.type === 'corpseConsumed');
    expect(second).toMatchObject({ monsterDef: 'monster.gloam_rat', healed: Math.min(ratHeal, maxHp - beforeSecond) });
    expect(state.domains.combat.corpses).toBeUndefined();

    // Non-Briarfolk cannot consume corpses.
    const humanRun = setup([HUMAN]);
    humanRun.hero.actor.hp = 5;
    expect(validateAction(humanRun.state, humanRun.hero, { id: 'consumeCorpse' })).toMatch(/consume the fallen/i);
  });

  it('round-trips corpses across serialize/deserialize with identical stateHash', () => {
    const { state, hero } = setup([BRIAR]);
    killFoeAt(state, hero, 'monster.slate_hound', { x: 2, y: 1 });
    const saved = serialize(state);
    const loaded = deserialize(saved);
    expect(stateHash(loaded)).toBe(stateHash(state));
    expect(checkInvariants(loaded)).toEqual([]);
  });
});

describe('ETH-179 potion block and §11.6 secrecy', () => {
  it('rejects known healing potions, marks pack unusableReason, and skips healing-potion AI checks while keeping fountains & class heals open', () => {
    const { state, hero } = setup([BRIAR]);
    const maxHp = statValue(state, hero, 'hp');
    hero.actor.hp = Math.max(1, Math.floor(maxHp * 0.2));

    addToInventory(hero, { def: 'item.mending_draught', qty: 1 });
    expect(isHealingPotion(ITEMS.get('item.mending_draught'))).toBe(true);
    expect(isHealingPotion(ITEMS.get('item.quickstep_tonic'))).toBe(false);
    expect(isHealingPotion(ITEMS.get('item.scroll_of_renewal'))).toBe(false);
    expect(isHealingPotion(ITEMS.get('item.field_ration'))).toBe(false);

    // Hard stop on known healing potion in `use`.
    expect(validateAction(state, hero, { id: 'use', index: 0 })).toBe('Briarfolk cannot drink healing potions');
    const view = snapshot(state).domains.items.members[hero.id]?.items[0];
    expect(view).toMatchObject({ usable: true, unusableReason: 'Briarfolk cannot drink healing potions' });

    // AI item paths skip known healing potions so fountains, stances, habits, and Healer stay clean.
    const aiActor = hero as AiActor;
    expect(bestHealing({ state, actor: aiActor })).toBeNull();
    expect(carriesHealingPotion(state, hero)).toBe(false);
    // Class healing ability (Vanguard Second Wind) STILL works in `sourcesByTag` / `bestByTag`!
    const healSources = sourcesByTag({ state, actor: aiActor }, 'heal');
    expect(healSources.some((s) => s.kind === 'item')).toBe(false);
    expect(healSources.some((s) => s.kind === 'ability' && s.def.id === ABILITY_SECOND_WIND.id)).toBe(true);
    expect(bestByTag({ state, actor: aiActor }, 'heal')?.def.id).toBe(ABILITY_SECOND_WIND.id);

    // Without ability ready, `habitYields` does NOT yield on an unusable healing potion.
    hero.actor.cooldowns = { [ABILITY_SECOND_WIND.id]: 10 };
    expect(habitYields({ state, actor: aiActor })).toBe(false);

    // Non-potion healing (scroll of renewal, field ration, quickstep tonic, fountain, Lorekeeper Mend) still works!
    addToInventory(hero, { def: 'item.scroll_of_renewal', qty: 1 });
    addToInventory(hero, { def: 'item.quickstep_tonic', qty: 1 });
    expect(validateAction(state, hero, { id: 'use', index: 1 })).toBeNull();
    expect(validateAction(state, hero, { id: 'use', index: 2 })).toBeNull();
    const scrollEvents = act(state, hero, { id: 'use', index: 1 });
    expect(scrollEvents.some((e) => e.type === 'statusApplied' && e.status === 'status.regenerating')).toBe(true);

    // Fountain drinking works even while carrying known Mending draught.
    hero.pos = { x: 4, y: 2 };
    expect(validateAction(state, hero, { id: 'interact' })).toBeNull();

    // Lorekeeper Mend (class healing ability) heals a Briarfolk ally normally.
    const duo = setup([BRIAR, { name: 'Orin', classId: 'class.lorekeeper', raceId: 'race.human' }]);
    const briar = getEntity(duo.state, duo.state.party[0] as EntityId) as ActorEntity;
    const lore = getEntity(duo.state, duo.state.party[1] as EntityId) as ActorEntity;
    lore.pos = { x: 2, y: 1 };
    briar.actor.hp = 5;
    expect(validateAction(duo.state, lore, { id: 'cast', ability: ABILITY_MEND.id, target: briar.id })).toBeNull();
    performAction(duo.state, lore, { id: 'cast', ability: ABILITY_MEND.id, target: briar.id }, sink());
    expect(briar.actor.hp).toBeGreaterThan(5);
  });

  it('keeps unknown healing potions indistinguishable from other unknown potions (§11.6) until tasted', () => {
    const make = (def: string, tacticIds: string[] = []) => {
      const { state, hero } = setup([BRIAR]);
      // Put Second Wind on cooldown so class ability doesn't shadow item rules in `chooseRule`.
      hero.actor.cooldowns = { [ABILITY_SECOND_WIND.id]: 20 };
      const picks = { ...defaultPicks('class.vanguard'), habits: tacticIds };
      if (tacticIds.includes(ROLE_HEALER.id)) picks.role = ROLE_HEALER.id;
      applyTactics(hero.ai as AiPart, picks);
      hero.actor.hp = Math.floor(statValue(state, hero, 'hp') * 0.3);
      addToInventory(hero, { def, qty: 2, identified: false } as ItemInstance);
      return { state, hero: hero as AiActor };
    };

    for (const tactics of [[], ['tactic.curious'], ['tactic.quick_to_quaff'], [ROLE_HEALER.id]]) {
      const healRun = make('item.mending_draught', tactics);
      const buffRun = make('item.quickstep_tonic', tactics);

      const healItem = snapshot(healRun.state).domains.items.members[healRun.hero.id]?.items[0];
      const buffItem = snapshot(buffRun.state).domains.items.members[buffRun.hero.id]?.items[0];
      expect(healItem?.usable).toBe(buffItem?.usable);
      expect(healItem?.unusableReason).toBeUndefined();
      expect(buffItem?.unusableReason).toBeUndefined();
      expect(healItem?.stateNote).toBe(buffItem?.stateNote);

      const healChoice = chooseRule({ state: healRun.state, actor: healRun.hero });
      const buffChoice = chooseRule({ state: buffRun.state, actor: buffRun.hero });
      expect(healChoice?.action).toBe(buffChoice?.action);
      expect(healChoice?.request).toEqual(buffChoice?.request);
    }

    // Tasting an unknown healing potion consumes 1, identifies it, emits `potionIneffective`, heals 0 HP, and blocks the 2nd copy.
    const { state, hero } = make('item.mending_draught');
    const hpBefore = hero.actor.hp;
    const events = act(state, hero, { id: 'use', index: 0 });
    expect(events.some((e) => e.type === 'itemIdentified' && e.item === 'item.mending_draught')).toBe(true);
    expect(events.some((e) => e.type === 'potionIneffective' && e.item === 'item.mending_draught')).toBe(true);
    expect(hero.actor.hp).toBe(hpBefore);
    expect(validateAction(state, hero, { id: 'use', index: 0 })).toBe('Briarfolk cannot drink healing potions');
  });
});

describe('ETH-179 corpse AI rules', () => {
  it('consumes an adjacent corpse urgently below threshold (and honors Quick to quaff & Healer) and seeks nearby corpses calmly before rations', () => {
    const { state, hero } = setup([BRIAR]);
    hero.actor.cooldowns = { [ABILITY_SECOND_WIND.id]: 20 };
    const maxHp = statValue(state, hero, 'hp');

    // Urgent adjacent corpse at 30% HP (< 35%).
    killFoeAt(state, hero, 'monster.gloam_rat', { x: 2, y: 1 });
    hero.actor.hp = Math.floor(maxHp * 0.3);
    const urgent = chooseRule({ state, actor: hero as AiActor });
    expect(urgent?.action).toBe('act.consume_corpse');
    expect(urgent?.request).toEqual({ id: 'consumeCorpse' });
    expect(urgent?.detail).toContain('Gloam rat corpse');
    expect(habitYields({ state, actor: hero as AiActor })).toBe(true);

    // Quick to quaff raises threshold to 60%; Healer row covers < 50%.
    hero.actor.hp = Math.floor(maxHp * 0.55);
    applyTactics(hero.ai as AiPart, { ...defaultPicks('class.vanguard'), habits: ['tactic.quick_to_quaff'] });
    expect(chooseRule({ state, actor: hero as AiActor })?.action).toBe('act.consume_corpse');

    applyTactics(hero.ai as AiPart, { ...defaultPicks('class.vanguard'), role: ROLE_HEALER.id });
    hero.actor.hp = Math.floor(maxHp * 0.45);
    expect(chooseRule({ state, actor: hero as AiActor })?.action).toBe('act.consume_corpse');

    // Calm seeking walks to a corpse <= 8 steps away before eating a Field Ration.
    const seekRun = setup([BRIAR]);
    seekRun.hero.actor.cooldowns = { [ABILITY_SECOND_WIND.id]: 20 };
    addToInventory(seekRun.hero, { def: 'item.field_ration', qty: 1 });
    killFoeAt(seekRun.state, seekRun.hero, 'monster.cavern_brute', { x: 5, y: 1 });
    seekRun.hero.actor.hp = Math.floor(statValue(seekRun.state, seekRun.hero, 'hp') * 0.65);
    const seekChoice = chooseRule({ state: seekRun.state, actor: seekRun.hero as AiActor });
    expect(seekChoice?.action).toBe('act.seek_corpse');
    expect(seekChoice?.request.id).toBe('move');

    // Skips corpses that will rot before arrival.
    const list = seekRun.state.domains.combat.corpses;
    if (list?.[0] !== undefined) list[0].turnsLeft = 2;
    const fallbackChoice = chooseRule({ state: seekRun.state, actor: seekRun.hero as AiActor });
    expect(fallbackChoice?.action).not.toBe('act.seek_corpse');

    // Does not seek corpses behind a closed door that the party has never seen (§11.6), even on an explored tile.
    const gatedRoom = [
      '###########',
      '#@..+.....#',
      '###########',
    ];
    const unseenRun = setup([BRIAR], [gatedRoom]);
    unseenRun.hero.actor.cooldowns = { [ABILITY_SECOND_WIND.id]: 20 };
    unseenRun.hero.actor.hp = Math.floor(statValue(unseenRun.state, unseenRun.hero, 'hp') * 0.65);
    // Open the door to explore the far room, then shut it again before spawning/killing out of sight.
    unseenRun.hero.pos = { x: 3, y: 1 };
    act(unseenRun.state, unseenRun.hero, { id: 'openDoor', dir: { x: 1, y: 0 } });
    unseenRun.hero.pos = { x: 1, y: 1 };
    const door = Object.values(unseenRun.state.entities).find((e) => e.feature?.kind === 'door');
    if (door?.feature?.kind === 'door') door.feature.open = false;
    perceiveParty(unseenRun.state);
    killFoeAt(unseenRun.state, unseenRun.hero, 'monster.cavern_brute', { x: 6, y: 1 });
    expect(corpsesOnFloor(unseenRun.state, unseenRun.hero.floor)[0]?.seen).toBeUndefined();
    expect(chooseRule({ state: unseenRun.state, actor: unseenRun.hero as AiActor })?.action).not.toBe('act.seek_corpse');

    // Opening the door and seeing the corpse makes it eligible to seek.
    if (door?.feature?.kind === 'door') door.feature.open = true;
    perceiveParty(unseenRun.state);
    expect(chooseRule({ state: unseenRun.state, actor: unseenRun.hero as AiActor })?.action).toBe('act.seek_corpse');

    expect(corpseHealFor(4)).toBe(4);
    expect(corpseHealFor(100)).toBe(18);
  });
});
