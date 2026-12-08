import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { EntityId } from '../../sim';
import { Explain } from '../codex/Explain';
import { Button, Panel, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { LOG_FILTERS, useUiStore } from '../stores/uiStore';
import type { LogFilter, MapFocus } from '../stores/uiStore';
import styles from './LogPanel.module.css';
import { LOG_PREFIX, logLines, momentLines, repeatLabel, repeatTooltip } from './text';
import type { LogLine, LogPart } from './text';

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

/** Marks a highlight line, so it is not told apart by color alone. */
const HIGHLIGHT_MARK = '★';

/**
 * The log strip (docs/VISUAL-DESIGN.md §3.3): recent events from `simStore` as plain text,
 * newest at the bottom. It follows new lines while scrolled to the bottom and stays put when the
 * player has scrolled up to read. Supports category filters (`ETH-222`), adventurer filtering,
 * and clicking highlights to focus the map (`ETH-047`).
 */
export function LogPanel() {
  const events = useSimStore((s) => s.events);
  const chronicle = useSimStore((s) => s.chronicle);
  const names = useSimStore(
    useShallow((s) => Object.fromEntries((s.snapshot?.party ?? []).map((m) => [m.id, m.name])) as Record<number, string>),
  );
  const party = useMemo(
    () => Object.entries(names).map(([id, name]) => ({ id: Number(id) as EntityId, name })),
    [names],
  );
  const nameMap = useMemo(() => new Map<EntityId, string>(party.map((m) => [m.id, m.name])), [party]);
  const filter = useUiStore((s) => s.logFilter);
  const setFilter = useUiStore((s) => s.setLogFilter);
  const logActor = useUiStore((s) => s.logActor);
  const setLogActor = useUiStore((s) => s.setLogActor);
  const focusMap = useUiStore((s) => s.focusMap);
  const autoPaused = useUiStore((s) => s.autoPaused);
  const paused = useSimStore((s) => s.speed === 0);
  const activeActor = logActor !== null && nameMap.has(logActor) ? logActor : null;

  // The Highlights filter reads the run chronicle (ETH-120), which keeps the whole run's moments,
  // not the rolling event buffer. Category filters preserve ETH-073 repeat folding from logLines.
  const lines = useMemo(() => {
    const nameOf = (id: EntityId) => nameMap.get(id) ?? `#${id}`;
    const base =
      filter === 'highlights'
        ? momentLines(chronicle.entries, nameOf)
        : filter === 'all'
          ? logLines(events, nameOf)
          : logLines(events, nameOf).filter((line) => line.category === filter);
    return activeActor === null ? base : base.filter((line) => line.actors?.includes(activeActor) === true);
  }, [events, chronicle, nameMap, filter, activeActor]);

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
        <span role="status" className={styles.notice}>
          Auto-paused: {autoPaused}
        </span>
      )}
      {party.length > 1 && (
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
      <div role="group" aria-label="Log filter" className={styles.filters}>
        {LOG_FILTERS.map((f) => {
          const icon = FILTER_ICON[f];
          return (
            <Button key={f} variant="ghost" pressed={filter === f} onClick={() => setFilter(f)}>
              {icon !== undefined && <span aria-hidden="true">{icon} </span>}
              {FILTER_LABEL[f]}
            </Button>
          );
        })}
      </div>
    </>
  );

  const actorName = activeActor === null ? null : (nameMap.get(activeActor) ?? null);
  const emptyText =
    actorName !== null ? `No matching entries for ${actorName}.` : EMPTY_TEXT[filter];

  return (
    <Panel title="Log" className={styles.log} actions={actions}>
      {lines.length === 0 ? (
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
          {line.text}
        </button>
      ) : highlight ? (
        <span className={styles.moment} title={highlight.kind.label}>
          <span className="sr-only">Highlight: </span>
          <span aria-hidden="true">{HIGHLIGHT_MARK} </span>
          {line.text}
        </span>
      ) : (
        <span className={styles.text}>
          <Parts parts={line.parts} />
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

/** A sentence's parts, with each content mention as an `Explain` link. */
function Parts({ parts }: { parts: readonly LogPart[] }) {
  return parts.map((part, i) =>
    typeof part === 'string' ? (
      part
    ) : (
      <Explain key={i} id={part.ref}>
        {part.label}
      </Explain>
    ),
  );
}
