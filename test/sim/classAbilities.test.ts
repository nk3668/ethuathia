/**
 * The four classes' starting abilities (ETH-205) on a hand-built hall with fixed seeds: each
 * ability's numbers at the real starting attributes, its use-when condition true and false, the
 * Blood Tithe trigger, the Codex wording, and one fight per class where the baseline AI uses its
 * ability with no tactic asking for it.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, CLASSES, abilityTagsText, usedWhenText } from '../../src/content';
import {
  checkGame,
  checkInvariants,
  chooseRule,
  createRun,
  equippedIn,
  getEntity,
  getFloor,
  getMemory,
  spawnMonster,
  step,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { rolledEffect } from '../../src/sim/abilities/numbers';
import { attributeValue } from '../../src/sim/stats/attributes';
import { levelOf } from '../../src/sim/stats/leveling';
import { statValue } from '../../src/sim/stats/getStat';
import abilityRenderer from '../../src/ui/codex/renderers/ability';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';

const member = (name: string, classId: string, tactics: AdventurerConfig['tactics'] = {}): AdventurerConfig => ({ name, classId, raceId: 'race.human', tactics });

function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.pos = { x: 1 + i, y: 1 };
    return h;
  });
  return { state, heroes };
}
const foe = (state: RunState, x: number, y = 1, def = RAT): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const maxHp = (state: RunState, e: ActorEntity) => statValue(state, e, 'hp');
const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.floor((maxHp(state, e) * percent) / 100);
};
const cast = (state: RunState, actor: AiActor) => {
  const c = chooseRule({ state, actor });
  return c?.request.id === 'cast' ? (c.request as { ability: string; target?: EntityId }) : null;
};
const amount = (state: RunState, caster: ActorEntity, id: string): number =>
  ((rolledEffect(state, caster, ABILITIES.get(id).effects[0] as never) as unknown) as { amount: number }).amount;

describe('the classes list their abilities', () => {
  it('passes the game checks and gives each class the design page set', () => {
    expect(checkGame()).toEqual([]);
    expect(CLASSES.get('class.vanguard').abilities).toEqual(['ability.second_wind', 'ability.shield_bash']);
    expect(CLASSES.get('class.outrider').abilities).toEqual(['ability.field_bandage', 'ability.aimed_shot']);
    expect(CLASSES.get('class.reaver').abilities).toEqual(['ability.blood_tithe']);
    expect(CLASSES.get('class.lorekeeper').abilities).toEqual(['ability.mend', 'ability.mending_circle']);
    expect(CLASSES.get('class.mistcaller').abilities).toEqual(['ability.spring_rain', 'ability.ember_bolt']);
    for (const c of CLASSES.all()) expect(c.abilities?.length).toBeGreaterThanOrEqual(1);
  });

  it('gives every class a heal and its adventurers the abilities on the first turn', () => {
    for (const c of CLASSES.all()) {
      const { heroes } = party(1, member('A', c.id));
      expect(heroes[0]?.adventurer?.abilities).toEqual(c.abilities);
      expect((c.abilities ?? []).some((id) => ABILITIES.get(id).abilityTags.includes('heal'))).toBe(true);
    }
  });
});

describe('numbers at the real starting attributes', () => {
  it('Mend 12, Mending Circle 7, Field Bandage 8, Second Wind about a fifth of max HP, Blood Tithe 3', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper'), member('Rid', 'class.outrider'), member('Van', 'class.vanguard'), member('Rea', 'class.reaver'));
    const [lore, rid, van, rea] = heroes as [AiActor, AiActor, AiActor, AiActor];
    expect(amount(state, lore, 'ability.mend')).toBe(6 + Math.floor((attributeValue(lore, 'wits')) / 2));
    expect(amount(state, lore, 'ability.mend')).toBe(12);
    expect(amount(state, lore, 'ability.mending_circle')).toBe(7);
    expect(amount(state, rid, 'ability.field_bandage')).toBe(5 + Math.floor((attributeValue(rid, 'finesse')) / 4));
    expect(amount(state, van, 'ability.second_wind')).toBe(1 + Math.floor(maxHp(state, van) * 0.2));
    expect(amount(state, rea, 'ability.blood_tithe')).toBe(3 + Math.floor(levelOf(rea) / 2));
  });
});

describe('Second Wind', () => {
  it('is used below 40% with a foe within 2, and below 25% at any time, not otherwise', () => {
    const { state, heroes } = party(1, member('Van', 'class.vanguard'));
    const [van] = heroes as [AiActor];
    hurt(state, van, 35);
    expect(cast(state, van)).toBeNull();
    const rat = foe(state, 3);
    expect(cast(state, van)?.ability).toBe('ability.second_wind');
    rat.pos = { x: 6, y: 1 };
    expect(cast(state, van)?.ability).not.toBe('ability.second_wind');
    hurt(state, van, 20);
    expect(cast(state, van)?.ability).toBe('ability.second_wind');
    hurt(state, van, 60);
    rat.pos = { x: 2, y: 1 };
    expect(cast(state, van)?.ability).not.toBe('ability.second_wind');
  });

  it('heals and goes on cooldown', () => {
    const { state, heroes } = party(1, member('Van', 'class.vanguard'));
    const [van] = heroes as [AiActor];
    hurt(state, van, 20);
    const before = van.actor.hp;
    step(state, [], { decide: ({ actor }) => (actor.id === van.id ? { id: 'cast', ability: 'ability.second_wind' } : { id: 'wait' }) });
    expect(van.actor.hp).toBe(before + 1 + Math.floor(maxHp(state, van) * 0.2));
    expect(van.actor.cooldowns?.['ability.second_wind']).toBeGreaterThan(0);
    expect(cast(state, van)).toBeNull();
  });
});

describe('Shield Bash', () => {
  it('is used on an adjacent foe that can be stunned, not on a distant, Stunned or Steadied one', () => {
    const { state, heroes } = party(1, member('Van', 'class.vanguard'));
    const [van] = heroes as [AiActor];
    const rat = foe(state, 5);
    expect(cast(state, van)).toBeNull();
    rat.pos = { x: 2, y: 1 };
    expect(cast(state, van)).toEqual({ id: 'cast', ability: 'ability.shield_bash', target: rat.id });
    for (const status of ['status.stunned', 'status.steadied']) {
      rat.stats?.statuses.push({ status, remaining: 3, potency: 1 } as never);
      expect(cast(state, van)?.ability).not.toBe('ability.shield_bash');
      rat.stats?.statuses.pop();
    }
  });

  it('stuns the foe it hits for a turn (over many bashes) and starts its cooldown', () => {
    let stunned = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { state, heroes } = party(seed, member('Van', 'class.vanguard'));
      const [van] = heroes as [AiActor];
      const rat = foe(state, 2);
      rat.actor.hp = 1000;
      const events = step(state, [], { decide: ({ actor }) => (actor.id === van.id ? { id: 'cast', ability: 'ability.shield_bash', target: rat.id } : { id: 'wait' }) });
      if (rat.stats?.statuses.some((s) => s.status === 'status.stunned')) stunned++;
      expect(events.some((e) => e.type === 'abilityUsed')).toBe(true);
      expect(van.actor.cooldowns?.['ability.shield_bash']).toBeGreaterThan(0);
    }
    expect(stunned).toBeGreaterThan(4);
  });

  it('goes for a caster before a nearer plain foe', () => {
    const { state, heroes } = party(1, member('Van', 'class.vanguard'));
    const [van] = heroes as [AiActor];
    van.pos = { x: 5, y: 2 };
    foe(state, 5, 1);
    const toad = foe(state, 6, 2, 'monster.mire_toad');
    // Both are adjacent and the plain foe has the lower id; only the toad is a caster, so the bash goes to it.
    expect(cast(state, van)).toEqual({ id: 'cast', ability: 'ability.shield_bash', target: toad.id });
  });
});

describe('Field Bandage', () => {
  it('heals an adjacent ally below 50% when no foe is next to the Outrider', () => {
    const { state, heroes } = party(1, member('Rid', 'class.outrider'), member('Van', 'class.vanguard'));
    const [rid, van] = heroes as [AiActor, AiActor];
    hurt(state, van, 60);
    expect(cast(state, rid)).toBeNull();
    hurt(state, van, 40);
    expect(cast(state, rid)).toEqual({ id: 'cast', ability: 'ability.field_bandage', target: van.id });
    van.pos = { x: 4, y: 1 };
    expect(cast(state, rid)?.ability).not.toBe('ability.field_bandage');
  });

  it('holds back with a foe adjacent, unless the Outrider itself is below 30%', () => {
    const { state, heroes } = party(1, member('Rid', 'class.outrider'), member('Van', 'class.vanguard'));
    const [rid, van] = heroes as [AiActor, AiActor];
    hurt(state, van, 40);
    foe(state, 1, 2);
    expect(cast(state, rid)?.ability).not.toBe('ability.field_bandage');
    hurt(state, rid, 25);
    expect(cast(state, rid)).toEqual({ id: 'cast', ability: 'ability.field_bandage', target: rid.id });
  });

  it('goes to the dying Outrider, not to an adjacent ally who is hurt worse', () => {
    const { state, heroes } = party(1, member('Rid', 'class.outrider'), member('Van', 'class.vanguard'));
    const [rid, van] = heroes as [AiActor, AiActor];
    foe(state, 1, 2);
    hurt(state, van, 15);
    hurt(state, rid, 25);
    expect(cast(state, rid)).toEqual({ id: 'cast', ability: 'ability.field_bandage', target: rid.id });
  });
});

describe('Aimed Shot', () => {
  const back = { range: 'tactic.back_line' };
  const hasBow = (e: ActorEntity) => equippedIn(e, 'mainHand')?.def === 'item.shortbow';

  it('is used on a foe in range with none adjacent, with the bow in hand', () => {
    const { state, heroes } = party(1, member('Rid', 'class.outrider', back));
    const [rid] = heroes as [AiActor];
    expect(hasBow(rid)).toBe(true);
    const rat = foe(state, 5);
    expect(cast(state, rid)).toEqual({ id: 'cast', ability: 'ability.aimed_shot', target: rat.id });
  });

  it('is not used with a foe adjacent, with no foe in sight or range, or with the knife in hand', () => {
    const { state, heroes } = party(1, member('Rid', 'class.outrider', back));
    const [rid] = heroes as [AiActor];
    expect(cast(state, rid)).toBeNull();
    foe(state, 1, 2);
    expect(cast(state, rid)?.ability).not.toBe('ability.aimed_shot');
    const far = party(1, member('Rid', 'class.outrider', back));
    foe(far.state, 20);
    expect(cast(far.state, far.heroes[0] as AiActor)).toBeNull();
    const knife = party(1, member('Rid', 'class.outrider', { range: 'tactic.front_line' }));
    expect(hasBow(knife.heroes[0] as AiActor)).toBe(false);
    foe(knife.state, 5);
    expect(cast(knife.state, knife.heroes[0] as AiActor)).toBeNull();
  });
});

describe('Blood Tithe', () => {
  it('heals the Reaver on a kill, once per cooldown, and is not a cast', () => {
    const { state, heroes } = party(1, member('Rea', 'class.reaver'));
    const [rea] = heroes as [AiActor];
    rea.actor.hp = 2;
    const rat = foe(state, 2);
    rat.actor.hp = 1;
    const kill = (): SimEvent[] => step(state, [], { decide: ({ actor }) => (actor.id === rea.id ? { id: 'attack', dir: { x: 1, y: 0 } } : { id: 'wait' }) });
    const events = kill();
    expect(events.some((e) => e.type === 'abilityTriggered' && e.ability === 'ability.blood_tithe')).toBe(true);
    expect(rea.actor.hp).toBe(2 + 3 + Math.floor(levelOf(rea) / 2));
    const second = foe(state, 2);
    second.actor.hp = 1;
    const again = kill();
    expect(again.some((e) => e.type === 'abilityTriggered')).toBe(false);
    expect(chooseRule({ state, actor: rea })?.request.id).not.toBe('cast');
  });
});

describe('Mend', () => {
  it('is used on an ally in sight below 50%, the most hurt first, and not at 50% or above', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper'), member('Van', 'class.vanguard'), member('Rea', 'class.reaver'));
    const [lore, van, rea] = heroes as [AiActor, AiActor, AiActor];
    hurt(state, van, 55);
    expect(cast(state, lore)).toBeNull();
    hurt(state, van, 100);
    hurt(state, rea, 20);
    expect(cast(state, lore)).toEqual({ id: 'cast', ability: 'ability.mend', target: rea.id });
    hurt(state, van, 10);
    // With two hurt allies the circle is worth more; with it recovering, Mend takes the most hurt.
    expect(cast(state, lore)?.ability).toBe('ability.mending_circle');
    lore.actor.cooldowns = { 'ability.mending_circle': 5 };
    expect(cast(state, lore)).toEqual({ id: 'cast', ability: 'ability.mend', target: van.id });
  });

  it('heals 12 and costs 3 MP', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper'), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    van.actor.hp = 5;
    const mp = lore.actor.mp;
    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: 'ability.mend', target: van.id } : { id: 'wait' }) });
    expect(van.actor.hp).toBe(17);
    expect(lore.actor.mp).toBeLessThanOrEqual(mp - 3 + 1);
    expect(cast(state, lore)).toBeNull();
  });

  it('is not used out of range or short of MP', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper'), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    hurt(state, van, 30);
    van.pos = { x: 9, y: 1 };
    expect(cast(state, lore)).toBeNull();
    van.pos = { x: 2, y: 1 };
    lore.actor.mp = 2;
    expect(cast(state, lore)).toBeNull();
  });
});

describe('Mending Circle', () => {
  it('is used when two allies in the circle are below 70%, not for one or for allies out of the circle', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper'), member('Van', 'class.vanguard'), member('Rea', 'class.reaver'));
    const [lore, van, rea] = heroes as [AiActor, AiActor, AiActor];
    lore.actor.mp = 10;
    hurt(state, van, 65);
    expect(cast(state, lore)).toBeNull();
    hurt(state, rea, 65);
    expect(cast(state, lore)).toEqual({ id: 'cast', ability: 'ability.mending_circle' });
    rea.pos = { x: 10, y: 1 };
    expect(cast(state, lore)).toBeNull();
  });
});

describe('a Healer hanging back behind the front (ETH-205 review)', () => {
  const healer = { role: 'tactic.healer' };

  it('shoots its sling at the foe instead of waiting while an ally holds the front', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', healer), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    expect(equippedIn(lore, 'mainHand')?.def).toBe('item.sling');
    lore.pos = { x: 7, y: 1 }; // the sling shoots 4 tiles
    van.pos = { x: 10, y: 1 };
    foe(state, 11, 1);
    const choice = chooseRule({ state, actor: lore });
    expect(choice?.action).toBe('act.shoot');
    expect(choice?.request.id).toBe('shoot');
  });

  it('still hangs back when it has nothing to shoot or cast', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', healer), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    lore.pos = { x: 3, y: 1 };
    van.pos = { x: 10, y: 1 };
    foe(state, 11, 1);
    expect(chooseRule({ state, actor: lore })?.action).toBe('act.hang_back');
  });

  it('casts Mending Circle for two allies at 65% while hanging back, not wait', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', healer), member('Van', 'class.vanguard'), member('Rea', 'class.reaver'));
    const [lore, van, rea] = heroes as [AiActor, AiActor, AiActor];
    lore.actor.mp = 10;
    lore.pos = { x: 2, y: 1 };
    van.pos = { x: 4, y: 1 };
    rea.pos = { x: 3, y: 2 };
    foe(state, 5, 1);
    hurt(state, van, 65);
    hurt(state, rea, 65);
    expect(cast(state, lore)).toEqual({ id: 'cast', ability: 'ability.mending_circle' });
  });
});

describe('Codex and trace text', () => {
  it('reads well for every starting ability', () => {
    const texts = new Map(
      ['second_wind', 'shield_bash', 'field_bandage', 'aimed_shot', 'blood_tithe', 'mend', 'mending_circle'].map((n) => {
        const d = ABILITIES.get(`ability.${n}`);
        expect(d.description.length).toBeGreaterThan(40);
        expect((d.hint ?? '').length).toBeGreaterThan(10);
        return [n, `${abilityTagsText(d.abilityTags)} | ${usedWhenText(d.useWhen)}`] as const;
      }),
    );
    expect(texts.get('second_wind')).toContain('own HP is below 40% and a foe is within 2 tiles, or own HP is below 25%');
    expect(texts.get('blood_tithe')).toContain('automatic');
    expect(texts.get('mending_circle')).toContain('2 or more targets are below 70% HP');
  });

  it('shows the strike bonuses in the Codex and leaves out an empty Effects row', () => {
    const fieldsOf = (id: string) => (abilityRenderer.fields?.(ABILITIES.get(id)) ?? []) as { label: string; value: unknown }[];
    const aimed = fieldsOf('ability.aimed_shot');
    expect(aimed.find((f) => f.label === 'Weapon blow')?.value).toBe('A ranged attack with your weapon, +2 accuracy, +2 damage');
    expect(aimed.some((f) => f.label === 'Effects')).toBe(false);
    const bash = fieldsOf('ability.shield_bash');
    expect(bash.find((f) => f.label === 'Weapon blow')?.value).toBe('A melee attack with your weapon, -1 damage');
    expect(bash.some((f) => f.label === 'Effects')).toBe(true);
    expect(usedWhenText(ABILITIES.get('ability.field_bandage').useWhen)).toContain('the target is the user and own HP is below 30%');
  });

  it('names the ability in the trace', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', { role: 'tactic.healer' }), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    hurt(state, van, 30);
    const c = chooseRule({ state, actor: lore });
    expect(c?.detail).toMatch(/Mend/);
  });
});

describe('the baseline AI uses the class ability in a plausible fight', () => {
  function fight(seed: number, ...members: AdventurerConfig[]): { used: Map<string, number>; state: RunState } {
    const { state, heroes } = party(seed, ...members);
    heroes.forEach((h, i) => (h.pos = { x: 10 + i, y: 1 }));
    // The party arrives wounded, as it would after an earlier fight: the healer has someone to mend.
    heroes.slice(1).forEach((h) => hurt(state, h, 30));
    for (let i = 0; i < 4; i++) foe(state, 16 + i, 1, i % 2 === 0 ? RAT : 'monster.pit_badger');
    const used = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const events = step(state, []);
      for (const e of events) if (e.type === 'abilityUsed' || e.type === 'abilityTriggered') used.set(e.ability, (used.get(e.ability) ?? 0) + 1);
      expect(checkInvariants(state)).toEqual([]);
      if (events.some((e) => e.type === 'runEnded')) break;
    }
    return { used, state };
  }

  it('a Vanguard bashes, a Reaver tithes', () => {
    const v = fight(3, member('Van', 'class.vanguard'));
    expect(v.used.get('ability.shield_bash')).toBeGreaterThan(0);
    const r = fight(3, member('Rea', 'class.reaver'));
    expect(r.used.get('ability.blood_tithe')).toBeGreaterThan(0);
  });

  it('a Lorekeeper mends its party; a Back-line Outrider shoots aimed shots', () => {
    const l = fight(5, member('Lore', 'class.lorekeeper'), member('Van', 'class.vanguard'), member('Rea', 'class.reaver'));
    expect((l.used.get('ability.mend') ?? 0) + (l.used.get('ability.mending_circle') ?? 0)).toBeGreaterThan(0);
    const o = fight(5, member('Rid', 'class.outrider', { range: 'tactic.back_line' }), member('Van', 'class.vanguard'));
    expect(o.used.get('ability.aimed_shot')).toBeGreaterThan(0);
  });
});
