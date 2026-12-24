/**
 * Dungeon encounters (ETH-116): choices, reach, uses, cost, party-wide effects, every outcome kind,
 * placement, the version 58 save and the guards of docs/ARCHITECTURE.md §11.6. The encounters here
 * exist only in this file; `encounters.test.ts` is the threat-budget room encounters (ETH-135), and
 * fountains have `fountains.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { defineEncounter, ENCOUNTER_KIND, ENCOUNTERS, FEATURE_FOUNTAIN, ITEMS } from '../../src/content';
import type { EncounterDef } from '../../src/content';
import {
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  discoveriesOf,
  ensureFloor,
  floorIdAt,
  getEntity,
  moveEntity,
  performAction,
  serialize,
  snapshot,
  statValue,
  step,
  validateAction,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, EncounterEntity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { noIdentify } from '../setup/noIdentify';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const BRAM = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const ADA = { name: 'Ada', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['##########', '#@.......#', '#........#', '##########'];

const base = {
  description: 'A test encounter that only these tests can find.',
  tags: [],
  feature: FEATURE_FOUNTAIN.id,
  verb: { base: 'pray at', present: 'prays at', gerund: 'praying at' },
} as const;

const SHRINE = defineEncounter({
  ...base,
  id: 'encounter.test_shrine',
  name: 'Shrine',
  reach: 'adjacent',
  uses: 2,
  choices: [
    { id: 'mend', label: 'Ask for mending', outcome: { kind: 'effects', target: 'user', effects: [{ kind: 'heal', amount: 3 }] } },
    { id: 'tithe', label: 'Pay the tithe', cost: { gold: 10 }, outcome: { kind: 'effects', target: 'party', effects: [{ kind: 'heal', amount: 5 }] } },
  ],
  ai: { defaultChoice: 'mend' },
});

/** A single-outcome encounter stood on, for the outcome kinds. */
function single(key: string, outcome: NonNullable<EncounterDef['outcome']>, uses: EncounterDef['uses'] = 'unlimited'): EncounterDef {
  const id = `encounter.test_${key}`;
  return ENCOUNTERS.has(id) ? ENCOUNTERS.get(id) : defineEncounter({ ...base, id, name: 'Chest', reach: 'on', uses, outcome, ai: { desire: 0 } });
}

const ALTAR = single('altar', { kind: 'effects', target: 'party', effects: [{ kind: 'heal', amount: 5 }] }, 2);

function setup(encounter: string, extra: Partial<RunConfig> = {}, at = { x: 4, y: 1 }): { state: RunState; hero: ActorEntity; thing: EncounterEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1, placedEncounters: [{ encounter, depth: 1, pos: at }], ...extra }, 7);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const thing = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as EncounterEntity;
  return { state, hero, thing };
}

function act(state: RunState, actor: ActorEntity, request: ActionRequest): SimEvent[] {
  const events: SimEvent[] = [];
  expect(validateAction(state, actor, request)).toBeNull();
  performAction(state, actor, request, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
  return events;
}

const used = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'encounterUsed' }> => e.type === 'encounterUsed');

describe('content', () => {
  const problems = (def: unknown) => ENCOUNTER_KIND.schema.safeParse(def).error?.issues.map((i) => i.message) ?? [];

  it('accepts the fountain and needs exactly one of outcome and choices', () => {
    expect(problems(ENCOUNTERS.get('encounter.fountain'))).toEqual([]);
    expect(problems(SHRINE)).toEqual([]);
    expect(problems({ ...SHRINE, outcome: { kind: 'gold', amount: 1 } })).toContain('give exactly one of "outcome" and "choices"');
    expect(problems({ ...SHRINE, choices: undefined })).toContain('give exactly one of "outcome" and "choices"');
  });

  it('allows a table rolled at placement only as the single outcome with limited uses', () => {
    const table = { kind: 'table', rollAt: 'placement', entries: 'draughts' };
    const bad = { ...ALTAR, outcome: { kind: 'all', outcomes: [table] } };
    expect(problems(bad)).toContain('a table rolled at placement must be the single outcome');
    expect(problems({ ...ALTAR, outcome: table, uses: 'unlimited' })).toContain('a table rolled at placement needs a limited number of uses');
  });

  it('checks every id an outcome names, however deep', () => {
    const def = {
      ...SHRINE,
      choices: [
        {
          id: 'a',
          label: 'A',
          requires: { cond: 'cond.nothing' },
          outcome: { kind: 'all' as const, outcomes: [{ kind: 'item' as const, item: 'item.nothing' }, { kind: 'spawn' as const, monster: 'monster.nothing' }] },
        },
      ],
    };
    expect(ENCOUNTER_KIND.refs?.(def).map((r) => r.id)).toEqual(['feature.fountain', 'item.nothing', 'monster.nothing', 'cond.nothing']);
  });
});

describe('choices', () => {
  it('has the AI follow the hint and a possessing player pick the other', () => {
    const { state, hero } = setup(SHRINE.id);
    state.domains.items.gold = 50;
    hero.actor.hp = 1;
    if (hero.ai === undefined) throw new Error('no ai');
    delete hero.ai.tactics;
    hero.ai.rules = [{ condition: { id: 'cond.encounter_known' }, action: { id: 'act.use_encounter', params: { kinds: [SHRINE.id] } }, enabled: true }];
    const events: SimEvent[] = [];
    for (let i = 0; i < 10 && used(events).length === 0; i++) events.push(...step(state, []));
    expect(used(events)[0]).toMatchObject({ choice: 'mend', left: 1 });
    expect(state.domains.items.gold).toBe(50);
    expect(events.find((e) => e.type === 'ruleFired')).toMatchObject({ detail: expect.stringMatching(/^Pray at a shrine: heading for a shrine/) });

    step(state, [{ type: 'possess', actor: hero.id }]);
    const offered = snapshot(state).domains.floors.interact?.[hero.id];
    expect(offered?.choices.map((c) => c.id)).toEqual(['mend', 'tithe']);
    const after = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'interact', choice: 'tithe' } }]);
    expect(used(after)[0]).toMatchObject({ choice: 'tithe', left: 0 });
    expect(state.domains.items.gold).toBe(40);
    expect(after.find((e) => e.type === 'ruleFired')).toMatchObject({ detail: 'Your command: pray at a shrine' });
    expect(snapshot(state).domains.floors.interact).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('refuses a choice that does not exist or cannot be paid for, and says which in the picker', () => {
    const { state, hero } = setup(SHRINE.id);
    moveEntity(state, hero.id, 'd1', { x: 3, y: 1 });
    expect(validateAction(state, hero, { id: 'interact', choice: 'dance' })).toBe('There is no such choice here');
    expect(validateAction(state, hero, { id: 'interact', choice: 'tithe' })).toBe('Needs 10 gold');
    step(state, [{ type: 'possess', actor: hero.id }]);
    expect(snapshot(state).domains.floors.interact?.[hero.id]?.choices[1]).toMatchObject({ gold: 10, blocker: 'Needs 10 gold' });
  });

  it('checks a choice’s requirement for the one using it', () => {
    const gated = defineEncounter({
      ...base,
      id: 'encounter.test_gated',
      name: 'Stone',
      reach: 'on',
      uses: 1,
      choices: [{ id: 'strike', label: 'Strike', requires: { cond: 'cond.hurt_no_healing', params: { below: 50 } }, outcome: { kind: 'gold', amount: 1 } }],
    });
    const { state, hero } = setup(gated.id, {}, { x: 1, y: 1 });
    expect(validateAction(state, hero, { id: 'interact' })).toBe('The requirement is not met');
    hero.actor.hp = 1;
    expect(validateAction(state, hero, { id: 'interact' })).toBeNull();
  });
});

describe('reach and uses', () => {
  it('needs the tile itself for reach "on"', () => {
    const { state, hero } = setup(ALTAR.id, {}, { x: 2, y: 1 });
    expect(validateAction(state, hero, { id: 'interact' })).toBe('There is nothing here to use');
    hero.pos = { x: 2, y: 1 };
    expect(validateAction(state, hero, { id: 'interact' })).toBeNull();
  });

  it('reaches every neighbouring tile for reach "adjacent", and no further', () => {
    const { state, hero } = setup(SHRINE.id);
    for (const pos of [{ x: 3, y: 1 }, { x: 3, y: 2 }, { x: 5, y: 2 }, { x: 4, y: 1 }]) {
      hero.pos = pos;
      expect(validateAction(state, hero, { id: 'interact' })).toBeNull();
    }
    hero.pos = { x: 2, y: 1 };
    expect(validateAction(state, hero, { id: 'interact' })).toBe('There is nothing here to use');
    hero.pos = { x: 3, y: 1 };
    expect(validateAction(state, hero, { id: 'interact', pos: { x: 7, y: 1 } })).toBe('There is nothing here to use');
  });

  it('runs out, says so once and then refuses', () => {
    const { state, hero } = setup(ALTAR.id, {}, { x: 1, y: 1 });
    expect(act(state, hero, { id: 'interact' }).map((e) => e.type)).toEqual(['encounterUsed']);
    expect(act(state, hero, { id: 'interact' }).map((e) => e.type)).toEqual(['encounterUsed', 'encounterSpent']);
    expect(validateAction(state, hero, { id: 'interact' })).toBe('The chest is used up');
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('outcomes', () => {
  const onHero = { x: 1, y: 1 };

  it('gives party-wide effects to the living members on the same floor only', () => {
    const { state, hero } = setup(ALTAR.id, { party: [HERO, BRAM, ADA, { ...HERO, name: 'Cole' }], depth: 2 }, onHero);
    const [, near, fallen, away] = state.party.map((id) => getEntity(state, id) as ActorEntity);
    if (near === undefined || fallen === undefined || away === undefined) throw new Error('missing members');
    ensureFloor(state, floorIdAt(2));
    moveEntity(state, away.id, 'd2', { x: 1, y: 1 });
    for (const m of [hero, near, away]) m.actor.hp = 1;
    fallen.actor.hp = 0;
    const events = act(state, hero, { id: 'interact' });
    expect(events.filter((e) => e.type === 'healed').map((e) => e.type === 'healed' && e.actor)).toEqual([hero.id, near.id]);
    expect([hero.actor.hp, near.actor.hp, fallen.actor.hp, away.actor.hp]).toEqual([6, 6, 0, 1]);
  });

  it('gives an item into the pack or onto the tile, and gold to the party', () => {
    const def = single('loot', {
      kind: 'all',
      outcomes: [
        { kind: 'item', item: 'item.mending_draught', qty: 2 },
        { kind: 'item', item: 'item.field_ration', to: 'floor' },
        { kind: 'gold', amount: 25 },
      ],
    });
    const { state, hero } = setup(def.id, {}, onHero);
    noIdentify(state, hero);
    const gold = state.domains.items.gold;
    const events = act(state, hero, { id: 'interact' });
    expect(events.map((e) => e.type)).toEqual(['encounterUsed', 'encounterGranted', 'encounterGranted', 'encounterGranted']);
    expect(hero.inventory?.items.find((i) => i.def === 'item.mending_draught')?.qty).toBe(2);
    expect(Object.values(state.entities).some((e) => e.item?.def === 'item.field_ration' && e.pos.x === 1 && e.pos.y === 1)).toBe(true);
    expect(state.domains.items.gold).toBe(gold + 25);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('hands over gear unidentified and names a potion of unknown type only by its look', () => {
    const potions = ITEMS.all().filter((d) => d.category === 'potion');
    const def = single('cache', {
      kind: 'all',
      outcomes: [{ kind: 'item', item: 'item.iron_hatchet' }, ...potions.map((d) => ({ kind: 'item' as const, item: d.id }))],
    });
    const { state, hero } = setup(def.id, {}, onHero);
    noIdentify(state, hero);
    const granted = act(state, hero, { id: 'interact' }).flatMap((e) => (e.type === 'encounterGranted' ? [e] : []));
    expect(hero.inventory?.items.find((i) => i.def === 'item.iron_hatchet')?.identified).toBe(false);
    const unknown = granted.filter((e) => e.identified === false);
    expect(unknown.length).toBeGreaterThan(0);
    for (const e of unknown) {
      expect(e.name).not.toBe(ITEMS.get(e.item as string).name);
      expect(discoveriesOf(e)).toEqual([]);
    }
  });

  it('spawns monsters on the free tiles nearest to it', () => {
    const def = single('ambush', { kind: 'spawn', monster: 'monster.gloam_rat', count: 2 });
    const { state, hero } = setup(def.id, {}, onHero);
    const events = act(state, hero, { id: 'interact' });
    // The event says only how many, never what (ETH-383).
    expect(events[1]).toEqual({ type: 'encounterSpawned', turn: state.turn, actor: hero.id, feature: expect.any(Number), encounter: def.id, count: 2, floor: 'd1', pos: onHero });
    const rats = Object.values(state.entities).filter((e) => e.def === 'monster.gloam_rat');
    expect(rats).toHaveLength(2);
    for (const rat of rats) expect(Math.max(Math.abs(rat.pos.x - 1), Math.abs(rat.pos.y - 1))).toBe(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('rolls a use-time table from the floor, tile and use count, without moving any other stream', () => {
    const def = single('dice', {
      kind: 'table',
      rollAt: 'use',
      entries: [
        { id: 'small', weight: 1, outcome: { kind: 'gold', amount: 1 } },
        { id: 'large', weight: 1, outcome: { kind: 'gold', amount: 100 } },
      ],
    });
    const run = (turn: number) => {
      const { state, hero } = setup(def.id, {}, onHero);
      state.turn = turn;
      const streams = structuredClone(state.rng);
      const ids = Array.from({ length: 12 }, () => used(act(state, hero, { id: 'interact' }))[0]?.outcomeId);
      expect(state.rng).toEqual(streams);
      return ids;
    };
    const first = run(0);
    expect(run(500)).toEqual(first);
    expect([...new Set(first)].sort()).toEqual(['large', 'small']);
  });
});

describe('placement', () => {
  it('places by content at its depths, the same whatever order floors are built in', () => {
    defineEncounter({
      ...base,
      id: 'encounter.test_strewn',
      name: 'Cairn',
      reach: 'on',
      uses: { min: 1, max: 3 },
      placement: { depth: { min: 2, max: 3 }, count: { min: 1, max: 2 } },
      outcome: { kind: 'gold', amount: 1 },
      ai: { desire: 0 },
    });
    const built = (order: number[]) => {
      const state = createRun({ party: [HERO], depth: 4 }, 11);
      for (const d of order) ensureFloor(state, floorIdAt(d));
      expect(checkInvariants(state)).toEqual([]);
      return [1, 2, 3, 4].map((d) =>
        Object.values(state.entities)
          .filter((e) => e.floor === floorIdAt(d) && e.feature?.kind === 'encounter' && e.feature.encounter === 'encounter.test_strewn')
          .map((e) => ({ pos: e.pos, feature: e.feature })),
      );
    };
    const down = built([2, 3, 4]);
    expect(built([4, 3, 2])).toEqual(down);
    expect(down.map((f) => f.length > 0)).toEqual([false, true, true, false]);
  });

  it('puts a configured encounter on a free tile of its own floor, with its data', () => {
    const config: Partial<RunConfig> = { depth: 2, placedEncounters: [{ encounter: ALTAR.id, depth: 2, data: { fallen: 'Cole' } }] };
    const state = createRun({ party: [HERO], ...config }, 3);
    ensureFloor(state, floorIdAt(2));
    const placed = Object.values(state.entities).filter((e) => e.feature?.kind === 'encounter' && e.feature.encounter === ALTAR.id);
    expect(placed).toHaveLength(1);
    expect(placed[0]).toMatchObject({ floor: 'd2', feature: { data: { fallen: 'Cole' }, usesLeft: 2 } });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('rejects an unknown encounter or a tile that is not free', () => {
    expect(() => setup('encounter.nothing')).toThrow(/unknown encounter/);
    expect(() => setup(ALTAR.id, {}, { x: 0, y: 0 })).toThrow(/not a free floor tile/);
  });
});

describe('a version 58 save', () => {
  interface OldFeature {
    kind: string;
    rolled?: string[];
    draughts?: string[];
  }

  /** `state` written as version 58 wrote it: fountain parts, and the old rule and action names. */
  function asVersion58(state: RunState): string {
    const data = JSON.parse(serialize(state)) as {
      version: number;
      entities: Record<string, { feature?: OldFeature }>;
      memory: Record<string, { features: Record<string, { feature: OldFeature }> }>;
    };
    data.version = 58;
    const old = (holder: { feature?: OldFeature }) => {
      if (holder.feature?.kind === 'encounter') holder.feature = { kind: 'fountain', draughts: holder.feature.rolled };
    };
    Object.values(data.entities).forEach(old);
    for (const floor of Object.values(data.memory)) Object.values(floor.features).forEach(old);
    return JSON.stringify(data).replaceAll('{"id":"act.use_encounter","params":{"kinds":["encounter.fountain"]}}', '{"id":"act.drink_fountain"}').replaceAll('"act.use_encounter"', '"act.drink_fountain"');
  }

  it('loads a part-used fountain, the party’s memory of it and saved rules, and plays on', () => {
    const state = createRun({ party: [HERO], floorText: ['#########', '#@.....{#', '#.......#', '#########'], depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    hero.actor.hp = 1;
    if (hero.ai === undefined) throw new Error('no ai');
    // Hand-written rules: without picks, nothing expects them to come from a tactic.
    delete hero.ai.tactics;
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.use_encounter', params: { kinds: ['encounter.fountain'] } }, enabled: true }];
    step(state, []);
    const fountain = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as EncounterEntity;
    fountain.feature.rolled.shift();
    fountain.feature.usesLeft = 2;
    hero.actor.queued = { id: 'wait' };

    const text = asVersion58(state);
    expect(text).toContain('act.drink_fountain');
    expect(text).not.toContain('encounter');
    const loaded = deserialize(text.replace('"queued":{"id":"wait"}', '"queued":{"id":"drink"}'));

    const again = getEntity(loaded, hero.id) as ActorEntity;
    expect(again.ai?.rules).toEqual(hero.ai.rules);
    expect(again.actor.queued).toEqual({ id: 'interact' });
    expect(again.ai?.memory.intent?.action).toBe('act.use_encounter');
    expect(getEntity(loaded, fountain.id).feature).toEqual(fountain.feature);
    expect(loaded.memory.d1?.features).toEqual(state.memory.d1?.features);
    expect(checkInvariants(loaded)).toEqual([]);

    delete again.actor.queued;
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && used(events).length === 0; i++) events.push(...step(loaded, []));
    expect(used(events)[0]).toMatchObject({ encounter: 'encounter.fountain', outcomeId: 'draught.mending', left: 1 });
    expect(checkInvariants(loaded)).toEqual([]);
  });
});

describe('secrecy (§11.6)', () => {
  const FOUNTAIN_ROOM = ['#########', '#@.....{#', '#.......#', '#########'];

  function hurt(draughts: string[], onIt: boolean) {
    const state = createRun({ party: [HERO], floorText: FOUNTAIN_ROOM, depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const fountain = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as EncounterEntity;
    fountain.feature.rolled = draughts;
    fountain.feature.usesLeft = draughts.length;
    hero.actor.hp = 1;
    if (onIt) hero.pos = { x: fountain.pos.x, y: fountain.pos.y };
    return { state, hero };
  }

  it('chooses the same way whatever an untouched fountain holds', () => {
    for (const onIt of [true, false]) {
      const [good, bad] = [['draught.mending', 'draught.mending'], ['draught.brackish', 'draught.still']].map((draughts) => {
        const { state, hero } = hurt(draughts, onIt);
        const choice = chooseRule({ state, actor: hero as ActorEntity & { ai: NonNullable<ActorEntity['ai']> } });
        return { action: choice?.action, request: choice?.request };
      });
      expect(good?.action).toBe('act.use_encounter');
      expect(bad).toEqual(good);
    }
  });

  it('keeps rolls and data out of the snapshot and of the sighting', () => {
    const { state } = hurt(['draught.brackish', 'draught.bright'], false);
    const fountain = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as EncounterEntity;
    fountain.feature.data = { secret: 'whisper' };
    const events = step(state, []);
    const sighted = events.filter((e) => e.type === 'encounterSighted');
    expect(sighted).toHaveLength(1);
    expect(JSON.stringify(sighted)).not.toContain('draught');
    const view = snapshot(state).floor.features.find((f) => f.feature.kind === 'encounter');
    expect(view?.feature).toEqual({ kind: 'encounter', encounter: 'encounter.fountain', usesLeft: 2, used: 0 });
    expect(JSON.stringify(snapshot(state))).not.toContain('whisper');
    // Seen once: walking on doesn't announce it again.
    expect(step(state, []).some((e) => e.type === 'encounterSighted')).toBe(false);
  });

  it('announces one that comes into view later', () => {
    const long = ['#'.repeat(30), `#@${'.'.repeat(26)}{#`, '#'.repeat(30)];
    const state = createRun({ party: [HERO], floorText: long, depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    expect(statValue(state, hero, 'sight')).toBeLessThan(26);
    const events: SimEvent[] = [];
    for (let i = 0; i < 40; i++) events.push(...step(state, []));
    expect(events.filter((e) => e.type === 'encounterSighted')).toHaveLength(1);
  });
});
