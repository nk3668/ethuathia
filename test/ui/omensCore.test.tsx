// @vitest-environment jsdom
/**
 * ETH-067 in the UI: the two Omens still to be earned on Prepare, the Codex entry's "Opened by", the Short Leash log
 * lines and the floor timer in the top bar.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OMEN_GLOOM, OMEN_SHORT_LEASH, OMEN_THRIVING_DARK, UPGRADE_GLOOM } from '../../src/content';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { codexEntry } from '../../src/ui/codex/registry';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';

beforeEach(() => {
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', startError: null });
});
afterEach(cleanup);

describe('the Omens still to be earned', () => {
  it('are listed on Prepare with how, and have no rank to pick', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { owned: [UPGRADE_GLOOM.id], ranks: {} } } }));
    render(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-omens'));
    for (const def of [OMEN_THRIVING_DARK, OMEN_SHORT_LEASH]) {
      const row = panel.getByTestId(`omen-${def.id}`);
      expect(row.textContent).toContain(def.name);
      expect(row.textContent).toContain('Locked: Win a run with Omens worth +30% or more.');
      expect(within(row).queryByRole('radio')).toBeNull();
    }
    expect(within(panel.getByTestId(`omen-${OMEN_GLOOM.id}`)).getAllByRole('radio')).toHaveLength(4);
  });

  it('leave the panel hidden for a player with no Omen at all', () => {
    render(<PrepareScreen />);
    expect(screen.queryByTestId('prepare-omens')).toBeNull();
  });

  it('say what opens them in the Codex', () => {
    const fields = codexEntry(OMEN_SHORT_LEASH.id)?.renderer.fields?.(OMEN_SHORT_LEASH) ?? [];
    expect(fields.find((f) => f.label === 'Opened by')?.value).toBe('Win a run with Omens worth +30% or more');
    const gloom = codexEntry(OMEN_GLOOM.id)?.renderer.fields?.(OMEN_GLOOM) ?? [];
    expect(gloom.map((f) => f.label)).not.toContain('Opened by');
  });
});
