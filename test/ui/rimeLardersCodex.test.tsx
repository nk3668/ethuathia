// @vitest-environment jsdom
/** The Codex leaves the Rime Larders out until a dungeon names it or the party has met it (ETH-415). */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUNGEON_UNDERFOLD, DUNGEONS, killTiersFor, MONSTERS, ROUTE_TYPES } from '../../src/content';
import { CodexModal } from '../../src/ui/codex/CodexPanel';
import { FamilyMembers } from '../../src/ui/codex/FamilyMembers';
import monsterRenderer from '../../src/ui/codex/renderers/monster';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

const ROWS = [
  'monster.hookhand', 'monster.curing_hound', 'monster.brinewife', 'monster.hanging_side', 'monster.provisioner',
  'family.larderkin', 'ability.m_meat_hook', 'ability.m_brine_mend', 'ability.m_cold_brine',
];
const listed = () => ROWS.filter((id) => document.querySelector(`[data-entry="${id}"]`) !== null);

function open(): number {
  cleanup();
  useUiStore.setState({ openWindow: 'codex' });
  render(<CodexModal />);
  const shown = within(screen.getByRole('dialog')).getByText(/\d+ \/ \d+ discovered/).textContent ?? '';
  return Number(/\/\s*(\d+)/.exec(shown)?.[1]);
}

function reset() {
  cleanup();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  resetProfileStore();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null });
}

beforeEach(reset);
afterEach(reset);

describe('the Rime Larders in the Codex', () => {
  it('has no rows today, and all of them once a dungeon names the stratum', () => {
    const today = open();
    expect(listed()).toEqual([]);
    expect(document.querySelector('[data-entry="monster.kiln_stoker"]')).not.toBeNull();

    const strata = (DUNGEON_UNDERFOLD.strata ?? []).map((r) => (r.stratum === 'stratum.ash_kilns' ? { ...r, alternate: 'stratum.rime_larders' } : r));
    const forked = { ...DUNGEON_UNDERFOLD, strata };
    const real = DUNGEONS.all();
    const spy = vi.spyOn(DUNGEONS, 'all').mockReturnValue(real.map((d) => (d.id === forked.id ? forked : d)));
    try {
      const then = open();
      expect(listed()).toEqual(ROWS);
      // The nine entries, and what any fork brings with it: the collapsed stairs and the route types (ETH-413).
      expect(then).toBe(today + ROWS.length + 1 + ROUTE_TYPES.size);
    } finally {
      spy.mockRestore();
    }
  });

  it('shows what the party has met all the same', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries: { 'monster.hookhand': ['seen'] } } } }));
    open();
    // The family is known from its member.
    expect(listed()).toEqual(['monster.hookhand', 'family.larderkin']);
  });

  it('doesn’t count the family members nobody can meet yet', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries: { 'monster.hookhand': ['seen'] } } } }));
    const { container } = render(<FamilyMembers family="family.larderkin" />);
    expect(container.textContent).toContain('Hookhand');
    expect(container.textContent).not.toMatch(/[0-9]/);
  });

  it('says what the Hanging side, the Provisioner and the Curing hound do', () => {
    const field = (id: string, label: string) => monsterRenderer.fields?.(MONSTERS.get(id)).find((f) => f.label === label);
    expect(field('monster.hanging_side', 'Behavior')?.value).toContain('Hangs still until it is hurt or sees an adventurer close by');
    expect(MONSTERS.get('monster.hanging_side').description).toContain('sees an adventurer within 2 tiles');
    const traits = field('monster.provisioner', 'Traits');
    expect(traits?.value).toContain('heals 6 HP against a Chilled foe');
    expect(traits?.minKills).toBe(killTiersFor(MONSTERS.get('monster.provisioner')).stats);
    expect(field('monster.curing_hound', 'Traits')?.value).toContain('Chilled');
  });
});
