// @vitest-environment jsdom
/** ETH-342: the Town and Prepare say when a contract slot would stay empty. */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACT_FAR_MUSTER, CONTRACTS, isBuildingQuest, opensTarget, UPGRADES } from '../../src/content';
import { contractSlots, newProfile, questOffer } from '../../src/meta';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';

const questTargets = () => CONTRACTS.all().flatMap((d) => (isBuildingQuest(d) ? [opensTarget(d) as string] : []));

function setProfile(owned: string[], unlocked: string[] = []) {
  const p = newProfile();
  useProfileStore.setState({
    profile: {
      ...p,
      upgrades: { owned, ranks: Object.fromEntries(owned.map((id) => [id, UPGRADES.get(id).ranks?.max ?? 1])) },
      milestones: { unlocked: unlocked.map((id) => ({ id, run: 1 })) },
    },
  });
}

/** The "Right now" fact in a node's detail card, or `null` when it has none. */
async function rightNow(name: string): Promise<string | null> {
  const user = userEvent.setup();
  render(<TownPanel />);
  for (const btn of screen.queryAllByRole('button', { name: /Preview/ })) await user.click(btn);
  await user.click(within(screen.getByRole('list', { name: 'Upgrades' })).getByRole('button', { name: new RegExp(`^(✓|🔒)?${name}\\b`, 'u') }));
  const detail = screen.getByRole('region', { name: `${name} details` });
  const term = within(detail).queryByText('Right now');
  return term === null ? null : (term.nextElementSibling?.textContent ?? '');
}

const LIMIT = 'Each contract can be taken once, and only one building quest per run.';

beforeEach(() => {
  resetProfileStore();
  useRunStore.getState().openPrepare();
});
afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('a contract slot node in the Town (ETH-342)', () => {
  it('says the third board offer would be used with two slots and a building quest offered', async () => {
    setProfile(['upgrade.contract_board']);
    expect(await rightNow('Third Contract Board')).toBe(
      `A run could take 4 contracts at most right now, and you have 2 slots, so this one would be used at once. ${LIMIT}`,
    );
  });

  it('says so with no building quests left', async () => {
    setProfile(['upgrade.contract_board', 'upgrade.second_contract_board'], questTargets());
    expect(await rightNow('Third Contract Board')).toBe(
      `A run could take 3 contracts at most right now, and you have 3 slots, so this one would stay empty for now. ${LIMIT}`,
    );
  });

  it('says when only a quest not yet offered would fill it', async () => {
    setProfile(['upgrade.contract_board', 'upgrade.second_contract_board'], ['building.smithy']);
    expect(await rightNow('Third Contract Board')).toBe(
      `A run could take 3 contracts at most right now, and you have 3 slots. This one would stay empty until a building quest is offered. ${LIMIT}`,
    );
  });

  it('says when it would be used at once', async () => {
    setProfile([]);
    expect(await rightNow('Contract Board')).toBe(
      `A run could take 4 contracts at most right now, and you have 1 slot, so this one would be used at once. ${LIMIT}`,
    );
  });

  it('words an owned node for what is owned', async () => {
    setProfile(['upgrade.contract_board']);
    expect(await rightNow('Contract Board')).toBe(`A run could take 4 contracts at most right now, and you have 2 slots, so every slot can be used. ${LIMIT}`);
    cleanup();
    setProfile(['upgrade.contract_board', 'upgrade.second_contract_board', 'upgrade.third_contract_board'], ['building.smithy']);
    expect(await rightNow('Contract Board')).toBe(`A run could take 3 contracts at most right now, and you have 4 slots, so 1 stays empty until a building quest is offered. ${LIMIT}`);
  });

  it('names the only open dungeon that could use the slot at once', async () => {
    // Only The Far Muster is left (Underfold only), its 50% share met with no contract board bought.
    const groups = new Set<string>();
    const hall = UPGRADES.all()
      .filter((n) => n.building === 'building.guild_hall' && n.tier <= 6)
      .filter((n) => !n.grants.some((g) => g.kind === 'capacity' && g.key === 'contractSlots'))
      .filter((n) => {
        if (n.exclusiveGroup === undefined) return true;
        if (groups.has(n.exclusiveGroup)) return false;
        groups.add(n.exclusiveGroup);
        return true;
      })
      .map((n) => n.id);
    expect(hall.flatMap((id) => UPGRADES.get(id).requires).filter((id) => !hall.includes(id))).toEqual([]);
    const others = questTargets().filter((id) => id !== 'building.guild_hall_t7');
    setProfile(hall, [...others, 'dungeon.underfold']);
    const { profile } = useProfileStore.getState();
    expect(contractSlots(profile)).toBe(1);
    expect(questOffer(profile, CONTRACT_FAR_MUSTER)).toEqual({ state: 'offered' });
    expect(await rightNow('Third Contract Board')).toBe(
      `A run could take 4 contracts at most right now, and you have 1 slot, so this one would be used at once in The Underfold. ${LIMIT}`,
    );
  });

  it('adds no row to a node that grants no contract slot', async () => {
    setProfile([]);
    expect(await rightNow('Second Berth')).toBeNull();
  });
});

describe('the Prepare contracts note (ETH-342)', () => {
  const contracts = () => screen.getByTestId('prepare-contracts').textContent;

  it('quotes the extra payout only while a second contract is selected', async () => {
    const user = userEvent.setup();
    setProfile(['upgrade.contract_board']);
    render(<PrepareScreen />);
    const lamp = within(screen.getByTestId('prepare-contracts')).getByRole('checkbox', { name: /Lamp Count/ });
    expect(contracts()).not.toContain('Return with both');
    await user.click(lamp);
    expect(contracts()).toContain('Return with both contracts complete for an extra 27 Renown');
    await user.click(lamp);
    expect(contracts()).not.toContain('Return with both');
  });

  it('is shown only when slots outnumber what the dungeon can fill', () => {
    setProfile(['upgrade.contract_board', 'upgrade.second_contract_board', 'upgrade.third_contract_board'], ['building.smithy']);
    render(<PrepareScreen />);
    expect(contracts()).toContain('3 of your 4 slots can be filled in The Old Delve: each contract once, and only one building quest per run.');
    expect(contracts()).not.toContain('can fill');
    cleanup();
    setProfile(['upgrade.contract_board']);
    render(<PrepareScreen />);
    expect(contracts()).not.toContain('can be filled');
  });

  it('names an open dungeon that would fill more', () => {
    // Only The Far Muster is left, and it is taken in the Underfold alone.
    const hall = UPGRADES.all().filter((n) => n.building === 'building.guild_hall' && n.tier <= 6);
    const others = questTargets().filter((id) => id !== 'building.guild_hall_t7');
    // Every contract board, so there is a slot more than the Old Delve can fill.
    const boards = ['upgrade.contract_board', 'upgrade.second_contract_board', 'upgrade.third_contract_board'];
    setProfile([...new Set([...hall.map((n) => n.id), ...boards])], [...others, 'dungeon.underfold']);
    render(<PrepareScreen />);
    expect(contracts()).toMatch(/3 of your 4 slots can be filled in The Old Delve: .*per run\. The Underfold can fill 4\./);
  });
});
