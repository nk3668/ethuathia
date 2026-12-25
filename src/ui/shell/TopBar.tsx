import { Fragment } from 'react';
import type { ReactNode, Ref } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { DEITIES, DUNGEONS, GOLD_PER_TROPHY, ROUTE_TYPES, routeRewardText, routeRiskText, sendsRoused, VALUE_PER_TROPHY } from '../../content';
import { formatNumber } from '../../core';
import { CURRENCY_INFO } from '../../meta';
import type { CurrencyId } from '../../meta';
import { keyHint } from '../input/keymap';
import { Button, Tooltip } from '../kit';
import { inhabitantLines } from '../map/scene';
import { favorDeity, FRAGMENTS, PARTY_SIZE_BUDGET_STEP, RENOWN, returnSurgeParty, TROPHIES } from '../../sim';
import type { BranchSign, RewardAmounts } from '../../sim';
import { totalFavor, useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { MenuButton } from './MenuButton';
import { RENOWN_FORMULA_EXAMPLES, RENOWN_FORMULA_TEXT, WIPE_LOSS_PERCENT } from './runSummaryText';
import { FRAGMENTS_ICON, hasEarnedFragments } from './fragments';
import { SpeedControls } from './SpeedControls';
import { TopBarGoal } from './TopBarGoal';
import { contentName } from './text';
import { AutoPauseQuickMenu, EmergencyRetreat, QuickStance } from './TopBarControls';
import styles from './TopBar.module.css';

const TURN_FORMAT = new Intl.NumberFormat('en-US');

export interface TopBarProps {
  /** At narrow widths the side panel is a drawer, opened from a button here. */
  narrow: boolean;
  drawerOpen: boolean;
  drawerId: string;
  onToggleDrawer(): void;
  drawerButtonRef?: Ref<HTMLButtonElement>;
  /** At wide widths, whether the right side panel is currently collapsed. */
  sidePanelCollapsed?: boolean;
  onExpandSidePanel?(): void;
}

/**
 * The top bar (docs/VISUAL-DESIGN.md §3.1): currencies with the goal line under them on the left, run position in the centre,
 * and on the right the pause and speed control.
 */
export function TopBar({
  narrow,
  drawerOpen,
  drawerId,
  onToggleDrawer,
  drawerButtonRef,
  sidePanelCollapsed = false,
  onExpandSidePanel,
}: TopBarProps) {
  const screen = useRunStore((s) => s.screen);
  const sideKeys = keyHint({ type: 'toggleSidePanel' });
  return (
    <header className={styles.bar} data-narrow={narrow || undefined} aria-label="Top bar">
      {/* The goal line sits under the currencies: beside them it would push into the run position. */}
      <div className={styles.purse}>
        <Currencies />
        <TopBarGoal />
      </div>
      <div className={styles.center}>
        {screen === 'prepare' ? (
          <p className={styles.position}>Expedition camp</p>
        ) : (
          <>
            <RunPosition />
            <QuickStance narrow={narrow} />
            <EmergencyRetreat />
          </>
        )}
      </div>
      <div className={styles.end}>
        {screen === 'prepare' ? (
          <PrepareTopBarActions />
        ) : (
          <>
            <Possession />
            <AutoPauseQuickMenu narrow={narrow} />
            <SpeedControls />
            <MenuButton narrow={narrow} />
            {!narrow && sidePanelCollapsed && onExpandSidePanel !== undefined && (
              <Tooltip placement="bottom" content={`Show side panel.${sideKeys.hint ? ` ${sideKeys.hint}` : ''}`}>
                <Button
                  variant="ghost"
                  aria-label="Show side panel"
                  aria-keyshortcuts={sideKeys.keys || undefined}
                  onClick={onExpandSidePanel}
                >
                  <span aria-hidden="true">☰</span> Panels
                </Button>
              </Tooltip>
            )}
            {narrow && (
              <Button
                ref={drawerButtonRef}
                aria-expanded={drawerOpen}
                aria-controls={drawerId}
                aria-haspopup="dialog"
                onClick={onToggleDrawer}
              >
                <span aria-hidden="true">☰</span> Panels
              </Button>
            )}
          </>
        )}
      </div>
    </header>
  );
}

/** Camp-mode TopBar actions while on the Prepare Expedition Hub (ETH-384). */
function PrepareTopBarActions() {
  return (
    <>
      <Tooltip placement="bottom" content="Open the Codex (discovered entries and lore).">
        <Button variant="ghost" onClick={() => useUiStore.getState().setOpenWindow('codex')}>
          Codex
        </Button>
      </Tooltip>
      <Tooltip placement="bottom" content="View keyboard shortcuts (?).">
        <Button variant="ghost" aria-label="Keyboard shortcuts" onClick={() => useUiStore.getState().setHelpOpen(true)}>
          ?
        </Button>
      </Tooltip>
    </>
  );
}

const BANKED_NOTE = 'Banked: kept safe in town, never at risk.';

const AT_RISK_NOTE =
  `At risk: earned this run, not banked yet. A victory or a retreat banks all of it; ` +
  `a wipe loses ${WIPE_LOSS_PERCENT} of it (rounded in your disfavor) and banks the rest.`;

/** No at-risk amounts: before the first snapshot, or once the run has ended (the profile has banked it). */
const NO_RISK: Readonly<RewardAmounts> = {};

/**
 * The profile's banked currencies (meta `Profile.currencies`), and beside each, while a run goes
 * on, what this run has earned so far at risk (`snapshot.domains.run.atRisk`, ETH-023).
 */
function Currencies() {
  const renown = useProfileStore((s) => s.profile.currencies.renown);
  const trophies = useProfileStore((s) => s.profile.currencies.trophies);
  const fragments = useProfileStore((s) => s.profile.currencies.fragments);
  const earnedFragments = useProfileStore((s) => hasEarnedFragments(s.profile));
  const favor = useProfileStore(useShallow((s) => s.profile.currencies.favor));
  const atRisk = useSimStore((s) => {
    const run = s.snapshot?.domains.run;
    return run === undefined || run.end !== null ? NO_RISK : run.atRisk;
  });
  const favorAtRisk = Object.entries(atRisk).reduce((sum, [key, n]) => (favorDeity(key) === null ? sum : sum + n), 0);
  return (
    <ul className={styles.currencies} aria-label="Currencies">
      <Currency
        icon="♛"
        id="renown"
        tone={styles.renown}
        value={renown}
        atRisk={atRisk[RENOWN] ?? 0}
        detail={
          <>
            Formula: {RENOWN_FORMULA_TEXT}
            <br />
            {RENOWN_FORMULA_EXAMPLES}
          </>
        }
      />
      <Currency
        icon="☠"
        id="trophies"
        tone={styles.trophies}
        value={trophies}
        atRisk={atRisk[TROPHIES] ?? 0}
        detail={`Leftover gold converts on exit at ${GOLD_PER_TROPHY} gold = 1 Trophy, and carried items sell at ${VALUE_PER_TROPHY} value = 1 Trophy (after Omens; all lost on a wipe).`}
      />
      {(earnedFragments || (atRisk[FRAGMENTS] ?? 0) > 0) && (
        <Currency icon={FRAGMENTS_ICON} id="fragments" tone={styles.fragments} value={fragments} atRisk={atRisk[FRAGMENTS] ?? 0} />
      )}
      {(totalFavor(favor) > 0 || favorAtRisk > 0) && (
        <Currency
          icon="♨"
          id="favor"
          tone={styles.favor}
          value={totalFavor(favor)}
          atRisk={favorAtRisk}
          detail={<FavorBreakdown favor={favor} />}
        />
      )}
    </ul>
  );
}

/** Favor per deity, for the Favor tooltip. Shows the id for a deity with no content def yet. */
function FavorBreakdown({ favor }: { favor: Readonly<Record<string, number>> }) {
  const deities = Object.entries(favor).filter(([, n]) => n > 0);
  if (deities.length === 0) return <>No deity has granted you Favor yet.</>;
  return (
    <ul className={styles.breakdown}>
      {deities.map(([deity, n]) => (
        <li key={deity}>
          {DEITIES.has(deity) ? DEITIES.get(deity).name : deity}: {TURN_FORMAT.format(n)}
        </li>
      ))}
    </ul>
  );
}

interface CurrencyProps {
  icon: string;
  id: CurrencyId;
  tone: string | undefined;
  value: number;
  /** This run's earnings so far, not banked yet; 0 shows nothing. */
  atRisk: number;
  detail?: ReactNode;
}

function Currency({ icon, id, tone, value, atRisk, detail }: CurrencyProps) {
  const { name, about } = CURRENCY_INFO[id];
  return (
    <li>
      <Tooltip
        placement="bottom-start"
        content={
          <>
            <strong>
              {name}: {TURN_FORMAT.format(value)} banked
              {atRisk > 0 && <>, +{TURN_FORMAT.format(atRisk)} at risk</>}
            </strong>
            <br />
            {about}
            <br />
            {BANKED_NOTE}
            <br />
            {AT_RISK_NOTE}
            {detail !== undefined && (
              <>
                <br />
                {detail}
              </>
            )}
          </>
        }
      >
        <span tabIndex={0} className={styles.currency}>
          <span aria-hidden="true" className={tone}>
            {icon}
          </span>
          <span className="sr-only">{name}</span>
          <span className={styles.number}>{formatNumber(value)}</span>
          {atRisk > 0 && (
            <span className={styles.atRisk}>
              <span className="sr-only">, at risk: </span>+{formatNumber(atRisk)}
            </span>
          )}
        </span>
      </Tooltip>
    </li>
  );
}

/**
 * Who the player possesses (ETH-066), as a filled accent button that releases them: "◉ Mira ·
 * your move" while the run waits for a command. Nothing while the AI runs everyone.
 */
function Possession() {
  const member = useSimStore(
    useShallow((s) => {
      const m = s.snapshot?.party.find((p) => p.possessed && p.alive);
      return m === undefined ? null : { id: m.id, name: m.name, waiting: m.awaitingInput };
    }),
  );
  if (member === null) return null;
  const keys = keyHint({ type: 'togglePossession' });
  return (
    <Tooltip
      placement="bottom"
      content={
        <>
          <strong>Possessing {member.name}</strong>
          <br />
          {member.waiting ? 'The run waits for your command.' : 'Carrying out your command.'} Move or attack with WASD (Q/E/Z/C
          diagonals), the arrows or the numpad; Shift+1–9 or M casts abilities, R shoots, T throws, G picks up, &gt; and &lt; take
          the stairs, F uses what is in reach (a fountain underfoot), V consumes a nearby corpse, . or X waits. Gear and items are in their
          details, under Gear. Press ? for all keys.
          <br />
          Click to release {member.name} to the AI.
          {keys.hint && (
            <>
              <br />
              {keys.hint}
            </>
          )}
        </>
      }
    >
      <Button
        variant="primary"
        className={styles.possession}
        aria-keyshortcuts={keys.keys || undefined}
        data-possession
        onClick={() => useSimStore.getState().send({ type: 'release', actor: member.id })}
      >
        <span aria-hidden="true">◉ </span>
        {member.name}
        {member.waiting && <span className={styles.waiting}> · your move</span>}
        <span className="sr-only">, possessed. Release</span>
      </Button>
    </Tooltip>
  );
}

/**
 * "Floor 3 · Turn 4,812" (or "Floor 3/10 · Turn 4,812" once revealed) from the latest snapshot.
 * "No run" before the first snapshot.
 */
function RunPosition() {
  const depth = useSimStore((s) => s.snapshot?.floor.depth);
  const total = useSimStore((s) => s.snapshot?.domains.floors.depth);
  const deepest = useSimStore((s) => s.snapshot?.domains.floors.deepest);
  const turn = useSimStore((s) => s.snapshot?.turn);
  const partySize = useSimStore((s) => s.snapshot?.party.length ?? 1);
  const livingSize = useSimStore((s) => s.snapshot?.party.filter((m) => m.alive).length ?? 1);
  const stratum = useSimStore((s) => (s.snapshot === undefined || s.snapshot === null ? undefined : s.snapshot.domains.floors.strata[s.snapshot.floor.depth]));
  const dungeonId = useSimStore((s) => s.snapshot?.domains.floors.dungeonId);
  // Scouting's signs (ETH-417), as a string so a new snapshot with the same signs re-renders nothing.
  const ahead = useSimStore((s) => JSON.stringify(s.snapshot?.domains.floors.forkAhead ?? null));
  // Short Leash (ETH-067): the floor's time, as separate values so an unchanged one re-renders nothing.
  const leashLeft = useSimStore((s) => s.snapshot?.domains.floors.leash?.left);
  const leashLimit = useSimStore((s) => s.snapshot?.domains.floors.leash?.limit);
  const leashEvery = useSimStore((s) => s.snapshot?.domains.floors.leash?.every);
  const forkAhead = JSON.parse(ahead) as BranchSign[] | null;
  // A dungeon this side has no def for (a harness one) gets the plain wording.
  const roused = dungeonId !== undefined && DUNGEONS.has(dungeonId) && sendsRoused(DUNGEONS.get(dungeonId));
  if (depth === undefined || total === undefined || deepest === undefined || turn === undefined) {
    return <p className={styles.position}>No run</p>;
  }
  const route = stratum?.routeType !== undefined && ROUTE_TYPES.has(stratum.routeType) ? ROUTE_TYPES.get(stratum.routeType) : undefined;
  const leashLabel =
    leashLeft === undefined ? null : leashLeft > 0 ? `${TURN_FORMAT.format(leashLeft)} ${leashLeft === 1 ? 'turn' : 'turns'} left here` : 'Time is up: hunters are coming';
  const floorBase = total === null ? `Floor ${depth}` : `Floor ${depth}/${total}`;
  const floorLabel = stratum === undefined ? floorBase : `${floorBase} · ${stratum.name}`;
  const floorHeading = total === null ? `Floor ${depth}` : `Floor ${depth} of ${total}`;
  const floorAbout =
    total === null
      ? `The floor the map shows. Deepest reached: floor ${deepest}.`
      : `The floor the map shows, out of the dungeon\u2019s ${total} floors. Deepest reached: floor ${deepest}.`;
  return (
    <Tooltip
      placement="bottom"
      content={
        <>
          <strong>{floorHeading}</strong>
          <br />
          {floorAbout}
          <br />
          {stratum !== undefined && (
            <>
              <strong>{stratum.name}</strong>: {stratum.description}
              <br />
            </>
          )}
          {route !== undefined && (
            <>
              <strong>{route.name}</strong>. Risk: {routeRiskText(route)}. Reward: {routeRewardText(route)}.
              <br />
            </>
          )}
          {forkAhead !== null && (
            <>
              <strong>Below this stratum the stairs part</strong>:
              <br />
              {forkAhead.map((sign) => (
                <Fragment key={sign.stratum}>
                  {contentName(sign.stratum)}, by the {contentName(sign.routeType)}.
                  <br />
                  {inhabitantLines(sign).map((line) => (
                    <Fragment key={line}>
                      {line}
                      <br />
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </>
          )}
          {partySize > 1 && PARTY_SIZE_BUDGET_STEP > 0 && (
            <>
              Bigger parties meet more monsters: +{Math.round(PARTY_SIZE_BUDGET_STEP * 100)}% for each adventurer after the first (+
              {Math.round(PARTY_SIZE_BUDGET_STEP * 100 * (partySize - 1))}% for your party of {partySize}). Only the numbers and packs
              grow; no monster gets stronger.
              <br />
            </>
          )}
          {livingSize > 1 && (
            <>
              The climb out grows with the party: the surge after the contracts are done has{' '}
              {Math.round((returnSurgeParty(livingSize).countMul - 1) * 100)}% more monsters and{' '}
              {Math.round(returnSurgeParty(livingSize).templateBonus * 100)} points more variants for your {livingSize} living
              adventurers.{' '}
              {roused
                ? 'A few more of them are marked variants, and some are Roused: monsters of that floor, strengthened by how much deeper the party went.'
                : "No monster's base stats grow, but a few more of them are marked variants."}
              <br />
            </>
          )}
          {leashLimit !== undefined && leashEvery !== undefined && (
            <>
              <strong>Short Leash</strong>: each visit to this floor lasts {TURN_FORMAT.format(leashLimit)} turns. Then a hunting pack comes, and
              another every {leashEvery} turns. Going back to a floor starts its time again.
              <br />
            </>
          )}
          Turn {TURN_FORMAT.format(turn)}: game time since the run began.
        </>
      }
    >
      <p tabIndex={0} className={styles.position}>
        {floorLabel} · Turn {TURN_FORMAT.format(turn)}
        {leashLabel !== null && ` · ${leashLabel}`}
      </p>
    </Tooltip>
  );
}
