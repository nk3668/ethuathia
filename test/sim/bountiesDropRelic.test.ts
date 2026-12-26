/**
 * A bounty (ETH-029) beside a relic whose bearer falls (ETH-431), in one run: the contract is lost and complete again,
 * the bounty follows, and each pays once. Fixed seed, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { defineBounty, defineContract, ITEM_EMBER_RELIQUARY } from '../../src/content';
import {
  checkInvariants,
  createRun,
  floorItems,
  getEntity,
  getFloor,
  getMemory,
  inventoryOf,
  moveEntity,
  removeEntity,
  runResult,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { reapDead } from '../../src/sim/combat/death';

const RELIC = ITEM_EMBER_RELIQUARY.id;
const RAT = 'monster.gloam_rat';
const HALL = ['##################################', '#<@............................>.#', '#................................#', '##################################'];
const DEEP = ['##################################', '#<.............................>.#', '#................................#', '##################################'];

// Both pay in Chart Fragments, which nothing else on these floors earns, so the total shows each payment.
const CONTRACT = defineContract({
  id: 'contract.test_bounty_relic',
  name: 'Relic home',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'recover', item: RELIC, depth: 1 },
  reward: { fragments: 7 },
}).id;
const BOUNTY = defineBounty({
  id: 'bounty.test_relic_rat',
  name: 'A rat on the way out',
  description: 'A test bounty.',
  hint: 'Test.',
  tags: ['bounty'],
  dungeon: 'dungeon.old_delve',
  objective: { kind: 'count', event: 'killed', match: { victimDef: RAT, byParty: true }, count: 1 },
  reward: { fragments: 500 },
}).id;

const member = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });
const at = (state: RunState, i: number) => getEntity(state, state.party[i] as EntityId) as AiActor;
const carries = (a: AiActor) => inventoryOf(a).some((i) => i.def === RELIC);

function play(state: RunState): SimEvent[] {
  const events = step(state, []);
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

describe('a bounty and a fallen relic bearer', () => {
  it('words the loss, the recovery and the bounty in order, and pays each once', () => {
    const state = createRun(
      { party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: [CONTRACT], bounties: [BOUNTY] },
      1,
    );
    const bearer = at(state, 0);
    const survivor = at(state, 1);
    // The bearer holds the relic far down a hall the party remembers; the other stands near the stairs.
    const relic = floorItems(state, 'd1').find((e) => e.item.def === RELIC);
    if (relic === undefined) throw new Error('no relic placed');
    removeEntity(state, relic.id);
    bearer.inventory = { items: [{ def: RELIC, qty: 1 }] };
    Reflect.deleteProperty(state.domains.items.known, 'd1');
    getFloor(state, 'd1').terrain.cells.forEach((cell, i) => (getMemory(state, 'd1').terrain.cells[i] = cell + 1));
    moveEntity(state, bearer.id, 'd1', { x: 24, y: 1 });
    moveEntity(state, survivor.id, 'd1', { x: 4, y: 2 });
    // Apart, they lose what standing together adds to their HP.
    for (const a of [bearer, survivor]) a.actor.hp -= 4;

    const events = play(state);
    bearer.actor.hp = 0;
    reapDead(state, 'd1', (e) => void events.push({ ...e, turn: state.turn } as SimEvent));
    for (let i = 0; i < 100 && !carries(survivor); i++) events.push(...play(state));
    expect(carries(survivor)).toBe(true);

    // A dying rat between the survivor and the stairs up.
    (spawnMonster(state, RAT, 'd1', { x: survivor.pos.x - 1, y: survivor.pos.y }) as AiActor).actor.hp = 1;
    for (let i = 0; i < 300 && state.domains.run.end === null; i++) events.push(...play(state));

    const said = ['contractsTaken', 'bountiesTaken', 'contractCompleted', 'contractGoodsDropped', 'contractLost', 'bountyCompleted', 'runEnded'];
    expect(events.map((e) => e.type).filter((t) => said.includes(t))).toEqual([
      'contractsTaken',
      'bountiesTaken',
      'contractCompleted',
      'contractGoodsDropped',
      'contractLost',
      'contractCompleted',
      'bountyCompleted',
      'runEnded',
    ]);
    expect(state.domains.run.end?.outcome).toBe('victory');
    const result = runResult(state);
    expect(result.atRisk['fragments']).toBe(507);
    expect(result.extras['track.bounties']).toEqual([{ bounty: BOUNTY, reward: { fragments: 500 }, complete: true }]);
  });
});
