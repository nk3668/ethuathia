// @vitest-environment jsdom
/**
 * Dungeon floor layout preview in Prepare, its tooltips, and the Dungeon Codex (ETH-340):
 * reflects each dungeon's effective floor types (`stratum.floorType ?? dungeon.floorType`)
 * without leaking undiscovered strata names, order, lengths, floor type names, or rolled depth.
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  defineDungeon,
  defineStratum,
  defineUpgrade,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  FLOOR_TYPES,
  STRATA,
} from '../../src/content';
import type { DungeonDef } from '../../src/content';
import { dungeonDifficulty } from '../../src/meta';
import { CodexPanel } from '../../src/ui/codex/CodexPanel';
import dungeonRenderer from '../../src/ui/codex/renderers/dungeon';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';

defineStratum({
  id: 'stratum.test_layout_caves_a',
  name: 'Secret Hollow One',
  description: 'Test caves stratum.',
  hint: 'Test hint.',
  tags: ['stratum'],
  floorType: 'floor.caves',
});
defineStratum({
  id: 'stratum.test_layout_caves_b',
  name: 'Secret Hollow Two',
  description: 'Test caves alternate.',
  hint: 'Test hint.',
  tags: ['stratum'],
  floorType: 'floor.caves',
});
defineStratum({
  id: 'stratum.test_layout_fortress',
  name: 'Secret Keep',
  description: 'Test fortress stratum.',
  hint: 'Test hint.',
  tags: ['stratum'],
  floorType: 'floor.fortress',
});

// Single effective layout via stratum overrides, differing from the dungeon's fallback `floor.halls`.
const SINGLE_OVERRIDE = defineDungeon({
  id: 'dungeon.test_single_override',
  name: 'Echo Caverns',
  description: 'A cavern where every stratum overrides the fallback layout.',
  tags: ['dungeon'],
  depth: { min: 4, max: 6 },
  danger: { start: 2, perFloor: 1 },
  floorType: 'floor.halls',
  strata: [
    { stratum: 'stratum.test_layout_caves_a', length: { min: 2, max: 3 } },
    { stratum: 'stratum.test_layout_caves_b', length: { min: 2, max: 3 } },
  ],
});

// Mixed layout, gated by an unowned Town upgrade (shown disabled with a padlock).
const MIXED_UPGRADE_LOCKED = defineDungeon({
  id: 'dungeon.test_mixed_locked',
  name: 'Sealed Shift',
  description: 'A locked test descent with mixed layouts.',
  tags: ['dungeon'],
  depth: { min: 4, max: 5 },
  danger: { start: 3, perFloor: 1 },
  floorType: 'floor.halls',
  strata: [
    { stratum: 'stratum.test_layout_caves_a', length: { min: 2, max: 2 } },
    { stratum: 'stratum.test_layout_fortress', length: { min: 2, max: 3 } },
  ],
});

defineUpgrade({
  id: 'upgrade.test_layout_unlock',
  name: 'Test Layout Survey',
  description: 'Unlocks the test layout dungeons.',
  tags: [],
  building: 'building.guild_hall',
  tier: 9,
  column: 0,
  cost: { renown: 1 },
  requires: [],
  grants: [
    { kind: 'unlock', id: SINGLE_OVERRIDE.id },
    { kind: 'unlock', id: MIXED_UPGRADE_LOCKED.id },
  ],
});

const NO_STRATA_DUNGEON: DungeonDef = {
  id: 'dungeon.test_no_strata',
  name: 'Flat Vault',
  description: 'A dungeon with no strata.',
  tags: ['dungeon'],
  depth: { min: 5, max: 5 },
  danger: { start: 1, perFloor: 1 },
  floorType: 'floor.halls',
};

const UNDERFOLD_OPEN = { milestones: { unlocked: [{ id: DUNGEON_UNDERFOLD.id, run: 1 }] } };

const UNDERFOLD_STRATA = (DUNGEON_UNDERFOLD.strata ?? []).flatMap((r) => (r.alternate === undefined ? [r.stratum] : [r.stratum, r.alternate]));
const UNDERFOLD_FLOOR_TYPE_NAMES = [
  ...new Set(UNDERFOLD_STRATA.map((id) => STRATA.get(id).floorType).filter((id): id is string => id !== undefined)),
].map((id) => FLOOR_TYPES.get(id).name);

function expectNoUnderfoldLeaks(text: string) {
  expect(text).not.toContain('Hewn Halls');
  for (const id of UNDERFOLD_STRATA) {
    expect(text).not.toContain(STRATA.get(id).name);
  }
  for (const name of UNDERFOLD_FLOOR_TYPE_NAMES) {
    expect(text).not.toContain(name);
  }
  // Never reveal individual stratum length ranges, counts, or rolled depths.
  expect(text).not.toMatch(/\b7\b|seven|3–4|3-4|3 to 4/i);
}

function codexFloorsField(def: DungeonDef) {
  return dungeonRenderer.fields?.(def).find((f) => f.label === 'Floors');
}

function unlockUnderfold(discoverStrata = false) {
  const entries = discoverStrata ? Object.fromEntries(UNDERFOLD_STRATA.map((id) => [id, ['seen' as const]])) : {};
  useProfileStore.setState((s) => ({
    profile: {
      ...s.profile,
      ...UNDERFOLD_OPEN,
      codex: { ...s.profile.codex, entries },
    },
  }));
}

beforeEach(() => {
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', startError: null });
});
afterEach(cleanup);

describe('Dungeon layout preview (ETH-340)', () => {
  it('keeps Hewn Halls for the Old Delve and hides the Underfold on a locked profile', async () => {
    render(<PrepareScreen />);

    expect(screen.queryByRole('radio', { name: /The Underfold/ })).toBeNull();
    const delveRow = screen.getByRole('radio', { name: /The Old Delve/ }).closest('label') as HTMLElement;
    expect(delveRow.textContent).toContain('Hewn Halls');
    expect(delveRow.textContent).not.toContain('Varied floors');
    expect(within(delveRow).getByText('Hewn Halls').getAttribute('data-explain')).toBe('floor.halls');

    // Focus opens the Explain tooltip (clicking inside a label focuses the radio input instead).
    act(() => within(delveRow).getByText('The Old Delve').focus());
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Floors');
    expect(tip.textContent).toContain('Hewn Halls');
    expect(tip.textContent).not.toContain('Varied floors');

    expect(codexFloorsField(DUNGEON_OLD_DELVE)).toMatchObject({ value: 'Hewn Halls', key: true });
    expect(codexFloorsField(NO_STRATA_DUNGEON)).toMatchObject({ value: 'Hewn Halls', key: true });

    // Upgrade-locked mixed dungeon shows generic wording without leaking hidden strata or layouts.
    const mixedRow = screen.getByRole('radio', { name: /Sealed Shift/ }).closest('label') as HTMLElement;
    expect(mixedRow.textContent).toContain('Varied floors');
    expect(mixedRow.textContent).not.toContain('Hewn Halls');
    expect(mixedRow.textContent).not.toContain('Secret Hollow One');
    expect(mixedRow.textContent).not.toContain('Secret Keep');
    expect(mixedRow.textContent).not.toContain('Winding Hollows');
    expect(mixedRow.textContent).not.toContain('Cellblock Fortress');
    expect(within(mixedRow).getByText('Varied floors').getAttribute('data-explain')).toBeNull();

    // Upgrade-locked dungeon whose strata all override `floorType` shows the effective layout, not the fallback.
    const overrideRow = screen.getByRole('radio', { name: /Echo Caverns/ }).closest('label') as HTMLElement;
    expect(overrideRow.textContent).toContain('Winding Hollows');
    expect(overrideRow.textContent).not.toContain('Hewn Halls');
    expect(overrideRow.textContent).not.toContain('Secret Hollow One');
    expect(overrideRow.textContent).not.toContain('Secret Hollow Two');
    expect(within(overrideRow).getByText('Winding Hollows').getAttribute('data-explain')).toBe('floor.caves');
  });

  it('describes the Underfold as Varied floors in Prepare and its tooltips without leaking strata', async () => {
    unlockUnderfold(false);
    render(<PrepareScreen />);

    const foldRow = screen.getByRole('radio', { name: /The Underfold/ }).closest('label') as HTMLElement;
    expect(foldRow.textContent).toContain('Varied floors');
    expectNoUnderfoldLeaks(foldRow.textContent ?? '');

    // Layout tooltip on Prepare is keyboard-reachable, stays generic, and does not link to floor.halls.
    const layoutTrigger = within(foldRow).getByText('Varied floors');
    expect(layoutTrigger.getAttribute('data-explain')).toBeNull();
    expect(layoutTrigger.getAttribute('tabindex')).toBe('0');
    act(() => layoutTrigger.focus());
    const layoutTip = await screen.findByRole('tooltip');
    expect(layoutTip.textContent).toContain('different kinds of floor');
    expectNoUnderfoldLeaks(layoutTip.textContent ?? '');

    // Dungeon Explain tooltip on Prepare matches the Codex Floors field.
    act(() => within(foldRow).getByText('The Underfold').focus());
    const explainTip = await screen.findByRole('tooltip');
    expect(explainTip.textContent).toContain('Floors');
    expect(explainTip.textContent).toContain('Varied floors');
    expectNoUnderfoldLeaks(explainTip.textContent ?? '');

    // Single-layout dungeon still shows Hewn Halls alongside the Underfold.
    const delveRow = screen.getByRole('radio', { name: /The Old Delve/ }).closest('label') as HTMLElement;
    expect(delveRow.textContent).toContain('Hewn Halls');
  });

  it('uses Varied floors in the Dungeon Codex both before and after discovering strata', async () => {
    const user = userEvent.setup();
    unlockUnderfold(false);
    const view = render(<CodexPanel />);

    const dungeons = within(screen.getByRole('region', { name: /^Dungeons/ }));
    await user.click(dungeons.getByRole('button', { name: /The Underfold/ }));
    const detail = () => screen.getByRole('region', { name: 'Codex entry' });
    expect(detail().textContent).toContain('Varied floors');
    expectNoUnderfoldLeaks(detail().textContent ?? '');

    const field = codexFloorsField(DUNGEON_UNDERFOLD);
    expect(field).toMatchObject({ value: 'Varied floors', key: true });
    expectNoUnderfoldLeaks(field?.hint ?? '');

    // Remains consistent once strata have been discovered.
    act(() => unlockUnderfold(true));
    view.rerender(<CodexPanel />);
    expect(detail().textContent).toContain('Varied floors');
    expectNoUnderfoldLeaks(detail().textContent ?? '');

    // Single effective layout entries remain accurate in the Codex.
    await user.click(dungeons.getByRole('button', { name: /The Old Delve/ }));
    expect(detail().textContent).toContain('Hewn Halls');
    await user.click(dungeons.getByRole('button', { name: /Echo Caverns/ }));
    expect(detail().textContent).toContain('Winding Hollows');
    expect(detail().textContent).not.toContain('Hewn Halls');

    // Difficulty preview stays seed-independent and unchanged.
    expect(dungeonDifficulty(DUNGEON_OLD_DELVE)).toMatchObject({ label: 'Moderate', tier: 1 });
    expect(dungeonDifficulty(DUNGEON_UNDERFOLD)).toMatchObject({ label: 'Brutal', tier: 4 });
  });

  it('keeps the Underfold hidden in the Codex when locked', () => {
    render(<CodexPanel />);
    const dungeons = within(screen.getByRole('region', { name: /^Dungeons/ }));
    expect(dungeons.queryByRole('button', { name: /The Underfold/ })).toBeNull();
    expect(dungeons.getByRole('button', { name: /The Old Delve/ })).toBeTruthy();
  });
});
