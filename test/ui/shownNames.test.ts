/**
 * Monsters are named in full (ETH-369, ETH-288): a variant ("venomous"), a title ("Roused"), a proper
 * name and a unique read the same in blocked-move reasons, chronicle moments, the run history, AI traces
 * and the knock-back and redirected-throw lines.
 */
import { describe, expect, it } from 'vitest';
import { applyRunResult, decodeSave, encodeSave, newProfile } from '../../src/meta';
import {
  chronicleEntriesOf,
  chronicleProblems,
  createRun,
  emptyRunResult,
  getEntity,
  killActor,
  killerOf,
  namesOf,
  spawnMonster,
  step,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, ChronicleEntry, Command, MonsterOverlay, RunState, SimEvent } from '../../src/sim';
import { EFFECT_PUSH_BACK } from '../../src/sim/abilities/pushBack';
import { nameOf as traceName } from '../../src/sim/ai/navigate';
import { buildScaledLocalSurgeOverlay } from '../../src/sim/combat/encounterSurge';
import { describe as describeEvent, momentLine } from '../../src/ui/shell/text';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#@........#', '#.........#', '###########'];
const RAT = 'monster.gloam_rat';
const ELITE = ['template.venomous', 'template.frenzied'];
const VELL: MonsterOverlay = { name: 'Vell', title: 'the Unbowed' };
const roused = (base?: MonsterOverlay) => buildScaledLocalSurgeOverlay(2, 10, base) as MonsterOverlay;

function setup(def = RAT, overlay?: MonsterOverlay, x = 3): { state: RunState; hero: ActorEntity; foe: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  const foe = spawnMonster(state, def, 'd1', { x, y: 1 }, overlay) as ActorEntity;
  return { state, hero, foe };
}

function collector(): { events: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (e) => events.push({ ...e, turn: 0 } as SimEvent) };
}

const say = (entry: ChronicleEntry) => momentLine(entry, 0, () => 'Brannoc').text;
const moments = (events: readonly SimEvent[]) => events.flatMap(chronicleEntriesOf);
const momentOf = (events: readonly SimEvent[], kind: string) => moments(events).find((m) => m.kind === kind) as ChronicleEntry;

/** The sighting moment of `kind` from the run's first step. */
function sighted(kind: string, def: string, overlay?: MonsterOverlay, ood = false): ChronicleEntry {
  const { state, foe } = setup(def, overlay);
  if (ood && foe.monster !== undefined) foe.monster.ood = true;
  return momentOf(step(state, []), kind);
}

function slain(overlay: MonsterOverlay): ChronicleEntry {
  const { state, hero, foe } = setup(RAT, overlay);
  const { events, emit } = collector();
  foe.actor.hp = 0;
  killActor(state, foe, emit, { cause: hero.def, killer: hero });
  return momentOf(events, 'eliteSlain');
}

/** The hero falls to `def`, and the `fell` and `nearDeath` moments that makes. */
function struck(def: string, overlay?: MonsterOverlay): { fell: ChronicleEntry; near: ChronicleEntry } {
  const { state, hero, foe } = setup(def, overlay, 2);
  const blow = { type: 'attacked' as const, turn: 0, actor: foe.id, actorDef: foe.def, target: hero.id, targetDef: hero.def, damage: 9, hp: 2, maxHp: 30, floor: 'd1', pos: hero.pos, ...namesOf(foe) };
  const { events, emit } = collector();
  hero.actor.hp = 0;
  killActor(state, hero, emit, { cause: foe.def, killer: foe });
  const fell = { type: 'fell' as const, turn: 0, actor: hero.id, name: 'Brannoc', floor: 'd1', pos: hero.pos, depth: 1, killer: killerOf(state, hero, events, 0) };
  return { fell: momentOf([fell], 'adventurerFell'), near: momentOf([blow], 'nearDeath') };
}

describe('a blocked move or swap', () => {
  const reason = (def: string, overlay: MonsterOverlay | undefined, id: 'move' | 'swap') => {
    const { state, hero } = setup(def, overlay, 2);
    return validateAction(state, hero, { id, dir: { x: 1, y: 0 } });
  };

  it('uses the shown name', () => {
    expect(reason(RAT, undefined, 'move')).toBe('A gloam rat is in the way');
    expect(reason(RAT, roused(), 'move')).toBe('A roused gloam rat is in the way');
    expect(reason(RAT, { templates: ['template.venomous'] }, 'move')).toBe('A venomous gloam rat is in the way');
    expect(reason(RAT, VELL, 'move')).toBe('Vell the Unbowed is in the way');
    expect(reason('monster.ethan', undefined, 'move')).toBe('Ethan is in the way');
    expect(reason(RAT, VELL, 'swap')).toContain('Vell the Unbowed');
  });
});

describe('chronicle moments', () => {
  it('leave a plain monster without a shown key', () => {
    const plain = struck(RAT);
    expect(plain.fell).not.toHaveProperty('shown');
    expect(plain.near).not.toHaveProperty('shown');
    expect(say(plain.fell)).toBe('Brannoc fell on floor 1, slain by a gloam rat.');
    expect(sighted('oodSighted', RAT, undefined, true)).not.toHaveProperty('shown');
  });

  it('name elites, with their titles', () => {
    expect(say(sighted('eliteSighted', RAT, roused({ templates: ELITE })))).toMatch(/^Brannoc spotted the roused .*gloam rat, an elite on floor 1\.$/);
    expect(say(slain(roused({ templates: ELITE })))).toMatch(/^Brannoc felled the roused .*gloam rat, an elite on floor 1\.$/);
    expect(say(slain({ ...VELL, templates: ELITE }))).toBe('Brannoc felled Vell the Unbowed, an elite on floor 1.');
  });

  it('name an out-of-depth monster, a rare unique, a near-death blow and a fall', () => {
    expect(say(sighted('oodSighted', RAT, roused(), true))).toBe('Brannoc spotted the roused gloam rat far above its usual depth on floor 1.');
    expect(say(sighted('rareMet', 'monster.ethan'))).toBe('Brannoc met Ethan on floor 1.');

    const variant = struck(RAT, { templates: ['template.venomous'] });
    expect(say(variant.near)).toBe('Brannoc was left with 2 HP by the venomous gloam rat on floor 1.');
    expect(say(variant.fell)).toBe('Brannoc fell on floor 1, slain by a venomous gloam rat.');

    expect(say(struck(RAT, roused()).fell)).toBe('Brannoc fell on floor 1, slain by a roused gloam rat.');
    const named = struck(RAT, VELL);
    expect(say(named.near)).toBe('Brannoc was left with 2 HP by Vell the Unbowed on floor 1.');
    expect(say(named.fell)).toBe('Brannoc fell on floor 1, slain by Vell the Unbowed.');
  });

  it('saved without a shown name read as before, a unique with no article', () => {
    const old = (kind: string, ids: string[]): ChronicleEntry => ({ kind, turn: 1, floor: 'd1', pos: { x: 1, y: 1 }, depth: 1, actors: [0], ids });
    expect(say(old('eliteSighted', [RAT, 'template.venomous']))).toBe('Brannoc spotted the venomous gloam rat, an elite on floor 1.');
    expect(say(old('rareMet', ['monster.ethan']))).toBe('Brannoc met Ethan on floor 1.');
    expect(say(old('adventurerFell', ['monster.ethan']))).toBe('Brannoc fell on floor 1, slain by Ethan.');
    expect(say(old('oodSighted', [RAT]))).toBe('Brannoc spotted the gloam rat far above its usual depth on floor 1.');
  });

  it('report a malformed shown name', () => {
    const entry = struck(RAT, roused()).fell;
    expect(chronicleProblems({ entries: [entry] }, 0)).toEqual([]);
    for (const shown of [{ name: '' }, { name: 'x'.repeat(121) }, { name: 'Vell', proper: false }, 'Vell']) {
      expect(chronicleProblems({ entries: [{ ...entry, shown }] }, 0)).toEqual(['chronicle entry 0 has a malformed shown name']);
    }
  });

  it('keep the shown name through the run history and a save', () => {
    const entry = struck(RAT, VELL).fell;
    const profile = applyRunResult(newProfile(), { ...emptyRunResult('wipe'), extras: { 'track.chronicle': [entry, struck(RAT).near] } });
    const loaded = decodeSave(encodeSave(profile, 0));
    const kept = JSON.stringify(loaded);
    expect(kept).toContain('"shown":{"name":"Vell the Unbowed","proper":true}');
    expect(kept.match(/"shown"/g)).toHaveLength(1);
  });
});

describe('other lines', () => {
  it('use the shown name in an AI trace reason', () => {
    expect(traceName(setup('monster.ethan').foe)).toBe('Ethan');
    expect(traceName(setup(RAT, VELL).foe)).toBe('Vell the Unbowed');
  });

  it('use it when a monster is knocked back', () => {
    const line = (def: string, overlay?: MonsterOverlay) => {
      const { state, hero, foe } = setup(def, overlay, 2);
      const { events, emit } = collector();
      EFFECT_PUSH_BACK.run({ state, emit, pos: hero.pos, potency: 1, source: 'ability.retort' } as never, foe, { kind: 'pushBack', tiles: 1 });
      return describeEvent(events[0] as SimEvent, () => 'Brannoc').text;
    };
    expect(line(RAT)).toBe('The gloam rat is knocked back 1 tile.');
    expect(line(RAT, roused())).toBe('The roused gloam rat is knocked back 1 tile.');
    expect(line('monster.ethan')).toBe('Ethan is knocked back 1 tile.');
  });

  it('name a picked throw target that was already gone', () => {
    const redirected = (overlay: MonsterOverlay, forget = false) => {
      const { state, hero, foe } = setup(RAT, overlay, 4);
      spawnMonster(state, RAT, 'd1', { x: 5, y: 1 });
      hero.inventory = { items: [{ def: 'item.thunderpod', qty: 2 }] };
      step(state, [{ type: 'orderGear', actor: hero.id, order: 'throw', index: 0, target: foe.id } as unknown as Command], { decide: waitDecide });
      if (forget && hero.ai?.order?.kind === 'throw') delete hero.ai.order.targetShown;
      const { emit } = collector();
      foe.actor.hp = 0;
      killActor(state, foe, emit, { cause: hero.def, killer: hero });
      const event = step(state, []).find((e) => e.type === 'throwOrderRedirected') as SimEvent;
      return describeEvent(event, () => 'Brannoc').text;
    };
    expect(redirected({ templates: ['template.venomous'] })).toBe('Brannoc throws at the gloam rat instead: the venomous gloam rat is dead.');
    expect(redirected(VELL)).toBe('Brannoc throws at the gloam rat instead: Vell the Unbowed is dead.');
    // An order saved before ETH-288 has no `targetShown`.
    expect(redirected(VELL, true)).toBe('Brannoc throws at the gloam rat instead: the gloam rat is dead.');
  });
});
