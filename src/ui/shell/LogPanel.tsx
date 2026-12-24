import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EntityId } from '../../sim';
import { keyHint } from '../input/keymap';
import { Button, Panel, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { LOG_FILTERS, useUiStore } from '../stores/uiStore';
import type { LogFilter, MapFocus } from '../stores/uiStore';
import styles from './LogPanel.module.css';
import { LogParts } from './LogParts';
import { LOG_PREFIX, logLines, momentLines, repeatLabel, repeatTooltip, wordLine } from './text';
import type { FoldedLine, LogLine, PartyName } from './text';
import { usePartyNames } from './usePartyNames';

/** How close to the bottom (in pixels) still counts as "at the bottom" for auto-scrolling. */
const STICK_SLACK = 4;

const FILTER_LABEL: Readonly<Record<LogFilter, string>> = {
  all: 'All',
  highlights: 'Highlights',
  combat: 'Combat',
  loot: 'Loot',
  discovery: 'Discovery',
  ai: 'AI',
};

const FILTER_ICON: Readonly<Partial<Record<LogFilter, string>>> = {
  highlights: '★',
  combat: LOG_PREFIX.combat,
  loot: LOG_PREFIX.loot,
  discovery: LOG_PREFIX.discovery,
  ai: LOG_PREFIX.ai,
};

const EMPTY_TEXT: Readonly<Record<LogFilter, string>> = {
  all: 'Nothing has happened yet.',
  highlights: 'No highlights yet.',
  combat: 'No combat entries yet.',
  loot: 'No loot entries yet.',
  discovery: 'No discoveries yet.',
  ai: 'No AI decisions yet.',
};

/** What the two filters that differ over routine AI lines show (ETH-396). */
const FILTER_HINT: Readonly<Partial<Record<LogFilter, string>>> = {
  all: 'Everything except routine AI reasoning (why an adventurer chose what to do). The AI filter shows it.',
  ai: 'Every AI line, routine reasoning included.',
};

/** Added to All's empty text when routine lines are all there is. */
const HIDDEN_NOTE = 'Routine AI reasoning is under the AI filter.';

/** Marks a highlight line, so it is not told apart by color alone. */
const HIGHLIGHT_MARK = '★';

/** Kept lines already worded, with the party whose names they were worded with. */
const WORDED = new WeakMap<FoldedLine, { party: readonly PartyName[]; line: LogLine }>();

/**
 * A kept line, worded once until the party changes: an unchanged line stays the same object, so
 * `Line` does not render it again. `nameOf` must name the members of `party`.
 */
function keptLine(kept: FoldedLine, nameOf: (id: EntityId) => string, party: readonly PartyName[]): LogLine {
  let worded = WORDED.get(kept);
  if (worded?.party !== party) {
    worded = { party, line: wordLine(kept, nameOf, party) };
    WORDED.set(kept, worded);
  }
  return worded.line;
}

/**
 * The log strip (docs/VISUAL-DESIGN.md §3.3): recent events from `simStore` as plain text,
 * newest at the bottom. All reads the store's kept lines (ETH-400), the category filters its
 * recent events. It follows new lines while scrolled to the bottom and stays put when the
 * player has scrolled up to read. Supports category filters (`ETH-222`), adventurer filtering,
 * and clicking highlights to focus the map (`ETH-047`).
 */
export function LogPanel() {
  const events = useSimStore((s) => s.events);
  const allLog = useSimStore((s) => s.allLog);
  const chronicle = useSimStore((s) => s.chronicle);
  const party = usePartyNames();
  const nameMap = useMemo(() => new Map<EntityId, string>(party.map((m) => [m.id, m.name])), [party]);
  const filter = useUiStore((s) => s.logFilter);
  const setFilter = useUiStore((s) => s.setLogFilter);
  const logActor = useUiStore((s) => s.logActor);
  const setLogActor = useUiStore((s) => s.setLogActor);
  const focusMap = useUiStore((s) => s.focusMap);
  const autoPaused = useUiStore((s) => s.autoPaused);
  const logCollapsed = useUiStore((s) => s.logCollapsed);
  const setLogCollapsed = useUiStore((s) => s.setLogCollapsed);
  const paused = useSimStore((s) => s.speed === 0);
  const togglePause = useSimStore((s) => s.togglePause);
  const activeActor = logActor !== null && nameMap.has(logActor) ? logActor : null;
  const logKeys = keyHint({ type: 'toggleLog' });

  // The Highlights filter reads the run chronicle (ETH-120), which keeps the whole run's moments,
  // not the rolling event buffer. Category filters preserve ETH-073 repeat folding from logLines.
  const { lines, onlyHidden } = useMemo(() => {
    const nameOf = (id: EntityId) => nameMap.get(id) ?? `#${id}`;
    const forActor = (all: LogLine[]) =>
      activeActor === null ? all : all.filter((line) => line.actors?.includes(activeActor) === true);
    const base =
      filter === 'highlights'
        ? momentLines(chronicle.entries, nameOf, party)
        : filter === 'all'
          ? allLog.lines.map((kept) => keptLine(kept, nameOf, party))
          : logLines(events, nameOf, party).filter((line) => line.category === filter);
    const shown = forActor(base);
    // Only worked out for an empty All: is anything being held back?
    const held = filter === 'all' && shown.length === 0 && forActor(logLines(events, nameOf, party)).length > 0;
    return { lines: shown, onlyHidden: held };
  }, [events, allLog, chronicle, nameMap, party, filter, activeActor]);

  const scroller = useRef<HTMLOListElement>(null);
  const stick = useRef(true);
  const [scrolledUp, setScrolledUp] = useState(false);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_SLACK;
    stick.current = atBottom;
    setScrolledUp(!atBottom);
  };

  const jumpToLatest = () => {
    const el = scroller.current;
    stick.current = true;
    setScrolledUp(false);
    if (el) el.scrollTop = el.scrollHeight;
  };

  const actions = (
    <>
      {paused && autoPaused !== null && (
        <span className={styles.autoPauseGroup}>
          <span role="status" className={styles.notice}>
            Auto-paused: {autoPaused}
          </span>
          <Button variant="secondary" className={styles.resumeButton} onClick={togglePause}>
            Resume
          </Button>
        </span>
      )}
      {!logCollapsed && party.length > 1 && (
        <select
          aria-label="Filter log by adventurer"
          className={styles.actorSelect}
          value={activeActor === null ? '' : String(activeActor)}
          onChange={(e) => {
            const raw = e.currentTarget.value;
            setLogActor(raw === '' ? null : Number(raw));
          }}
        >
          <option value="">All party</option>
          {party.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      {!logCollapsed && (
        <div role="group" aria-label="Log filter" className={styles.filters}>
          {LOG_FILTERS.map((f) => {
            const icon = FILTER_ICON[f];
            const hint = FILTER_HINT[f];
            const button = (
              <Button key={f} variant="ghost" pressed={filter === f} onClick={() => setFilter(f)}>
                {icon !== undefined && <span aria-hidden="true">{icon} </span>}
                {FILTER_LABEL[f]}
              </Button>
            );
            return hint === undefined ? (
              button
            ) : (
              <Tooltip key={f} content={hint}>
                {button}
              </Tooltip>
            );
          })}
        </div>
      )}
      <Tooltip content={`${logCollapsed ? 'Expand event log.' : 'Collapse event log to a ticker.'}${logKeys.hint ? ` ${logKeys.hint}` : ''}`}>
        <Button
          variant="ghost"
          aria-expanded={!logCollapsed}
          aria-label={logCollapsed ? 'Expand log' : 'Collapse log'}
          aria-keyshortcuts={logKeys.keys || undefined}
          onClick={() => setLogCollapsed(!logCollapsed)}
        >
          <span aria-hidden="true">{logCollapsed ? '▸' : '▾'}</span>
        </Button>
      </Tooltip>
    </>
  );

  const actorName = activeActor === null ? null : (nameMap.get(activeActor) ?? null);
  const nothing = actorName !== null ? `No matching entries for ${actorName}.` : EMPTY_TEXT[filter];
  // "Nothing has happened yet" would be untrue when the lines are only held back.
  const emptyText = onlyHidden ? `${actorName !== null ? nothing : 'Nothing to show yet.'} ${HIDDEN_NOTE}` : nothing;
  const latestLine = lines[lines.length - 1];

  return (
    <Panel title="Log" className={styles.log} data-collapsed={logCollapsed ? 'true' : undefined} actions={actions}>
      {logCollapsed ? (
        latestLine === undefined ? (
          <p className={styles.empty}>{emptyText}</p>
        ) : (
          <ol className={styles.ticker} aria-label="Latest log entry">
            <Line line={latestLine} onShow={focusMap} />
          </ol>
        )
      ) : lines.length === 0 ? (
        <p className={styles.empty}>{emptyText}</p>
      ) : (
        <>
          <ol ref={scroller} className={styles.lines} aria-label="Event log" tabIndex={0} onScroll={onScroll}>
            {lines.map((line) => (
              <Line key={line.seq} line={line} onShow={focusMap} />
            ))}
          </ol>
          {scrolledUp && (
            <Button
              variant="secondary"
              className={styles.jumpButton}
              aria-label="Jump to latest log entries"
              onClick={jumpToLatest}
            >
              <span aria-hidden="true">↓ </span>Latest
            </Button>
          )}
        </>
      )}
    </Panel>
  );
}

const Line = memo(function Line({ line, onShow }: { line: LogLine; onShow(focus: MapFocus): void }) {
  const { highlight } = line;
  const place = highlight?.place ?? null;
  return (
    <li className={styles.line} data-category={line.category} data-highlight={highlight ? '' : undefined}>
      <span className={styles.turn}>
        <span className="sr-only">Turn </span>
        {line.turn}
      </span>
      <span className={styles.prefix} aria-hidden="true">
        {LOG_PREFIX[line.category]}
      </span>
      {highlight && place !== null ? (
        <button
          type="button"
          className={styles.highlight}
          title={`${highlight.kind.label}. Click to show where on the map.`}
          onClick={() => onShow(place)}
        >
          <span className="sr-only">Highlight: </span>
          <span aria-hidden="true">{HIGHLIGHT_MARK} </span>
          <LogParts parts={line.parts} plain mono />
        </button>
      ) : highlight ? (
        <span className={styles.moment} title={highlight.kind.label}>
          <span className="sr-only">Highlight: </span>
          <span aria-hidden="true">{HIGHLIGHT_MARK} </span>
          <LogParts parts={line.parts} plain mono />
        </span>
      ) : (
        <span className={styles.text}>
          <LogParts parts={line.parts} mono />
          {line.repeat && (
            <>
              {' '}
              <Tooltip content={repeatTooltip(line)}>
                <span className={styles.repeat} tabIndex={0}>
                  <span aria-hidden="true">{repeatLabel(line.repeat)}</span>
                  <span className="sr-only">{repeatTooltip(line)}</span>
                </span>
              </Tooltip>
            </>
          )}
        </span>
      )}
    </li>
  );
});
