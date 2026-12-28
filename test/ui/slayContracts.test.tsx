// @vitest-environment jsdom
/**
 * Slay contracts (ETH-026) outside the run: when they are offered, what Prepare and the Codex say, and that nothing
 * names a stratum or a foe the party hasn't seen. Then the run's status chip once one can't be completed.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACTS } from '../../src/content';
import { availableContracts, chosenContracts, newProfile, questOffer } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { snapshot, step } from '../../src/sim';
import type { Snapshot } from '../../src/sim';
import { PromptStrip } from '../../src/ui/shell/PromptStrip';
import { handBuilt, MIDDLE, start } from '../sim/forkSetup';
import { codexEntry } from '../../src/ui/codex/registry';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { fixtureDomains } from './fixtures';

const MORROWLESS = 'contract.slay_morrowless';
const TALLOWMERE = 'contract.slay_tallowmere';

beforeEach(() => {
  resetProfileStore();
  useSimStore.getState().reset();
});
afterEach(cleanup);

const seen = (profile: Profile, ...ids: string[]): Profile => ({
  ...profile,
  codex: { ...profile.codex, entries: { ...profile.codex.entries, ...Object.fromEntries(ids.map((id) => [id, ['seen']])) } },
});

function prepareText(): string {
  useRunStore.setState({ screen: 'prepare', startError: null });
  render(<PrepareScreen />);
  if (screen.queryByTestId('prepare-contracts') === null) act(() => screen.getByRole('tab', { name: /^Embark/ }).click());
  return screen.getByTestId('prepare-contracts').textContent ?? '';
}

describe('the offer', () => {
  it('waits for the Codex to have seen the stratum, and drops a saved pick until then', () => {
    const def = CONTRACTS.get(MORROWLESS);
    const fresh = newProfile();
    expect(questOffer(fresh, def)).toEqual({ state: 'hidden' });
    expect(availableContracts(fresh, 'dungeon.old_delve').map((c) => c.id)).not.toContain(MORROWLESS);
    expect(chosenContracts(fresh, { contractIds: [MORROWLESS] }, 'dungeon.old_delve').map((c) => c.id)).toEqual(['contract.recover_relic']);
    const known = seen(fresh, 'stratum.lower_workings');
    expect(questOffer(known, def)).toEqual({ state: 'offered' });
    expect(chosenContracts(known, { contractIds: [MORROWLESS] }, 'dungeon.old_delve').map((c) => c.id)).toEqual([MORROWLESS]);
    // One stratum opens its own contract only.
    expect(questOffer(known, CONTRACTS.get(TALLOWMERE))).toEqual({ state: 'hidden' });
  });

  it('names no unseen stratum or foe on Prepare, and both once seen', () => {
    const before = prepareText();
    for (const word of ['Morrowless', 'Buried Vigil', 'Tallowmere', 'Chandlery', 'Halite', 'Salt Catacombs']) expect(before).not.toContain(word);
    cleanup();
    useProfileStore.setState({ profile: seen(newProfile(), 'stratum.lower_workings') });
    const after = prepareText();
    expect(after).toContain('Slay Captain Morrowless');
    expect(after).toContain('In the Buried Vigil · Pays 200 Renown');
    expect(after).not.toContain('Tallowmere');
  });

  it('keeps the Codex entry back until then, and says where but not which floor', () => {
    const entry = codexEntry(MORROWLESS);
    const visible = (profile: Profile) => entry?.renderer.visible?.(entry.def as never, profile, profile.codex.entries);
    expect(visible(newProfile())).toBe(false);
    const known = seen(newProfile(), 'stratum.lower_workings');
    expect(visible(known)).toBe(true);
    const fields = entry?.renderer.fields?.(entry.def as never, known) ?? [];
    expect(fields.find((f) => f.label === 'Objective')?.value).toBe('Kill Captain Morrowless, somewhere in the Buried Vigil');
    expect(JSON.stringify(fields)).not.toMatch(/floor \d/i);
    expect(CONTRACTS.get(MORROWLESS).description).not.toMatch(/floor/i);
  });
});

describe('the route strip', () => {
  it('says on the button which staircase fails the contract', () => {
    const state = start(handBuilt({ forks: { [MIDDLE]: 'stratum.chandlery' }, contracts: [TALLOWMERE] }));
    step(state, []);
    useSimStore.setState({ snapshot: snapshot(state) });
    render(<PromptStrip />);
    const buttons = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(buttons.filter((t) => t.includes('fails your contract'))).toEqual([expect.stringContaining('The Lampless Galleries')]);
    expect(buttons.some((t) => t.includes('The Chandlery') && !t.includes('fails'))).toBe(true);
  });
});

describe('the run status', () => {
  it('shows a contract that can’t be completed, in words', () => {
    const contracts = [{ contract: TALLOWMERE, complete: false, current: 0, target: 1, reward: { renown: 150 }, impossible: true }];
    const domains = fixtureDomains();
    useSimStore.setState({ snapshot: { turn: 5, party: [], floor: { explored: { fraction: 0.4 } }, domains: { ...domains, quests: { ...domains.quests, contracts } } } as unknown as Snapshot });
    render(<RunStatusPill />);
    expect(document.body.textContent).toContain('Slay Nan Tallowmere');
    expect(document.body.textContent).toContain('Can’t be completed');
  });
});
