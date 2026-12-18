/**
 * Stun, thrown items, the Controller role and the Softens targets habit (ETH-195) on hand-built
 * maps with fixed seeds: a stun applies, costs turns, expires and leaves Steadied (which blocks only
 * a second stun); a thrown Thunderpod or Hobbling tar needs no luck; the Controller goes for the
 * most dangerous foe it can still affect and moves on; with nothing to throw it says so and fights;
 * Softens targets throws once per target while the debuff lasts.
 */
import { describe, expect, it } from 'vitest';
import { ITEMS, STATUSES, suppliesProblems, TACTICS } from '../../src/content';
import statusRenderer from '../../src/ui/codex/renderers/status';
import type { TacticPicks } from '../../src/sim';
import {
  addToInventory,
  applyStatus,
  checkGame,
  checkInvariants,
  chooseRule,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  RULE_ACTIONS,
  sourcesByTag,
  spawnMonster,
  step,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat'; // threat 1
const GNAWER = 'monster.bone_gnawer'; // threat 3
const POD = 'item.thunderpod';
const TAR = 'item.hobbling_tar';
const STUNNED = 'status.stunned';
const STEADIED = 'status.steadied';
const HOBBLED = 'status.hobbled';

const hero = (tactics: Partial<TacticPicks> = {}): AdventurerConfig => ({ name: 'Mira', classId: 'class.reaver', raceId: 'race.human', tactics });
const CONTROLLER: Partial<TacticPicks> = { role: 'tactic.controller' };
const SOFTENS: Partial<TacticPicks> = { habits: ['tactic.softens_targets'] };

function setup(tactics: Partial<TacticPicks>, supplies: [string, number][] = [], habitSlots = 1): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [hero(tactics)], floorText: HALL, depth: 1, monsters: false, habitSlots }, 1);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const h = getEntity(state, state.party[0] as EntityId) as AiActor;
  for (const [def, qty] of supplies) addToInventory(h, { def, qty });
  return { state, hero: h };
}

const foe = (state: RunState, def: string, x: number, y = 1): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const has = (e: ActorEntity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;
const types = (events: SimEvent[], type: string) => events.filter((e) => e.type === type) as (SimEvent & { actor: EntityId })[];
/** Hero throws pack entry 0 at `target` on its first decision; every other turn is a wait. */
function throwOnce(target: EntityId, index = 0) {
  let done = false;
  return ({ actor }: { actor: ActorEntity }) => {
    if (actor.adventurer === undefined || done) return { id: 'wait' as const };
    done = true;
    return { id: 'throw' as const, index, target };
  };
}

describe('stun status', () => {
  it('is content that passes the game checks, with the fields that make it a stun', () => {
    expect(checkGame()).toEqual([]);
    expect(STATUSES.get(STUNNED)).toMatchObject({ harmful: true, resist: 'avoid', disables: true, then: { status: STEADIED, turns: 6 }, blockedBy: [STEADIED] });
    expect(STATUSES.get(STEADIED).harmful).toBe(false);
    expect(STATUSES.get(HOBBLED).bundle.modifiers).toEqual([{ stat: 'speed', op: 'mul', value: 0.6 }]);
  });

  it('applies from a thrown Thunderpod, costs exactly two turns, expires and leaves Steadied', () => {
    const { state, hero: h } = setup({}, [[POD, 1]]);
    const rat = foe(state, RAT, 4);
    const events: SimEvent[] = [];
    // The hero throws on its first turn, then everyone waits. The rat is the only one that can lose a turn.
    events.push(...step(state, [], { decide: throwOnce(rat.id) }));
    for (let i = 0; i < 8; i++) events.push(...step(state, [], { decide: waitDecide }));
    expect(types(events, 'thrown')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'statusApplied' && e.actor === rat.id && e.status === STUNNED)).toHaveLength(1);
    expect(types(events, 'turnLost').filter((e) => e.actor === rat.id)).toHaveLength(2);
    expect(events.some((e) => e.type === 'statusExpired' && e.actor === rat.id && e.status === STUNNED)).toBe(true);
    expect(has(rat, STUNNED)).toBe(false);
    // The follow-up arrived with an ordinary statusApplied, and the Thunderpod is used up.
    expect(events.some((e) => e.type === 'statusApplied' && e.actor === rat.id && e.status === STEADIED)).toBe(true);
    expect(h.inventory?.items ?? []).toHaveLength(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lets Steadied block a second stun, and nothing else, until it wears off', () => {
    const { state } = setup({});
    const rat = foe(state, RAT, 4);
    const out: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => out.push({ ...e, turn: 0 } as SimEvent);
    applyStatus(state, rat, STEADIED, 6, emit);
    expect(applyStatus(state, rat, STUNNED, 2, emit)).toBe(false);
    expect(has(rat, STUNNED)).toBe(false);
    expect(out.filter((e) => e.type === 'statusResisted')).toMatchObject([{ actor: rat.id, status: STUNNED, by: STEADIED }]);
    expect(applyStatus(state, rat, HOBBLED, 3, emit)).toBe(true);
    // Run Steadied down: six turns of its holder.
    for (let i = 0; i < 10; i++) step(state, [], { decide: waitDecide });
    expect(has(rat, STEADIED)).toBe(false);
    expect(applyStatus(state, rat, STUNNED, 2, emit)).toBe(true);
  });

  it('refreshes rather than lengthens a stun that is applied again', () => {
    const { state } = setup({});
    const rat = foe(state, RAT, 4);
    applyStatus(state, rat, STUNNED, 2, () => undefined);
    applyStatus(state, rat, STUNNED, 2, () => undefined);
    expect(rat.stats?.statuses.filter((s) => s.status === STUNNED)).toMatchObject([{ remaining: 2 }]);
  });

  it('takes a stunned adventurer’s turn too, even a possessed one, and its queued action with it', () => {
    const { state, hero: h } = setup({});
    step(state, [{ type: 'possess', actor: h.id }]);
    applyStatus(state, h, STUNNED, 2, () => undefined, 1, false);
    h.actor.queued = { id: 'wait' };
    const events = step(state, [], {});
    expect(types(events, 'turnLost').filter((e) => e.actor === h.id)).toHaveLength(1);
    expect(h.actor.queued).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('slows a hobbled foe', () => {
    const { state } = setup({});
    const rat = foe(state, RAT, 4);
    const before = statValue(state, rat, 'speed');
    applyStatus(state, rat, HOBBLED, 8, () => undefined);
    expect(statValue(state, rat, 'speed')).toBeCloseTo(before * 0.6);
  });
});

describe('thrown items', () => {
  it('are known thrown flasks with ability tags that match what they do', () => {
    for (const id of [POD, TAR]) {
      const def = ITEMS.get(id);
      expect(def.category).toBe('flask');
      expect(def.abilityTags).toContain('ranged');
      expect(def.loot).toBeUndefined();
    }
    expect(ITEMS.get(POD).abilityTags).toContain('control');
    expect(ITEMS.get(TAR).abilityTags).toContain('debuff');
    expect(ITEMS.get(TAR).abilityTags).toContain('control');
  });

  it('are thrown with `throw` only, and only at an enemy in sight and in range', () => {
    const { state, hero: h } = setup({}, [[POD, 1]]);
    const near = foe(state, RAT, 4);
    const far = foe(state, RAT, 20);
    expect(validateAction(state, h, { id: 'use', index: 0 })).toMatch(/thrown at an enemy/);
    expect(validateAction(state, h, { id: 'throw', index: 0, target: near.id })).toBeNull();
    expect(validateAction(state, h, { id: 'throw', index: 0, target: far.id })).toMatch(/out of sight or range/);
    expect(validateAction(state, h, { id: 'throw', index: 0, target: h.id })).toMatch(/no enemy/);
  });

  it('draw nothing from the random streams', () => {
    const { state } = setup({}, [[POD, 1]]);
    const rat = foe(state, RAT, 4);
    const rng = JSON.stringify(state.rng);
    step(state, [], { decide: throwOnce(rat.id) });
    // The throw itself drew nothing; whatever the step's other actors drew is the same with a wait.
    const other = setup({}, [[POD, 1]]);
    foe(other.state, RAT, 4);
    step(other.state, [], { decide: waitDecide });
    expect(rng).toBe(JSON.stringify(setup({}, [[POD, 1]]).state.rng));
    expect(JSON.stringify(state.rng)).toBe(JSON.stringify(other.state.rng));
  });
});

describe('Controller', () => {
  it('is a role everyone can take', () => {
    expect(TACTICS.get('tactic.controller').axis).toBe('role');
    expect(TACTICS.get('tactic.controller').requires).toBeUndefined();
  });

  it('throws at the most dangerous foe, then moves on to the next once it is stunned', () => {
    const { state, hero: h } = setup(CONTROLLER, [[POD, 2]]);
    const rat = foe(state, RAT, 3);
    const gnawer = foe(state, GNAWER, 5);
    const first = chooseRule({ state, actor: h });
    expect(first?.request).toEqual({ id: 'throw', index: 0, target: gnawer.id });
    expect(first?.detail).toMatch(/^Controller: disabling the bone gnawer, the most dangerous, with Thunderpod/);
    applyStatus(state, gnawer, STUNNED, 2, () => undefined);
    const second = chooseRule({ state, actor: h });
    expect(second?.request).toEqual({ id: 'throw', index: 0, target: rat.id });
  });

  it('also slows the most dangerous foe, skipping it while the slow lasts', () => {
    const { state, hero: h } = setup(CONTROLLER, [[TAR, 2]]);
    const rat = foe(state, RAT, 3);
    const gnawer = foe(state, GNAWER, 5);
    applyStatus(state, gnawer, STEADIED, 6, () => undefined);
    expect(chooseRule({ state, actor: h })?.request).toEqual({ id: 'throw', index: 0, target: gnawer.id });
    applyStatus(state, gnawer, HOBBLED, 8, () => undefined);
    expect(chooseRule({ state, actor: h })?.request).toEqual({ id: 'throw', index: 0, target: rat.id });
  });

  it('passes over a Steadied foe and leaves the fight to the baseline when nothing can be affected', () => {
    const { state, hero: h } = setup(CONTROLLER, [[POD, 1]]);
    const rat = foe(state, RAT, 3);
    applyStatus(state, rat, STEADIED, 6, () => undefined);
    const c = chooseRule({ state, actor: h });
    expect(c?.request.id).not.toBe('throw');
    expect(c?.detail ?? '').not.toMatch(/Controller/);
  });

  it('does nothing with no foe in throwing range', () => {
    const { state, hero: h } = setup(CONTROLLER, [[POD, 1]]);
    foe(state, RAT, 20);
    expect(chooseRule({ state, actor: h })?.request.id).not.toBe('throw');
  });

  it('says so and fights as Damage with nothing that controls', () => {
    const { state, hero: h } = setup(CONTROLLER, []);
    const rat = foe(state, RAT, 2);
    const c = chooseRule({ state, actor: h });
    expect(c?.request.id).not.toBe('throw');
    expect(c?.skipped).toContain('Controller: no controlling abilities, fighting normally');
    expect(c?.detail).toContain('Controller: no controlling abilities, fighting normally');
    // The same fight as a Damage adventurer's.
    const damage = setup({}, []);
    foe(damage.state, RAT, 2);
    expect(chooseRule({ state: damage.state, actor: damage.hero })?.request).toEqual(c?.request);
    expect(rat.id).toBeGreaterThan(0);
  });

  it('never offers the Thunderpod to the user: only an enemy in range can be its target', () => {
    const { state, hero: h } = setup({}, [[POD, 1]]);
    const ctx = { state, actor: h };
    const near = foe(state, RAT, 4);
    const far = foe(state, RAT, 20);
    expect(sourcesByTag(ctx, 'control')).toEqual([]);
    expect(sourcesByTag(ctx, 'control', h)).toEqual([]);
    expect(sourcesByTag(ctx, 'control', far)).toEqual([]);
    expect(sourcesByTag(ctx, 'control', near).map((s) => s.def.id)).toEqual([POD]);
    // `act.use_ability` is for the user: with only a thrown item it skips, and says so, rather than `use`-ing it.
    expect(RULE_ACTIONS.get('act.use_ability').resolve(ctx, { tag: 'control' })).toMatchObject({ skipped: expect.stringContaining('no controlling to use') });
  });

  it('decides the same whatever an unidentified item is: it never reads one (§11.6)', () => {
    const decide = (def: string) => {
      const { state, hero: h } = setup(CONTROLLER, []);
      addToInventory(h, { def, qty: 1, identified: false });
      foe(state, GNAWER, 4);
      const c = chooseRule({ state, actor: h });
      return JSON.stringify({ request: c?.request, detail: c?.detail, skipped: c?.skipped, rule: c?.rule });
    };
    // Unknown potions and scrolls, whatever they really are, look alike to the Controller.
    const answers = ['item.mending_draught', 'item.quickstep_tonic', 'item.scroll_of_renewal'].map(decide);
    for (const a of answers) expect(a).toBe(answers[0]);
    expect(answers[0]).toContain('no controlling abilities');
  });

  it('knows a thrown flask by its category, since flasks have no hidden type', () => {
    const { state, hero: h } = setup(CONTROLLER, []);
    addToInventory(h, { def: POD, qty: 1, identified: false });
    foe(state, GNAWER, 4);
    expect(chooseRule({ state, actor: h })?.request.id).toBe('throw');
  });

  it('skips a foe that is disabled however it came by it', () => {
    const { state, hero: h } = setup(CONTROLLER, [[POD, 1]]);
    const gnawer = foe(state, GNAWER, 5);
    const rat = foe(state, RAT, 3);
    applyStatus(state, gnawer, STUNNED, 2, () => undefined);
    expect(chooseRule({ state, actor: h })?.request).toEqual({ id: 'throw', index: 0, target: rat.id });
  });
});

describe('Softens targets', () => {
  it('throws tar at the foe about to be fought once, then attacks while the debuff lasts', () => {
    const { state, hero: h } = setup(SOFTENS, [[TAR, 2]]);
    const rat = foe(state, RAT, 3);
    const first = chooseRule({ state, actor: h });
    expect(first?.request).toEqual({ id: 'throw', index: 0, target: rat.id });
    expect(first?.detail).toMatch(/^Softens targets: softening the gloam rat with Hobbling tar/);
    applyStatus(state, rat, HOBBLED, 8, () => undefined);
    const second = chooseRule({ state, actor: h });
    expect(second?.request.id).not.toBe('throw');
    // When it wears off, the next flask goes.
    for (let i = 0; i < 30; i++) step(state, [], { decide: waitDecide });
    expect(has(rat, HOBBLED)).toBe(false);
    expect(chooseRule({ state, actor: h })?.request).toEqual({ id: 'throw', index: 0, target: rat.id });
  });

  it('uses the selected Focus to decide which target to slow', () => {
    const { state, hero: h } = setup({ ...SOFTENS, focus: 'tactic.strongest' }, [[TAR, 1]]);
    foe(state, RAT, 3);
    const gnawer = foe(state, GNAWER, 5);
    expect(chooseRule({ state, actor: h })?.request).toEqual({ id: 'throw', index: 0, target: gnawer.id });
  });

  it('says so and just attacks with nothing that weakens', () => {
    const { state, hero: h } = setup(SOFTENS, []);
    foe(state, RAT, 2);
    const c = chooseRule({ state, actor: h });
    expect(c?.request.id).not.toBe('throw');
    expect(c?.skipped).toContain('Softens targets: no weakening to use, attacking as normal');
  });

  it('stays out of the way when nothing is in range, and a Controller can carry it too', () => {
    const { state, hero: h } = setup({ ...CONTROLLER, ...SOFTENS }, [
      [TAR, 1],
      [POD, 1],
    ]);
    expect(chooseRule({ state, actor: h })?.request.id).not.toBe('throw');
    const rat = foe(state, RAT, 3);
    // Softens comes before the role: tar first, then the pod.
    expect(chooseRule({ state, actor: h })?.request).toMatchObject({ id: 'throw', target: rat.id });
    expect(chooseRule({ state, actor: h })?.detail).toMatch(/^Softens targets/);
    applyStatus(state, rat, HOBBLED, 8, () => undefined);
    expect(chooseRule({ state, actor: h })?.detail).toMatch(/^Controller: disabling/);
    moveEntity(state, rat.id, 'd1', { x: 4, y: 2 });
    expect(rat.pos).toEqual({ x: 4, y: 2 });
  });
});

describe('class supplies content', () => {
  it('accepts usable kit consumables and names anything else', () => {
    expect(suppliesProblems([POD, TAR, 'item.mending_draught', 'item.trail_biscuit', 'item.scroll_of_renewal'])).toEqual([]);
    expect(suppliesProblems(['item.iron_hatchet'])).toEqual([
      'supplies item "item.iron_hatchet" cannot be used',
      'supplies item "item.iron_hatchet" is a weapon, not one of potion, flask, scroll, food',
    ]);
    expect(suppliesProblems(['item.bent_nail'])[0]).toContain('cannot be used');
  });

  it('shows Steadied as what it blocks and Stunned as lost turns, never "No effect"', () => {
    const effect = (id: string) => (statusRenderer.fields?.(STATUSES.get(id)) ?? []).find((f) => f.label === 'Effect')?.value;
    expect(effect(STEADIED)).toBe('Blocks Stunned');
    expect(effect(STUNNED)).toBe('Loses its turns');
    expect(effect(HOBBLED)).toBe('Speed ×0.6');
  });
});

describe('Lorekeeper supplies', () => {
  it('carry one Thunderpod and one Hobbling tar, known on sight and marked as kit', () => {
    const state = createRun({ party: [{ name: 'Orla', classId: 'class.lorekeeper', raceId: 'race.human' }], floorText: HALL, depth: 1, monsters: false }, 3);
    const lore = getEntity(state, state.party[0] as EntityId);
    // The pack also holds the spare staff of its kit (ETH-208); the supplies are everything that is not gear.
    const pack = (lore.inventory?.items ?? []).filter((i) => ITEMS.get(i.def).gear === undefined);
    expect(pack.map((i) => i.def).sort()).toEqual([TAR, POD].sort());
    for (const item of pack) {
      expect(item.kit).toBe(true);
      expect(item.identified).toBeUndefined();
    }
    expect(checkInvariants(state)).toEqual([]);
  });
});
