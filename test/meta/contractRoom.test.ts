/** ETH-342: how many contracts one run could hold, whatever the slots. */
import { describe, expect, it } from 'vitest';
import { CONTRACTS, defineContract, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, isBuildingQuest, opensTarget, UPGRADES } from '../../src/content';
import { contractRoom, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';

const own = (profile: Profile, ids: readonly string[]): Profile => ({
  ...profile,
  upgrades: { owned: ids, ranks: Object.fromEntries(ids.map((id) => [id, UPGRADES.get(id).ranks?.max ?? 1])) },
});
const met = (profile: Profile, ids: readonly string[]): Profile => ({
  ...profile,
  milestones: { unlocked: ids.map((id) => ({ id, run: 1 })) },
});
const questTargets = () => CONTRACTS.all().flatMap((d) => (isBuildingQuest(d) ? [opensTarget(d) as string] : []));
const BOARDS = ['upgrade.contract_board', 'upgrade.second_contract_board', 'upgrade.third_contract_board'];

describe('contractRoom', () => {
  it('counts the relic and one building quest for a fresh profile, over one slot', () => {
    expect(contractRoom(newProfile())).toEqual({ slots: 1, fillable: 2, usable: 1, laterQuest: false, dungeonIds: [DUNGEON_OLD_DELVE.id] });
  });

  it('fills two of the slots while a building quest is offered', () => {
    expect(contractRoom(own(newProfile(), BOARDS.slice(0, 1)))).toMatchObject({ slots: 2, fillable: 2, usable: 2 });
    expect(contractRoom(own(newProfile(), BOARDS))).toMatchObject({ slots: 4, fillable: 2, usable: 2 });
  });

  it('says when no building quest is left', () => {
    const p = met(own(newProfile(), BOARDS.slice(0, 1)), questTargets());
    expect(contractRoom(p)).toMatchObject({ slots: 2, fillable: 1, usable: 1, laterQuest: false });
  });

  it('says when a building quest not offered yet could fill a slot later', () => {
    const p = met(newProfile(), ['building.smithy']);
    expect(contractRoom(p)).toMatchObject({ fillable: 1, laterQuest: true });
  });

  it('counts a dungeon contract only into its own open dungeon', () => {
    // Every quest done but The Far Muster, with the Guild Hall's first two tiers bought.
    const hall = UPGRADES.all().filter((n) => n.building === 'building.guild_hall' && n.tier <= 6);
    const others = questTargets().filter((id) => id !== 'building.guild_hall_t7');
    const shut = met(own(newProfile(), hall.map((n) => n.id)), others);
    expect(contractRoom(shut)).toMatchObject({ fillable: 1, laterQuest: true, dungeonIds: [DUNGEON_OLD_DELVE.id] });

    const open = met(shut, [...others, DUNGEON_UNDERFOLD.id]);
    expect(contractRoom(open)).toMatchObject({ fillable: 2, laterQuest: false, dungeonIds: [DUNGEON_UNDERFOLD.id] });
    expect(contractRoom(open, DUNGEON_OLD_DELVE.id)).toMatchObject({ fillable: 1, laterQuest: false });
    expect(contractRoom(open, DUNGEON_UNDERFOLD.id)).toMatchObject({ fillable: 2 });
  });

  // Last: it adds to the registry for the rest of this file.
  it('grows with the contract pool', () => {
    defineContract({ id: 'contract.test_room', name: 'Room', description: 'A fixture contract.', tags: [], objective: { kind: 'reach', depth: 2 }, reward: { renown: 1 } });
    expect(contractRoom(own(newProfile(), BOARDS))).toMatchObject({ slots: 4, fillable: 3, usable: 3 });
  });
});
