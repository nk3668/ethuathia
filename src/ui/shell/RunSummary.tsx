import { useEffect, useId, useRef, useState } from 'react';
import { CLASSES } from '../../content';
import { formatNumber } from '../../core';
import { FRAGMENTS, RENOWN, TROPHIES } from '../../sim';
import type { RunReport } from '../../sim';
import { Button, Tooltip } from '../kit';
import { nextStepHint } from '../prepare/hubSummary';
import type { CompareMember } from '../stats/PartyMetricsCompare';
import { useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { AutoRestart } from './AutoRestart';
import { REMATCH_TOOLTIP } from './RunOverBanner';
import styles from './RunSummary.module.css';
import { RunSummaryCurrencies } from './RunSummaryCurrencies';
import { RunSummaryDetails } from './RunSummaryDetails';
import { RunSummaryParty } from './RunSummaryParty';
import { Mastery, Unlocked } from './RunSummaryProgress';
import { Contracts, Discoveries, LostCharts, Moments } from './RunSummarySections';
import {
  contractsOf,
  currencyName,
  currencyRows,
  discoveriesOf,
  epitaph,
  cursedGearTurnsOf,
  fallenOf,
  momentsOf,
  OUTCOME_LOOK,
  partyOf,
  reportFromRecord,
  TURN_FORMAT,
  unlockLines,
  lostChartsOf,
} from './runSummaryText';

export { AutoRestart } from './AutoRestart';
export { REMATCH_TOOLTIP, RunOverBanner } from './RunOverBanner';

/**
 * The run summary modal (docs/VISUAL-DESIGN.md §6.2): the outcome and its cause, what the run
 * unlocked, the currency breakdown (earned at risk, lost to a wipe, banked) and its best moments
 * first; then each adventurer's fate, contracts, Mastery and discoveries, the folded floor and
 * combat details, an epitaph, and the way on: Continue to the Prepare screen, start the next run at
 * once with the same choices, Rematch the same seed (ETH-084), review the log, or let auto-restart
 * count down.
 */
export function RunSummary() {
  const report = useRunStore((s) => s.report);
  const open = useRunStore((s) => s.summaryOpen);
  const pastRun = useRunStore((s) => s.pastRun);
  // A past run opened from the run history (ETH-048) shows over everything, with only Close.
  if (pastRun !== null) return <SummaryDialog key={pastRun.run} report={reportFromRecord(pastRun)} run={pastRun.run} />;
  if (report === null || !open) return null;
  return <SummaryDialog report={report} />;
}

/** With `run`, the dialog shows that past run and only closes; without, the run that just ended. */
function SummaryDialog({ report, run }: { report: RunReport; run?: number }) {
  const titleId = useId();
  const next = useRef<HTMLButtonElement>(null);
  const setSummaryOpen = useRunStore((s) => s.setSummaryOpen);
  const showPastRun = useRunStore((s) => s.showPastRun);
  const startNext = useRunStore((s) => s.startNext);
  const rematch = useRunStore((s) => s.rematch);
  const past = run !== undefined;
  const metrics = useRunStore((s) => past ? null : s.finalMetrics);
  const close = () => (past ? showPastRun(null) : setSummaryOpen(false));
  const liveParty = useSimStore((s) => s.snapshot?.party);
  const recorded = partyOf(report);
  const party = recorded.length > 0 || past ? recorded.map((m) => ({ id: m.actor, name: m.name })) : liveParty;
  const openPrepare = useRunStore((s) => s.openPrepare);
  const look = OUTCOME_LOOK[report.end.outcome];
  const fallen = fallenOf(report);
  const cursedTurns = cursedGearTurnsOf(report);
  const found = discoveriesOf(report);
  const contracts = contractsOf(report);
  const charts = lostChartsOf(report);
  const moments = momentsOf(report);

  // Read while rendering: a past run is opened over the Stats window, which then goes inert.
  const [trigger] = useState(() => document.activeElement);
  useEffect(() => {
    next.current?.focus();
    return () => {
      if (past && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [past, trigger]);

  const profile = useProfileStore((s) => s.profile);
  const nextHint = past ? null : nextStepHint(profile);
  const rows = currencyRows(report);
  const unlocksCount = unlockLines(profile, run).length;
  const bankedKpis = rows.filter((r) => (r.key === RENOWN || r.key === TROPHIES || r.key === FRAGMENTS) && r.banked > 0);
  const compareParty: CompareMember[] = (party ?? []).map((m) => {
    const rec = recorded.find((r) => r.actor === m.id);
    const fell = fallen.find((f) => f.actor === m.id);
    const className = rec !== undefined && CLASSES.has(rec.classId) ? CLASSES.get(rec.classId).name : undefined;
    return { id: m.id, name: m.name, className, fallenDepth: fell?.depth };
  });

  return (
    <div className={styles.backdrop}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles.dialog}
        data-outcome={report.end.outcome}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      >
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            <span aria-hidden="true" className={styles.icon}>{look.icon}</span>
            {past ? `Run ${run} · ${look.title}` : look.title}
          </h2>
          <p className={styles.cause}>{report.end.cause}</p>
          <p className={styles.facts}>Floor {report.end.depth} reached · {TURN_FORMAT.format(report.result.turns)} turns</p>
          {(bankedKpis.length > 0 || unlocksCount > 0) && (
            <div className={styles.kpiStrip} aria-label="Run receipt">
              {bankedKpis.map((r) => (
                <span key={r.key} className={styles.kpiChip} data-currency={r.key}>+{formatNumber(r.banked)} {currencyName(r.key)}</span>
              ))}
              {unlocksCount > 0 && <span className={styles.kpiChip} data-accent="true">{unlocksCount} {unlocksCount === 1 ? 'unlock' : 'unlocks'}</span>}
            </div>
          )}
          {/* The goal line (ETH-227) goes here. */}
        </div>

        <div className={styles.body}>
          {/* The first screen: what opened, what was earned, what happened. */}
          <Unlocked run={run} />
          <RunSummaryCurrencies report={report} />
          <Moments moments={moments} party={party} />

          {party !== undefined && party.length > 0 && (
            <RunSummaryParty party={party} recorded={recorded} fallen={fallen} metrics={metrics} />
          )}
          {cursedTurns > 0 && (
            <p className={styles.facts}>Cursed gear was worn for {TURN_FORMAT.format(cursedTurns)} {cursedTurns === 1 ? 'turn' : 'turns'}.</p>
          )}
          <Contracts contracts={contracts} />
          <LostCharts charts={charts} outcome={report.end.outcome} />
          {!past && <Mastery />}
          <Discoveries found={found} />
          <RunSummaryDetails report={report} party={compareParty} metrics={metrics} />

          <p className={styles.epitaph}>{epitaph(report)}</p>
        </div>

        <div className={styles.footer}>
          {nextHint !== null && <p className={styles.nextHint}><span aria-hidden="true">✦ </span>{nextHint}</p>}
          {!past && <AutoRestart />}
          <div className={styles.actions}>
            {past ? (
              <Button ref={next} variant="primary" onClick={close}>Close</Button>
            ) : (
              <>
                <Button variant="ghost" onClick={close}>Review log</Button>
                <Tooltip content={REMATCH_TOOLTIP}><Button variant="secondary" onClick={rematch}>Rematch</Button></Tooltip>
                <Button variant="secondary" onClick={startNext}>Start next run</Button>
                <Button ref={next} variant="primary" onClick={openPrepare}>Continue</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
