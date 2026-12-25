// @vitest-environment jsdom
/** The Codex leaves the Chandlery out until a dungeon names it or the party has met it (ETH-414). */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEONS, killTiersFor, MONSTERS, ROUTE_TYPES } from '../../src/content';
import { CodexModal } from '../../src/ui/codex/CodexPanel';
import { FamilyMembers } from '../../src/ui/codex/FamilyMembers';
import monsterRenderer from '../../src/ui/codex/renderers/monster';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

const ROWS = [
  'monster.taper', 'monster.tallowman', 'monster.snuffer', 'monster.dipper', 'monster.last_chandler',
  'family.wickfolk', 'ability.m_pinch_wick', 'ability.m_wax_coat', 'status.guttering',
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

describe('the Chandlery in the Codex', () => {
  it('has no rows today, and all of them once a dungeon names the stratum', () => {
    const today = open();
    expect(listed()).toEqual([]);
    expect(document.querySelector('[data-entry="monster.delver_sapper"]')).not.toBeNull();

    const [upper, middle, lower] = DUNGEON_OLD_DELVE.strata ?? [];
    if (upper === undefined || middle === undefined || lower === undefined) throw new Error('expected three strata');
    const forked = { ...DUNGEON_OLD_DELVE, strata: [upper, { ...middle, alternate: 'stratum.chandlery' }, lower] };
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
    useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries: { 'monster.taper': ['seen'] } } } }));
    open();
    // The family is known from its member.
    expect(listed()).toEqual(['monster.taper', 'family.wickfolk']);
  });

  it('doesn’t count the family members nobody can meet yet', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries: { 'monster.taper': ['seen'] } } } }));
    const { container } = render(<FamilyMembers family="family.wickfolk" />);
    expect(container.textContent).toContain('Taper');
    expect(container.textContent).not.toMatch(/[0-9]/);
  });

  it('says what a Tallowman leaves where it falls, with its full stats', () => {
    const def = MONSTERS.get('monster.tallowman');
    const field = monsterRenderer.fields?.(def).find((f) => f.label === 'When it dies');
    expect(field?.value).toBe('Leaves Burning tallow: radius 1, 4 turns. On adventurers inside, it applies Burning for 2 turns.');
    expect(field?.hint).toBeTruthy();
    expect(field?.minKills).toBe(killTiersFor(def).stats);
    expect(monsterRenderer.fields?.(MONSTERS.get('monster.taper')).some((f) => f.label === 'When it dies')).toBe(false);
  });
});
