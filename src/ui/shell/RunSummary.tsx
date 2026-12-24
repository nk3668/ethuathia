import { useEffect, useId, useRef, useState } from 'react';
import { CLASSES, rankNumeral } from '../../content';
import { formatNumber } from '../../core';
import { CURRENCY_INFO, goldConversionText, itemSaleText, masteryOf, masteryProgress, masteryStepCost, multiplierText, OMEN_MULTIPLIER_TEXT } from '../../meta';
import { FRAGMENTS, RENOWN, TROPHIES } from '../../sim';
import type { RunReport } from '../../sim';
import { Button, Tooltip } from '../kit';
import { nextStepHint } from '../prepare/hubSummary';
import { ContributionBreakdown, UnattributedContribution } from '../stats/ContributionBreakdown';
import type { CompareMember } from '../stats/PartyMetricsCompare';
import { EMPTY_CONTRIBUTION } from '../stores/runMetrics';
import { useProfileStore } from '../stores/profileStore';
import { AUTO_RESTART_MS, useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { masteryBreakdown, masteryLine, MASTERY_HELP } from './masteryText';
import {
  CombatOverview,
  CurrencyRetainedBars,
  DescentTrack,
  RenownFormulaContent,
  RenownSourceBar,
  TrophiesFormulaContent,
} from './RunSummaryVisuals';
import { LogParts } from './LogParts';
import styles from './RunSummary.module.css';
import { SlotBadge } from './SlotBadge';
import {
  contractsOf,
  currencyName,
  currencyRows,
  discoveriesOf,
  epitaph,
  cursedGearTurnsOf,
  fallenOf,
  formatSuppliesSummary,
  goldConversionOf,
  itemSaleOf,
  lossNote,
  momentsOf,
  omensOf,
  OUTCOME_LOOK,
  partyOf,
  renownBreakdown,
  reportFromRecord,
  salvageOf,
  stashSaleOf,
  suppliesOf,
  talentBuildText,
  tierOpenText,
  unlockLines,
  lostChartsOf,
} from './runSummaryText';
import { contractRewardText, rewardText } from './logText/quests';
import { contentName, momentLine } from './text';

/** Turn counts in full, as in the top bar. */
const TURN_FORMAT = new Intl.NumberFormat('en-US');

/** Tooltip for the Rematch button (ETH-084): explains what repeats and what can still change. */
export const REMATCH_TOOLTIP =
  'Replay this dungeon with the same seed and your current upgrades and rules. The layout repeats, but outcomes may differ if upgrades or rules changed.';

/**
 * The run summary modal (docs/VISUAL-DESIGN.md §6.2): the outcome and its cause, each
 * adventurer's fate, the currency breakdown (earned at risk, lost to a wipe, banked), the Codex
 * discoveries, an epitaph, and the way on: Continue to the Prepare screen, start the next run at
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
  const records = useProfileStore((s) => s.profile.adventurers.records);
  const openPrepare = useRunStore((s) => s.openPrepare);
  const look = OUTCOME_LOOK[report.end.outcome];
  const fallen = fallenOf(report);
  const cursedTurns = cursedGearTurnsOf(report);
  const found = discoveriesOf(report);
  const contracts = contractsOf(report);
  const charts = lostChartsOf(report);
  const moments = momentsOf(report);
  const renown = renownBreakdown(report);
  const goldInfo = goldConversionOf(report);
  const itemInfo = itemSaleOf(report);
  const stashInfo = stashSaleOf(report);
  const salvageInfo = salvageOf(report);
  const suppliesInfo = suppliesOf(report);
  const omenInfo = omensOf(report);
  const renownSources =
    renown === null
      ? []
      : [
          renown.floors.length === 0 && (renown.turns > 0 || renown.contracts > 0 || renown.other > 0) ? 'Floor 1: 0' : null,
          renown.turns > 0 ? `Turns (${TURN_FORMAT.format(renown.turnCount)}): +${formatNumber(renown.turns)}` : null,
          renown.contracts > 0 ? `Contracts: +${formatNumber(renown.contracts)}` : null,
          renown.other > 0 ? `Modifiers & other: +${formatNumber(renown.other)}` : null,
        ].filter((line): line is string => line !== null);
  const showRenownBreakdown = renown !== null && (renown.floors.length > 0 || renownSources.length > 0);
  const maxFloorRenown = renown === null ? 0 : Math.max(1, ...renown.floors.map((f) => f.renown));
  const nameOf = (id: number) => party?.find((m) => m.id === id)?.name ?? 'Someone';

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
  const hasSettlement =
    omenInfo !== null || goldInfo !== null || itemInfo !== null || stashInfo !== null || salvageInfo !== null || suppliesInfo !== null;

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
          <div className={styles.kpiStrip} aria-label="Run receipt">
            <span className={styles.kpiChip}>Floor {report.end.depth}</span>
            <span className={styles.kpiChip}>{TURN_FORMAT.format(report.result.turns)} turns</span>
            {bankedKpis.map((r) => (
              <span key={r.key} className={styles.kpiChip} data-currency={r.key}>+{formatNumber(r.banked)} {currencyName(r.key)}</span>
            ))}
            {unlocksCount > 0 && <span className={styles.kpiChip} data-accent="true">{unlocksCount} {unlocksCount === 1 ? 'unlock' : 'unlocks'}</span>}
          </div>
        </div>

        <div className={styles.body}>
          <DescentTrack depth={report.end.depth} outcome={report.end.outcome} fallen={fallen} />
          {cursedTurns > 0 && (
            <p className={styles.facts}>Cursed gear was worn for {TURN_FORMAT.format(cursedTurns)} {cursedTurns === 1 ? 'turn' : 'turns'}.</p>
          )}

        {party !== undefined && party.length > 0 && (
          <section aria-label="The party">
            <h3 className={styles.heading}>The party</h3>
            <ul className={styles.partyGrid}>
              {party.map((m, slot) => {
                const fell = fallen.find((f) => f.actor === m.id);
                const recordId = recorded.find((r) => r.actor === m.id)?.recordId;
                const talents = talentBuildText(recordId === undefined ? undefined : records[recordId]?.talents);
                return (
                  <li key={m.id} className={styles.partyCard} data-fallen={fell !== undefined || undefined}>
                    <SlotBadge slot={slot + 1} /> <span className={styles.name}>{m.name}</span>{' '}
                    {fell === undefined ? <span>survived</span> : <span className={styles.fell}>✝ {fell.how} on floor {fell.depth}</span>}
                    {talents !== '' && <span> · Talents: {talents}</span>}
                    {metrics !== null && (
                      <details className={styles.contribution}>
                        <summary>Damage, healing and kills</summary>
                        <ContributionBreakdown value={metrics.byActor[m.id] ?? EMPTY_CONTRIBUTION} />
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
            {metrics !== null && <UnattributedContribution value={metrics.unattributed} />}
          </section>
        )}

        {metrics !== null && compareParty.length > 0 && (
          <CombatOverview party={compareParty} metrics={metrics} />
        )}

        {contracts.length > 0 && (
          <section aria-label="Contracts">
            <h3 className={styles.heading}>Contracts</h3>
            <ul className={styles.contractGrid}>
              {contracts.map((c) => (
                <li key={c.contract} className={styles.contractCard} data-complete={c.complete}>
                  <span className={styles.name}>{contentName(c.contract)}</span>{' '}
                  {c.complete ? (
                    <span>✔ complete · paid {rewardText(c.reward)}</span>
                  ) : (
                    <span className={styles.fell}>
                      ✘ not complete ·{' '}
                      {c.depthBonus === undefined ? `${rewardText(c.reward)} unpaid` : `unpaid: ${contractRewardText(c.reward, c.depthBonus)}`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {moments.length > 0 && (
          <section aria-label="Moments">
            <h3 className={styles.heading}>Moments</h3>
            <ul className={styles.timeline}>
              {moments.map((m, i) => (
                <li key={i} className={styles.timelineItem}>
                  <span className={styles.momentTurn}>Turn {TURN_FORMAT.format(m.turn)}</span> <LogParts parts={momentLine(m, i, nameOf, party).parts} plain />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Currencies">
          <h3 className={styles.heading}>Currencies</h3>
          <CurrencyRetainedBars rows={rows} />
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Currency</th>
                <th scope="col">Earned</th>
                <th scope="col">Lost in the wipe</th>
                <th scope="col">Banked</th>
              </tr>
            </thead>
            <tbody>
              {currencyRows(report).map((row) => (
                <tr key={row.key}>
                  <th scope="row">
                    {row.key === RENOWN ? (
                      <Tooltip content={<RenownFormulaContent />}>{currencyName(row.key)}</Tooltip>
                    ) : row.key === TROPHIES ? (
                      <Tooltip content={<TrophiesFormulaContent gold={goldInfo} items={itemInfo} salvage={salvageInfo} outcome={report.end.outcome} />}>
                        {currencyName(row.key)}
                      </Tooltip>
                    ) : row.key === FRAGMENTS ? (
                      <Tooltip content={CURRENCY_INFO.fragments.about}>{currencyName(row.key)}</Tooltip>
                    ) : (
                      currencyName(row.key)
                    )}
                  </th>
                  <td>{formatNumber(row.atRisk)}</td>
                  <td>{row.lost === 0 ? '–' : `−${formatNumber(row.lost)}`}</td>
                  <td>{formatNumber(row.banked)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {hasSettlement && (
            <div className={styles.settlementGrid}>
              {omenInfo !== null && (
                <p className={styles.goldLine} data-testid="summary-omens">
                  <Tooltip content={OMEN_MULTIPLIER_TEXT}>Omen multiplier</Tooltip>
                  {': '}
                  <span className={styles.goldTrophies}>{multiplierText(omenInfo.multiplier)}</span> (
                  {omenInfo.lines.map((o) => `${o.name} ${rankNumeral(o.rank)}`).join(', ')})
                </p>
              )}
              {goldInfo !== null && (
                <p className={styles.goldLine}>
                  <Tooltip content={goldConversionText(goldInfo.rate)}>
                    {report.end.outcome === 'wipe' ? 'Gold lost' : 'Gold converted'}
                  </Tooltip>
                  {': '}
                  {report.end.outcome === 'wipe' ? (
                    <span className={styles.goldLost}>{formatNumber(goldInfo.gold)} gold</span>
                  ) : (
                    <span>
                      {formatNumber(goldInfo.gold)} gold →{' '}
                      <span className={styles.goldTrophies}>
                        +{formatNumber(goldInfo.trophies)} {goldInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                      </span>
                      {goldInfo.bonus !== undefined && ` (+${goldInfo.bonus}% Smithy)`}
                    </span>
                  )}
                </p>
              )}
              {itemInfo !== null && (
                <p className={styles.goldLine}>
                  <Tooltip content={itemSaleText(itemInfo.rate)}>
                    {report.end.outcome === 'wipe' ? 'Items lost' : 'Items sold'}
                  </Tooltip>
                  {': '}
                  {report.end.outcome === 'wipe' ? (
                    <span className={styles.goldLost}>
                      {formatNumber(itemInfo.items)} {itemInfo.items === 1 ? 'item' : 'items'}
                    </span>
                  ) : (
                    <span>
                      {formatNumber(itemInfo.items)} {itemInfo.items === 1 ? 'item' : 'items'} →{' '}
                      <span className={styles.goldTrophies}>
                        +{formatNumber(itemInfo.trophies)} {itemInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                      </span>
                      {itemInfo.bonus !== undefined && ` (+${itemInfo.bonus}% Smithy)`}
                    </span>
                  )}
                </p>
              )}
              {stashInfo !== null && (
                <p className={styles.goldLine}>
                  <Tooltip content="The party stash is the one thing a wipe doesn’t lose: it is sold at half its value, and Omens do not multiply it.">Stash sold at half price</Tooltip>
                  {': '}
                  <span>
                    {formatNumber(stashInfo.items)} {stashInfo.items === 1 ? 'item' : 'items'} →{' '}
                    <span className={styles.goldTrophies}>
                      +{formatNumber(stashInfo.trophies)} {stashInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                    </span>
                  </span>
                </p>
              )}
              {salvageInfo !== null && (
                <p className={styles.goldLine}>
                  <Tooltip content="Field Salvage Kit broke plain gear down into scrap during the run. Salvage Trophies are at risk (25% lost on a wipe) and are not multiplied by Omens.">
                    Salvaged
                  </Tooltip>
                  {': '}
                  <span>
                    {formatNumber(salvageInfo.items)} {salvageInfo.items === 1 ? 'item' : 'items'} →{' '}
                    <span className={styles.goldTrophies}>
                      +{formatNumber(salvageInfo.trophies)} {salvageInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                    </span>{' '}
                    (at risk)
                  </span>
                </p>
              )}
              {suppliesInfo !== null && (
                <p className={styles.goldLine} data-testid="summary-supplies">
                  <Tooltip content="Unused packed supplies return to the pantry on victory or retreat. Dungeon finds bank up to pantry capacity; overflow sells for Trophies. Supplies carried by fallen adventurers or lost in a wipe do not return.">
                    Supplies
                  </Tooltip>
                  {': '}
                  <span>{formatSuppliesSummary(suppliesInfo)}</span>
                </p>
              )}
            </div>
          )}
          {showRenownBreakdown && renown !== null && (
            <div className={styles.renownBreakdown}>
              <div className={styles.breakdownHead}>
                <span>Renown breakdown</span>
                {renown.floors.length > 0 && <span className={styles.breakdownTotal}>Depth: +{formatNumber(renown.depth)}</span>}
              </div>
              {renown.floors.length > 0 && (
                <ul className={styles.floorList} aria-label="Renown per floor">
                  {renown.floors.map((f) => (
                    <li key={f.depth} className={styles.floorItem}>
                      <span className={styles.floorLabel}>Floor {f.depth}</span>
                      <span className={styles.floorBarTrack} aria-hidden="true">
                        <span
                          className={styles.floorBarFill}
                          style={{ width: `${Math.max(4, Math.round((f.renown / maxFloorRenown) * 100))}%` }}
                        />
                      </span>
                      <span className={styles.floorAmount}>+{formatNumber(f.renown)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <RenownSourceBar renown={renown} />
              {renownSources.length > 0 && <p className={styles.breakdownSources}>{renownSources.join(' · ')}</p>}
            </div>
          )}
          <p className={styles.note}>{lossNote(report.end.outcome)}</p>
        </section>

        {charts.length > 0 && (
          <section aria-label="Lost Charts">
            <h3 className={styles.heading}>Lost Charts</h3>
            <ul className={styles.list}>
              {charts.map((id) => (
                <li key={id}>
                  <span className={styles.name}>{contentName(id)}</span>{' '}
                  {report.end.outcome === 'wipe' ? <span className={styles.fell}>✘ lost in the wipe</span> : <span>✔ banked</span>}
                </li>
              ))}
            </ul>
            <p className={styles.note}>{report.end.outcome === 'wipe' ? 'They can be found again.' : 'The Cartographer will want them.'}</p>
          </section>
        )}

        {found.length > 0 && (
          <section aria-label="Codex discoveries">
            <details className={styles.discoveriesDetails} open={found.length <= 6}>
              <summary className={styles.discoveriesSummary}>Met this run ({found.length})</summary>
              <ul className={styles.discoveryChips}>
                {found.map((id) => (
                  <li key={id} className={styles.discoveryChip}>{contentName(id)}</li>
                ))}
              </ul>
            </details>
          </section>
        )}

        {!past && <Mastery />}

        <Unlocked run={run} />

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

/**
 * What the run added to each class's Mastery (ETH-087): one line per class in the party, with a
 * tooltip of the breakdown. The numbers are the snapshot `runStore` took when the run ended
 * (`masteryGainBanked`, read once the profile had banked it), so spending in Town afterwards, Field
 * Instructors included, never changes them. Only for the run that just ended.
 */
function Mastery() {
  const gains = useRunStore((s) => s.masteryGains);
  const profile = useProfileStore((s) => s.profile);
  if (gains.length === 0) return null;
  return (
    <section aria-label="Class Mastery">
      <h3 className={styles.heading}>Class Mastery</h3>
      <ul className={styles.masteryList}>
        {gains.map((gain) => {
          const prog = masteryProgress(masteryOf(profile, gain.classId).xp);
          const step = masteryStepCost(gain.levelAfter);
          const fillPct = Math.min(100, Math.round((prog.into / Math.max(1, step)) * 100));
          return (
            <li key={gain.classId} className={styles.masteryItem}>
              <Tooltip
                content={
                  <>
                    {masteryBreakdown(gain).map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                    <br />
                    {MASTERY_HELP}
                  </>
                }
              >
                <span tabIndex={0}>{masteryLine(gain)}</span>
              </Tooltip>
              <span className={styles.masteryTrack} aria-hidden="true">
                <span className={styles.masteryFill} style={{ width: `${fillPct}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * What this run's milestones opened (ETH-074), e.g. "Smithy: you reached floor 3". The profile
 * has already banked the run when the summary opens, so these are its latest unlocks. For a past
 * run (`run`, from the run history) they are the unlocks recorded under that run's number.
 */
function Unlocked({ run }: { run?: number }) {
  const profile = useProfileStore((s) => s.profile);
  const lines = unlockLines(profile, run);
  if (lines.length === 0) return null;
  return (
    <section aria-label="Unlocked">
      <h3 className={styles.heading}>Unlocked</h3>
      <ul className={styles.list}>
        {lines.map((line) => (
          <li key={line.id}>
            <span aria-hidden="true">🔓 </span>
            {line.reveals !== undefined ? (
              <>
                The {line.reveals.building} now offers <span className={styles.name}>{line.name}</span>: {line.why}.
              </>
            ) : line.tier === undefined ? (
              <>
                <span className={styles.name}>{line.name}</span> opens in town: {line.why}.
              </>
            ) : (
              <>
                <span className={styles.name}>{tierOpenText(line.tier)}</span>: {line.why}.
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The auto-restart toggle (mirrored in Options) and, while it counts down, a cancel button. */
export function AutoRestart() {
  const on = useProfileStore((s) => s.profile.settings.autoRestart);
  const updateSettings = useProfileStore((s) => s.updateSettings);
  const restartAt = useRunStore((s) => s.restartAt);
  const cancelRestart = useRunStore((s) => s.cancelRestart);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (restartAt === null) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [restartAt]);

  // `now` may predate the countdown until the first tick, so the count is capped at its length.
  const seconds =
    restartAt === null ? null : Math.min(AUTO_RESTART_MS / 1000, Math.max(0, Math.ceil((restartAt - now) / 1000)));
  return (
    <div className={styles.restart}>
      <label className={styles.toggle}>
        <input type="checkbox" checked={on} onChange={(e) => updateSettings({ autoRestart: e.currentTarget.checked })} />
        <span>Auto-restart</span>
      </label>
      {seconds !== null && (
        <>
          <span role="status" className={styles.countdown}>
            Next run in {seconds} s
          </span>
          <Button variant="ghost" onClick={cancelRestart}>
            Cancel
          </Button>
        </>
      )}
    </div>
  );
}

/** Over the map once a run has ended and the summary is closed: show it again, rematch, start the next run, or go to Prepare. */
export function RunOverBanner() {
  const report = useRunStore((s) => s.report);
  const open = useRunStore((s) => s.summaryOpen);
  const setSummaryOpen = useRunStore((s) => s.setSummaryOpen);
  const startNext = useRunStore((s) => s.startNext);
  const rematch = useRunStore((s) => s.rematch);
  const openPrepare = useRunStore((s) => s.openPrepare);
  if (report === null || open) return null;
  const look = OUTCOME_LOOK[report.end.outcome];
  return (
    <div className={styles.banner} data-slot="run-over">
      <span aria-hidden="true" className={styles.icon}>
        {look.icon}
      </span>
      <span className={styles.bannerText}>The run is over: {look.title.toLowerCase()}.</span>
      <Button variant="ghost" onClick={() => setSummaryOpen(true)}>
        Show summary
      </Button>
      <Tooltip content={REMATCH_TOOLTIP}>
        <Button variant="secondary" onClick={rematch}>
          Rematch
        </Button>
      </Tooltip>
      <Button variant="secondary" onClick={startNext}>
        Start next run
      </Button>
      <Button variant="primary" onClick={openPrepare}>
        Continue
      </Button>
    </div>
  );
}
