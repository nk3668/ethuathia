// @vitest-environment jsdom
/** The party colors (ETH-380): how they read, and where they show. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RECRUIT_NAMES } from '../../src/content/recruits';
import { MAX_PARTY_SIZE } from '../../src/meta/prepare/party';
import { CHRONICLE_TRACKER, createRun, emptyRunResult, step } from '../../src/sim';
import type { ChronicleEntry, EntityId, RunReport, SimEvent, Snapshot } from '../../src/sim';
import { PARTY_COLORS, partyColor } from '../../src/ui/partyColors';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { TalentsPanel } from '../../src/ui/prepare/components/TalentsPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { ChronicleToast } from '../../src/ui/shell/ChronicleToast';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import { markedNameOf, markEvent, splitMembers } from '../../src/ui/shell/memberNames';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { SidePanel } from '../../src/ui/shell/SidePanel';
import { PossessedStrip } from '../../src/ui/shell/PossessedStrip';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { describe as describeEvent, logLines, momentLines, partsText } from '../../src/ui/shell/text';
import type { LogPart, PartyName } from '../../src/ui/shell/text';
import { ThisRunStats } from '../../src/ui/stats/ThisRunStats';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { fixtureDomains } from './fixtures';

const TOKENS = readFileSync(join(__dirname, '../../src/ui/tokens.css'), 'utf8');
const DOC = readFileSync(join(__dirname, '../../docs/VISUAL-DESIGN.md'), 'utf8');

type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const linear = (hex: string): Rgb => rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as Rgb;
const luminance = (hex: string) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Machado, Oliveira and Fernandes (2009), severity 1, applied to linear RGB. */
const VISION: Record<string, readonly Rgb[]> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const seen = (hex: string, matrix: readonly Rgb[]): Rgb => {
  const c = linear(hex);
  return oklab(matrix.map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) as Rgb);
};

describe('party colors', () => {
  it('give every member of a full party a color of their own, and wrap past it', () => {
    const colors = Array.from({ length: MAX_PARTY_SIZE }, (_, i) => partyColor(i + 1));
    expect(new Set(colors).size).toBe(MAX_PARTY_SIZE);
    expect(partyColor(MAX_PARTY_SIZE + 1)).toBe(partyColor(1));
    expect(partyColor(0)).toBe(PARTY_COLORS.at(-1));
    for (const color of PARTY_COLORS) expect(DOC.toLowerCase()).toContain(color);
  });

  it.each(['--bg-app', '--bg-panel', '--bg-raised', '--bg-hover'])('read at 4.5:1 or better on %s', (token) => {
    const bg = new RegExp(`${token}: (#[0-9a-f]{6});`).exec(TOKENS)?.[1] as string;
    for (const color of PARTY_COLORS) expect(contrast(color, bg), color).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.keys(VISION))('stay apart in %s vision', (vision) => {
    const points = PARTY_COLORS.map((c) => seen(c, VISION[vision] as readonly Rgb[]));
    for (const [i, a] of points.entries()) {
      for (const b of points.slice(i + 1)) {
        expect(100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('are not the color of any token', () => {
    for (const color of PARTY_COLORS) expect(TOKENS.toLowerCase()).not.toContain(color);
  });

  // The closest pair is slot 2 and --mp, 6.6 apart, a color Nate approved; the floor sits just under it.
  it('stay at least 6 (OKLab x100) from every state and log category color', () => {
    const value = (token: string): string => {
      const found = new RegExp(`${token}: (#[0-9a-f]{6}|var\\(--[\\w-]+\\));`).exec(TOKENS)?.[1] as string;
      return found.startsWith('var') ? value(found.slice(4, -1)) : found;
    };
    const tokens = ['--accent', '--good', '--warn', '--danger', '--hp', '--mp', '--xp', '--log-combat', '--log-loot', '--log-discovery', '--log-ai', '--log-system'];
    for (const color of PARTY_COLORS) {
      for (const token of tokens) {
        const a = seen(color, VISION.normal as readonly Rgb[]);
        const b = seen(value(token), VISION.normal as readonly Rgb[]);
        expect(100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${color} and ${token}`).toBeGreaterThanOrEqual(6);
      }
    }
  });
});

const PARTY: PartyName[] = [
  { id: 1, name: 'Mira' },
  { id: 2, name: 'Hale' },
  { id: 3, name: 'Haleth' },
  { id: 4, name: 'Wren' },
];
const nameOf = (id: EntityId) => PARTY.find((m) => m.id === id)?.name ?? `#${id}`;
const members = (parts: readonly LogPart[]) => parts.flatMap((p) => (typeof p !== 'string' && 'member' in p ? [[p.text, p.member, p.slot]] : []));
const MARKERS = /[\uE000-\uE002]/;

const fired = (actor: EntityId, detail: string): SimEvent => ({
  type: 'ruleFired',
  turn: 3,
  actor,
  rule: { set: 'baseline', index: 2 },
  condition: 'always',
  action: 'explore',
  detail,
});

describe('member names in log sentences', () => {
  it('splits out possessives, whole names only and names the sim wrote itself', () => {
    const line = describeEvent(fired(3, 'holding behind Mira, past Hale’s corner; Haleness and Wrens are not names'), nameOf, PARTY);
    expect(members(line.parts)).toEqual([
      ['Haleth', 3, 3],
      ['Mira', 1, 1],
      ['Hale', 2, 2],
    ]);
    expect(line.text).toBe(describeEvent(fired(3, 'holding behind Mira, past Hale’s corner; Haleness and Wrens are not names'), nameOf).text);
    expect(partsText(line.parts)).toBe(line.text);
  });

  it('colors names an event carries, and leaves unknown ids and shared names alone', () => {
    const level = describeEvent({ type: 'leveledUp', turn: 1, actor: 2, name: 'Hale', classId: 'class.vanguard', level: 2, gains: {} } as SimEvent, nameOf, PARTY);
    expect(members(level.parts)).toEqual([['Hale', 2, 2]]);
    const unknown = describeEvent(fired(99, 'waiting'), nameOf, PARTY);
    expect(unknown.text).toContain('#99');
    expect(members(unknown.parts)).toEqual([]);
    const twins: PartyName[] = [{ id: 1, name: 'Mira' }, { id: 2, name: 'Mira' }];
    const line = describeEvent(fired(2, 'holding behind Mira'), () => 'Mira', twins);
    // The one `nameOf` worded is certain; the one in the sim's sentence could be either.
    expect(members(line.parts)).toEqual([['Mira', 2, 2]]);
  });

  it('leaves a name inside a longer content name alone', () => {
    const party: PartyName[] = [{ id: 1, name: 'Marrow' }, { id: 2, name: 'Oren' }];
    const names = (id: EntityId) => party.find((m) => m.id === id)?.name ?? `#${id}`;
    const colored = (detail: string) => members(describeEvent(fired(2, detail), names, party).parts).filter((m) => m[1] === 1);
    expect(colored('going for a Marrow pie')).toEqual([]);
    expect(colored('two Marrow pies in reach')).toEqual([]);
    const both = describeEvent(fired(2, 'bringing Marrow a Marrow pie'), names, party);
    expect(members(both.parts)).toEqual([
      ['Oren', 2, 2],
      ['Marrow', 1, 1],
    ]);
    expect(both.parts.at(-1)).toContain(' a Marrow pie');
    expect(colored('taking Marrow’s Marrow pie')).toEqual([['Marrow', 1, 1]]);
  });

  it('never marks a code a wording compares', () => {
    const party: PartyName[] = [{ id: 1, name: 'dead' }];
    const event = {
      type: 'throwOrderRedirected',
      turn: 1,
      actor: 1,
      from: 7,
      fromDef: 'monster.gloam_rat',
      to: 8,
      toDef: 'monster.gloam_rat',
      why: 'dead',
    } as unknown as SimEvent;
    expect(markEvent(event, party)).toEqual(event);
    const line = describeEvent(event, () => 'dead', party);
    expect(line.text).toBe(describeEvent(event, () => 'dead').text);
    expect(line.text).toContain(' is dead.');
  });

  it('keeps markers through a change of case and out of mention labels', () => {
    const marked = markedNameOf(nameOf, PARTY)(1);
    expect(members(splitMembers([marked.toLowerCase()], PARTY))).toEqual([['mira', 1, 1]]);
    expect(splitMembers([{ ref: 'monster.gloam_rat', label: `${marked}’s rat` }], PARTY)).toEqual([{ ref: 'monster.gloam_rat', label: 'Mira’s rat' }]);
    const event = fired(1, 'with Mira');
    markEvent(event, PARTY);
    expect(event).toEqual(fired(1, 'with Mira'));
  });

  it('words whole runs of a full party exactly as before, with every name a member part', () => {
    const classes = ['class.vanguard', 'class.outrider', 'class.runeward', 'class.lorekeeper'];
    const seenTypes = new Set<string>();
    for (const seed of [3, 11]) {
      const state = createRun({ party: classes.map((classId, i) => ({ name: RECRUIT_NAMES[i] as string, classId, raceId: 'race.human' })) }, seed);
      const events: SimEvent[] = [];
      for (let i = 0; i < 1500; i++) events.push(...step(state, []));
      const party = state.party.map((id, i) => ({ id, name: RECRUIT_NAMES[i] as string }));
      // Monsters are named by their events; only the party comes through `nameOf`.
      const names = (id: EntityId) => party.find((m) => m.id === id)?.name ?? `#${id}`;

      for (const event of events) {
        seenTypes.add(event.type);
        const plain = describeEvent(event, names);
        const split = describeEvent(event, names, party);
        expect(split.text).toBe(plain.text);
        expect(split.category).toBe(plain.category);
        expect(MARKERS.test(JSON.stringify(split))).toBe(false);
        for (const { name, id } of party) {
          const inText = split.text.match(new RegExp(`\\b${name}\\b`, 'g'))?.length ?? 0;
          expect(members(split.parts).filter((m) => m[1] === id).length, `${event.type}: ${split.text}`).toBe(inText);
        }
      }

      const numbered = events.map((event, seq) => ({ seq, event }));
      const entries = events.reduce(CHRONICLE_TRACKER.reduce, CHRONICLE_TRACKER.init()).entries;
      for (const [before, after] of [
        [logLines(numbered, names), logLines(numbered, names, party)],
        [momentLines(entries, names), momentLines(entries, names, party)],
      ] as const) {
        expect(after.map(({ parts: _, ...line }) => line)).toEqual(before.map(({ parts: _, ...line }) => line));
        expect(MARKERS.test(JSON.stringify(after))).toBe(false);
      }
    }
    // The runs reach the wordings that read a name from the event and from the sim's sentences.
    for (const type of ['runStarted', 'kitIssued', 'ruleFired', 'leveledUp']) expect(seenTypes).toContain(type);
  });
});

const member = (id: EntityId, name: string, hp: number, possessed = false): Snapshot['party'][number] => ({
  id,
  name,
  classId: 'class.vanguard',
  raceId: 'race.human',
  floor: 'f1',
  pos: { x: 1, y: 1 },
  alive: hp > 0,
  hp,
  maxHp: 20,
  mp: 3,
  maxMp: 5,
  intent: null,
  tactics: null,
  abilities: [],
  talents: {},
  possessed,
  awaitingInput: false,
});

// Ids out of order, so a slot taken from an id rather than the party order would show.
const SNAPSHOT: Snapshot = {
  turn: 10,
  seed: 1,
  habitSlots: 1,
  floor: {
    id: 'f1',
    depth: 1,
    width: 1,
    height: 1,
    terrain: new Uint8Array(1),
    visible: new Uint8Array(1),
    features: [],
    actors: [],
    explored: { seen: 1, total: 1, fraction: 1 },
  },
  party: [member(5, 'Mira', 12), member(2, 'Oren', 0, false), member(3, 'Bram', 9, true)],
  domains: fixtureDomains(),
};

const stuck: SimEvent = {
  type: 'stuck',
  turn: 5,
  actor: 2,
  rule: { set: 'baseline', index: 1 },
  action: 'act.explore',
  turns: 12,
  detail: 'No progress.',
  floor: 'f1',
  pos: { x: 1, y: 1 },
};

/** The colored names under `root`, as `[name, slot]`. */
const colored = (root: Element) => [...root.querySelectorAll('span[data-slot]:not([aria-hidden])')].map((e) => [e.textContent, e.getAttribute('data-slot')]);
/** The slot badges under `root`. */
const badges = (root: Element) => [...root.querySelectorAll('span[data-slot][aria-hidden="true"]')].map((e) => e.textContent);

describe('the weight of names in the log', () => {
  const read = (path: string) => readFileSync(join(__dirname, '../../src/ui', path), 'utf8');

  it('is one bundled for the log’s font', () => {
    expect(/\.lines \{[^}]*font-family: var\(--font-mono\);/.test(read('shell/LogPanel.module.css'))).toBe(true);
    const family = /--font-mono: '([^']+)'/.exec(TOKENS)?.[1] as string;
    const token = /\.member\[data-mono\] \{\s*font-weight: var\((--[\w-]+)\);/.exec(read('shell/LogParts.module.css'))?.[1] as string;
    const weight = new RegExp(`${token}: (\\d+);`).exec(TOKENS)?.[1];
    const bundled = [...read('fonts.css').matchAll(/@font-face \{[^}]*\}/g)]
      .map((m) => m[0])
      .filter((face) => face.includes(`font-family: '${family}';`))
      .map((face) => /font-weight: (\d+);/.exec(face)?.[1]);
    expect(bundled).toContain(weight);
    expect(Number(weight)).toBeGreaterThan(400);
  });
});

describe('party colors on screen', () => {
  beforeEach(() => {
    window.matchMedia = (query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
    useSimStore.getState().reset();
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    useUiStore.setState({ logFilter: 'all', logActor: null, selected: null, targeting: null, palette: null });
    useRunStore.setState({ screen: 'run', report: null, summaryOpen: false, pastRun: null });
  });
  afterEach(() => {
    cleanup();
    useSimStore.getState().reset();
    delete (window as Partial<Window>).matchMedia;
  });

  it('badges the party cards, full and compact, without changing their names', () => {
    for (const compact of [false, true]) {
      const view = render(<PartyColumn compact={compact} />);
      expect(badges(view.container)).toEqual(['1', '2', '3']);
      expect(screen.getByRole('button', { name: 'Oren' })).toBeDefined();
      view.unmount();
    }
  });

  it('badges the possessed strip, the right panel’s adventurer lines and This run', () => {
    expect(badges(render(<PossessedStrip />).container)).toEqual(['3']);
    cleanup();
    expect(badges(render(<SidePanel />).container)).toEqual(['1', '2', '3']);
    cleanup();
    expect(badges(render(<ThisRunStats />).container)).toEqual(['1', '2', '3']);
  });

  it('badges the Prepare party, tactics and talents slots, but not the locked ones', () => {
    resetProfileStore();
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, upgrades: { owned: ['upgrade.second_berth', 'upgrade.training_grounds'], ranks: {} } },
    }));
    render(<PrepareScreen />);
    const slotInfo = (el: HTMLElement) =>
      [...el.querySelectorAll<HTMLElement>('span[data-slot][aria-hidden="true"]')].map((b) => [
        b.textContent,
        b.dataset['slot'],
        b.style.getPropertyValue('--party-color'),
      ]);
    expect(slotInfo(screen.getByTestId('prepare-party'))).toEqual([
      ['1', '1', partyColor(1)],
      ['2', '2', partyColor(2)],
    ]);
    const locked = screen.getByTestId('prepare-party').querySelectorAll('li[data-locked]');
    expect(locked.length).toBeGreaterThan(0);
    for (const slot of locked) expect(slot.querySelector('[data-slot]')).toBeNull();

    // Switch to Builds & Talents tab (ETH-384): shared slot switcher + single-slot TacticsPanel.
    fireEvent.click(screen.getByRole('tab', { name: /Builds/ }));
    const switcher = screen.getByRole('group', { name: 'Party member builds' });
    expect(slotInfo(switcher)).toEqual([
      ['1', '1', partyColor(1)],
      ['2', '2', partyColor(2)],
    ]);
    expect(within(switcher).getByRole('button', { name: /^1 ?Random/, pressed: true })).toBeDefined();
    expect(within(switcher).getByRole('button', { name: /^2 ?Random/, pressed: false })).toBeDefined();
    expect(slotInfo(screen.getByTestId('prepare-tactics'))).toEqual([['1', '1', partyColor(1)]]);
    fireEvent.click(within(switcher).getByRole('button', { name: /^2 ?Random/ }));
    expect(slotInfo(screen.getByTestId('prepare-tactics'))).toEqual([['2', '2', partyColor(2)]]);

    // Also verify TalentsPanel directly in multi-slot mode (outside singleSlot hub sync).
    cleanup();
    const { profile } = useProfileStore.getState();
    render(
      <TalentsPanel
        profile={profile}
        choices={profile.prepare.choices}
        update={() => undefined}
        linkedBuilds={new Map()}
        setLinkedBuilds={() => undefined}
        unlinkBuildSlot={() => undefined}
      />,
    );
    const tabs = within(screen.getByRole('group', { name: 'Party member talents' }));
    expect(slotInfo(screen.getByRole('group', { name: 'Party member talents' }))).toEqual([
      ['1', '1', partyColor(1)],
      ['2', '2', partyColor(2)],
    ]);
    expect(tabs.getByRole('button', { name: /^1 ?Random$/, pressed: true })).toBeDefined();
    expect(tabs.getByRole('button', { name: /^2 ?Random$/, pressed: false })).toBeDefined();
    resetProfileStore();
  });

  it('colors names in log lines and highlights, with no control inside a highlight', () => {
    // The fired line is routine, so it is listed under AI, not All (ETH-396).
    useUiStore.setState({ logFilter: 'ai' });
    act(() => useSimStore.getState().receiveEvents([fired(3, 'holding behind Mira'), stuck]));
    render(<LogPanel />);
    const log = screen.getByRole('list', { name: 'Event log' });
    expect(colored(log)).toEqual([
      ['Bram', '3'],
      ['Mira', '1'],
      ['Oren', '2'],
    ]);
    expect(log.querySelectorAll('span[data-slot][data-mono]')).toHaveLength(3);
    const highlight = within(log).getByRole('button');
    expect(highlight.textContent).toContain('Oren: No progress.');
    expect(highlight.querySelector('[tabindex]')).toBeNull();

    act(() => useUiStore.setState({ logFilter: 'highlights' }));
    expect(colored(screen.getByRole('list', { name: 'Event log' }))).toEqual([['Oren', '2']]);
  });

  it('colors the name in the Chronicle toast', () => {
    render(<ChronicleToast />);
    act(() => useSimStore.getState().receiveEvents([stuck]));
    expect(colored(screen.getByRole('status'))).toEqual([['Oren', '2']]);
  });

  it('badges and colors the run summary by the recorded party’s order', () => {
    const entry: ChronicleEntry = { kind: 'leveledUp', turn: 20, floor: 'd1', pos: { x: 1, y: 1 }, depth: 1, actors: [8], ids: [], amount: 2 };
    const report: RunReport = {
      result: {
        ...emptyRunResult('retreat'),
        extras: {
          'run.party': [
            { actor: 9, name: 'Wren', classId: 'class.vanguard', raceId: 'race.human' },
            { actor: 8, name: 'Pell', classId: 'class.vanguard', raceId: 'race.human' },
          ],
          [CHRONICLE_TRACKER.id]: [entry],
        },
      },
      end: { outcome: 'retreat', turn: 30, cause: 'The party walked out.', depth: 1 },
    };
    useRunStore.setState({ report, summaryOpen: true });
    render(<RunSummary />);
    expect(badges(screen.getByRole('region', { name: 'The party' }))).toEqual(['1', '2']);
    expect(colored(screen.getByRole('region', { name: 'Moments' }))).toEqual([['Pell', '2']]);
  });
});
