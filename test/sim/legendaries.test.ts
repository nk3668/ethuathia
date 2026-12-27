/**
 * Unique-effect legendaries (ETH-351): each effect inside and just outside its condition, Hushcord's save (once, on
 * the item, after a class's or an ally's own), secrecy while unidentified, the baseline's gear weighing, and the
 * `RunConfig.legendaries` switch. Hand-built maps, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/content';
import {
  applyStatus,
  bestUpgrade,
  checkInvariants,
  createRun,
  deserialize,
  discoveriesOf,
  evaluateUpgrade,
  fireTrigger,
  gearVerdict,
  getEntity,
  getMemory,
  getFloor,
  itemName,
  itemStateNote,
  killActor,
  makeArtifact,
  placeItem,
  runEffect,
  serialize,
  snapshot,
  spawnMonster,
  STATE_VERSION,
  statValue,
  step,
  tickStatuses,
  transferItem,
  weighGear,
} from '../../src/sim';
import type { ActorEntity, AiActor, ChronicleEntry, EntityId, ItemInstance, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { strike } from '../../src/sim/combat/strike';
import { gearCompareSummary } from '../../src/sim/items/gearCompare';
import { exclusivesOf, rollExclusive } from '../../src/sim/items/exclusive';
import { legendaryPoints } from '../../src/sim/items/legendary';
import { springTrapAt } from '../../src/sim/traps/spring';
import { buildRunConfig, defaultRunChoices, newProfile } from '../../src/meta';
import { describe as describeEvent, momentLine } from '../../src/ui/shell/text';
import artifactRenderer from '../../src/ui/codex/renderers/artifact';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { hide } from './trapsSetup';

withoutClassAbilities();

const ROWS = ['###########', '#@........#', '#.........#', '#.........#', '#.........#', '###########'];
const BIG_HP = 500;

interface Setup {
  state: RunState;
  bram: ActorEntity;
  mira: ActorEntity;
  events: SimEventBody[];
  emit: (e: SimEventBody) => void;
}

function setup(opts: { legendaries?: boolean; bram?: string[]; mira?: string[]; range?: string } = {}): Setup {
  const state = createRun(
    {
      party: [
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human', ...(opts.bram === undefined ? {} : { abilities: opts.bram }), ...(opts.range === undefined ? {} : { tactics: { range: opts.range } }) },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', ...(opts.mira === undefined ? {} : { abilities: opts.mira }) },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
      ...(opts.legendaries === false ? {} : { legendaries: true as const }),
    },
    4,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const [bram, mira] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity) as [ActorEntity, ActorEntity];
  bram.pos = { x: 3, y: 2 };
  mira.pos = { x: 2, y: 2 };
  for (const hero of [bram, mira]) {
    Reflect.deleteProperty(hero, 'inventory');
    hero.actor.hp = statValue(state, hero, 'hp');
  }
  const events: SimEventBody[] = [];
  return { state, bram, mira, events, emit: (e) => events.push(e) };
}

/** An identified copy of artifact `id`. */
function art(id: string): ItemInstance {
  const item = makeArtifact(ARTIFACTS.get(id));
  delete item.identified;
  return item;
}

function wear(entity: ActorEntity, slot: 'mainHand' | 'offHand' | 'body' | 'head' | 'ring1' | 'neck', item: ItemInstance): ItemInstance {
  const inventory = (entity.inventory ??= { items: [] });
  (inventory.equipped ??= {})[slot] = item;
  return item;
}

function rat(state: RunState, x: number, y: number, hp = 30): ActorEntity {
  const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', { x, y }) as ActorEntity;
  monster.actor.hp = hp;
  return monster;
}

const of = <T extends SimEventBody['type']>(events: SimEventBody[], type: T) => events.filter((e): e is Extract<SimEventBody, { type: T }> => e.type === type);
const statuses = (e: ActorEntity) => (e.stats?.statuses ?? []).map((s) => s.status);
const hurt = (s: Setup, victim: ActorEntity, amount = 9999) => runEffect({ state: s.state, emit: s.emit, self: victim.id, source: 'test', potency: 1 }, { kind: 'damage', amount });
const half = (s: Setup, e: ActorEntity) => Math.floor(statValue(s.state, e, 'hp') / 2);
const text = (s: Setup, e: SimEventBody) => describeEvent({ ...e, turn: 0 } as SimEvent, (id) => s.state.entities[id]?.adventurer?.name ?? 'someone').text;

describe('Clinkerplate', () => {
  it('wards its wearer when struck below 40% HP, and not at or above it', () => {
    for (const [share, warded] of [[0.39, true], [0.41, false]] as const) {
      const s = setup();
      wear(s.bram, 'body', art('artifact.clinkerplate'));
      s.bram.actor.hp = Math.floor(statValue(s.state, s.bram, 'hp') * share);
      fireTrigger(s.state, s.bram, 'trigger.struck', s.emit, rat(s.state, 4, 2).id);
      expect(statuses(s.bram).includes('status.warded'), String(share)).toBe(warded);
      expect(of(s.events, 'legendaryFired')).toHaveLength(warded ? 1 : 0);
      if (warded) expect(text(s, of(s.events, 'legendaryFired')[0] as SimEventBody)).toBe('Bram’s Clinkerplate rings, and the slag closes over the wound.');
    }
  });
});

describe('Cinderfork', () => {
  it('forks to one foe beside the target: the nearest, never the target, an ally or a foe further off', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.cinderfork'));
    // Mira stands beside the target too.
    s.mira.pos = { x: 4, y: 1 };
    const struck = rat(s.state, 4, 2);
    const diagonal = rat(s.state, 5, 3);
    const straight = rat(s.state, 5, 2);
    const far = rat(s.state, 6, 2);
    (straight.monster as { asleep?: boolean }).asleep = true;
    const before = [struck, diagonal, straight, far, s.mira].map((e) => e.actor.hp);
    fireTrigger(s.state, s.bram, 'trigger.hit', s.emit, struck.id);
    expect([struck, diagonal, straight, far, s.mira].map((e) => e.actor.hp)).toEqual([before[0], before[1], (before[2] as number) - 3, before[3], before[4]]);
    expect(of(s.events, 'damaged')).toMatchObject([{ actor: straight.id, amount: 3, source: 'artifact.cinderfork' }]);
    expect(straight.monster).not.toHaveProperty('asleep');
    expect(text(s, of(s.events, 'legendaryFired')[0] as SimEventBody)).toMatch(/^Bram’s Cinderfork forks across to the gloam rat\.$/);
  });

  it('gets the kill from a sleeper, and works on a killing blow without chaining', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.cinderfork'));
    const struck = rat(s.state, 4, 2, 0);
    const sleeper = rat(s.state, 5, 2, 2);
    const third = rat(s.state, 5, 3, 2);
    (sleeper.monster as { asleep?: boolean }).asleep = true;
    fireTrigger(s.state, s.bram, 'trigger.hit', s.emit, struck.id);
    expect(of(s.events, 'killed')).toMatchObject([{ killer: s.bram.id, victim: sleeper.id }]);
    // One arc a hit: the third rat, beside the one that died, is untouched.
    expect(third.actor.hp).toBe(2);
    expect(of(s.events, 'damaged')).toHaveLength(1);
  });

  it('follows a real blow', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.cinderfork'));
    const struck = rat(s.state, 4, 2, BIG_HP);
    const beside = rat(s.state, 5, 2, BIG_HP);
    for (let i = 0; i < 20 && of(s.events, 'attacked').length === 0; i++) strike(s.state, s.bram, struck, s.emit);
    expect(beside.actor.hp).toBe(BIG_HP - 3);
  });
});

describe('Muster-Board', () => {
  const kill = (s: Setup) => killActor(s.state, rat(s.state, 4, 2, 0), s.emit, { cause: s.bram.def, killer: s.bram });
  const wards = (s: Setup) => of(s.events, 'statusApplied').filter((e) => e.status === 'status.warded').map((e) => e.actor);

  it('wards a wearer who is alone, once a kill, with no zone', () => {
    const s = setup();
    wear(s.bram, 'offHand', art('artifact.muster_board'));
    s.mira.pos = { x: 8, y: 4 };
    kill(s);
    expect(wards(s)).toEqual([s.bram.id]);
    expect(of(s.events, 'legendaryFired').map((e) => text(s, e))).toEqual(['Bram raises the Muster-Board, and its Ward goes up.']);
    expect(s.events.filter((e) => e.type.startsWith('zone'))).toEqual([]);
    expect(checkInvariants(s.state)).toEqual([]);
    kill(s);
    expect(wards(s)).toEqual([s.bram.id, s.bram.id]);
  });

  it('wards the allies beside them, straight or diagonal, not one two tiles off or any foe', () => {
    for (const [at, warded] of [[{ x: 2, y: 2 }, true], [{ x: 2, y: 3 }, true], [{ x: 1, y: 2 }, false], [{ x: 3, y: 4 }, false]] as const) {
      const s = setup();
      wear(s.bram, 'offHand', art('artifact.muster_board'));
      s.mira.pos = at;
      const foe = rat(s.state, 3, 3);
      kill(s);
      expect(wards(s), `${at.x},${at.y}`).toEqual(warded ? [s.bram.id, s.mira.id] : [s.bram.id]);
      expect(statuses(foe)).not.toContain('status.warded');
      expect(s.events.filter((e) => e.type.startsWith('zone'))).toEqual([]);
    }
  });

  it('also fires on a kill the Cinderfork\u2019s fork makes', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.cinderfork'));
    wear(s.bram, 'offHand', art('artifact.muster_board'));
    const struck = rat(s.state, 4, 2);
    rat(s.state, 5, 2, 2);
    fireTrigger(s.state, s.bram, 'trigger.hit', s.emit, struck.id);
    expect(of(s.events, 'killed')).toHaveLength(1);
    expect(wards(s)).toEqual([s.bram.id, s.mira.id]);
  });

  it('does nothing when another adventurer makes the kill', () => {
    const s = setup();
    wear(s.bram, 'offHand', art('artifact.muster_board'));
    killActor(s.state, rat(s.state, 4, 2, 0), s.emit, { cause: s.mira.def, killer: s.mira });
    expect(statuses(s.bram)).not.toContain('status.warded');
  });
});

describe('Tidewright’s Crown', () => {
  it('cuts 2 turns off cooldowns and returns 3 MP on a kill', () => {
    const s = setup();
    wear(s.bram, 'head', art('artifact.tidewrights_crown'));
    s.bram.actor.cooldowns = { 'ability.vanguard_second_wind': 5 };
    s.bram.actor.mp = 0;
    killActor(s.state, rat(s.state, 4, 2, 0), s.emit, { cause: s.bram.def, killer: s.bram });
    expect(s.bram.actor.cooldowns['ability.vanguard_second_wind']).toBe(3);
    expect(s.bram.actor.mp).toBe(3);
    const lines = [...of(s.events, 'cooldownCut'), ...of(s.events, 'mpRestored')].map((e) => text(s, e));
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toContain('(Tidewright’s Crown)');
  });
});

describe('The Short Straw', () => {
  it('adds half again against a foe below 35% HP, on plain blows and ability blows', () => {
    const s = setup();
    wear(s.bram, 'ring1', art('artifact.short_straw'));
    const foe = rat(s.state, 4, 2);
    const max = statValue(s.state, foe, 'hp');
    for (const ability of [undefined, 'ability.vanguard_shield_bash']) {
      foe.actor.hp = Math.ceil(max * 0.35);
      expect(conditionalFor(s.state, s.bram, foe, 'damage', ability).mul).toBe(1);
      foe.actor.hp = Math.ceil(max * 0.35) - 1;
      expect(conditionalFor(s.state, s.bram, foe, 'damage', ability)).toMatchObject({ mul: 1.5, parts: [{ source: 'artifact.short_straw' }] });
    }
  });

  it('is named on the blow’s line', () => {
    const s = setup();
    wear(s.bram, 'ring1', art('artifact.short_straw'));
    const foe = rat(s.state, 4, 2, 1);
    for (let i = 0; i < 20 && of(s.events, 'attacked').length === 0; i++) strike(s.state, s.bram, foe, s.emit);
    expect(text(s, of(s.events, 'attacked')[0] as SimEventBody)).toMatch(/\(The Short Straw \+\d+ damage\)/);
  });
});

describe('Hushcord', () => {
  it('saves its wearer once from a lethal blow, at half HP, and says so', () => {
    const s = setup();
    const cord = wear(s.bram, 'neck', art('artifact.hushcord'));
    hurt(s, s.bram);
    expect(s.bram.actor.hp).toBe(half(s, s.bram));
    expect(cord.spent).toBe(true);
    const saved = of(s.events, 'fatalSaved')[0] as SimEventBody;
    expect(text(s, saved)).toBe(`Hushcord parts a knot: Bram stays standing on ${half(s, s.bram)} HP. Its save is used up.`);
    expect(of(s.events, 'damaged')[0]).not.toHaveProperty('lethal');
    hurt(s, s.bram);
    expect(s.bram.actor.hp).toBe(0);
    expect(of(s.events, 'fatalSaved')).toHaveLength(1);
  });

  it('raises a badly hurt wearer to half HP, with no damage taken', () => {
    const s = setup();
    wear(s.bram, 'neck', art('artifact.hushcord'));
    s.bram.actor.hp = 3;
    hurt(s, s.bram);
    expect(s.bram.actor.hp).toBe(half(s, s.bram));
    expect(of(s.events, 'fatalSaved')).toMatchObject([{ healed: half(s, s.bram) - 3, hp: half(s, s.bram) }]);
    expect(of(s.events, 'damaged')).toEqual([]);
  });

  it('saves from a weapon blow, a poison tick and a trap', () => {
    const blow = setup();
    wear(blow.bram, 'neck', art('artifact.hushcord'));
    blow.bram.actor.hp = 1;
    const foe = rat(blow.state, 4, 2);
    for (let i = 0; i < 40 && of(blow.events, 'attacked').length === 0; i++) strike(blow.state, foe, blow.bram, blow.emit);
    expect(blow.bram.actor.hp).toBe(half(blow, blow.bram));
    expect(of(blow.events, 'attacked')).toMatchObject([{ hp: half(blow, blow.bram), damage: 0 }]);

    const poison = setup();
    wear(poison.bram, 'neck', art('artifact.hushcord'));
    applyStatus(poison.state, poison.bram, 'status.poisoned', 10, poison.emit);
    poison.bram.actor.hp = 1;
    tickStatuses(poison.state, poison.bram, poison.emit);
    fireTrigger(poison.state, poison.bram, 'trigger.turn_start', poison.emit);
    expect(of(poison.events, 'fatalSaved')).toHaveLength(1);
    expect(poison.bram.actor.hp).toBeGreaterThan(1);

    const trap = setup();
    wear(trap.bram, 'neck', art('artifact.hushcord'));
    trap.bram.actor.hp = 1;
    hide(trap.state, trap.bram.pos.x, trap.bram.pos.y);
    springTrapAt(trap.state, 'd1', trap.bram.pos, trap.bram, trap.emit);
    expect(of(trap.events, 'fatalSaved')).toHaveLength(1);
    expect(trap.bram.actor.hp).toBe(half(trap, trap.bram));
  });

  it('does nothing from the pack, unworn, or with legendaries off', () => {
    const packed = setup();
    packed.bram.inventory = { items: [art('artifact.hushcord')] };
    hurt(packed, packed.bram);
    expect(packed.bram.actor.hp).toBe(0);

    const off = setup({ legendaries: false });
    const cord = wear(off.bram, 'neck', art('artifact.hushcord'));
    hurt(off, off.bram);
    expect(off.bram.actor.hp).toBe(0);
    expect(cord.spent).toBeUndefined();
  });

  it('waits behind the class’s own save and an ally’s', () => {
    const own = setup({ bram: ['ability.vanguard_unyielding'] });
    const cord = wear(own.bram, 'neck', art('artifact.hushcord'));
    hurt(own, own.bram);
    expect([own.bram.actor.hp, cord.spent]).toEqual([1, undefined]);

    const ally = setup({ mira: ['ability.vanguard_last_bastion'] });
    const other = wear(ally.bram, 'neck', art('artifact.hushcord'));
    hurt(ally, ally.bram);
    expect(other.spent).toBeUndefined();
    expect(ally.bram.actor.hp).toBeGreaterThan(0);
    expect(of(ally.events, 'abilityTriggered')).toHaveLength(1);
  });

  it('stays used through a save and load and a hand-over', () => {
    const s = setup();
    wear(s.bram, 'neck', art('artifact.hushcord'));
    hurt(s, s.bram);
    const loaded = deserialize(serialize(s.state));
    const bram = getEntity(loaded, s.bram.id) as ActorEntity;
    const mira = getEntity(loaded, s.mira.id) as ActorEntity;
    const cord = bram.inventory?.equipped?.neck as ItemInstance;
    expect(cord.spent).toBe(true);
    Reflect.deleteProperty(bram.inventory?.equipped as object, 'neck');
    bram.inventory?.items.push(cord);
    transferItem(loaded, bram, mira, 0, 1, () => undefined, { how: 'hand', by: 'order' });
    const given = mira.inventory?.items[0] as ItemInstance;
    expect(given.spent).toBe(true);
    wear(mira, 'neck', given);
    mira.inventory?.items.splice(0, 1);
    runEffect({ state: loaded, emit: () => undefined, self: mira.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 9999 });
    expect(mira.actor.hp).toBe(0);
    expect(itemStateNote(loaded, given, mira)).toContain('Its save is used up.');
  });

  it('makes a chronicle moment', () => {
    const s = setup();
    wear(s.bram, 'neck', art('artifact.hushcord'));
    s.bram.actor.hp = 1;
    applyStatus(s.state, s.bram, 'status.poisoned', 10, () => undefined);
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && !events.some((e) => e.type === 'fatalSaved'); i++) events.push(...step(s.state, []));
    expect(events.some((e) => e.type === 'fatalSaved')).toBe(true);
    const chronicle = s.state.domains.run.trackers['track.chronicle'] as { entries: { kind: string; ids: string[] }[] };
    const saves = chronicle.entries.filter((e) => e.kind === 'nearDeath');
    expect(saves).toMatchObject([{ ids: ['artifact.hushcord'], actors: [s.bram.id] }]);
    expect(momentLine(saves[0] as unknown as ChronicleEntry, 0, () => 'Bram').text).toBe('Hushcord saved Bram from death on floor 1.');
  });
});

const LEGENDARY = ['clinkerplate', 'cinderfork', 'muster_board', 'short_straw', 'tidewrights_crown', 'hushcord'].map((id) => `artifact.${id}`);

describe('unidentified, a legendary gives nothing away', () => {
  it.each(LEGENDARY)('%s: name, note, comparison, snapshot, weighing and Codex', (id) => {
    const s = setup();
    const def = ARTIFACTS.get(id);
    const hidden = makeArtifact(def);
    const plain: ItemInstance = { def: def.base, qty: 1, identified: false };
    s.bram.inventory = { items: [hidden] };
    expect(itemName(s.state, hidden, s.bram)).toBe(itemName(s.state, plain, s.bram));
    expect(itemStateNote(s.state, hidden, s.bram)).toBe(itemStateNote(s.state, plain, s.bram));
    expect(gearCompareSummary(s.state, s.bram, hidden)).toEqual(gearCompareSummary(s.state, s.bram, plain));
    expect(legendaryPoints(s.state, hidden)).toBe(0);
    expect(evaluateUpgrade(s.state, s.bram, hidden)).toEqual(evaluateUpgrade(s.state, s.bram, plain));
    const seen = JSON.stringify(snapshot(s.state));
    expect(seen).not.toContain(def.name);
    expect(seen).not.toContain(def.legendary?.text);
    expect(seen).not.toContain(def.id);
    // Nor do the lines and Codex finds of a hand-over, or the same item lying on the floor.
    const events: SimEvent[] = [];
    transferItem(s.state, s.bram, s.mira, 0, 1, (e) => events.push({ ...e, turn: 0 } as SimEvent), { how: 'hand', by: 'order' });
    placeItem(s.state, 'd1', { x: 4, y: 2 }, { ...hidden });
    for (const shown of [JSON.stringify(events), JSON.stringify(events.flatMap((e) => discoveriesOf(e))), JSON.stringify(snapshot(s.state))]) {
      expect(shown).not.toContain(def.name);
      expect(shown).not.toContain(def.id);
    }
  });

  it.each(LEGENDARY)('%s has its effect in its Codex entry', (id) => {
    const def = ARTIFACTS.get(id);
    const fields = artifactRenderer.fields?.(def) as readonly { label: string; value: string }[];
    expect(fields.find((f) => f.label === 'Unique effect')?.value).toBe(def.legendary?.text);
  });

  it('says what it does once identified, in the tooltip and the comparison', () => {
    const s = setup();
    const item = art('artifact.cinderfork');
    expect(itemStateNote(s.state, item, s.bram)).toContain('A hit also deals 3 damage to one other foe beside the target.');
    expect(gearCompareSummary(s.state, s.bram, item)?.note).toContain('This item’s effect: A hit also deals 3 damage');
  });
});

describe('the baseline weighs the effect', () => {
  it('puts a legendary on over slightly better plain gear, says so, and never swaps back', () => {
    const s = setup();
    wear(s.bram, 'mainHand', { def: 'item.heartwood_axe', qty: 1 });
    s.bram.inventory?.items.push(art('artifact.cinderfork'));
    const up = bestUpgrade(s.state, s.bram);
    expect(up).toMatchObject({ slot: 'mainHand', index: 0 });
    expect(up?.weighing).toContain('Cinderfork’s effect (+8)');
    const [fork, axe] = [art('artifact.cinderfork'), { def: 'item.heartwood_axe', qty: 1 }];
    expect(gearVerdict(s.state, s.bram, fork, axe).beats).toBe(true);
    expect(gearVerdict(s.state, s.bram, axe, fork).beats).toBe(false);
    wear(s.bram, 'mainHand', up?.item as ItemInstance);
    (s.bram.inventory as { items: ItemInstance[] }).items = [axe];
    expect(bestUpgrade(s.state, s.bram)).toBeNull();
  });

  it.each(LEGENDARY)('puts %s on in an empty slot, naming its effect', (id) => {
    const s = setup();
    const item = art(id);
    expect(gearVerdict(s.state, s.bram, item, null).beats).toBe(true);
    s.bram.inventory = { items: [item] };
    expect(evaluateUpgrade(s.state, s.bram, item).weighing).toContain(`${ARTIFACTS.get(id).name}’s effect (+`);
  });

  it('takes a plain piece that outweighs both stats and effect, naming what is given up', () => {
    const s = setup();
    const fork = art('artifact.cinderfork');
    const huge: ItemInstance = { def: 'item.heartwood_axe', qty: 1, enchant: 9 };
    expect(gearVerdict(s.state, s.bram, huge, fork).beats).toBe(true);
    expect(weighGear(s.state, s.bram, huge, fork)?.effects).toEqual([{ name: 'Cinderfork', value: -8 }]);
  });

  it('lets a used Hushcord go for what an unused one is kept over', () => {
    const s = setup();
    const unused = art('artifact.hushcord');
    const spent: ItemInstance = { ...art('artifact.hushcord'), spent: true };
    expect(legendaryPoints(s.state, unused)).toBe(12);
    expect(legendaryPoints(s.state, spent)).toBe(0);
    expect(gearVerdict(s.state, s.bram, unused, spent).beats).toBe(true);
    expect(gearVerdict(s.state, s.bram, spent, unused).beats).toBe(false);
  });

  it('replaces a used Hushcord with an amulet the unused one is kept over', () => {
    for (const [spent, swaps] of [[false, false], [true, true]] as const) {
      const s = setup();
      wear(s.bram, 'neck', { ...art('artifact.hushcord'), ...(spent ? { spent: true as const } : {}) });
      s.bram.inventory?.items.push({ def: 'item.knotwork_pendant', qty: 1, enchant: 18 });
      expect(bestUpgrade(s.state, s.bram) !== null, String(spent)).toBe(swaps);
    }
  });

  it('writes no second article before a name that has one', () => {
    const s = setup();
    s.bram.inventory = { items: [art('artifact.short_straw')] };
    step(s.state, []);
    const detail = (s.bram as AiActor).ai.memory.intent?.detail ?? '';
    expect(detail).toContain('equipping The Short Straw');
    expect(detail).not.toMatch(/the The/i);
  });

  it('doesn\u2019t explain a Range-pick swap by the effect given up', () => {
    const s = setup({ range: 'tactic.back_line' });
    wear(s.bram, 'mainHand', art('artifact.cinderfork'));
    const bow: ItemInstance = { def: 'item.shortbow', qty: 1 };
    s.bram.inventory?.items.push(bow);
    const verdict = evaluateUpgrade(s.state, s.bram, bow);
    expect(verdict).toMatchObject({ slot: 'mainHand', swap: expect.any(String) });
    expect(verdict.weighing).toBeUndefined();
  });

  it('has no cycle among legendary, plain, unidentified and used gear', () => {
    const s = setup();
    const plain = (def: string, enchant?: number): ItemInstance => ({ def, qty: 1, ...(enchant === undefined ? {} : { enchant }) });
    const slots: Record<string, (ItemInstance | null)[]> = {
      neck: [null, art('artifact.hushcord'), { ...art('artifact.hushcord'), spent: true }, makeArtifact(ARTIFACTS.get('artifact.hushcord')), ...[0, 6, 12, 18].map((n) => plain('item.knotwork_pendant', n))],
      mainHand: [null, art('artifact.cinderfork'), makeArtifact(ARTIFACTS.get('artifact.cinderfork')), art('artifact.emberbrand'), ...[0, 3, 6, 9].map((n) => plain('item.heartwood_axe', n)), plain('item.bearded_axe')],
    };
    for (const id of LEGENDARY) {
      const def = ARTIFACTS.get(id);
      slots[id] = [null, art(id), makeArtifact(def), ...[0, 2, 5, 9, 14].map((n) => plain(def.base, n))];
    }
    for (const [name, items] of Object.entries(slots)) {
      const beats = items.map((a) => items.map((b) => gearVerdict(s.state, s.bram, a, b, true).beats));
      const done = new Set<number>();
      const walk = (i: number, path: number[]): void => {
        expect(path, `${name} cycles through ${[...path, i].join(' > ')}`).not.toContain(i);
        if (done.has(i)) return;
        items.forEach((_, j) => {
          if (beats[i]?.[j] === true) walk(j, [...path, i]);
        });
        done.add(i);
      };
      items.forEach((_, i) => walk(i, []));
    }
  });

  it('counts no effect with legendaries off', () => {
    const s = setup({ legendaries: false });
    const fork = art('artifact.cinderfork');
    expect(legendaryPoints(s.state, fork)).toBe(0);
    expect(gearVerdict(s.state, s.bram, fork, { def: 'item.heartwood_axe', qty: 1 }).beats).toBe(false);
  });

  it('never holds both ways between any legendary and any gear of its slot', () => {
    const s = setup();
    for (const id of LEGENDARY) {
      const def = ARTIFACTS.get(id);
      for (const other of [null, { def: def.base, qty: 1 }, { def: def.base, qty: 1, enchant: 3 }, art(id)]) {
        const mine = art(id);
        expect(gearVerdict(s.state, s.bram, mine, other).beats && gearVerdict(s.state, s.bram, other, mine).beats, id).toBe(false);
      }
    }
  });
});

describe('a run saved before legendaries', () => {
  it('loads with the switch off and nothing used up', () => {
    const s = setup({ legendaries: false });
    const saved = JSON.parse(serialize(s.state)) as { version: number; config: object };
    saved.version = 73;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.config).not.toHaveProperty('legendaries');
  });
});

describe('the switch', () => {
  it('keeps the legendary-only three out of the pool and the effects off the other three', () => {
    const only = exclusivesOf('dungeon.underfold').filter((d) => d.legendary?.only === true);
    expect(only.map((d) => d.id)).toEqual(['artifact.cinderfork', 'artifact.muster_board', 'artifact.short_straw']);
    let on = 0;
    for (let seed = 1; seed <= 200; seed++) {
      for (const depth of [7, 9, 13, 15]) {
        const site = { seed, dungeon: 'dungeon.underfold', depth, bossFloors: [7, 14], claimed: [], key: 'k' };
        expect(rollExclusive(site, 3)?.legendary?.only).toBeUndefined();
        const with_ = rollExclusive({ ...site, legendaries: true }, 3);
        const without = rollExclusive(site, 3);
        if (with_?.legendary?.only === true) on++;
        // The nine roll as before: the new ones only fill rolls that would have been empty.
        if (without !== undefined) expect(with_?.id).toBe(without.id);
      }
    }
    expect(on).toBeGreaterThan(0);

    const s = setup({ legendaries: false });
    wear(s.bram, 'body', art('artifact.clinkerplate'));
    s.bram.actor.hp = 1;
    fireTrigger(s.state, s.bram, 'trigger.struck', s.emit, rat(s.state, 4, 2).id);
    expect(statuses(s.bram)).not.toContain('status.warded');
  });

  it('is on in every run Prepare starts', () => {
    expect(buildRunConfig(newProfile(), defaultRunChoices(), 1).legendaries).toBe(true);
  });
});
