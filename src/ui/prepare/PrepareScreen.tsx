import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TACTICS } from '../../content';
import {
  availableClasses,
  effectiveSlotTalents,
  fallenRecords,
  masteryOf,
  masteryProgress,
  masteryStepCost,
  MAX_PARTY_SIZE,
  ownsTalentTrees,
  partySize,
  playablePicks,
  RANDOM_PICK,
  adventurerName,
  resolveSlots,
  rosterRecords,
  withoutBuild,
} from '../../meta';
import type { RunChoiceKey, RunChoices } from '../../meta';
import { defaultPicks } from '../../sim';
import { Button, Panel, Tabs, Tooltip } from '../kit';
import type { TabItem } from '../kit';
import { OptionsPanel } from '../shell/OptionsPanel';
import { OUTCOME_LOOK } from '../shell/runSummaryText';
import { SaveOptions } from '../shell/SaveOptions';
import { SlotBadge } from '../shell/SlotBadge';
import { GraveyardPanel } from '../stats/GraveyardPanel';
import { RosterPanel } from '../stats/RosterPanel';
import { StatsPanel } from '../stats/StatsPanel';
import { useUiStore } from '../stores/uiStore';
import { useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { TownPanel as MetaTownPanel } from '../town/TownPanel';
import { expeditionSummary, townReadyInfo, unspentTalentInfo } from './hubSummary';
import { classOptionLabel } from './components/attributePreview';
import { LaunchBar } from './LaunchBar';
import { RosterNotice } from './RosterNotice';
import styles from './PrepareScreen.module.css';
import { PREPARE_PANELS } from './registry';
import { BUILDS_COLUMNS, EMBARK_COLUMNS } from './types';
import type { PrepareBuildLinks, PrepareHubTab, PreparePanelDef } from './types';

const HUB_TAB_IDS: readonly PrepareHubTab[] = ['embark', 'builds', 'town', 'stats', 'roster', 'graveyard', 'options'];

function isHubTab(value: string): value is PrepareHubTab {
  return (HUB_TAB_IDS as readonly string[]).includes(value);
}

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

/**
 * The Prepare screen as a full-width Expedition Hub (CLAUDE.md §2, ETH-384,
 * docs/VISUAL-DESIGN.md §6.1): camp tabs above a pinned Launch Bar that keeps the expedition
 * summary, actionable nudges, and **Descend** visible at all times. Empty `Stats` and
 * `Graveyard` tabs stay hidden until they have content; the `Builds` tab shares one slot
 * switcher across Tactics and Talents and displays the active class's Mastery progress.
 * After a completed run with affordable or newly unlocked Town items, opens on `Town`.
 */
export function PrepareScreen() {
  const profile = useProfileStore((s) => s.profile);
  const updateRunChoices = useProfileStore((s) => s.updateRunChoices);
  const startNext = useRunStore((s) => s.startNext);
  const startError = useRunStore((s) => s.startError);
  const showPastRun = useRunStore((s) => s.showPastRun);
  const descend = useRef<HTMLButtonElement>(null);
  // Everything below reads slots resolved, so a named one shows its adventurer's own build (ETH-068).
  const choices = useMemo(
    () => ({ ...profile.prepare.choices, party: resolveSlots(profile, profile.prepare.choices.party) }),
    [profile],
  );
  const [tab, setTab] = useState<PrepareHubTab>(() => {
    // After an import the player stays where its outcome is reported (ETH-309).
    if (useUiStore.getState().justImported) return 'options';
    const p = useProfileStore.getState().profile;
    if (p.history.totals.runs === 0) return 'embark';
    const ready = townReadyInfo(p);
    return ready.fresh || ready.affordableCount > 0 ? 'town' : 'embark';
  });
  const [dismissedRun, setDismissedRun] = useState<number | null>(null);
  const [dismissedGuide, setDismissedGuide] = useState(false);
  const [activeSlot, setActiveSlot] = useState(0);
  const [linkedBuilds, setLinkedBuilds] = useState<PrepareBuildLinks>(() => new Map());

  const update = useCallback(
    <K extends RunChoiceKey>(key: K, value: RunChoices[K]) => updateRunChoices({ [key]: value } as Partial<RunChoices>),
    [updateRunChoices],
  );

  const unlinkBuildSlot = (slot: number) => {
    setLinkedBuilds((prev) => {
      if (!prev.has(slot)) return prev;
      const next = new Map(prev);
      next.delete(slot);
      return next;
    });
  };

  const openTab = useCallback((nextTab: PrepareHubTab, slot?: number) => {
    setTab(nextTab);
    if (slot !== undefined) setActiveSlot(slot);
  }, []);

  useEffect(() => descend.current?.focus(), []);

  const runs = profile.history.totals.runs;
  const lastRun = profile.history.recent[0];
  const hasFallen = fallenRecords(profile).length > 0;
  const hasRoster = rosterRecords(profile).length > 0;
  const unspent = unspentTalentInfo(profile, choices);
  const townReady = townReadyInfo(profile);
  const summary = expeditionSummary(profile, choices);
  const hasTalents = ownsTalentTrees(profile);
  const slotCount = Math.min(partySize(profile), MAX_PARTY_SIZE);
  const safeActiveSlot = Math.min(Math.max(0, activeSlot), Math.max(0, slotCount - 1));
  const classes = availableClasses(profile);

  const shown = PREPARE_PANELS.filter((p) => p.shown?.(profile, choices) ?? true);

  const renderPanel = (p: PreparePanelDef, singleSlot?: boolean) => (
    <Panel key={p.id} title={p.title} data-testid={`prepare-${p.id}`}>
      <p.Component
        profile={profile}
        choices={choices}
        update={update}
        linkedBuilds={linkedBuilds}
        setLinkedBuilds={setLinkedBuilds}
        unlinkBuildSlot={unlinkBuildSlot}
        activeSlot={safeActiveSlot}
        onSelectSlot={setActiveSlot}
        singleSlot={singleSlot}
        onOpenTab={openTab}
      />
    </Panel>
  );

  const embarkColumns = EMBARK_COLUMNS.map((c) => ({
    ...c,
    panels: shown.filter((p) => (p.tab ?? 'embark') === 'embark' && p.column === c.id),
  })).filter((c) => c.panels.length > 0);

  const buildsColumns = BUILDS_COLUMNS.map((c) => ({
    ...c,
    panels: shown.filter((p) => p.tab === 'builds' && p.column === c.id),
  })).filter((c) => c.panels.length > 0);

  const baseBuildsLabel = hasTalents ? 'Builds & Talents' : 'Builds';
  const buildsLabel =
    unspent.total > 0 ? (
      <Tooltip content={`${unspent.total} unspent talent ${unspent.total === 1 ? 'point' : 'points'} to assign.`}>
        <span className={styles.tabLabel}>
          {baseBuildsLabel}
          <span className={styles.tabBadge}>
            <span aria-hidden="true">{unspent.total} pts</span>
            <span className="sr-only"> ({unspent.total} unspent talent points)</span>
          </span>
        </span>
      </Tooltip>
    ) : (
      baseBuildsLabel
    );

  const townLabel = townReady.fresh ? (
    <Tooltip content="A building or upgrade tier just unlocked.">
      <span className={styles.tabLabel}>
        Town
        <span className={styles.tabBadgeAccent}>
          <span aria-hidden="true">New</span>
          <span className="sr-only"> (new unlock)</span>
        </span>
      </span>
    </Tooltip>
  ) : townReady.affordableCount > 0 ? (
    <Tooltip content={`${townReady.affordableCount} affordable ${townReady.affordableCount === 1 ? 'upgrade' : 'upgrades'} available in Town.`}>
      <span className={styles.tabLabel}>
        Town
        <span className={styles.tabBadge}>
          <span aria-hidden="true">{townReady.affordableCount}</span>
          <span className="sr-only"> ({townReady.affordableCount} affordable upgrades)</span>
        </span>
      </span>
    </Tooltip>
  ) : (
    'Town'
  );

  const activePick = choices.party.slots[safeActiveSlot] ?? RANDOM_PICK;
  const activeCls = activePick.classId === null ? undefined : classes.find((c) => c.id === activePick.classId);
  const activeName = adventurerName(profile, activePick);

  const buildsSlotBar = (
    <div className={styles.slotBarRow}>
      <div className={styles.slotSwitcher} role="group" aria-label="Party member builds">
        {Array.from({ length: slotCount }, (_, i) => {
          const pick = choices.party.slots[i] ?? RANDOM_PICK;
          const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
          const slotUnspent = unspent.bySlot[i] ?? 0;
          const subline =
            cls === undefined
              ? 'Class defaults'
              : (() => {
                  const base = defaultPicks(cls.id);
                  const own = playablePicks(profile, pick.tactics, {
                    classId: cls.id,
                    talents: effectiveSlotTalents(profile, cls.id, pick.talents),
                  });
                  return `${tacticName(own?.range ?? base.range)} · ${tacticName(own?.role ?? base.role)}`;
                })();
          return (
            <Button
              key={i}
              variant="secondary"
              className={styles.switcherButton}
              pressed={i === safeActiveSlot}
              onClick={() => setActiveSlot(i)}
            >
              <span className={styles.switcherTop}>
                <SlotBadge slot={i + 1} />
                <span className="sr-only">{i + 1}</span> {adventurerName(profile, pick) ?? (cls === undefined ? 'Random' : cls.name)}
                {slotUnspent > 0 ? ` (${slotUnspent} unspent)` : ''}
              </span>
              <span className={styles.switcherSub}>{subline}</span>
            </Button>
          );
        })}
      </div>
      <label className={styles.slotClassPicker} data-empty={activePick.classId === null ? 'true' : undefined}>
        <span className={styles.slotClassLabel}>Class</span>
        <select
          aria-label="Active slot class"
          value={activePick.classId ?? ''}
          disabled={activeName !== undefined}
          aria-describedby={activeName === undefined ? undefined : 'slot-class-fixed'}
          onChange={(e) => {
            const classId = e.currentTarget.value === '' ? null : e.currentTarget.value;
            const next = Array.from(
              { length: Math.max(choices.party.slots.length, safeActiveSlot + 1) },
              (_, j) => choices.party.slots[j] ?? RANDOM_PICK,
            );
            next[safeActiveSlot] = { ...withoutBuild(activePick), classId };
            update('party', { ...choices.party, slots: next });
            unlinkBuildSlot(safeActiveSlot);
          }}
        >
          <option value="">Random</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {classOptionLabel(cls, masteryOf(profile, cls.id).level)}
            </option>
          ))}
        </select>
      </label>
      {activeName !== undefined && (
        <span id="slot-class-fixed" className={styles.fixedNote}>
          {activeName} keeps their class.
        </span>
      )}
    </div>
  );
  const activeMasteryBar =
    hasTalents && activeCls !== undefined
      ? (() => {
          const m = masteryOf(profile, activeCls.id);
          const prog = masteryProgress(m.xp);
          const step = masteryStepCost(m.level);
          const pct = Math.min(100, Math.round((prog.into / Math.max(1, step)) * 100));
          const slotUnspent = unspent.bySlot[safeActiveSlot] ?? 0;
          return (
            <div className={styles.masteryBar} role="region" aria-label={`${activeCls.name} Class Mastery`}>
              <div className={styles.masteryHead}>
                <strong className={styles.masteryTitle}>
                  {activeCls.name} Mastery · Level {m.level}
                </strong>
                <span className={styles.masteryStats}>
                  {prog.into} / {step} XP · {slotUnspent} unspent of {m.points} {m.points === 1 ? 'pt' : 'pts'}
                </span>
              </div>
              <div
                role="meter"
                className={styles.masteryMeter}
                aria-label={`${activeCls.name} Mastery progress`}
                aria-valuemin={0}
                aria-valuemax={step}
                aria-valuenow={prog.into}
                aria-valuetext={`${prog.into} of ${step} XP`}
              >
                <span className={styles.masteryFill} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })()
      : null;

  const lastLook = lastRun === undefined ? null : OUTCOME_LOOK[lastRun.outcome];
  const showPostRunBanner =
    lastRun !== undefined &&
    lastLook !== null &&
    dismissedRun !== lastRun.run &&
    (townReady.fresh || townReady.affordableCount > 0 || unspent.total > 0);

  const postRunBanner = showPostRunBanner && (
    <div role="region" aria-label="Between runs" className={styles.postRunBanner}>
      <span className={styles.postRunText}>
        <span aria-hidden="true">{lastLook.icon} </span>
        Back from Run {lastRun.run} · {lastLook.title} (Floor {lastRun.deepestDepth})
      </span>
      <div className={styles.postRunActions}>
        {(townReady.fresh || townReady.affordableCount > 0) && (
          <Button variant="secondary" onClick={() => openTab('town')}>
            {townReady.fresh ? 'New in Town' : `Town (${townReady.affordableCount} ready)`}
          </Button>
        )}
        {unspent.total > 0 && (
          <Button variant="secondary" onClick={() => openTab('builds')}>
            Talents ({unspent.total} pts)
          </Button>
        )}
        <Button variant="ghost" onClick={() => showPastRun(lastRun)}>
          Summary
        </Button>
        <Button variant="ghost" aria-label="Dismiss" onClick={() => setDismissedRun(lastRun.run)}>
          <span aria-hidden="true">✕</span>
        </Button>
      </div>
    </div>
  );

  const totalBankedMasteryPoints = Object.keys(profile.mastery.classes).reduce(
    (sum, classId) => sum + masteryOf(profile, classId).points,
    0,
  );
  const talentsLockedCallout = !hasTalents && (
    <section role="region" aria-label="Talent trees locked" className={styles.talentsLockedCard}>
      <h3 className={styles.talentsLockedTitle}>
        <span aria-hidden="true">🔒 </span>
        Class Talent Trees
      </h3>
      <p className={styles.talentsLockedText}>
        Unlock Class Talent Trees by buying <strong>Training Grounds</strong> in the Guild Hall (Tier I, after{' '}
        <strong>Field Instructors</strong>). Mastery XP already banks from every run so your points will be waiting.
      </p>
      {totalBankedMasteryPoints > 0 && (
        <p className={styles.talentsLockedPoints}>
          You already have {totalBankedMasteryPoints} Mastery{' '}
          {totalBankedMasteryPoints === 1 ? 'point' : 'points'} banked.
        </p>
      )}
      <div className={styles.talentsLockedActions}>
        <Button variant="secondary" onClick={() => openTab('town')}>
          Open Guild Hall →
        </Button>
      </div>
    </section>
  );

  const firstRunGuide = runs === 0 && !dismissedGuide && (
    <section role="region" aria-label="How a run works" className={styles.guideBanner}>
      <div className={styles.guideHead}>
        <h2 className={styles.guideTitle}>How a run works</h2>
        <Button variant="ghost" aria-label="Dismiss guide" onClick={() => setDismissedGuide(true)}>
          <span aria-hidden="true">✕</span>
        </Button>
      </div>
      <ol className={styles.guideSteps}>
        <li className={styles.guideStep}>
          <span className={styles.guideNum} aria-hidden="true">1</span>
          <span>Pick a hero (or leave Random) and press <strong>Descend</strong>.</span>
        </li>
        <li className={styles.guideStep}>
          <span className={styles.guideNum} aria-hidden="true">2</span>
          <span>Your party explores on its own — adjust speed (1–5), tweak tactics, or press <strong>P</strong> to take direct control.</span>
        </li>
        <li className={styles.guideStep}>
          <span className={styles.guideNum} aria-hidden="true">3</span>
          <span>Walk out to bank Renown &amp; Trophies, then spend them in <strong>Town</strong> for permanent upgrades.</span>
        </li>
      </ol>
    </section>
  );

  const items: TabItem[] = [
    {
      id: 'embark',
      label: 'Embark',
      content: (
        <div className={styles.embarkWrap}>
          {firstRunGuide}
          {postRunBanner}
          <div className={styles.embarkColumns}>
            {embarkColumns.map((c) => (
              <div key={c.id} className={styles.column} role="group" aria-label={c.label}>
                <h2 className={styles.columnLabel}>{c.label}</h2>
                {c.panels.map((p) => renderPanel(p))}
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: 'builds',
      label: buildsLabel,
      content: (
        <div className={hasTalents ? styles.buildsWrapWide : styles.narrowWrap}>
          {buildsSlotBar}
          {activeMasteryBar}
          <div className={hasTalents ? styles.buildsColumns : styles.buildsSingleColumn}>
            {buildsColumns.map((c) => (
              <div key={c.id} className={styles.column} role="group" aria-label={c.label}>
                <h2 className={styles.columnLabel}>{c.label}</h2>
                {c.panels.map((p) => renderPanel(p, true))}
              </div>
            ))}
          </div>
          {talentsLockedCallout}
        </div>
      ),
    },
    {
      id: 'town',
      label: townLabel,
      content: (
        <div className={styles.townWrap}>
          <MetaTownPanel hidePurse onOpenTab={openTab} />
        </div>
      ),
    },
    ...(runs > 0
      ? [
          {
            id: 'stats',
            label: 'Stats',
            content: (
              <div className={styles.narrowWrap}>
                <StatsPanel />
              </div>
            ),
          },
        ]
      : []),
    ...(hasRoster
      ? [
          {
            id: 'roster',
            label: 'Roster',
            content: (
              <div className={styles.townWrap}>
                <RosterPanel />
              </div>
            ),
          },
        ]
      : []),
    ...(hasFallen
      ? [
          {
            id: 'graveyard',
            label: 'Graveyard',
            content: (
              <div className={styles.narrowWrap}>
                <GraveyardPanel />
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'options',
      label: 'Options',
      content: (
        <div className={styles.narrowWrap}>
          <OptionsPanel />
          <SaveOptions />
        </div>
      ),
    },
  ];

  const effectiveTab: PrepareHubTab = items.some((i) => i.id === tab) ? tab : 'embark';

  return (
    <section className={styles.screen} aria-labelledby="prepare-title">
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1 id="prepare-title" className={styles.title}>
            {runs === 0 ? 'Prepare your first descent' : 'Prepare the next run'}
          </h1>
          <p className={styles.lead}>
            {runs === 0
              ? 'Your party explores on its own. Pick a class or leave Random, then press Descend.'
              : 'Set your party and expedition, upgrade in Town, and descend when ready.'}
          </p>
        </div>
        {lastRun !== undefined && lastLook !== null && (
          <Tooltip placement="bottom" content={`Reopen the summary from Run ${lastRun.run}.`}>
            <Button variant="ghost" className={styles.lastRun} onClick={() => showPastRun(lastRun)}>
              <span aria-hidden="true">{lastLook.icon} </span>
              Last run: {lastLook.title} · Floor {lastRun.deepestDepth}
            </Button>
          </Tooltip>
        )}
      </header>
      {startError !== null && (
        <p role="alert" className={styles.error}>
          <span aria-hidden="true">✕ </span>
          The run could not start: {startError}
        </p>
      )}
      <RosterNotice />
      <Tabs
        label="Expedition camp"
        value={effectiveTab}
        onChange={(id) => {
          if (isHubTab(id)) setTab(id);
        }}
        className={styles.hubTabs}
        items={items}
      />
      <LaunchBar
        summary={summary}
        unspent={unspent}
        townReady={townReady}
        activeTab={effectiveTab}
        descendRef={descend}
        onOpenTab={openTab}
        onDescend={startNext}
      />
    </section>
  );
}
