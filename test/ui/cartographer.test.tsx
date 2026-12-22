// @vitest-environment jsdom
/**
 * The Cartographer on screen (ETH-301): the Town tree and the Codex, with test section types registered
 * in this file only (Vitest isolates modules per file).
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, BUILDINGS, defineBonusSection, registerCartographer, UPGRADES } from '../../src/content';
import { newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { CodexPanel } from '../../src/ui/codex/CodexPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { TownPanel } from '../../src/ui/town/TownPanel';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';

beforeAll(() => {
  registerTestSection();
  defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id: 'section.elder_grove', name: 'Elder Grove' });
  registerCartographer();
});
beforeEach(() => {
  resetProfileStore();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
});
afterEach(() => {
  cleanup();
  resetProfileStore();
});

function opened(): Profile {
  const p = newProfile();
  return { ...p, milestones: { unlocked: [{ id: 'building.cartographer', run: 1 }] } };
}

describe('the Cartographer on screen', () => {
  it('shows a chart’s risk, reward and Lost Chart without naming an unentered stratum', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({ profile: opened() });
    render(<TownPanel />);
    await user.click(screen.getByRole('tab', { name: /Cartographer/ }));
    await user.click(screen.getByRole('button', { name: /Rootpaths/ }));
    const detail = screen.getByRole('region', { name: 'Rootpaths details' });
    expect(detail.textContent).toContain('Risk:');
    expect(detail.textContent).toContain('Reward:');
    expect(detail.textContent).toContain('The Rootwarden’s Sketch (not held)');
    expect(detail.textContent).toContain('carried by something deeper in the Underfold');
    expect(document.body.textContent).not.toContain('Mycelial Warren');
    expect(screen.queryAllByRole('button', { name: /Vault Plans|Trial Writ/, hidden: true })).toHaveLength(0);
  });

  it('lists the building and its chart in the Codex, with the same carrier words', async () => {
    const user = userEvent.setup();
    render(<CodexPanel />);
    await user.click(screen.getByRole('button', { name: /^Rootpaths/ }));
    expect(document.body.textContent).toContain('The Rootwarden’s Sketch, carried by something deeper in the Underfold');
    expect(document.body.textContent).toContain('10 Chart Fragments');
    expect(document.body.textContent).not.toContain('Mycelial Warren');
    expect(screen.getByRole('button', { name: /^Cartographer/ })).toBeTruthy();
    // No other building or upgrade joins the Codex.
    expect(screen.queryByRole('button', { name: /^Smithy/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Hardy Recruits/ })).toBeNull();
    expect(BUILDINGS.all().length).toBeGreaterThan(1);
    expect(UPGRADES.all().length).toBeGreaterThan(1);
  });
});
