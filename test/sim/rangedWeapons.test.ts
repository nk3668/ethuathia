/**
 * Ranged weapons (ETH-208) on a hand-built hall with fixed seeds: the shot and its line of fire,
 * the point-blank penalty, two hands, and wielding the kind the Range pick wants (the swap on a
 * change of pick, found weapons, the shield rule, spare kit weapons).
 */
import { describe, expect, it } from 'vitest';
import { CLASSES, defineClass, GEAR_FAMILIES, GEAR_TYPE_INFO } from '../../src/content';
import { kitProblems } from '../../src/content/classes';
import {
  addToInventory,
  checkGame,
  checkInvariants,
  chooseRule,
  createRun,
  droppableIndices,
  evaluateUpgrade,
  equippedIn,
  getEntity,
  getFloor,
  getMemory,
  inventoryOf,
  moveEntity,
  newItem,
  spawnMonster,
  upgradeSlot,
  step,
  validateAction,
  wantsItem,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, ItemInstance, RunState, SimEvent } from '../../src/sim';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const shaft = `###.${'#'.repeat(WIDTH - 4)}`;
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, shaft, shaft, shaft, wall];
const RAT = 'monster.gloam_rat';

// The Lorekeeper plays Healer here: its default Warden throws its Thunderpod at the first foe in sight (ETH-038), which these tests are not about.
const member = (name: string, classId: string, tactics: AdventurerConfig['tactics'] = {}): AdventurerConfig => ({
  name,
  classId,
  raceId: 'race.human',
  tactics: { ...(classId === 'class.lorekeeper' ? { role: 'tactic.healer' } : {}), ...tactics },
});

function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  for (let y = 3; y < 7; y++) for (let x = 2; x <= 4; x++) memory[y * WIDTH + x] = 0;
  return { state, actors: state.party.map((id) => getEntity(state, id as EntityId) as AiActor) };
}

const at = (state: RunState, who: ActorEntity, x: number, y: number) => moveEntity(state, who.id, 'd1', { x, y });
const foe = (state: RunState, x: number, y: number): ActorEntity => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
const main = (e: ActorEntity) => equippedIn(e, 'mainHand')?.def;
const BACK = 'tactic.back_line';
const FRONT = 'tactic.front_line';

describe('ranged weapon content', () => {
  it('passes the game checks, with a sling and a two-handed shortbow that scale with Finesse', () => {
    expect(checkGame()).toEqual([]);
    expect(GEAR_TYPE_INFO.sling).toMatchObject({ range: 4, scalesWith: 'finesse' });
    expect(GEAR_TYPE_INFO.sling.twoHanded).toBeUndefined();
    expect(GEAR_TYPE_INFO.shortbow).toMatchObject({ range: 6, scalesWith: 'finesse', twoHanded: true });
  });

  it('allows one ranged and one melee main-hand weapon in a kit, and no bow with a shield', () => {
    expect(kitProblems(['item.sling', 'item.ashwood_staff', 'item.quilted_jerkin'])).toEqual([]);
    expect(kitProblems(['item.sling', 'item.shortbow']).join('\n')).toContain('second ranged');
    expect(kitProblems(['item.shortbow', 'item.round_shield']).join('\n')).toContain('two-handed');
    expect(kitProblems(['item.oak_cudgel', 'item.iron_hatchet']).join('\n')).toContain('second melee');
  });
});

describe('the kits', () => {
  it('has the Lorekeeper wield its sling with the staff in the pack, and the neutral Outrider its knife with the bow', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'), member('Rider', 'class.outrider', { range: FRONT }));
    const [lore, rider] = actors as [AiActor, AiActor];
    expect(main(lore)).toBe('item.sling');
    expect(inventoryOf(lore).some((i) => i.def === 'item.ashwood_staff' && i.kit === true)).toBe(true);
    expect(main(rider)).toBe('item.skinning_knife');
    expect(inventoryOf(rider).some((i) => i.def === 'item.shortbow' && i.kit === true)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('wields the bow when the Outrider starts at Back line, and keeps the spare weapon in the pack when overloaded', () => {
    const { state, actors } = party(1, member('Rider', 'class.outrider', { range: BACK }), member('Lore', 'class.lorekeeper'));
    const [rider, lore] = actors as [AiActor, AiActor];
    expect(main(rider)).toBe('item.shortbow');
    const staff = inventoryOf(lore).findIndex((i) => i.def === 'item.ashwood_staff');
    expect(staff).toBeGreaterThanOrEqual(0);
    expect(droppableIndices(lore)).not.toContain(staff);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the shot', () => {
  it('shoots a foe in range and in sight, naming the weapon, the distance and the Range pick', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'));
    const [hero] = actors as [AiActor];
    at(state, hero, 2, 1);
    const rat = foe(state, 6, 1);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.shoot');
    expect(choice?.request).toEqual({ id: 'shoot', target: rat.id });
    expect(choice?.detail).toMatch(/shooting the gloam rat with the Sling \(4 tiles, Back line\)/);
  });

  it('does not shoot beyond its range, or through a wall', () => {
    const far = party(1, member('Lore', 'class.lorekeeper'));
    const [hero] = far.actors as [AiActor];
    at(far.state, hero, 2, 1);
    const rat = foe(far.state, 7, 1);
    expect(chooseRule({ state: far.state, actor: hero })?.action).not.toBe('act.shoot');
    expect(validateAction(far.state, hero, { id: 'shoot', target: rat.id })).toMatch(/out of sight or range/);
    const walled = party(1, member('Lore', 'class.lorekeeper'));
    const [h2] = walled.actors as [AiActor];
    at(walled.state, h2, 6, 2);
    const r2 = foe(walled.state, 3, 5);
    // Three tiles away, but the hall's wall is in between: not in sight, so not in the line of fire.
    expect(validateAction(walled.state, h2, { id: 'shoot', target: r2.id })).toMatch(/out of sight or range/);
  });

  it('shoots over a creature in between', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'), member('Ally', 'class.reaver'));
    const [hero, ally] = actors as [AiActor, AiActor];
    at(state, hero, 2, 1);
    at(state, ally, 4, 1);
    const rat = foe(state, 6, 1);
    expect(validateAction(state, hero, { id: 'shoot', target: rat.id })).toBeNull();
  });

  it('shoots an adjacent foe point-blank, through the attack rule, and a weapon with no range cannot shoot', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'));
    const [hero] = actors as [AiActor];
    at(state, hero, 2, 1);
    const rat = foe(state, 3, 1);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.attack_adjacent');
    const events: SimEvent[] = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'attack', dir: { x: 1, y: 0 } } }]);
    const blow = events.find((e) => (e.type === 'attacked' || e.type === 'missed') && e.actor === hero.id);
    expect(blow).toMatchObject({ ranged: true, weapon: 'item.sling' });
    const melee = party(1, member('Reaver', 'class.reaver'));
    const [axe] = melee.actors as [AiActor];
    const r = foe(melee.state, 6, 1);
    expect(validateAction(melee.state, axe, { id: 'shoot', target: r.id })).toMatch(/no ranged weapon/);
    expect(rat.id).toBeGreaterThan(0);
  });

  it('takes 2 off the accuracy at point-blank: a shot from a distance hits more often than one next to the foe', () => {
    let near = 0;
    let far = 0;
    for (let seed = 1; seed <= 300; seed++) {
      for (const gap of [1, 3]) {
        const { state, actors } = party(seed, member('Lore', 'class.lorekeeper'));
        const [hero] = actors as [AiActor];
        at(state, hero, 2, 1);
        const rat = foe(state, 2 + gap, 1);
        rat.actor.hp = 1000;
        const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'shoot', target: rat.id } }]);
        const hit = events.some((e) => e.type === 'attacked' && e.actor === hero.id);
        if (hit && gap === 1) near += 1;
        if (hit && gap === 3) far += 1;
      }
    }
    // Expected hit chances 65% against 75%: about 30 hits apart in 300 shots each.
    expect(far - near).toBeGreaterThan(12);
  });
});

describe('two hands', () => {
  function wornHero() {
    const { state, actors } = party(1, member('Vee', 'class.vanguard'));
    return { state, hero: actors[0] as AiActor };
  }

  it('moves the shield to the pack when a bow goes on, and refuses a shield over a bow', () => {
    const { state, hero } = wornHero();
    expect(equippedIn(hero, 'offHand')?.def).toBe('item.round_shield');
    addToInventory(hero, newItem('item.shortbow'));
    const bow = inventoryOf(hero).findIndex((i) => i.def === 'item.shortbow');
    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'equip', index: bow } }]);
    expect(events.some((e) => e.type === 'unequipped' && e.slot === 'offHand')).toBe(true);
    expect(main(hero)).toBe('item.shortbow');
    expect(equippedIn(hero, 'offHand')).toBeNull();
    expect(inventoryOf(hero).some((i) => i.def === 'item.round_shield')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
    const shield = inventoryOf(hero).findIndex((i) => i.def === 'item.round_shield');
    expect(validateAction(state, hero, { id: 'equip', index: shield })).toMatch(/takes both hands/);
  });

  it('flags a hand-built two-hander worn with a shield', () => {
    const { state, hero } = wornHero();
    (hero.inventory as { equipped: Record<string, unknown> }).equipped.mainHand = newItem('item.shortbow');
    expect(checkInvariants(state).join('\n')).toContain('takes both hands');
  });
});

describe('wielding the kind the Range pick wants', () => {
  const setRange = (state: RunState, hero: ActorEntity, range: string) => step(state, [{ type: 'setTactics', actor: hero.id, range }]);

  it('swaps to the staff on the next decision when the pick changes, and back, once each and traced', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'));
    const [hero] = actors as [AiActor];
    expect(main(hero)).toBe('item.sling');
    const events: SimEvent[] = [...setRange(state, hero, FRONT)];
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    expect(main(hero)).toBe('item.ashwood_staff');
    const fired = events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.wield_by_pick');
    expect(fired).toHaveLength(1);
    expect(fired[0]).toMatchObject({ detail: expect.stringMatching(/taking up the Ashwood staff.*\(Front line\)/) });
    // Nothing flaps with the pick unchanged.
    const quiet: SimEvent[] = [];
    for (let i = 0; i < 20; i++) quiet.push(...step(state, []));
    expect(quiet.some((e) => e.type === 'equipped')).toBe(false);
    setRange(state, hero, BACK);
    for (let i = 0; i < 6; i++) step(state, []);
    expect(main(hero)).toBe('item.sling');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('swaps on the next decision even with a foe next to it, exactly once, then fights', () => {
    const { state, actors } = party(1, member('Lore', 'class.lorekeeper'));
    const [hero] = actors as [AiActor];
    at(state, hero, 2, 1);
    const rat = foe(state, 3, 1);
    rat.actor.hp = 1000;
    const events: SimEvent[] = setRange(state, hero, FRONT);
    expect(main(hero)).toBe('item.ashwood_staff');
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    expect(events.filter((e) => e.type === 'equipped' && e.actor === hero.id)).toHaveLength(1);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.attack_adjacent' && e.actor === hero.id)).toBe(true);
  });

  it('says why a bow stays in the pack while a shield is worn', () => {
    const { state, actors } = party(1, member('Vee', 'class.vanguard', { range: BACK }));
    const [hero] = actors as [AiActor];
    const bow = newItem('item.shortbow');
    addToInventory(hero, bow);
    expect(evaluateUpgrade(state, hero, bow).held).toMatch(/keeps its Round shield: the Shortbow takes both hands/);
  });

  it('keeps a found bow in the pack at Front line, and wields it once the pick is Back line', () => {
    const { state, actors } = party(1, member('Rea', 'class.reaver'));
    const [hero] = actors as [AiActor];
    addToInventory(hero, newItem('item.shortbow'));
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.equip_upgrade');
    expect(main(hero)).toBe('item.iron_hatchet');
    const events = setRange(state, hero, BACK);
    for (let i = 0; i < 4; i++) events.push(...step(state, []));
    expect(main(hero)).toBe('item.shortbow');
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.wield_by_pick' && /taking up the Shortbow/.test(e.detail))).toBe(true);
  });

  it('never takes a bow over a worn shield, but takes a sling beside one', () => {
    const { state, actors } = party(1, member('Vee', 'class.vanguard', { range: BACK }));
    const [hero] = actors as [AiActor];
    addToInventory(hero, newItem('item.shortbow'));
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.equip_upgrade');
    addToInventory(hero, newItem('item.sling'));
    for (let i = 0; i < 4; i++) step(state, []);
    expect(main(hero)).toBe('item.sling');
    expect(equippedIn(hero, 'offHand')?.def).toBe('item.round_shield');
  });

  it('never trades a ranged weapon for a melee one on stats alone, nor the other way, whatever the stats', () => {
    // Front line wielding the staff: a strictly stronger bow is not taken, and the sling stays carried.
    const front = party(1, member('Lore', 'class.lorekeeper', { range: FRONT }));
    const [lore] = front.actors as [AiActor];
    expect(main(lore)).toBe('item.ashwood_staff');
    const strongBow = newItem('item.shortbow');
    strongBow.enchant = 3;
    addToInventory(lore, strongBow);
    expect(evaluateUpgrade(front.state, lore, strongBow).slot).toBeNull();
    for (let i = 0; i < 4; i++) step(front.state, []);
    expect(main(lore)).toBe('item.ashwood_staff');
    expect(inventoryOf(lore).some((i) => i.def === 'item.sling')).toBe(true);
    // Back line wielding the sling: a strictly stronger sword is not taken either.
    const back = party(1, member('Lore', 'class.lorekeeper', { range: BACK }));
    const [archer] = back.actors as [AiActor];
    expect(main(archer)).toBe('item.sling');
    const strongSword = newItem('item.arming_sword');
    strongSword.enchant = 3;
    addToInventory(archer, strongSword);
    expect(evaluateUpgrade(back.state, archer, strongSword).slot).toBeNull();
    for (let i = 0; i < 4; i++) step(back.state, []);
    expect(main(archer)).toBe('item.sling');
  });
});

describe('choosing a weapon from the pack (ETH-208 review)', () => {
  const bare = (hero: AiActor, items: ItemInstance[], equipped: Record<string, ItemInstance> = {}) => {
    hero.inventory = { items, equipped };
  };
  const rea = (range: string, seed = 1) => {
    const { state, actors } = party(seed, member('Rea', 'class.reaver', { range }));
    return { state, hero: actors[0] as AiActor };
  };

  it('counts the item being weighed: a bow on the floor is an upgrade for a Back-line adventurer wearing melee', () => {
    const { state, hero } = rea(BACK);
    expect(main(hero)).toBe('item.iron_hatchet');
    const sling = newItem('item.sling');
    const verdict = evaluateUpgrade(state, hero, sling);
    expect(verdict).toMatchObject({ slot: 'mainHand', swap: 'Back line' });
    expect(upgradeSlot(state, hero, sling)).toBe('mainHand');
    expect(wantsItem(state, hero, sling)).toBe(true);
  });

  it('is not held back from identified melee upgrades by an unidentified bow that can’t go on', () => {
    const { state, hero } = rea(BACK);
    const bow = { ...newItem('item.shortbow'), identified: false as const };
    const better = newItem('item.iron_hatchet');
    better.enchant = 2;
    // The bow stays in the pack: unidentified and untrained, it never replaces the wielded hatchet (ETH-364)...
    addToInventory(hero, bow);
    expect(evaluateUpgrade(state, hero, bow).held).toMatch(/only goes into an empty slot/);
    // ...so it does not stop a clear melee upgrade being put on.
    addToInventory(hero, better);
    expect(evaluateUpgrade(state, hero, better).slot).toBe('mainHand');
  });

  it('is not held back from identified melee upgrades by a trained wearer’s unidentified bow that is not worth the risk', () => {
    const trained = defineClass({ ...CLASSES.get('class.reaver'), id: 'class.test_bow_trained', name: 'Bow trained', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.damage', range: BACK, focus: 'tactic.nearest', habits: [] } }).id;
    const { state, actors } = party(1, member('Rea', trained, { range: BACK }));
    const hero = actors[0] as AiActor;
    // A +2 hatchet in hand, so the bow's known gain over it falls short of the margin.
    hero.inventory = { items: [], equipped: { mainHand: { ...newItem('item.iron_hatchet'), enchant: 2 } } };
    const bow = { ...newItem('item.shortbow'), identified: false as const };
    const better = { ...newItem('item.iron_hatchet'), enchant: 4 };
    addToInventory(hero, bow);
    expect(evaluateUpgrade(state, hero, bow).held).toMatch(/isn't worth the risk/);
    addToInventory(hero, better);
    expect(evaluateUpgrade(state, hero, better).slot).toBe('mainHand');
  });

  it('formats a gain with its own sign, never "+-"', () => {
    const { state, hero } = rea(BACK);
    const sling = { ...newItem('item.sling'), identified: false as const };
    addToInventory(hero, sling);
    const verdict = evaluateUpgrade(state, hero, sling);
    expect((verdict.held ?? '') + (verdict.gate ?? '')).not.toContain('+-');
  });

  it('puts its ranged weapon on first when bare-handed at Back line, and a melee one at Front line', () => {
    const back = rea(BACK);
    const hatchet = newItem('item.iron_hatchet');
    const sling = newItem('item.sling');
    bare(back.hero, [hatchet, sling]);
    expect(evaluateUpgrade(back.state, back.hero, hatchet).slot).toBeNull();
    expect(evaluateUpgrade(back.state, back.hero, sling)).toMatchObject({ slot: 'mainHand', swap: 'Back line' });
    expect(chooseRule({ state: back.state, actor: back.hero })?.action).toBe('act.wield_by_pick');
    const front = rea(FRONT);
    const h2 = newItem('item.iron_hatchet');
    const s2 = newItem('item.sling');
    bare(front.hero, [h2, s2]);
    expect(evaluateUpgrade(front.state, front.hero, s2).slot).toBeNull();
    expect(evaluateUpgrade(front.state, front.hero, h2).slot).toBe('mainHand');
  });

  it('says nothing about a bow behind a cursed weapon of the wrong kind, but says so for the weapon the pick wants', () => {
    const cursedAxe: ItemInstance = { ...newItem('item.iron_hatchet'), blessing: 'cursed' };
    const front = rea(FRONT);
    const bow = newItem('item.shortbow');
    bare(front.hero, [bow], { mainHand: cursedAxe });
    expect(evaluateUpgrade(front.state, front.hero, bow).held).toBeUndefined();
    const back = party(1, member('Lore', 'class.lorekeeper', { range: BACK }));
    const lore = back.actors[0] as AiActor;
    const cursedStaff: ItemInstance = { ...newItem('item.ashwood_staff'), blessing: 'cursed' };
    const sling = newItem('item.sling');
    bare(lore, [sling], { mainHand: cursedStaff });
    expect(evaluateUpgrade(back.state, lore, sling).held).toMatch(/Sling is what Back line wants, but the main hand slot is locked by the cursed/);
  });

  it('says why a bow stays in the pack beside a one-handed sling and a shield', () => {
    const { state, actors } = party(1, member('Vee', 'class.vanguard', { range: BACK }));
    const [hero] = actors as [AiActor];
    const bow = newItem('item.shortbow');
    bare(hero, [bow], { mainHand: newItem('item.sling'), offHand: newItem('item.round_shield') });
    expect(evaluateUpgrade(state, hero, bow).held).toMatch(/keeps its Round shield: the Shortbow takes both hands/);
  });

  it('will not put a bow on over a cursed shield', () => {
    const { state, actors } = party(1, member('Vee', 'class.vanguard', { range: BACK }));
    const [hero] = actors as [AiActor];
    const bow = newItem('item.shortbow');
    const cursedShield: ItemInstance = { ...newItem('item.round_shield'), blessing: 'cursed' };
    bare(hero, [bow], { mainHand: newItem('item.iron_hatchet'), offHand: cursedShield });
    expect(validateAction(state, hero, { id: 'equip', index: 0 })).toMatch(/cursed Round shield.*cannot be removed/);
    expect(evaluateUpgrade(state, hero, bow).slot).toBeNull();
    for (let i = 0; i < 4; i++) step(state, []);
    expect(main(hero)).toBe('item.iron_hatchet');
  });

  it('does not swap weapon kinds in the urgent overloaded rule', () => {
    const { state, hero } = rea(BACK);
    bare(hero, [newItem('item.sling'), { def: 'item.riveted_mail', qty: 6 }], { mainHand: newItem('item.iron_hatchet'), body: newItem('item.riveted_mail') });
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).not.toBe('act.equip_upgrade');
    expect(choice?.action).toMatch(/drop_lowest|salvage_lowest|wield_by_pick/);
  });
});

describe('focus and holding range with a ranged weapon (ETH-208 review)', () => {
  it('shoots the foe its focus picks among several in the line of fire', () => {
    const picked = (focus: string | undefined) => {
      const { state, actors } = party(1, member('Lore', 'class.lorekeeper', focus === undefined ? {} : { focus }));
      const [hero] = actors as [AiActor];
      at(state, hero, 2, 1);
      const near = foe(state, 5, 1);
      const far = foe(state, 6, 1);
      near.actor.hp = 2;
      far.actor.hp = 40;
      const choice = chooseRule({ state, actor: hero });
      expect(choice?.action).toBe('act.shoot');
      return { target: (choice?.request as { target: number }).target, near: near.id, far: far.id };
    };
    const weakest = picked(undefined);
    expect(weakest.target).toBe(weakest.near);
    const strongest = picked('tactic.strongest');
    expect(strongest.target).toBe(strongest.far);
  });

  it('steps back from a foe closer than its range behind an ally, and shoots once at the distance', () => {
    const closeIn = party(1, member('Lore', 'class.lorekeeper'), member('Ally', 'class.reaver'));
    const [hero, ally] = closeIn.actors as [AiActor, AiActor];
    at(closeIn.state, hero, 3, 1);
    at(closeIn.state, ally, 4, 1);
    const rat = foe(closeIn.state, 5, 1);
    rat.actor.hp = 1000;
    const back = chooseRule({ state: closeIn.state, actor: hero });
    expect(back?.action).toBe('act.hold_range');
    expect(back?.request).toMatchObject({ id: 'move', dir: { x: -1 } });
    const atRange = party(1, member('Lore', 'class.lorekeeper'), member('Ally', 'class.reaver'));
    const [h2, a2] = atRange.actors as [AiActor, AiActor];
    at(atRange.state, h2, 1, 1);
    at(atRange.state, a2, 4, 1);
    foe(atRange.state, 5, 1).actor.hp = 1000;
    expect(chooseRule({ state: atRange.state, actor: h2 })?.action).toBe('act.shoot');
  });
});
