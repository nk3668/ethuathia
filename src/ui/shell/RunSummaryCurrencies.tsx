/**
 * The run summary's money: the Earned / Lost / Banked table, the settlement lines (Omens, gold,
 * items, stash, salvage, supplies) and the Renown breakdown.
 */
import { rankNumeral } from '../../content';
import { formatNumber } from '../../core';
import { CURRENCY_INFO, goldConversionText, itemSaleText, multiplierText, OMEN_MULTIPLIER_TEXT } from '../../meta';
import { FRAGMENTS, RENOWN, TROPHIES } from '../../sim';
import type { RunReport } from '../../sim';
import { Tooltip } from '../kit';
import styles from './RunSummary.module.css';
import own from './RunSummaryCurrencies.module.css';
import {
  currencyName,
  currencyRows,
  formatSuppliesSummary,
  goldConversionOf,
  itemSaleOf,
  lossNote,
  omensOf,
  renownBreakdown,
  salvageOf,
  stashSaleOf,
  suppliesOf,
  TURN_FORMAT,
} from './runSummaryText';
import { CurrencyRetainedBars, RenownFormulaContent, RenownSourceBar, TrophiesFormulaContent } from './RunSummaryVisuals';

export function RunSummaryCurrencies({ report }: { readonly report: RunReport }) {
  const rows = currencyRows(report);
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
  const hasSettlement =
    omenInfo !== null || goldInfo !== null || itemInfo !== null || stashInfo !== null || salvageInfo !== null || suppliesInfo !== null;

  return (
    <section aria-label="Currencies">
      <h3 className={styles.heading}>Currencies</h3>
      <CurrencyRetainedBars rows={rows} />
      <table className={own.table}>
        <thead>
          <tr>
            <th scope="col">Currency</th>
            <th scope="col">Earned</th>
            <th scope="col">Lost in the wipe</th>
            <th scope="col">Banked</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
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
        <div className={own.settlementGrid}>
          {omenInfo !== null && (
            <p className={own.goldLine} data-testid="summary-omens">
              <Tooltip content={OMEN_MULTIPLIER_TEXT}>Omen multiplier</Tooltip>
              {': '}
              <span className={own.goldTrophies}>{multiplierText(omenInfo.multiplier)}</span> (
              {omenInfo.lines.map((o) => `${o.name} ${rankNumeral(o.rank)}`).join(', ')})
            </p>
          )}
          {goldInfo !== null && (
            <p className={own.goldLine}>
              <Tooltip content={goldConversionText(goldInfo.rate)}>
                {report.end.outcome === 'wipe' ? 'Gold lost' : 'Gold converted'}
              </Tooltip>
              {': '}
              {report.end.outcome === 'wipe' ? (
                <span className={own.goldLost}>{formatNumber(goldInfo.gold)} gold</span>
              ) : (
                <span>
                  {formatNumber(goldInfo.gold)} gold →{' '}
                  <span className={own.goldTrophies}>
                    +{formatNumber(goldInfo.trophies)} {goldInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                  </span>
                  {goldInfo.bonus !== undefined && ` (+${goldInfo.bonus}% Smithy)`}
                </span>
              )}
            </p>
          )}
          {itemInfo !== null && (
            <p className={own.goldLine}>
              <Tooltip content={itemSaleText(itemInfo.rate)}>
                {report.end.outcome === 'wipe' ? 'Items lost' : 'Items sold'}
              </Tooltip>
              {': '}
              {report.end.outcome === 'wipe' ? (
                <span className={own.goldLost}>
                  {formatNumber(itemInfo.items)} {itemInfo.items === 1 ? 'item' : 'items'}
                </span>
              ) : (
                <span>
                  {formatNumber(itemInfo.items)} {itemInfo.items === 1 ? 'item' : 'items'} →{' '}
                  <span className={own.goldTrophies}>
                    +{formatNumber(itemInfo.trophies)} {itemInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                  </span>
                  {itemInfo.bonus !== undefined && ` (+${itemInfo.bonus}% Smithy)`}
                </span>
              )}
            </p>
          )}
          {stashInfo !== null && (
            <p className={own.goldLine}>
              <Tooltip content="The party stash is the one thing a wipe doesn’t lose: it is sold at half its value, and Omens do not multiply it.">Stash sold at half price</Tooltip>
              {': '}
              <span>
                {formatNumber(stashInfo.items)} {stashInfo.items === 1 ? 'item' : 'items'} →{' '}
                <span className={own.goldTrophies}>
                  +{formatNumber(stashInfo.trophies)} {stashInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                </span>
              </span>
            </p>
          )}
          {salvageInfo !== null && (
            <p className={own.goldLine}>
              <Tooltip content="Field Salvage Kit broke plain gear down into scrap during the run. Salvage Trophies are at risk (25% lost on a wipe) and are not multiplied by Omens.">
                Salvaged
              </Tooltip>
              {': '}
              <span>
                {formatNumber(salvageInfo.items)} {salvageInfo.items === 1 ? 'item' : 'items'} →{' '}
                <span className={own.goldTrophies}>
                  +{formatNumber(salvageInfo.trophies)} {salvageInfo.trophies === 1 ? 'Trophy' : 'Trophies'}
                </span>{' '}
                (at risk)
              </span>
            </p>
          )}
          {suppliesInfo !== null && (
            <p className={own.goldLine} data-testid="summary-supplies">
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
        <div className={own.renownBreakdown}>
          <div className={own.breakdownHead}>
            <span>Renown breakdown</span>
            {renown.floors.length > 0 && <span className={own.breakdownTotal}>Depth: +{formatNumber(renown.depth)}</span>}
          </div>
          {renown.floors.length > 0 && (
            <ul className={own.floorList} aria-label="Renown per floor">
              {renown.floors.map((f) => (
                <li key={f.depth} className={own.floorItem}>
                  <span className={own.floorLabel}>Floor {f.depth}</span>
                  <span className={own.floorBarTrack} aria-hidden="true">
                    <span
                      className={own.floorBarFill}
                      style={{ width: `${Math.max(4, Math.round((f.renown / maxFloorRenown) * 100))}%` }}
                    />
                  </span>
                  <span className={own.floorAmount}>+{formatNumber(f.renown)}</span>
                </li>
              ))}
            </ul>
          )}
          <RenownSourceBar renown={renown} />
          {renownSources.length > 0 && <p className={own.breakdownSources}>{renownSources.join(' · ')}</p>}
        </div>
      )}
      <p className={styles.note}>{lossNote(report.end.outcome)}</p>
    </section>
  );
}
