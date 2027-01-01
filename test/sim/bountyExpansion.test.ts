/** ETH-462: new bounty progress uses party kills and distinct gold floors. */
import { describe, expect, it } from 'vitest';
import { MONSTERS, MONSTER_TEMPLATES, STRATA } from '../../src/content';
import { createRun, deserialize, getEntity, performAction, placeItem, runResult, serialize, spawnMonster, step, waitDecide, wipeLoss } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { killActor } from '../../src/sim/combat/death';
import { bountyKillFields } from '../../src/sim/quests/bountyKills';
import { takeFoundBounty } from '../../src/sim/quests/bounties';
import { reduceTrackers } from '../../src/sim/run/trackers';
import { bounties, LETTER, of, sync } from './bountyGiverSetup';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const FLOOR = ['##########', '#@.......#', '##########'];
const ELITE = 'bounty.delve_elite';
const WARDEN = 'bounty.delve_warden';
const GOLD = 'bounty.found_delve_gold';

function run(ids: string[]): RunState {
  return createRun({ party: [HERO], depth: 3, floorTexts: [FLOOR, FLOOR, FLOOR], monsters: false, bounties: ids }, 7);
}

function heroId(state: RunState): number {
  const id = state.party[0];
  if (id === undefined) throw new Error('Missing party member');
  return id;
}

function killed(state: RunState, victim: ActorEntity, byParty = true): SimEvent[] {
  const hero = getEntity(state, heroId(state)) as ActorEntity;
  const events: SimEvent[] = [];
  killActor(state, victim, (e) => void events.push({ ...e, turn: state.turn } as SimEvent), { cause: 'combat.melee', killer: byParty ? hero : victim });
  sync(state, events);
  return events;
}

describe('bounty combat classification', () => {
  it('credits only a party kill of a non-boss elite, and emits the classification only when asked', () => {
    const state = run([ELITE]);
    const makeRat = (templates: string[] = []) => spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }, { templates }) as ActorEntity;
    expect(of(killed(state, makeRat()), 'bountyCompleted')).toHaveLength(0);
    const omen = MONSTER_TEMPLATES.all().find((t) => t.tags.includes('omen'));
    if (!omen) throw new Error('Missing Omen template');
    expect(of(killed(state, makeRat([omen.id])), 'bountyCompleted')).toHaveLength(0);
    expect(of(killed(state, makeRat(['template.frenzied']), false), 'bountyCompleted')).toHaveLength(0);
    const events = killed(state, makeRat(['template.frenzied']));
    expect(of(events, 'killed')).toMatchObject([{ byParty: true, bountyElite: true }]);
    expect(of(events, 'bountyCompleted')).toMatchObject([{ bounty: ELITE, reward: { trophies: 15 } }]);
    expect(bounties(state)?.[0]).toMatchObject({ complete: true });
    const bare = run([]);
    const rat = spawnMonster(bare, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }, { templates: ['template.frenzied'] }) as ActorEntity;
    expect(bountyKillFields(bare, rat)).toEqual({});
  });

  it('distinguishes the floor’s stratum mini-boss from other bosses and elites', () => {
    const state = run([WARDEN, ELITE]);
    const first = state.dungeon.strata[0];
    if (!first) throw new Error('Missing first stratum');
    const stratum = STRATA.get(first.stratum);
    if (!stratum.miniBoss) throw new Error('Missing mini-boss');
    const boss = spawnMonster(state, stratum.miniBoss.monster, 'd1', { x: 4, y: 1 }) as ActorEntity;
    if (!boss.monster) throw new Error('Missing monster data');
    boss.monster.overlay = { ...boss.monster.overlay, templates: ['template.frenzied'] };
    expect(bountyKillFields(state, boss)).toEqual({ bountyMiniBoss: true });
    const otherBoss = MONSTERS.all().find((m) => m.boss === true && m.id !== boss.def);
    if (!otherBoss) throw new Error('Missing second boss');
    expect(bountyKillFields(state, { ...boss, def: otherBoss.id })).toEqual({});
    const events = killed(state, boss);
    expect(of(events, 'bountyCompleted')).toMatchObject([{ bounty: WARDEN }]);
    expect(bounties(state)?.find((b) => b.bounty === ELITE)?.complete).toBe(false);
  });

  it('pays the new hunt once through the multiplier and applies wipe loss', () => {
    const state = createRun({
      party: [HERO], depth: 3, floorTexts: [FLOOR, FLOOR, FLOOR], monsters: false, bounties: [ELITE],
      runModifiers: [{ key: 'test.reward', source: { id: 'bundle.test', label: 'Test' }, scope: 'party', rewardBonus: 1, contractBonus: 0.5 }],
    }, 7);
    step(state, [], { decide: waitDecide });
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }, { templates: ['template.frenzied'] }) as ActorEntity;
    const events = killed(state, rat);
    reduceTrackers(state, events);
    const record = state.domains.run.trackers['track.bounties'] as { bounties: { complete: boolean }[] };
    expect(record.bounties).toMatchObject([{ complete: true }]);
    const bountyReward = state.domains.run.rewards.atRisk.trophies;
    expect(bountyReward).toBeGreaterThanOrEqual(30);
    reduceTrackers(state, events.filter((e) => e.type === 'bountyCompleted'));
    expect(state.domains.run.rewards.atRisk.trophies).toBe(bountyReward);
    expect(state.domains.run.end).toBeNull();
    expect(state.domains.run.leaving).toBeNull();
    (getEntity(state, heroId(state)) as ActorEntity).actor.hp = 0;
    step(state, [], { decide: waitDecide });
    const result = runResult(state);
    expect(result.outcome).toBe('wipe');
    expect(result.lost).toEqual(wipeLoss(result.atRisk, 'wipe'));
    expect(result.lost.trophies).toBeGreaterThanOrEqual(7);
  });
});

describe('found gold', () => {
  it('marks gold pickups only for the party when the bounty is active', () => {
    const state = run(['bounty.delve_gold']);
    const hero = getEntity(state, heroId(state)) as ActorEntity;
    const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }) as ActorEntity;
    const collect = (actor: ActorEntity): SimEvent[] => {
      placeItem(state, 'd1', actor.pos, { def: 'item.gold', qty: 1 });
      const events: SimEvent[] = [];
      performAction(state, actor, { id: 'pickup' }, (e) => void events.push({ ...e, turn: state.turn } as SimEvent));
      sync(state, events);
      return events;
    };
    expect(of(collect(foe), 'goldPickedUp')[0]).not.toHaveProperty('bountyGold');
    expect(bounties(state)?.[0]).toMatchObject({ current: 0 });
    expect(of(collect(hero), 'goldPickedUp')).toMatchObject([{ bountyGold: true }]);
    expect(bounties(state)?.[0]).toMatchObject({ current: 1 });
  });

  it('counts distinct floors after acceptance, including the giver floor, across a save', () => {
    let state = run([]);
    const gold = (floor: string): SimEvent => ({ type: 'goldPickedUp', turn: state.turn, actor: heroId(state), item: 'item.gold', amount: 1, floor, pos: { x: 1, y: 1 }, bountyGold: true });
    const events: SimEvent[] = [gold('d1')];
    takeFoundBounty(state, GOLD, heroId(state), LETTER, (e) => void events.push({ ...e, turn: state.turn } as SimEvent));
    sync(state, events);
    expect(bounties(state)?.[0]).toMatchObject({ current: 0 });
    sync(state, [{ type: 'goldPickedUp', turn: state.turn, actor: 99, item: 'item.gold', amount: 1, floor: 'd2', pos: { x: 1, y: 1 } }]);
    expect(bounties(state)?.[0]).toMatchObject({ current: 0 });
    sync(state, [gold('d1'), gold('d1')]);
    expect(bounties(state)?.[0]).toMatchObject({ current: 1 });
    state = deserialize(serialize(state));
    const later = [gold('d1'), gold('d2')];
    sync(state, later);
    expect(of(later, 'bountyCompleted')).toMatchObject([{ bounty: GOLD, reward: { renown: 15 } }]);
    expect(bounties(state)?.[0]).toMatchObject({ current: 2, complete: true });
  });

  it('counts an elite only after the shrine has handed out the request', () => {
    const state = run([]);
    const id = 'bounty.found_delve_elite';
    const elite = { type: 'killed', turn: state.turn, killer: heroId(state), killerDef: 'class.vanguard', byParty: true, victim: 99, victimDef: 'monster.gloam_rat', threat: 1, floor: 'd1', pos: { x: 2, y: 1 }, bountyElite: true } as const;
    const events: SimEvent[] = [elite];
    takeFoundBounty(state, id, heroId(state), 'encounter.leaning_shrine', (e) => void events.push({ ...e, turn: state.turn } as SimEvent));
    sync(state, events);
    expect(bounties(state)?.[0]).toMatchObject({ current: 0 });
    const later: SimEvent[] = [elite];
    sync(state, later);
    expect(of(later, 'bountyCompleted')).toMatchObject([{ bounty: id, reward: { trophies: 10 } }]);
    const again: SimEvent[] = [elite];
    sync(state, again);
    expect(of(again, 'bountyCompleted')).toHaveLength(0);
  });
});
