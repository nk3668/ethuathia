// @vitest-environment jsdom
/**
 * Top bar responsive layout and non-overlap guards (ETH-394).
 * Covers the CSS grid/wrap rules for 768x600, 900x900, 1024x640, 1400x850 (possessing with all
 * four currencies and at-risk amounts), and wide single-row preservation, plus DOM hooks matching
 * the `:has(...)` selectors.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newProfile } from '../../src/meta';
import { createRun, FRAGMENTS, RENOWN, snapshot, TROPHIES } from '../../src/sim';
import { TopBar } from '../../src/ui/shell/TopBar';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

const readCss = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

function blockBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  if (!match?.[1]) throw new Error(`Missing CSS block for ${selector}`);
  return match[1];
}

function mediaBlock(css: string, query: string): string {
  const start = css.indexOf(`@media ${query}`);
  if (start === -1) throw new Error(`Missing @media ${query}`);
  const brace = css.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(brace + 1, i);
    }
  }
  throw new Error(`Unclosed @media ${query}`);
}

describe('TopBar CSS layout guards (ETH-394)', () => {
  const shellCss = readCss('src/ui/shell/AppShell.module.css');
  const barCss = readCss('src/ui/shell/TopBar.module.css');
  const controlsCss = readCss('src/ui/shell/TopBarControls.module.css');

  it('lets the shell top bar row grow when wrapped while keeping 44px minimum height', () => {
    expect(blockBody(shellCss, '.shell')).toMatch(/grid-template-rows:\s*minmax\(var\(--topbar-height\),\s*auto\)/);
    const bar = blockBody(barCss, '.bar');
    expect(bar).toMatch(/min-height:\s*var\(--topbar-height\)\s*;/);
    expect(bar).toMatch(/grid-template-areas:\s*'purse center end'\s*;/);
  });

  it('lets position text truncate and Stance select shrink without Retreat overlapping it', () => {
    const pos = blockBody(barCss, '.position');
    expect(pos).toMatch(/min-width:\s*0\s*;/);
    expect(pos).toMatch(/overflow:\s*hidden\s*;/);
    expect(pos).toMatch(/text-overflow:\s*ellipsis\s*;/);

    const currencies = blockBody(barCss, '.currencies');
    expect(currencies).toMatch(/flex-wrap:\s*wrap\s*;/);

    const stanceWrap = blockBody(controlsCss, '.stanceWrap');
    expect(stanceWrap).toMatch(/min-width:\s*0\s*;/);
    expect(stanceWrap).toMatch(/flex:\s*0 1 auto\s*;/);

    const stanceSelect = blockBody(controlsCss, '.stanceSelect');
    expect(stanceSelect).toMatch(/min-width:\s*0\s*;/);
    expect(stanceSelect).toMatch(/flex:\s*0 1 auto\s*;/);

    expect(blockBody(controlsCss, '.retreatButton')).toMatch(/flex:\s*none\s*;/);
    expect(blockBody(controlsCss, '.autoPauseWrap')).toMatch(/flex:\s*none\s*;/);
  });

  it('wraps below 1360px (covering 1024x640, 900x900, and 768x600) while preserving uncramped 1400px+ single row', () => {
    const mid = mediaBlock(barCss, '(max-width: 1359px)');
    expect(mid).toMatch(/'purse end'/);
    expect(mid).toMatch(/'center center'/);
    expect(mid).toMatch(/flex-wrap:\s*wrap\s*;/);
  });

  it('wraps at 1400x850 when possessing someone with 3+ currencies showing, without overriding <=849px', () => {
    expect(barCss).not.toContain('@media (max-width: 1520px)');
    const widePossessed = mediaBlock(barCss, '(min-width: 850px) and (max-width: 1520px)');
    expect(widePossessed).toContain('.bar:has([data-possession]):has(.currencies > li:nth-child(3))');
    expect(widePossessed).toMatch(/'purse end'/);
    expect(widePossessed).toMatch(/'center center'/);
  });

  it('stacks full rows at <=849px (768x600) when possessing someone', () => {
    const smallPossessed = mediaBlock(barCss, '(max-width: 849px)');
    expect(smallPossessed).toContain('.bar:has([data-possession])');
    expect(smallPossessed).toMatch(/'purse'/);
    expect(smallPossessed).toMatch(/'end'/);
    expect(smallPossessed).toMatch(/'center'/);
  });
});

describe('TopBar DOM hooks for :has() wrap selectors (ETH-394)', () => {
  beforeEach(() => {
    resetProfileStore();
    useSimStore.getState().reset();
    useRunStore.setState({ screen: 'run', pastRun: null, report: null, restartAt: null, summaryOpen: false, startError: null });
  });

  afterEach(() => {
    cleanup();
    resetProfileStore();
  });

  it('renders [data-possession] and four currency <li> entries with at-risk amounts', () => {
    const profile = { ...newProfile(), currencies: { renown: 500, trophies: 40, fragments: 5, favor: { 'deity.warden': 12 } } };
    useProfileStore.setState({ profile });

    const state = createRun(
      { party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: ['#####', '#@..#', '#####'] },
      1,
    );
    const snap = snapshot(state);
    const possessedSnap = {
      ...snap,
      party: snap.party.map((m, i) => (i === 0 ? { ...m, possessed: true, awaitingInput: true } : m)),
      domains: {
        ...snap.domains,
        run: {
          ...snap.domains.run,
          end: null,
          atRisk: { [RENOWN]: 25, [TROPHIES]: 3, [FRAGMENTS]: 1, 'favor:deity.warden': 4 },
        },
      },
    };
    act(() => {
      useSimStore.getState().receiveSnapshot(possessedSnap);
    });

    render(<TopBar narrow={false} drawerOpen={false} drawerId="drawer" onToggleDrawer={() => undefined} />);
    const header = screen.getByRole('banner', { name: 'Top bar' });
    expect(header.querySelector('[data-possession]')).not.toBeNull();
    const list = within(header).getByRole('list', { name: 'Currencies' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items.every((li) => li.textContent?.includes('+'))).toBe(true);
  });
});
