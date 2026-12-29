// @vitest-environment jsdom
/**
 * Party card layout and Low HP non-overlap guards (ETH-393).
 * Verifies the CSS grid/truncation rules and compact HP bar pixel budget for long names/roles
 * ("Maximiliana" + "Bulwark"), Low HP flag, level badge, slot badge (ETH-380), and floor tag (ETH-381).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EntityId, Snapshot } from '../../src/sim';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { fixtureDomains } from './fixtures';

const readCss = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

function blockBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  if (!match?.[1]) throw new Error(`Missing CSS block for ${selector}`);
  return match[1];
}

function containerBlock(css: string, query: string): string {
  const start = css.indexOf(`@container ${query}`);
  if (start === -1) throw new Error(`Missing @container ${query}`);
  const brace = css.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(brace + 1, i);
    }
  }
  throw new Error(`Unclosed @container ${query}`);
}

function tokenPx(tokensCss: string, name: string): number {
  const match = new RegExp(`${name}:\\s*(\\d+)px;`).exec(tokensCss);
  if (!match?.[1]) throw new Error(`Missing px token ${name}`);
  return Number(match[1]);
}

describe('PartyCard CSS layout guards (ETH-393)', () => {
  const cardCss = readCss('src/ui/shell/PartyCard.module.css');
  const columnCss = readCss('src/ui/shell/PartyColumn.module.css');
  const memberPartsCss = readCss('src/ui/shell/memberParts.module.css');
  const tokensCss = readCss('src/ui/tokens.css');

  it('keeps name, role, floor, and level on distinct non-overlapping tracks at 260px', () => {
    const head = blockBody(cardCss, '.head');
    expect(head).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto\s*;/);
    expect(head).toMatch(/'name level'/);
    expect(head).toMatch(/'about floor'/);
    expect(head).toMatch(/min-width:\s*0\s*;/);

    const name = blockBody(cardCss, '.name');
    expect(name).toMatch(/min-width:\s*0\s*;/);
    const nameText = blockBody(cardCss, '.nameText');
    expect(nameText).toMatch(/overflow:\s*hidden\s*;/);
    expect(nameText).toMatch(/text-overflow:\s*ellipsis\s*;/);
    expect(nameText).toMatch(/white-space:\s*nowrap\s*;/);

    const about = blockBody(cardCss, '.about');
    expect(about).toMatch(/min-width:\s*0\s*;/);
    expect(about).toMatch(/overflow:\s*hidden\s*;/);
    expect(about).toMatch(/text-overflow:\s*ellipsis\s*;/);
    expect(about).toMatch(/white-space:\s*nowrap\s*;/);

    expect(blockBody(cardCss, '.floor')).toMatch(/white-space:\s*nowrap\s*;/);
    expect(blockBody(cardCss, '.level')).toMatch(/white-space:\s*nowrap\s*;/);
    expect(blockBody(columnCss, '.level')).toMatch(/white-space:\s*nowrap\s*;/);
    expect(blockBody(memberPartsCss, '.floorTag')).toMatch(/flex-shrink:\s*0\s*;/);
    expect(blockBody(memberPartsCss, '.floorTag')).toMatch(/white-space:\s*nowrap\s*;/);
    expect(blockBody(memberPartsCss, '.lowHp')).toMatch(/white-space:\s*nowrap\s*;/);
  });

  it('keeps name, role, floor, and level in distinct columns inside the short container query', () => {
    const short = containerBlock(cardCss, 'party (max-height: 708px)');
    expect(short).toMatch(/grid-template-columns:\s*minmax\(0,\s*max-content\)\s+minmax\(0,\s*1fr\)\s+auto\s+auto\s*;/);
    expect(short).toMatch(/grid-template-areas:\s*'name about floor level'\s*;/);
    expect(short).toMatch(/\.about\s*\{[^}]*min-width:\s*0\s*;/);
    expect(short).toMatch(/\.about\s*\{[^}]*overflow:\s*hidden\s*;/);
    expect(short).toMatch(/\.about\s*\{[^}]*text-overflow:\s*ellipsis\s*;/);
    expect(short).toMatch(/\.head\s*>\s*\.name\s*\{[^}]*gap:\s*var\(--space-1\)\s*;/);
  });

  it('keeps a readable HP bar width on compact cards with a long name and Low HP mark', () => {
    const compact = blockBody(cardCss, '.compact');
    const colMatch = /grid-template-columns:\s*minmax\(0,\s*auto\)\s+minmax\((\d+)px,\s*1fr\)\s*;/.exec(compact);
    expect(colMatch?.[1]).toBeDefined();
    const minHpCol = Number(colMatch?.[1]);

    const compactBar = blockBody(cardCss, '.compactHp .compactBar');
    expect(compactBar).toMatch(/grid-template-columns:\s*auto\s+1fr\s*;/);
    expect(compactBar).toMatch(/gap:\s*var\(--space-1\)\s*;/);
    expect(compactBar).toMatch(/min-width:\s*0\s*;/);

    const lowHpCompact = blockBody(cardCss, '.lowHpCompact');
    expect(lowHpCompact).toMatch(/flex-shrink:\s*0\s*;/);

    expect(blockBody(cardCss, '.compactFloor')).toMatch(/grid-column:\s*1\s*\/\s*-1\s*;/);

    // Budget at --party-width-compact: 200px minus Panel (2*1 + 2*12) and Card (2*1 + 2*8) chrome.
    const compactColWidth = tokenPx(tokensCss, '--party-width-compact');
    const space1 = tokenPx(tokensCss, '--space-1');
    const space2 = tokenPx(tokensCss, '--space-2');
    const space3 = tokenPx(tokensCss, '--space-3');
    const space5 = tokenPx(tokensCss, '--space-5');
    const cardInner = compactColWidth - 2 * (1 + space3) - 2 * (1 + space2);
    const remainingForName = cardInner - space1 - minHpCol;
    const badgeAndGap = space5 - space1 + space1; // SlotBadge min-width (20px) + compact .name gap (4px)
    const approxLowHpAndGap = 12 + space1; // warning glyph + gap
    const labelAndGap = space5 - space1 + space1; // Bar .label min-width (20px) + compactBar gap (4px)
    const hpTrackWidth = minHpCol - approxLowHpAndGap - labelAndGap;

    expect(remainingForName - badgeAndGap).toBeGreaterThanOrEqual(40);
    expect(hpTrackWidth).toBeGreaterThanOrEqual(48);
  });
});

function buildSplitSnapshot(): Snapshot {
  const domains = fixtureDomains();
  const baseStats = domains.stats.members[1];
  if (!baseStats) throw new Error('Expected fixture stats for member 1');

  const makeMember = (id: EntityId, name: string, floor: string, hp: number, maxHp: number): Snapshot['party'][number] => ({
    id,
    name,
    classId: 'class.vanguard',
    raceId: 'race.human',
    floor,
    pos: { x: 1, y: 1 },
    alive: true,
    hp,
    maxHp,
    mp: 4,
    maxMp: 10,
    intent: { rule: { set: 'baseline', index: 1 }, action: 'explore', detail: 'Explore: checking the hall' },
    tactics: { stance: 'tactic.cautious', formation: 'tactic.tight', role: 'tactic.bulwark', range: 'tactic.front', focus: 'tactic.nearest', habits: [] },
    abilities: [],
    talents: {},
    possessed: false,
    awaitingInput: false,
  });

  return {
    turn: 42,
    seed: 1,
    habitSlots: 1,
    floor: {
      id: 'd4',
      depth: 4,
      width: 1,
      height: 1,
      terrain: new Uint8Array(1),
      visible: new Uint8Array(1),
      features: [],
      actors: [],
      explored: { seen: 1, total: 1, fraction: 1 },
    },
    party: [
      makeMember(1, 'Maximiliana', 'd4', 2, 20),
      makeMember(2, 'Mira', 'd3', 18, 20),
    ],
    domains: {
      ...domains,
      stats: {
        ...domains.stats,
        members: {
          1: { ...baseStats, level: { ...baseStats.level, level: 12 } },
          2: baseStats,
        },
      },
    },
  };
}

describe('PartyCard DOM layout with Maximiliana, Bulwark, Low HP, slot badge and floor tag (ETH-393)', () => {
  beforeEach(() => {
    window.matchMedia = (query: string) =>
      ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
    useSimStore.getState().reset();
    useSimStore.getState().receiveSnapshot(buildSplitSnapshot());
    useUiStore.setState({ selected: null });
  });

  afterEach(() => {
    cleanup();
    useSimStore.getState().reset();
    delete (window as Partial<Window>).matchMedia;
  });

  it('keeps Low HP outside the full card header alongside slot badge, Bulwark, Floor 4, and Lv 12', () => {
    const view = render(<PartyColumn compact={false} />);
    const card = within(view.container).getByRole('button', { name: 'Maximiliana' }).closest('[data-low-hp]');
    expect(card).not.toBeNull();
    expect(card?.querySelectorAll('span[data-slot][aria-hidden="true"]')).toHaveLength(1);
    expect(card?.textContent).toContain('Maximiliana');
    expect(card?.textContent).toContain('Bulwark');
    expect(card?.textContent).toContain('Floor 4');
    expect(card?.textContent).toContain('Lv 12');
    expect(card?.textContent).toContain('Low HP');

    // Low HP must sit in the flags row below vitals, never crowding the header grid.
    const head = card?.querySelector('[class*="head"]');
    expect(head).not.toBeNull();
    expect(head?.textContent).not.toContain('Low HP');
    expect(head?.textContent).toContain('Maximiliana');
    expect(head?.textContent).toContain('Bulwark');
    expect(head?.textContent).toContain('Floor 4');
    expect(head?.textContent).toContain('Lv 12');
    expect(card?.querySelector('[data-on-map]')).not.toBeNull();
  });

  it('renders compact card with slot badge, Low HP cue, HP meter, and separate floor row', () => {
    const view = render(<PartyColumn compact />);
    const btn = screen.getByRole('button', { name: 'Maximiliana' });
    const card = btn.closest('[data-low-hp]');
    expect(card).not.toBeNull();
    expect(card?.querySelectorAll('span[data-slot][aria-hidden="true"]')).toHaveLength(1);
    expect(card?.textContent).toContain('Maximiliana');
    expect(card?.textContent).toContain('Low HP');
    expect(within(card as HTMLElement).getByRole('meter', { name: "Maximiliana's HP" }).textContent).not.toContain('/');
    expect(card?.querySelector('[class*="compactFloor"]')?.textContent).toContain('Floor 4');
    expect(view.container.querySelectorAll('span[data-slot][aria-hidden="true"]')).toHaveLength(2);
  });
});
