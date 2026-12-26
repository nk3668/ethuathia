// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UPGRADES } from '../../src/content';
import { applyRunResult, masteryStepCost, masteryXpForLevel, newProfile } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { HorizontalChainGraph } from '../../src/ui/town/HorizontalChainGraph';
import { TownPanel } from '../../src/ui/town/TownPanel';

function setRenown(renown: number, owned: string[] = []) {
  const p = newProfile();
  useProfileStore.setState({ profile: { ...p, currencies: { ...p.currencies, renown }, upgrades: { owned, ranks: {} } } });
}

/** Like `setRenown`, with the Guild Hall's Tier II open (the Long Muster done), so its rows can be bought. */
function setHallTwo(renown: number, owned: string[] = []) {
  setRenown(renown, owned);
  useProfileStore.setState((s) => ({ profile: { ...s.profile, milestones: { unlocked: [{ id: 'building.guild_hall_t4', run: 1 }] } } }));
}

/** The node button for an upgrade, by its visible name. */
function nodeButton(name: string): HTMLElement {
  return within(screen.getByRole('list', { name: 'Upgrades' })).getByRole('button', { name: new RegExp(`^${name}\\b`) });
}

beforeEach(() => {
  resetProfileStore();
  useRunStore.getState().openPrepare(); // between runs; respec and reset are refused during one
});
afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('Guild Hall Class Mastery list (ETH-087)', () => {
  it('lists each class with its level, XP, progress as text and banked points', () => {
    const p = newProfile();
    const xp = masteryXpForLevel(3) + 10;
    useProfileStore.setState({ profile: { ...p, mastery: { classes: { 'class.vanguard': { xp, runs: 2 } } } } });
    render(<TownPanel />);
    const list = screen.getByRole('region', { name: 'Class Mastery' });
    const row = within(list).getByText('Vanguard').closest('li') as HTMLElement;
    expect(row.textContent).toContain('Level 3');
    expect(row.textContent).toContain('1.2k XP');
    expect(row.textContent).toContain(`10 / ${masteryStepCost(3)}`);
    expect(row.textContent).toContain('3 points');
    expect(within(row).getByRole('meter').getAttribute('aria-valuetext')).toBe(`10 of ${masteryStepCost(3)}`);
  });
});

describe('Guild Hall Tier III before the Underfold is open (ETH-379)', () => {
  const gateHeader = () => screen.getByText(/Tier III — locked:/);
  const tooltipText = async (el: HTMLElement) => {
    await act(async () => el.focus());
    const text = (await screen.findByRole('tooltip')).textContent ?? '';
    await act(async () => el.blur());
    return text;
  };

  it('names neither the quest nor the dungeon until the dungeon opens, then does without a remount', async () => {
    const user = userEvent.setup();
    setHallTwo(0);
    render(<TownPanel />);
    await user.click(screen.getByRole('button', { name: /Preview/ }));
    expect(gateHeader().textContent).toContain('Tier III — locked: its quest has not been found yet');
    const tip = await tooltipText(gateHeader());
    expect(tip).toContain('Tier III · Locked');
    expect(tip).not.toMatch(/Far Muster|Underfold|Quest:/);
    await user.click(nodeButton('Deep Seminars'));
    const detail = () => screen.getByRole('region', { name: 'Deep Seminars details' });
    expect(detail().textContent).toContain('This tier is locked: its quest has not been found yet.');
    expect(document.body.textContent).not.toMatch(/Far Muster|Underfold/);

    // The first victory opens the Underfold.
    await act(async () => useProfileStore.setState((s) => ({ profile: applyRunResult(s.profile, emptyRunResult('victory')) })));
    expect(gateHeader().textContent).toContain('The Far Muster');
    const open = await tooltipText(gateHeader());
    expect(open).toContain('Tier 7 and up open when you complete the contract The Far Muster');
    expect(open).toContain('Quest: The Far Muster.');
    expect(detail().textContent).toContain('The Far Muster');
  });

  it('keeps a new profile from seeing them on the Tier III nodes, and leaves Tier II as it was', async () => {
    const user = userEvent.setup();
    render(<TownPanel />);
    for (const btn of screen.getAllByRole('button', { name: /Preview/ })) await user.click(btn);
    expect(screen.getByText(/Tier II — locked:/).textContent).toContain('The Long Muster');
    expect(gateHeader().textContent).toContain('its quest has not been found yet');
    expect(await tooltipText(nodeButton('Deep Seminars'))).toContain('its quest has not been found yet');
    expect(await tooltipText(nodeButton("Medic's Satchel"))).toContain('The Long Muster');
    expect(document.body.textContent).not.toMatch(/Far Muster|Underfold/);
  });
});

describe('Town tab', () => {
  it('shows one tab per building and the Guild Hall tree grouped into Tier bands with every node', async () => {
    const user = userEvent.setup();
    render(<TownPanel />);
    expect(screen.getByRole('tab', { name: 'Guild Hall' })).toHaveProperty('ariaSelected', 'true');
    // Locked Tier II and Tier III start collapsed behind Preview buttons.
    const previews = screen.getAllByRole('button', { name: /Preview/ });
    expect(previews).toHaveLength(2);
    for (const btn of previews) await user.click(btn);
    const nodes = within(screen.getByRole('list', { name: 'Upgrades' }))
      .getAllByRole('button')
      .filter((b) => b.hasAttribute('data-status'));
    // The name, then the rank (read from its screen-reader words) from the line under it.
    const nameAndRank = (n: HTMLElement) => `${n.firstElementChild?.textContent}${n.textContent?.match(/\(rank (\d+) of (\d+)\)/)?.slice(1).join('/') ?? ''}`;
    expect(nodes.map(nameAndRank)).toEqual([
      // Tier I — direct upgrades, then 2 trees (Second Berth, Hardy Recruits), each column by column
      "Stalker's Ledger",
      'Dry Wells',
      'Contract Bounty0/3',
      "Scout's Charter",
      'Ravenous',
      'Second Berth',
      'Contract Board',
      'Marsh Envoy',
      'Hardy Recruits0/5',
      'Field Rations0/3',
      'Field Instructors0/3',
      'Training Grounds',
      'Extraction Drills0/3',
      // Tier II — direct upgrades, then the Library Ties and Medic's Satchel trees
      'Deep Surge',
      'Briar Pact',
      'Second Posting',
      'Library Ties',
      'Warding Charter',
      "Mistcaller's Charter",
      "Medic's Satchel",
      'Guild Chronicles0/3',
      'Waymark Lanterns',
      'Seasoned Constitution0/3',
      'Second Contract Board',
      'Habit Tutor',
      "Quartermaster's Mystery Crate",
      // Tier III — direct upgrade, then the Charter Premiums tree
      'Courier’s Tonics',
      'Charter Premiums0/3',
      'Company Standards0/3',
      'Deep Seminars0/3',
      'Third Contract Board',
      'Council of Habits',
    ]);
    // Status is in words, not color alone; one-time nodes carry a kind tag and 0/1 counter.
    expect(nodeButton('Second Berth').textContent).toContain('Too expensive');
    expect(nodeButton('Second Berth').textContent).toContain('Unlock');
    expect(nodeButton('Second Berth').textContent).toContain('0/1');
    expect(nodeButton('Second Berth').textContent).toContain('Party size +1');
    expect(nodeButton('Contract Board').textContent).toContain('Locked');
    // Tier II is locked behind The Long Muster.
    expect(nodeButton("Medic's Satchel").textContent).toContain('Locked');
    // Affordable badge on the building tab when Renown can buy nodes.
    cleanup();
    setRenown(2000);
    render(<TownPanel />);
    expect(screen.getByText(/affordable/)).toBeTruthy();
  });

  it('shows cost, effect and prerequisites in a node tooltip, and what a locked node needs', async () => {
    const user = userEvent.setup();
    setRenown(0);
    render(<TownPanel />);
    await user.tab(); // the building tab
    await act(async () => nodeButton('Contract Board').focus());
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Contract Board · Locked');
    expect(tip.textContent).toContain('Contract slots +1');
    expect(tip.textContent).toContain('750 Renown');
    expect(tip.textContent).toContain('Second Berth (not owned)');
    expect(tip.textContent).toContain('Needs Second Berth first.');
  });

  it('buys a node from its detail card and marks it owned', async () => {
    const user = userEvent.setup();
    setRenown(2000);
    render(<TownPanel />);
    await user.click(nodeButton('Second Berth'));
    const detail = screen.getByRole('region', { name: 'Second Berth details' });
    await user.click(within(detail).getByRole('button', { name: 'Buy for 1.2k Renown' }));
    expect(useProfileStore.getState().profile.upgrades.owned).toEqual(['upgrade.second_berth']);
    expect(useProfileStore.getState().profile.currencies.renown).toBe(800);
    expect(useProfileStore.getState().dirty).toBe(true);
    expect(nodeButton('Second Berth').textContent).toContain('Owned');
    expect(nodeButton('Contract Board').textContent).toContain('Available');
  });

  it('disables Buy and says why when the node is too expensive', async () => {
    const user = userEvent.setup();
    setRenown(1000);
    render(<TownPanel />);
    await user.click(nodeButton('Second Berth'));
    const detail = screen.getByRole('region', { name: 'Second Berth details' });
    const buy = within(detail).getByRole('button', { name: /Buy/ });
    expect(buy).toHaveProperty('disabled', true);
    expect(detail.textContent).toContain('Needs 200 Renown more.');
    await act(async () => (buy.parentElement as HTMLElement).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('Needs 200 Renown more.');
  });

  it('allows buying both Second Contract Board and Habit Tutor without exclusion', async () => {
    const user = userEvent.setup();
    setHallTwo(4000, ['upgrade.second_berth', 'upgrade.guild_chronicles', 'upgrade.rule_clerk']);
    render(<TownPanel />);
    expect(nodeButton('Second Contract Board').textContent).toContain('Available');
    await user.click(nodeButton('Second Contract Board'));
    const detail = screen.getByRole('region', { name: 'Second Contract Board details' });
    expect(detail.textContent).not.toContain('Instead of Habit Tutor');
    await user.click(within(detail).getByRole('button', { name: 'Buy for 3.6k Renown' }));
    const { profile } = useProfileStore.getState();
    expect(profile.upgrades.owned).toEqual([
      'upgrade.second_berth',
      'upgrade.guild_chronicles',
      'upgrade.rule_clerk',
      'upgrade.second_contract_board',
    ]);
    expect(profile.currencies.renown).toBe(400);
    expect(nodeButton('Second Contract Board').textContent).toContain('Owned');
  });

  it('shows the tree kind with a tooltip saying what it means', async () => {
    const user = userEvent.setup();
    render(<TownPanel />);
    const kind = screen.getByText(/Foundation tree/);
    await user.hover(kind);
    expect((await screen.findByRole('tooltip')).textContent).toContain('never during one');
  });

  it('resets the whole tree between runs and refunds it', async () => {
    const user = userEvent.setup();
    setRenown(100, ['upgrade.second_berth', 'upgrade.hardy_recruits']);
    render(<TownPanel />);
    await user.click(screen.getByRole('button', { name: 'Reset tree' }));
    const { profile } = useProfileStore.getState();
    expect(profile.upgrades.owned).toEqual([]);
    expect(profile.currencies.renown).toBe(1420);
    expect(screen.getByRole('button', { name: 'Reset tree' })).toHaveProperty('disabled', true);
  });

  it('disables reset during a run and says why', async () => {
    setHallTwo(100, ['upgrade.second_berth', 'upgrade.contract_board', 'upgrade.rule_clerk']);
    act(() => useRunStore.getState().runStarted());
    render(<TownPanel />);
    const reset = screen.getByRole('button', { name: /Reset tree/ });
    expect(reset).toHaveProperty('disabled', true);
    expect(reset.parentElement?.textContent).toContain('between runs, not during one');
    await act(async () => (reset.parentElement as HTMLElement).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('between runs, not during one');

    expect(useProfileStore.getState().resetTree('building.guild_hall', true)).toBe(false);
    expect(useProfileStore.getState().profile.upgrades.owned).toHaveLength(3);
  });

  it('shows the new run-scope reveal wording on sealed class nodes (ETH-184)', async () => {
    const user = userEvent.setup();
    setHallTwo(0);
    render(<TownPanel />);
    await user.click(nodeButton('Library Ties'));
    const detail = screen.getByRole('region', { name: 'Library Ties details' });
    expect(detail.textContent).toContain('Revealed when you achieve in one run: identified 5 items.');
  });

  it('sizes HorizontalChainGraph SVG from the rendered node bounds rather than scrollHeight/scrollWidth', () => {
    const first = UPGRADES.get('upgrade.second_berth');
    const second = UPGRADES.get('upgrade.contract_board');
    const profile = newProfile();
    const origRect = HTMLElement.prototype.getBoundingClientRect;
    const origScrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
    const origScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
    const rectOf = (left: number, top: number, right: number, bottom: number): DOMRect =>
      ({ left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) }) as DOMRect;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.dataset.nodeId === first.id) return rectOf(0, 4, 200, 96);
      if (this.dataset.nodeId === second.id) return rectOf(244, 4, 444, 96);
      if (this.querySelector('[data-node-id]') !== null) return rectOf(0, 0, 600, 100);
      return origRect.call(this);
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 150 });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 700 });
    try {
      const { container } = render(
        <HorizontalChainGraph
          chains={[
            { node: first, row: 1, column: 0, crossBandReqs: [] },
            { node: second, row: 1, column: 1, crossBandReqs: [] },
          ]}
          profile={profile}
          highlight={null}
          renderNode={(entry) => <span>{entry.node.name}</span>}
        />,
      );
      const svg = container.querySelector('svg');
      expect(svg?.getAttribute('width')).toBe('444');
      expect(svg?.getAttribute('height')).toBe('96');
    } finally {
      rectSpy.mockRestore();
      if (origScrollHeight !== undefined) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      if (origScrollWidth !== undefined) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', origScrollWidth);
    }
  });

  it('says a missing parent is not needed once the node is owned (ETH-384)', async () => {
    const user = userEvent.setup();
    const profile = newProfile();
    useProfileStore.setState({ profile: { ...profile, upgrades: { owned: ['upgrade.extraction_drills'], ranks: {} } } });
    render(<TownPanel />);
    await user.click(nodeButton('Extraction Drills'));
    const detail = screen.getByRole('region', { name: 'Extraction Drills details' });
    expect(detail.textContent).toContain('Field Rations (not owned, but not needed for further ranks)');
    await user.click(nodeButton('Field Rations'));
    expect(screen.getByRole('region', { name: 'Field Rations details' }).textContent).toContain('Hardy Recruits (not owned)');
  });
});
