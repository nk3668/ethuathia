/**
 * Wording for the shell: content names, rule references and log lines. A line's content mentions
 * are `Explain` links (ETH-065, docs/VISUAL-DESIGN.md §3.3); category filters arrive in M1.
 *
 * Each event type's wording lives with its domain in `logText/<domain>.ts`; `LOG_TEXT` here only
 * joins them (docs/ARCHITECTURE.md, Contracts, "Log text").
 */
import { findDef } from '../../content';
import type { ChronicleEntry, EntityId, SimEvent } from '../../sim';
import { COMBAT_LOG_TEXT, COMBAT_MOMENT_TEXT } from './logText/combat';
import { CORE_LOG_TEXT, CORE_MOMENT_TEXT } from './logText/core';
import { FLOORS_LOG_TEXT, FLOORS_MOMENT_TEXT } from './logText/floors';
import { ITEMS_LOG_TEXT, ITEMS_MOMENT_TEXT } from './logText/items';
import { PROMPTS_LOG_TEXT } from './logText/prompts';
import { QUESTS_LOG_TEXT, QUESTS_MOMENT_TEXT } from './logText/quests';
import { RUN_DOMAIN_LOG_TEXT, RUN_DOMAIN_MOMENT_TEXT } from './logText/run';
import { STATS_LOG_TEXT, STATS_MOMENT_TEXT } from './logText/stats';
import type { HighlightKind, LogCategory, LogPart, LogText, LogTextRecord, MomentText, MomentTextRecord, NameOf, Place } from './logText/types';
import { markedNameOf, markEvent, splitMembers } from './memberNames';
import type { PartyName } from './memberNames';

export type { PartyName } from './memberNames';
export { ruleLabel } from './logText/core';
export { defineHighlight, mention } from './logText/types';
export type { HighlightKind, LogCategory, LogPart, LogText, LogTextRecord, MemberPart, Mention, MomentText, MomentTextRecord, NameOf, Place } from './logText/types';

/**
 * The name of a content id: its def's `name`, or for an id with no def (monsters until M1) the
 * part after the last dot, capitalized. `monster.cave_rat` → `Cave rat`.
 */
export function contentName(id: string): string {
  const def = findDef(id);
  if (def !== undefined) return def.name;
  const last = id.slice(id.lastIndexOf('.') + 1).replace(/[-_]/g, ' ');
  return last.charAt(0).toUpperCase() + last.slice(1);
}

/** Each category's prefix, so a line's category never rests on its color alone. */
export const LOG_PREFIX: Readonly<Record<LogCategory, string>> = {
  combat: '⚔',
  loot: '◆',
  discovery: '✦',
  ai: '➤',
  system: '·',
};

export interface LogLine {
  /** The event's sequence number in `simStore`, for list keys. */
  seq: number;
  turn: number;
  category: LogCategory;
  /** The sentence as plain text. */
  text: string;
  /** The sentence in parts, with content mentions to show as `Explain` links and members' names to color. */
  parts: readonly LogPart[];
  /** Set when the event is a highlight: its kind and where it happened. */
  highlight?: Highlight;
  /** Set when identical AI decisions (ETH-073) or gate refusals (ETH-303) in a row were folded into this line. */
  repeat?: Repeat;
  /** Entity ids involved in this line, for adventurer filtering in `LogPanel` (ETH-222). */
  actors?: readonly EntityId[];
}

/** How many identical events a line stands for, and the turn of the last one. */
export interface Repeat {
  /** At least 2: the line's own event and the ones folded into it. */
  count: number;
  lastTurn: number;
}

/** A highlight's kind and place: `null` for a chronicle moment with no one place (the wipe's loss). */
export interface Highlight {
  kind: HighlightKind;
  place: Place | null;
}

/** A highlighted event's kind and place: an event highlight always has a place. */
export interface PlacedHighlight extends Highlight {
  place: Place;
}

/**
 * The wording of every event type, one domain per line. The annotation makes it exhaustive: an
 * event type no domain file covers fails to compile.
 */
export const LOG_TEXT: LogTextRecord<SimEvent> = {
  ...CORE_LOG_TEXT,
  ...STATS_LOG_TEXT,
  ...FLOORS_LOG_TEXT,
  ...COMBAT_LOG_TEXT,
  ...ITEMS_LOG_TEXT,
  ...QUESTS_LOG_TEXT,
  ...RUN_DOMAIN_LOG_TEXT,
  ...PROMPTS_LOG_TEXT,
};

/** The wording for an event. The cast is safe because `LOG_TEXT` pairs every type with its entry. */
function textOf<E extends SimEvent>(event: E): LogText<E> {
  return LOG_TEXT[event.type as SimEvent['type']] as unknown as LogText<E>;
}

/**
 * Every highlight kind some event entry names, in the order of `LOG_TEXT`, each once. Two
 * different kinds with one id are a mistake and throw at load.
 */
export const HIGHLIGHT_KINDS: readonly HighlightKind[] = collectHighlightKinds(LOG_TEXT);

export function collectHighlightKinds(record: Readonly<Record<string, { highlight?: HighlightKind }>>): HighlightKind[] {
  const byId = new Map<string, HighlightKind>();
  for (const [type, entry] of Object.entries(record)) {
    const kind = entry.highlight;
    if (kind === undefined) continue;
    const seen = byId.get(kind.id);
    if (seen !== undefined && seen !== kind) {
      throw new Error(`Highlight kind "${kind.id}" is declared twice (again on event "${type}")`);
    }
    byId.set(kind.id, kind);
  }
  return [...byId.values()];
}

/** The event's highlight, or `undefined` if it isn't one. */
export function highlightOf(event: SimEvent): PlacedHighlight | undefined {
  const entry = textOf(event) as LogText<SimEvent> & { highlight?: HighlightKind };
  const kind = entry.highlight;
  if (kind === undefined) return undefined;
  if (entry.highlightWhen !== undefined && !entry.highlightWhen(event)) return undefined;
  // `LogText.highlight` only type-checks on events that carry `floor` and `pos`.
  const { floor, pos } = event as unknown as Place;
  return { kind, place: { floor, pos: { x: pos.x, y: pos.y } } };
}

/** Whether the line for this event only explains an AI choice, so All leaves it out (ETH-396). */
export function isRoutine(event: SimEvent): boolean {
  const entry = textOf(event);
  if (entry.category !== 'ai') return false;
  return typeof entry.routine === 'function' ? entry.routine(event) : entry.routine;
}

/** A line before it is worded: its event, and how many identical ones were counted on it. */
export interface FoldedLine {
  seq: number;
  event: SimEvent;
  repeat?: Repeat;
}

/** The last line, while identical events by `actor` can still be counted on it. */
interface OpenRun {
  actor: EntityId;
  key: string;
}

/**
 * Which events make lines, so far: the lines, and what the next event needs to know about the
 * ones before it. `foldLines` returns a new one and never changes one it was given.
 */
export interface LogFold {
  lines: readonly FoldedLine[];
  /** Each adventurer's last goal, from every `ruleFired`, hidden ones included. */
  goals: ReadonlyMap<EntityId, string>;
  /** Set while the last line is an AI decision. */
  run: OpenRun | null;
  /** Set while the last line is a gate refusal. */
  refused: OpenRun | null;
}

export const EMPTY_FOLD: LogFold = { lines: [], goals: new Map(), run: null, refused: null };

/**
 * Adds events, oldest first, to a fold. Feeding a run of events in several batches gives the same
 * lines as feeding it at once, so `simStore` can keep the lines of events it no longer holds
 * (ETH-400). `limit` drops the oldest lines past it.
 *
 * - Quiet events (moves and waits) are left out.
 * - An AI decision is shown when an adventurer's goal changes: a `ruleFired` for the same rule
 *   and rule action as that adventurer's previous one is left out, since the engine traces
 *   every decision and most just continue the same goal.
 * - Those left-out decisions are counted on the shown line (`repeat`) while they say exactly
 *   the same thing (same rule, rule action and detail) and no other line has been shown since.
 *   A different decision by that adventurer, or any other line, ends the count: a later
 *   identical decision is left out uncounted, as before (ETH-073).
 * - A refused gate costs no turn, so a held key asks again and again: identical refusals are
 *   counted on one line until another line is shown, the turn moves on or that adventurer does
 *   anything else, a move included (ETH-303).
 * - With `hideRoutine`, routine AI lines (`isRoutine`) are left out. They are not shown lines, so
 *   they neither end nor add to the count on a line that is shown (ETH-396).
 */
export function foldLines(
  fold: LogFold,
  events: readonly { seq: number; event: SimEvent }[],
  { hideRoutine = false, limit = Infinity }: { hideRoutine?: boolean; limit?: number } = {},
): LogFold {
  let { run, refused } = fold;
  // Copied on the first change, so a batch that changes nothing returns `fold` itself.
  let lines = fold.lines as FoldedLine[];
  let goals = fold.goals as Map<EntityId, string>;
  const ownLines = () => (lines === fold.lines ? (lines = [...lines]) : lines);
  const ownGoals = () => (goals === fold.goals ? (goals = new Map(goals)) : goals);
  const countOnLast = (turn: number) => {
    const own = ownLines();
    const last = own.at(-1) as FoldedLine;
    own[own.length - 1] = { ...last, repeat: { count: (last.repeat?.count ?? 1) + 1, lastTurn: turn } };
  };
  for (const { seq, event } of events) {
    if (refused !== null && event.type !== 'gateRefused' && eventActors(event).includes(refused.actor)) refused = null;
    const entry = textOf(event);
    if (entry.quiet === true || entry.quietWhen?.(event) === true) continue;
    const hidden = hideRoutine && isRoutine(event);
    if (event.type === 'ruleFired') {
      const skipped = event.skipped === undefined || event.skipped.length === 0 ? '' : `|${event.skipped.join('|')}`;
      const goal = `${event.rule.set}:${event.rule.index}:${event.rule.option ?? ''}:${event.action}${skipped}`;
      const key = `${goal}:${event.detail}`;
      if (goals.get(event.actor) === goal) {
        if (!hidden && run !== null && run.actor === event.actor) {
          if (run.key === key) countOnLast(event.turn);
          else run = null;
        }
        continue;
      }
      ownGoals().set(event.actor, goal);
      if (hidden) continue;
      run = { actor: event.actor, key };
    } else if (hidden) {
      continue;
    } else {
      run = null;
    }
    if (event.type === 'gateRefused') {
      const key = `${event.actor}:${event.floor}:${event.pos.x},${event.pos.y}:${event.turn}:${event.reason}`;
      if (refused?.key === key) {
        countOnLast(event.turn);
        continue;
      }
      refused = { actor: event.actor, key };
    } else {
      refused = null;
    }
    if (event.type === 'stuck' && goals.has(event.actor)) ownGoals().delete(event.actor);
    ownLines().push({ seq, event });
  }
  if (lines === fold.lines && goals === fold.goals && run === fold.run && refused === fold.refused) return fold;
  if (lines !== fold.lines && lines.length > limit) lines.splice(0, lines.length - limit);
  return { lines, goals, run, refused };
}

/** A folded line worded, with its highlight and the entities it involves. */
export function wordLine({ seq, event, repeat }: FoldedLine, nameOf: NameOf, party: readonly PartyName[] = []): LogLine {
  const highlight = highlightOf(event);
  const actors = eventActors(event);
  return {
    seq,
    turn: event.turn,
    ...describe(event, nameOf, party),
    ...(highlight && { highlight }),
    ...(actors.length > 0 && { actors }),
    ...(repeat && { repeat }),
  };
}

/** The log's lines for a run of events, oldest first (`foldLines` says which events make one). */
export function logLines(
  events: readonly { seq: number; event: SimEvent }[],
  nameOf: NameOf,
  party: readonly PartyName[] = [],
  { hideRoutine = false }: { hideRoutine?: boolean } = {},
): LogLine[] {
  return foldLines(EMPTY_FOLD, events, { hideRoutine }).lines.map((line) => wordLine(line, nameOf, party));
}

/** A folded line's repeat count, e.g. `×12`. */
export function repeatLabel(repeat: Repeat): string {
  return `×${repeat.count}`;
}

/** A folded line's tooltip, e.g. "Repeated 12 times, turns 40 to 51." */
export function repeatTooltip(line: Pick<LogLine, 'turn' | 'repeat'>): string {
  const { repeat } = line;
  if (repeat === undefined) return '';
  return `Repeated ${repeat.count} times, turns ${line.turn} to ${repeat.lastTurn}.`;
}

/**
 * One event as a category and a sentence, as plain text and in parts. With `party` (in slot
 * order), its members' names come as member parts (ETH-380); the text is the same either way.
 */
export function describe(event: SimEvent, nameOf: NameOf, party: readonly PartyName[] = []): Pick<LogLine, 'category' | 'text' | 'parts'> {
  const entry = textOf(event);
  const said = party.length === 0 ? entry.text(event, nameOf) : entry.text(markEvent(event, party), markedNameOf(nameOf, party));
  const parts = splitMembers(typeof said === 'string' ? [said] : said, party);
  return { category: entry.category, text: partsText(parts), parts };
}

/** Log parts as plain text: each mention as its label, or its content name; each member by name. */
export function partsText(parts: readonly LogPart[]): string {
  return parts.map((p) => (typeof p === 'string' ? p : 'member' in p ? p.text : (p.label ?? contentName(p.ref)))).join('');
}

/**
 * The wording of every run chronicle moment kind (ETH-120), one domain per line. A test fails on a
 * sim chronicle kind (`CHRONICLE_KINDS`) with no entry here.
 */
export const MOMENT_TEXT: MomentTextRecord = {
  ...CORE_MOMENT_TEXT,
  ...STATS_MOMENT_TEXT,
  ...FLOORS_MOMENT_TEXT,
  ...COMBAT_MOMENT_TEXT,
  ...ITEMS_MOMENT_TEXT,
  ...QUESTS_MOMENT_TEXT,
  ...RUN_DOMAIN_MOMENT_TEXT,
};

/** Wording for a kind no domain words (an entry from a newer save, say). */
const UNKNOWN_MOMENT: MomentText = {
  kind: { id: 'unknown', label: 'A notable moment', description: 'Something notable happened.' },
  category: 'system',
  text: (m) => `Something notable happened${m.depth > 0 ? ` on floor ${m.depth}` : ''}.`,
};

/** A chronicle entry as a log line (the Highlights feed). `seq` is its place in the chronicle. */
export function momentLine(entry: ChronicleEntry, seq: number, nameOf: NameOf, party: readonly PartyName[] = []): LogLine {
  const wording = MOMENT_TEXT[entry.kind] ?? UNKNOWN_MOMENT;
  const said = wording.text(entry, party.length === 0 ? nameOf : markedNameOf(nameOf, party));
  const parts = splitMembers(typeof said === 'string' ? [said] : said, party);
  const place = entry.floor === null || entry.pos === null ? null : { floor: entry.floor, pos: { x: entry.pos.x, y: entry.pos.y } };
  return {
    seq,
    turn: entry.turn,
    category: wording.category,
    text: partsText(parts),
    parts,
    highlight: { kind: wording.kind, place },
    ...(entry.actors.length > 0 && { actors: entry.actors }),
  };
}

function eventActors(event: SimEvent): EntityId[] {
  const ids = new Set<EntityId>();
  const add = (id: EntityId | null | undefined) => {
    if (typeof id === 'number') ids.add(id);
  };
  if ('actor' in event) add(event.actor);
  if ('target' in event) add(event.target);
  if ('other' in event) add(event.other);
  if ('protected' in event) add(event.protected);
  if ('enemy' in event) add(event.enemy);
  if ('monster' in event) add(event.monster);
  if ('targets' in event && Array.isArray(event.targets)) {
    for (const id of event.targets) add(id);
  }
  if (event.type === 'damaged' || event.type === 'healed') {
    add(event.status?.by?.id);
  } else if (event.type === 'died') {
    add(event.killer);
  } else if (event.type === 'killed') {
    add(event.killer);
    add(event.victim);
  } else if (event.type === 'fell' && event.killer !== null) {
    add(event.killer.id);
    add(event.killer.source?.id);
  } else if (event.type === 'leftDungeon') {
    for (const id of event.party) add(id);
  } else if (event.type === 'runStarted') {
    for (const m of event.party) add(m.actor);
  }
  return [...ids];
}

/** A run's chronicle entries as log lines, oldest first. */
export function momentLines(entries: readonly ChronicleEntry[], nameOf: NameOf, party: readonly PartyName[] = []): LogLine[] {
  return entries.map((entry, i) => momentLine(entry, i, nameOf, party));
}
