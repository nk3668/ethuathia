import { describe, expect, it } from 'vitest';
import {
  createRun,
  describePlayerAction,
  getEntity,
  newItem,
  snapshot,
  spawnMonster,
} from '../../src/sim';
import { markFloorUse } from '../../src/sim/abilities/state';
import type { ActorEntity } from '../../src/sim';

const ROOM = [
  '############',
  '#@........>#',
  '#..........#',
  '############',
];

describe('possession describePlayerAction & snapshot views (ETH-206)', () => {
  it('names abilities, thrown flasks, ranged weapons, and targets in describePlayerAction', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Mira',
            classId: 'class.lorekeeper',
            raceId: 'race.human',
            abilities: ['ability.mend', 'ability.mending_circle', 'ability.vanguard_banner_of_the_guild'],
          },
          {
            name: 'Bram',
            classId: 'class.vanguard',
            raceId: 'race.human',
            abilities: ['ability.second_wind', 'ability.shield_bash'],
          },
        ],
        depth: 2,
        floorText: ROOM,
        monsters: false,
      },
      1,
    );
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    const bram = getEntity(state, state.party[1] as number) as ActorEntity;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 });
    // Give Mira a Thunderpod in pack and equip a Shortbow.
    mira.inventory = {
      items: [newItem('item.thunderpod', 1)],
      equipped: { mainHand: newItem('item.shortbow', 1) },
    };

    expect(describePlayerAction(state, mira, { id: 'cast', ability: 'ability.mend', target: bram.id })).toBe(
      'cast Mend on Bram',
    );
    expect(describePlayerAction(state, bram, { id: 'cast', ability: 'ability.second_wind' })).toBe('use Second Wind');
    expect(describePlayerAction(state, bram, { id: 'cast', ability: 'ability.shield_bash', target: rat.id })).toBe(
      'use Shield Bash on the gloam rat',
    );
    expect(
      describePlayerAction(state, mira, {
        id: 'cast',
        ability: 'ability.vanguard_banner_of_the_guild',
        pos: { x: 3, y: 2 },
      }),
    ).toBe('use Banner of the Guild at (3, 2)');
    expect(describePlayerAction(state, mira, { id: 'throw', index: 0, target: rat.id })).toBe(
      'throw Thunderpod at the gloam rat',
    );
    expect(describePlayerAction(state, mira, { id: 'shoot', target: rat.id })).toBe(
      'shoot the gloam rat with Shortbow',
    );
  });

  it('exposes resolved ability fields, usedThisFloor, and ItemView.throwable in snapshot', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Mira',
            classId: 'class.lorekeeper',
            raceId: 'race.human',
            abilities: ['ability.mend', 'ability.mending_circle', 'ability.vanguard_unyielding'],
            talents: {
              'talent.lorekeeper_hale': 1,
              'talent.lorekeeper_gentle_hands': 3,
              'talent.lorekeeper_wide_circle': 2,
              'talent.lorekeeper_swift_mending': 2,
            },
          },
        ],
        depth: 2,
        floorText: ROOM,
        monsters: false,
      },
      1,
    );
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    mira.inventory = {
      items: [newItem('item.thunderpod', 2), newItem('item.field_ration', 1)],
      equipped: {},
    };
    markFloorUse(mira, 'ability.vanguard_unyielding');

    const snap = snapshot(state);
    const view = snap.party[0];
    expect(view?.abilities).toEqual([
      { id: 'ability.mend', cooldown: 0, mp: 3, range: 5, radius: 0, maxCooldown: 3, triggered: false },
      { id: 'ability.mending_circle', cooldown: 0, mp: 6, range: 0, radius: 5, maxCooldown: 15, triggered: false },
      {
        id: 'ability.vanguard_unyielding',
        cooldown: 0,
        mp: 0,
        range: 0,
        radius: 0,
        maxCooldown: 1,
        triggered: true,
        usedThisFloor: true,
      },
    ]);
    const items = snap.domains.items.members[mira.id]?.items ?? [];
    expect(items[0]?.throwable).toBe(true);
    expect(items[0]?.usable).toBe(false);
    expect(items[1]?.throwable).toBeUndefined();
    expect(items[1]?.usable).toBe(true);
  });
});
