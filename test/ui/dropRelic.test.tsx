// @vitest-environment jsdom
/**
 * The dropped relic (ETH-431) as the player reads it: the log, the status pill and the Codex.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ITEM_EMBER_RELIQUARY } from '../../src/content';
import { newProfile } from '../../src/meta';
import { createRun, snapshot, step } from '../../src/sim';
import { codexEntry } from '../../src/ui/codex/registry';
import { QUESTS_LOG_TEXT } from '../../src/ui/shell/logText/quests';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { useSimStore } from '../../src/ui/stores/simStore';

const RELIC = 'contract.recover_relic';

beforeEach(() => useSimStore.getState().reset());
afterEach(cleanup);

const text = (e: unknown, type: 'contractImpossible' | 'contractGoodsDropped') =>
  (QUESTS_LOG_TEXT[type].text as unknown as (e: never, n: () => string) => readonly unknown[])(e as never, () => 'Mira')
    .map((p) => (typeof p === 'string' ? p : `[${(p as { ref: string }).ref}]`))
    .join('');

describe('the dropped relic', () => {
  it('is named in the log, not counted like goods', () => {
    expect(text({ actor: 1, item: ITEM_EMBER_RELIQUARY.id, qty: 1 }, 'contractGoodsDropped')).toBe(`The [${ITEM_EMBER_RELIQUARY.id}] falls from Mira’s pack.`);
  });

  it('is said to be left behind, with no word of stairs or of where it lies', () => {
    expect(text({ contract: RELIC }, 'contractImpossible')).toBe(`[${RELIC}] can’t be completed this run: the [${ITEM_EMBER_RELIQUARY.id}] has been left behind.`);
  });

  it('says so on the status pill too', async () => {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], depth: 2, contracts: [RELIC] }, 1);
    step(state, []);
    const snap = snapshot(state);
    const contracts = snap.domains.quests.contracts.map((c) => ({ ...c, impossible: true as const }));
    useSimStore.setState({ snapshot: { ...snap, domains: { ...snap.domains, quests: { contracts } } } });
    render(<RunStatusPill />);
    const chip = [...document.querySelectorAll('span[tabindex]')].find((s) => s.textContent?.includes('Recover the relic')) as HTMLElement;
    act(() => chip.focus());
    const tooltip = (await screen.findByRole('tooltip')).textContent;
    expect(tooltip).toContain('the Ember Reliquary has been left behind, so leaving counts as a retreat');
    expect(tooltip).not.toContain('stairs to it');
  });

  it('is explained in the Codex', () => {
    const entry = codexEntry(RELIC);
    const fields = entry?.renderer.fields?.(entry.def as never, newProfile()) ?? [];
    const hint = fields.find((f) => f.label === 'Objective')?.hint;
    expect(hint).toContain('If its bearer falls, it drops there.');
    expect(hint).toContain('On any other retreat nobody makes a detour');
    expect(hint).toContain('can’t be completed');
  });
});
