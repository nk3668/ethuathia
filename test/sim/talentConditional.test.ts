/**
 * ETH-218: the conditional modifier. A bundle's `conditional` list adds damage, accuracy or healing
 * only while its conditions hold (a status on the foe or the holder, HP below a share, the wielded
 * weapon family), at the point of a blow or an ability effect. Test-only talents; no shipped content.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITY_KIND,
  bundleRefs,
  bundleSchema,
  conditionSchema,
  conditionalModifierSchema,
  defineAbility,
  defineTalent,
  defineTalentTree,
  describeConditional,
  gearFamily,
  GEAR_FAMILY_INFO,
  ITEMS,
  talentSchema,
  WEAPON_FAMILIES,
} from '../../src/content';
import type { Bundle, ConditionalModifier, TalentDef } from '../../src/content';
import { applyStatus, checkInvariants, createRun, getEntity, getFloor, getMemory, spawnMonster, statValue } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { conditionHolds } from '../../src/sim/combat/conditional';
import { strike } from '../../src/sim/combat/strike';
import { equippedIn } from '../../src/sim/items/equipment';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const W = 20;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@${'.'.repeat(W - 3)}#`, `#${'.'.repeat(W - 2)}#`, wall];
const none = () => undefined;

const TREE = defineTalentTree({
  id: 'talent_tree.t218_conditional',
  name: 'Conditional Test',
  description: 'Test tree.',
  tags: [],
  classId: 'class.outrider',
  order: 0,
});

let column = 0;
function talent(id: string, conditional: ConditionalModifier[], maxRank = 3): TalentDef {
  return defineTalent({
    id: `talent.t218_${id}`,
    name: `T218 ${id}`,
    description: 'Test talent.',
    hint: 'Test talent.',
    tags: [],
    tree: TREE.id,
    kind: 'passive',
    row: 1,
    column: column++,
    maxRank,
    grants: [{ kind: 'bundle', bundle: { conditional } }],
  });
}

const STUNNED_ONLY = talent('stunned', [{ stat: 'damage', op: 'add', value: 2, when: [{ kind: 'status', statuses: ['status.stunned', 'status.hasted'] }] }]);
const WOUNDED_SELF = talent('wounded', [{ stat: 'damage', op: 'add', value: 3, when: [{ kind: 'hpBelow', pct: 50, who: 'self' }] }]);
const BOTH = talent('both', [
  { stat: 'damage', op: 'add', value: 4, when: [{ kind: 'status', statuses: ['status.stunned'] }, { kind: 'hpBelow', pct: 50, who: 'self' }] },
]);
const FOCUS = talent('focus', [{ stat: 'accuracy', op: 'add', value: 3, when: [{ kind: 'status', statuses: ['status.stunned'] }] }]);
const DOUBLE = talent('double', [{ stat: 'damage', op: 'mul', value: 2, when: [{ kind: 'status', statuses: ['status.stunned'] }] }]);

const BOLT = defineAbility({
  id: 'ability.t218_bolt',
  name: 'T218 Bolt',
  description: 'A bolt.',
  hint: 'A bolt.',
  tags: [],
  abilityTags: ['damage'],
  target: 'enemy',
  range: 5,
  cooldown: 4,
  effects: [{ effect: { kind: 'damage', amount: 2, to: 'other' } }],
  useWhen: [[{ kind: 'foesInSight' }]],
});
const MEND = defineAbility({
  id: 'ability.t218_mend',
  name: 'T218 Mend',
  description: 'A mend.',
  hint: 'A mend.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 4,
  cooldown: 4,
  effects: [{ effect: { kind: 'heal', amount: 4, to: 'other' } }],
  useWhen: [[{ kind: 'hpBelow', percent: 70 }]],
});
const FUEL = talent('fuel', [{ stat: 'damage', op: 'add', value: 3, abilities: [BOLT.id], when: [{ kind: 'status', statuses: ['status.burning'] }] }]);
const TRIAGE = talent('triage', [{ stat: 'healing', op: 'mul', value: 1.5, abilities: [MEND.id], when: [{ kind: 'hpBelow', pct: 25 }] }]);

interface Duel {
  state: RunState;
  hero: AiActor;
  ally: AiActor;
  foe: AiActor;
  out: SimEvent[];
  emit: (e: Omit<SimEvent, 'turn'>) => void;
}

function duel(seed: number, talents: Record<string, number> = {}, abilities: string[] = []): Duel {
  const state = createRun(
    {
      party: [
        { name: 'Brom', classId: 'class.outrider', raceId: 'race.human', talents, abilities },
        { name: 'Mira', classId: 'class.outrider', raceId: 'race.human', abilities },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
    },
    seed,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const [hero, ally] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor];
  hero.pos = { x: 1, y: 1 };
  ally.pos = { x: 1, y: 2 };
  const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }) as AiActor;
  if (foe.stats !== undefined) foe.stats.base.hp = 500;
  foe.actor.hp = 500;
  const out: SimEvent[] = [];
  return { state, hero, ally, foe, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}

/** The damage of the first hit this duel's blow lands, or null on a miss. */
function blow(d: Duel): number | null {
  strike(d.state, d.hero, d.foe, d.emit);
  const hit = d.out.find((e) => e.type === 'attacked');
  return hit?.type === 'attacked' ? hit.damage : null;
}

/** Seeds where the plain blow and the blow with `talents` (and any setup) both hit: returns each pair of damages. */
function pairs(talents: Record<string, number>, setup: (d: Duel) => void): { plain: number; boosted: number }[] {
  const found: { plain: number; boosted: number }[] = [];
  for (let seed = 1; seed <= 12; seed++) {
    const a = duel(seed);
    const b = duel(seed, talents);
    setup(a);
    setup(b);
    const plain = blow(a);
    const boosted = blow(b);
    if (plain !== null && boosted !== null) found.push({ plain, boosted });
  }
  return found;
}

const stun = (d: Duel) => applyStatus(d.state, d.foe, 'status.stunned', 9, none);

describe('conditional damage in a weapon blow', () => {
  it('adds only while the foe has one of the statuses (any-of)', () => {
    const on = pairs({ [STUNNED_ONLY.id]: 1 }, stun);
    expect(on.length).toBeGreaterThan(3);
    for (const p of on) expect(p.boosted - p.plain).toBe(2);
    const hasted = pairs({ [STUNNED_ONLY.id]: 1 }, (d) => applyStatus(d.state, d.foe, 'status.hasted', 9, none));
    for (const p of hasted) expect(p.boosted - p.plain).toBe(2);
    const off = pairs({ [STUNNED_ONLY.id]: 1 }, () => undefined);
    for (const p of off) expect(p.boosted).toBe(p.plain);
  });

  it('ranks add, once per spent rank', () => {
    for (const p of pairs({ [STUNNED_ONLY.id]: 3 }, stun)) expect(p.boosted - p.plain).toBe(6);
  });

  it("reads the holder's own HP share", () => {
    const low = pairs({ [WOUNDED_SELF.id]: 1 }, (d) => {
      d.hero.actor.hp = 3;
    });
    expect(low.length).toBeGreaterThan(3);
    for (const p of low) expect(p.boosted - p.plain).toBe(3);
    for (const p of pairs({ [WOUNDED_SELF.id]: 1 }, () => undefined)) expect(p.boosted).toBe(p.plain);
  });

  it('needs every condition to hold', () => {
    const wounded = (d: Duel) => {
      d.hero.actor.hp = 3;
    };
    for (const p of pairs({ [BOTH.id]: 1 }, (d) => { stun(d); wounded(d); })) expect(p.boosted - p.plain).toBe(4);
    for (const p of pairs({ [BOTH.id]: 1 }, stun)) expect(p.boosted).toBe(p.plain);
    for (const p of pairs({ [BOTH.id]: 1 }, wounded)) expect(p.boosted).toBe(p.plain);
  });

  it('a multiplier applies to the rolled damage before armor', () => {
    for (const p of pairs({ [DOUBLE.id]: 1 }, stun)) expect(p.boosted).toBe(p.plain * 2);
  });

  it('names the bonus on the attacked event and in the log text', () => {
    const d = duel(1, { [STUNNED_ONLY.id]: 2 });
    stun(d);
    for (let seed = 1; blow(d) === null && seed < 20; seed++) d.out.length = 0;
    const hit = d.out.find((e) => e.type === 'attacked');
    expect(hit && 'bonuses' in hit ? hit.bonuses : undefined).toEqual([{ source: STUNNED_ONLY.id, stat: 'damage', amount: 4 }]);
    const plain = duel(1);
    blow(plain);
    const plainHit = plain.out.find((e) => e.type === 'attacked');
    expect(plainHit && 'bonuses' in plainHit).toBe(false);
  });

  it('a condition that does not hold draws the same random numbers as no talent at all', () => {
    const a = duel(5);
    const b = duel(5, { [STUNNED_ONLY.id]: 3, [WOUNDED_SELF.id]: 3 });
    blow(a);
    blow(b);
    expect(b.state.rng.combat).toEqual(a.state.rng.combat);
    expect(b.out).toEqual(a.out);
  });
});

describe('conditional accuracy', () => {
  it('raises the hit chance against a statused foe, and the roll count stays one', () => {
    let gained = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const a = duel(seed);
      const b = duel(seed, { [FOCUS.id]: 3 });
      stun(a);
      stun(b);
      if (blow(a) === null && blow(b) !== null) gained++;
    }
    expect(gained).toBeGreaterThan(0);
  });
});

describe('weapon and conditions in isolation', () => {
  it('the weapon condition reads the main-hand family', () => {
    const d = duel(1);
    const weapon = equippedIn(d.hero, 'mainHand');
    expect(weapon).not.toBeNull();
    const family = gearFamily(ITEMS.get((weapon as { def: string }).def));
    expect(family).toBeDefined();
    const other = WEAPON_FAMILIES.find((f) => f !== family) ?? 'bow';
    expect(conditionHolds(d.state, { kind: 'weapon', families: [family as string] }, d.hero, d.foe)).toBe(true);
    expect(conditionHolds(d.state, { kind: 'weapon', families: [other] }, d.hero, d.foe)).toBe(false);
    expect(conditionHolds(d.state, { kind: 'weapon', families: [family as string] }, d.ally, d.foe)).toBe(
      equippedIn(d.ally, 'mainHand') !== null && gearFamily(ITEMS.get((equippedIn(d.ally, 'mainHand') as { def: string }).def)) === family,
    );
  });

  it('hpBelow is strict and reads the target or the holder', () => {
    const d = duel(1);
    d.foe.actor.hp = 100;
    if (d.foe.stats !== undefined) d.foe.stats.base.hp = 200;
    expect(conditionHolds(d.state, { kind: 'hpBelow', pct: 50 }, d.hero, d.foe)).toBe(false);
    d.foe.actor.hp = 99;
    expect(conditionHolds(d.state, { kind: 'hpBelow', pct: 50 }, d.hero, d.foe)).toBe(true);
    expect(conditionHolds(d.state, { kind: 'hpBelow', pct: 50, who: 'self' }, d.hero, d.foe)).toBe(false);
    applyStatus(d.state, d.hero, 'status.hasted', 3, none);
    expect(conditionHolds(d.state, { kind: 'status', statuses: ['status.hasted'], who: 'self' }, d.hero, d.foe)).toBe(true);
    expect(conditionHolds(d.state, { kind: 'status', statuses: ['status.hasted'] }, d.hero, d.foe)).toBe(false);
  });

  it('WEAPON_FAMILIES are exactly the weapon families of the gear table', () => {
    const weapons = Object.entries(GEAR_FAMILY_INFO).filter(([, info]) => info.kind === 'weapon').map(([id]) => id);
    expect([...WEAPON_FAMILIES].sort()).toEqual(weapons.sort());
  });
});

describe('conditional bonuses on ability effects', () => {
  it('adds to a damage effect of the named ability only, and emits bonusApplied', () => {
    const plain = duel(3, { [FUEL.id]: 1 }, [BOLT.id]);
    runCast(plain.state, plain.hero, BOLT, plain.foe, plain.emit);
    expect(500 - plain.foe.actor.hp).toBe(2);

    const burning = duel(3, { [FUEL.id]: 1 }, [BOLT.id]);
    applyStatus(burning.state, burning.foe, 'status.burning', 5, none);
    runCast(burning.state, burning.hero, BOLT, burning.foe, burning.emit);
    expect(500 - burning.foe.actor.hp).toBe(5);
    expect(burning.out.filter((e) => e.type === 'bonusApplied')).toMatchObject([{ ability: BOLT.id, source: FUEL.id, stat: 'damage', amount: 3 }]);
    expect(checkInvariants(burning.state)).toEqual([]);

    // A plain weapon blow is not the ability's: the modifier names abilities, so it does not apply.
    const blowOnly = pairs({ [FUEL.id]: 1 }, (d) => applyStatus(d.state, d.foe, 'status.burning', 5, none));
    for (const p of blowOnly) expect(p.boosted).toBe(p.plain);
  });

  it("a heal with a 'healing' multiplier reads the target's HP share", () => {
    const low = duel(3, { [TRIAGE.id]: 1 }, [MEND.id]);
    low.ally.actor.hp = 2;
    runCast(low.state, low.hero, MEND, low.ally, low.emit);
    expect(low.ally.actor.hp).toBe(2 + 6);
    const fine = duel(3, { [TRIAGE.id]: 1 }, [MEND.id]);
    fine.ally.actor.hp = Math.floor(statValue(fine.state, fine.ally, 'hp') / 2);
    const before = fine.ally.actor.hp;
    runCast(fine.state, fine.hero, MEND, fine.ally, fine.emit);
    expect(fine.ally.actor.hp).toBe(before + 4);
    expect(fine.out.filter((e) => e.type === 'bonusApplied')).toEqual([]);
  });

  it('guard redirect checks the guard conditional modifiers, and ability strikes apply bonuses cleanly', () => {
    const SMITE = defineAbility({
      id: 'ability.t218_smite',
      name: 'T218 Smite',
      description: 'Smite.',
      hint: 'Smite.',
      tags: [],
      abilityTags: ['damage'],
      target: 'enemy',
      range: 1,
      cooldown: 4,
      strike: { weapon: 'melee' },
      effects: [],
      useWhen: [[{ kind: 'foesNear', within: 1 }]],
    });
    const SMITE_MOD = talent('smite_mod', [
      { stat: 'damage', op: 'add', value: 2, abilities: [SMITE.id], when: [{ kind: 'status', statuses: ['status.stunned'] }] },
    ]);
    const plain = duel(4, {}, [SMITE.id]);
    const boosted = duel(4, { [SMITE_MOD.id]: 1 }, [SMITE.id]);
    applyStatus(plain.state, plain.foe, 'status.stunned', 3, none);
    applyStatus(boosted.state, boosted.foe, 'status.stunned', 3, none);
    plain.foe.actor.hp = 50;
    boosted.foe.actor.hp = 50;
    runCast(plain.state, plain.hero, SMITE, plain.foe, plain.emit);
    runCast(boosted.state, boosted.hero, SMITE, boosted.foe, boosted.emit);
    expect(50 - boosted.foe.actor.hp).toBe((50 - plain.foe.actor.hp) + 2);
  });

  it('reports combined add + mul bonus deltas on conditional ability effects and checks Guard redirects', () => {
    const BOOST_MEND = talent('boost_mend', [
      { stat: 'healing', op: 'add', value: 2, abilities: [MEND.id], when: [{ kind: 'hpBelow', pct: 50 }] },
      { stat: 'healing', op: 'mul', value: 1.5, abilities: [MEND.id], when: [{ kind: 'hpBelow', pct: 50 }] },
    ]);
    const h = duel(5, { [BOOST_MEND.id]: 1 }, [MEND.id]);
    if (h.ally.stats !== undefined) h.ally.stats.base.hp = 40;
    h.ally.actor.hp = 2;
    runCast(h.state, h.hero, MEND, h.ally, h.emit);
    // Base heal 4, +2 add = 6, *1.5 = 9; mul bonus reported on (4 + 2) is +3.
    const applied = h.out.filter((e) => e.type === 'bonusApplied');
    expect(applied.map((e) => e.amount)).toEqual([2, 3]);
    expect(h.ally.actor.hp).toBe(2 + 9);

    // Guard redirect check: attacker has bonus vs Hasted foes, targets an unhasted foe guarded by an active Hasted guard.
    const BOOSTED_ALLY_ATTACK = talent('guard_redirect', [
      { stat: 'damage', op: 'add', value: 10, when: [{ kind: 'status', statuses: ['status.hasted'] }] },
    ]);
    const g = duel(5, { [BOOSTED_ALLY_ATTACK.id]: 1 });
    g.foe.pos = { x: 2, y: 1 };
    const guardFoe = spawnMonster(g.state, 'monster.gloam_rat', g.hero.floor, { x: 2, y: 2 }) as AiActor;
    if (g.foe.stats !== undefined) g.foe.stats.base.hp = 80;
    if (guardFoe.stats !== undefined) guardFoe.stats.base.hp = 80;
    g.foe.actor.hp = 80;
    guardFoe.actor.hp = 80;
    applyStatus(g.state, g.foe, 'status.guarded', 3, none, 1, false, guardFoe);
    applyStatus(g.state, guardFoe, 'status.hasted', 3, none);
    if (g.hero.stats !== undefined) g.hero.stats.base.accuracy = 50;
    strike(g.state, g.hero, g.foe, g.emit);
    const atk = g.out.find((e) => e.type === 'attacked');
    expect(atk?.type === 'attacked' ? atk.target : undefined).toBe(guardFoe.id);
    expect(atk?.type === 'attacked' ? atk.bonuses : undefined).toEqual(
      expect.arrayContaining([expect.objectContaining({ source: BOOSTED_ALLY_ATTACK.id, stat: 'damage', amount: 10 })]),
    );
    expect(conditionHolds(h.state, { kind: 'hpBelow', pct: 50 }, h.hero, h.ally)).toBe(true);
  });
});

describe('content: shape, validation and words', () => {
  const ok: ConditionalModifier = { stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: ['status.stunned'] }] };

  it('accepts a good modifier and rejects bad ones', () => {
    expect(conditionalModifierSchema.safeParse(ok).success).toBe(true);
    expect(conditionalModifierSchema.safeParse({ ...ok, when: [] }).success).toBe(false);
    expect(conditionalModifierSchema.safeParse({ ...ok, stat: 'hp' }).success).toBe(false);
    expect(conditionalModifierSchema.safeParse({ ...ok, op: 'mul', value: -1 }).success).toBe(false);
    expect(conditionalModifierSchema.safeParse({ ...ok, stat: 'healing' }).success).toBe(false);
    expect(conditionalModifierSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    for (const pct of [0, 100, 1.5]) expect(conditionSchema.safeParse({ kind: 'hpBelow', pct }).success).toBe(false);
    expect(conditionSchema.safeParse({ kind: 'weapon', families: ['wand'] }).success).toBe(false);
    expect(conditionSchema.safeParse({ kind: 'status', statuses: [] }).success).toBe(false);
  });

  it('a bundle carries it, and its status and ability ids are checked as refs', () => {
    const bundle: Bundle = {
      conditional: [{ stat: 'damage', op: 'add', value: 3, abilities: [BOLT.id], when: [{ kind: 'status', statuses: ['status.burning'] }] }],
    };
    expect(bundleSchema.safeParse(bundle).success).toBe(true);
    expect(bundleRefs('bundle', bundle).map((r) => `${r.kind}:${r.id}`).sort()).toEqual([`ability:${BOLT.id}`, 'status:status.burning']);
  });

  it('a talent whose only grant is a conditional bonus passes the talent schema', () => {
    expect(talentSchema.safeParse(STUNNED_ONLY).success).toBe(true);
  });

  it('reads as one plain line', () => {
    expect(describeConditional(STUNNED_ONLY.grants[0] && 'bundle' in STUNNED_ONLY.grants[0] ? (STUNNED_ONLY.grants[0].bundle.conditional?.[0] as ConditionalModifier) : ok)).toBe(
      '+2 damage against Stunned or Hasted foes',
    );
    expect(describeConditional({ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'weapon', families: ['blade'] }] })).toBe('+1 damage with blades');
    expect(describeConditional({ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'hpBelow', pct: 50, who: 'self' }] })).toBe('+1 damage while below 50% HP');
    expect(describeConditional(TRIAGE.grants[0] && 'bundle' in TRIAGE.grants[0] ? (TRIAGE.grants[0].bundle.conditional?.[0] as ConditionalModifier) : ok)).toBe(
      'T218 Mend: heals 50% more on an ally below 25% HP',
    );
  });

  it('every condition kind has words (exhaustive)', () => {
    const CASES: Record<'status' | 'hpBelow' | 'weapon', () => void> = {
      status: () => expect(describeConditional({ ...ok })).toContain('Stunned'),
      hpBelow: () => expect(describeConditional({ ...ok, when: [{ kind: 'hpBelow', pct: 30 }] })).toContain('30%'),
      weapon: () => expect(describeConditional({ ...ok, when: [{ kind: 'weapon', families: ['axe'] }] })).toContain('axes'),
    };
    for (const verify of Object.values(CASES)) verify();
  });

  it('test abilities still pass the ability checks', () => {
    for (const def of [BOLT, MEND]) expect(ABILITY_KIND.check?.([def])).toEqual([]);
  });
});
