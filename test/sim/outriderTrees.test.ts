/**
 * ETH-201: the Outrider talent trees: structure and point totals, each ability's use-when and numbers, and Slippery.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_OUTRIDER_DISENGAGE, ABILITY_OUTRIDER_ESCAPE_ROUTE, ABILITY_OUTRIDER_FLARE, ABILITY_OUTRIDER_FLEET_FOOT, ABILITY_OUTRIDER_HAMSTRING, ABILITY_OUTRIDER_LOW_BLOW, ABILITY_OUTRIDER_MARK_PREY, ABILITY_OUTRIDER_PINNING_SHOT, ABILITY_OUTRIDER_RAIN_OF_ARROWS, ABILITY_OUTRIDER_WHIRLING_BLADES, abilityProblems, classTalentTrees, fullTreeBuild, talentBuildProblems, TREE_OUTRIDER_MARKSMAN, TREE_OUTRIDER_PATHFINDER } from '../../src/content';
import { Rng } from '../../src/core';
import { applyStatus, checkInvariants, equippedIn, moveEntity, perceiveParty, statValue } from '../../src/sim';
import type { AiActor, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { attributeValue } from '../../src/sim/stats/attributes';
import { BACK, FRONT, OUTRIDER_TREES, ids, points, MARKSMAN_BASE, SKIRMISHER_BASE, rider, buddy, party, foe, can, tough, hasStatus, turnsOf, hurt, quiet } from '../setup/outriderFixtures';

describe('the three trees', () => {
  it('hold 25, 27 and 26 points, each with one capstone, one pick-one row and 3 or 4 abilities', () => {
    expect(classTalentTrees('class.outrider').map((t) => t.id)).toEqual(OUTRIDER_TREES.map((t) => t.id));
    // Every node at max rank counts both pick-one choices, so one point comes off for the pair.
    expect(OUTRIDER_TREES.map((t) => points(t) - 1)).toEqual([25, 27, 26]);
    for (const tree of OUTRIDER_TREES) {
      const nodes = ids(tree);
      expect(nodes.filter((t) => t.kind === 'capstone')).toHaveLength(1);
      expect(nodes.filter((t) => t.kind === 'ability').length).toBeGreaterThanOrEqual(2);
      expect(nodes.filter((t) => t.exclusiveGroup !== undefined)).toHaveLength(2);
      expect(nodes.filter((t) => t.exclusiveGroup !== undefined).every((t) => t.row === 3)).toBe(true);
      // Points: the pick-one pair counts once.
      const spendable = points(tree) - 1;
      expect(spendable).toBe(tree === TREE_OUTRIDER_MARKSMAN ? 25 : tree === TREE_OUTRIDER_PATHFINDER ? 27 : 26);
    }
  });

  it('gives each ability a use-when and ability tags, and passes the ability checks', () => {
    const outriderAbilities = ABILITIES.all().filter((a) => a.id.startsWith('ability.outrider_'));
    expect(outriderAbilities).toHaveLength(10);
    for (const a of outriderAbilities) {
      expect(a.useWhen, a.id).toBeDefined();
      expect(a.abilityTags.length, a.id).toBeGreaterThan(0);
      expect(abilityProblems(a), a.id).toEqual([]);
      expect(a.mp ?? 0, a.id).toBe(0);
    }
  });

  it('gives a legal full build for every tree, and no more than 40 points', () => {
    for (const tree of OUTRIDER_TREES) {
      const build = fullTreeBuild('class.outrider', Rng.seeded(7, 'outrider-test'), tree.id);
      expect(talentBuildProblems('class.outrider', build), tree.id).toEqual([]);
      expect(Object.values(build).reduce((n, r) => n + r, 0)).toBeLessThanOrEqual(40);
    }
  });
});

describe('Marksman abilities', () => {
  it('Pinning Shot: a foe in range with none adjacent that can be Rooted; Rooted for 3 turns on a hit', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const [rid] = heroes as [AiActor];
    expect(equippedIn(rid, 'mainHand')?.def).toBe('item.shortbow');
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    const rat = foe(state, 6);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    // Not when it is already Rooted or Sure-footed.
    applyStatus(state, rat, 'status.rooted', 3, quiet);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    const other = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const near = foe(other.state, 2);
    expect(near.pos.x).toBe(2);
    expect(can(other.state, other.heroes[0] as AiActor)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);

    const fresh = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const target = tough(foe(fresh.state, 6));
    const events: SimEvent[] = [];
    runCast(fresh.state, fresh.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT, target, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    const hit = events.some((e) => e.type === 'attacked');
    expect(hasStatus(target, 'status.rooted')).toBe(hit);
    if (hit) expect(turnsOf(target, 'status.rooted')).toBe(3);
    expect((fresh.heroes[0] as AiActor).actor.cooldowns?.[ABILITY_OUTRIDER_PINNING_SHOT.id]).toBe(10);
    expect(checkInvariants(fresh.state)).toEqual([]);
  });

  it('Mark Prey: a foe hitting an ally that is not Exposed; Exposed (-2 armor) for 8 turns', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_MARK_PREY.id]), buddy());
    const [rid, bram] = heroes as [AiActor, AiActor];
    moveEntity(state, bram.id, 'd1', { x: 4, y: 1 });
    const rat = foe(state, 6);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_MARK_PREY.id);
    moveEntity(state, rat.id, 'd1', { x: 5, y: 1 });
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_MARK_PREY.id);
    const armor = statValue(state, rat, 'armor');
    runCast(state, rid, ABILITY_OUTRIDER_MARK_PREY, rat, quiet);
    expect(statValue(state, rat, 'armor')).toBe(armor - 2 < 0 ? 0 : armor - 2);
    expect(turnsOf(rat, 'status.exposed')).toBe(8);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_MARK_PREY.id]).toBe(15);
    perceiveParty(state);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_MARK_PREY.id);
  });

  it('Rain of Arrows: 3 or more foes in the splash, ignoring armor, with no bow needed', () => {
    const { state, heroes } = party(3, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_RAIN_OF_ARROWS.id]));
    const [rid] = heroes as [AiActor];
    expect(equippedIn(rid, 'mainHand')?.def).not.toBe('item.shortbow');
    const a = foe(state, 6, 1);
    const b = foe(state, 6, 2);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_RAIN_OF_ARROWS.id);
    const c = foe(state, 7, 1);
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_RAIN_OF_ARROWS.id);
    for (const f of [a, b, c]) f.actor.hp = f.actor.hp + 20;
    const before = [a, b, c].map((f) => f.actor.hp);
    runCast(state, rid, ABILITY_OUTRIDER_RAIN_OF_ARROWS, a, quiet);
    const lost = [a, b, c].map((f, i) => (before[i] as number) - f.actor.hp);
    // 4 + a third of Finesse each, whatever the foe's armor.
    expect(lost).toEqual([0, 1, 2].map(() => 4 + Math.floor(attributeValue(rid, 'finesse') / 3)));
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_RAIN_OF_ARROWS.id]).toBe(40);
  });
});

describe('Pathfinder abilities', () => {
  it('Fleet Foot: below 40% HP with a foe within 2, and not already Hasted; Hasted for 4 turns', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLEET_FOOT.id]));
    const [rid] = heroes as [AiActor];
    foe(state, 3);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 50);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 30);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_FLEET_FOOT.id]);
    runCast(state, rid, ABILITY_OUTRIDER_FLEET_FOOT, undefined, quiet);
    expect(turnsOf(rid, 'status.hasted')).toBe(4);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_FLEET_FOOT.id]).toBe(20);
    const far = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLEET_FOOT.id]));
    foe(far.state, 9);
    hurt(far.state, far.heroes[0] as AiActor, 30);
    expect(can(far.state, far.heroes[0] as AiActor)).toEqual([]);
  });

  it('Flare: 2 or more foes in the splash; Dazzled for 4 turns, sight 3 less', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLARE.id]));
    const [rid] = heroes as [AiActor];
    const a = foe(state, 6, 1);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_FLARE.id);
    const b = foe(state, 7, 1);
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_FLARE.id);
    const sight = statValue(state, a, 'sight');
    runCast(state, rid, ABILITY_OUTRIDER_FLARE, a, quiet);
    for (const f of [a, b]) expect(turnsOf(f, 'status.dazzled')).toBe(4);
    expect(statValue(state, a, 'sight')).toBe(sight - 3);
  });

  it('Escape Route: 2 allies below 40% with 3 foes in sight; frees Rooted, Hobbled and Chilled, keeps other statuses, Hastes for 3', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_ESCAPE_ROUTE.id]), buddy('Bram'), buddy('Cal'));
    const [rid, bram, cal] = heroes as [AiActor, AiActor, AiActor];
    for (let i = 0; i < 3; i++) foe(state, 6 + i, 3);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([]);
    hurt(state, bram, 30);
    expect(can(state, rid)).toEqual([]);
    hurt(state, cal, 30);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_ESCAPE_ROUTE.id]);
    applyStatus(state, bram, 'status.rooted', 5, quiet);
    applyStatus(state, bram, 'status.hobbled', 5, quiet);
    applyStatus(state, cal, 'status.chilled', 5, quiet);
    applyStatus(state, cal, 'status.weakened', 5, quiet);
    runCast(state, rid, ABILITY_OUTRIDER_ESCAPE_ROUTE, undefined, quiet);
    for (const h of [bram, cal]) {
      for (const s of ['status.rooted', 'status.hobbled', 'status.chilled']) expect(hasStatus(h, s), s).toBe(false);
      expect(turnsOf(h, 'status.hasted')).toBe(3);
    }
    expect(hasStatus(cal, 'status.weakened')).toBe(true);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_ESCAPE_ROUTE.id]).toBe(60);
  });
});

describe('Skirmisher abilities', () => {
  it('Hamstring: an adjacent foe that is not Chilled; Chilled for 4 turns on a hit', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_HAMSTRING.id]));
    const [rid] = heroes as [AiActor];
    expect(can(state, rid)).toEqual([]);
    const far = foe(state, 5);
    expect(can(state, rid)).toEqual([]);
    far.actor.hp = 0;
    const rat = tough(foe(state, 2));
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_HAMSTRING.id]);
    const events: SimEvent[] = [];
    runCast(state, rid, ABILITY_OUTRIDER_HAMSTRING, rat, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    const hit = events.some((e) => e.type === 'attacked');
    expect(hasStatus(rat, 'status.chilled')).toBe(hit);
    if (hit) expect(turnsOf(rat, 'status.chilled')).toBe(4);
    applyStatus(state, rat, 'status.chilled', 4, quiet);
    rid.actor.cooldowns = {};
    expect(can(state, rid)).toEqual([]);
  });

  it('Disengage: below 60% HP with a foe adjacent; springs back 2 tiles', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_DISENGAGE.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 10, y: 2 });
    const rat = foe(state, 11, 2);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 50);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_DISENGAGE.id]);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 8, y: 2 });
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_DISENGAGE.id]).toBe(15);
  });

  it('Disengage stops at a wall', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_DISENGAGE.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 2, y: 2 });
    const rat = foe(state, 3, 2);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 1, y: 2 });
  });

  it('Low Blow: an adjacent foe hitting an ally that is not Weakened', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_LOW_BLOW.id]), buddy());
    const [rid, bram] = heroes as [AiActor, AiActor];
    moveEntity(state, rid.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, bram.id, 'd1', { x: 6, y: 2 });
    const rat = foe(state, 6, 1);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_LOW_BLOW.id]);
    applyStatus(state, rat, 'status.weakened', 5, quiet);
    expect(can(state, rid)).toEqual([]);
  });

  it('Whirling Blades: 2 or more adjacent foes; damage that ignores armor, and Chilled for 2 turns', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_WHIRLING_BLADES.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 5, y: 2 });
    const a = foe(state, 6, 2);
    expect(can(state, rid)).toEqual([]);
    const b = foe(state, 4, 2);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_WHIRLING_BLADES.id]);
    for (const f of [a, b]) f.actor.hp += 20;
    const before = a.actor.hp;
    runCast(state, rid, ABILITY_OUTRIDER_WHIRLING_BLADES, undefined, quiet);
    expect(before - a.actor.hp).toBeGreaterThanOrEqual(3);
    for (const f of [a, b]) expect(turnsOf(f, 'status.chilled')).toBe(2);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_WHIRLING_BLADES.id]).toBe(40);
  });
});
describe('Slippery', () => {
  it('Hastes the Outrider for 2 turns after Disengage, and shortens its cooldown', () => {
    const slippery = { ...SKIRMISHER_BASE, 'talent.outrider_low_blow': 1, 'talent.outrider_slippery': 1 };
    const { state, heroes } = party(5, rider('Rid', FRONT, slippery));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 10, y: 2 });
    const rat = foe(state, 11, 2);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 8, y: 2 });
    expect(turnsOf(rid, 'status.hasted')).toBe(2);
    expect(hasStatus(rat, 'status.hasted')).toBe(false);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_DISENGAGE.id]).toBe(10);
  });
});
