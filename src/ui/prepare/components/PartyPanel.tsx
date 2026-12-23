/**
 * The party panel (CLAUDE.md §2, step 1; ETH-384): one row per party slot the Guild Hall allows,
 * each with class/race/stamp picks, slot color badge, structured stat chips, kit/trait line,
 * current tactics summary, and quick jumps to the Builds tab. Locked slots collapse into one
 * summary row pointing to Town.
 */
import { useState } from 'react';
import type { CSSProperties } from 'react';
import {
  CAPACITY_INFO,
  CLASSES,
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  gearSlots,
  isStampId,
  isTwoHanded,
  ITEMS,
  LOADOUTS,
  STAMP_IDS,
  STAMPS,
  TACTICS,
  tacticsOn,
  weaponRange,
} from '../../../content';
import type { ClassDef, LoadoutDef, StampId } from '../../../content';
import {
  availableClasses,
  availableRaces,
  effectiveSlotTalents,
  formatSkippedOptions,
  isShippedLoadoutId,
  isTacticAvailable,
  masteryOf,
  MAX_PARTY_SIZE,
  ownsStamps,
  ownsTalentTrees,
  partyLoadoutById,
  partySize,
  playablePicks,
  pointsSpent,
  RANDOM_PICK,
  savedPartyLoadouts,
  upgradeStartConfig,
  withOptIns,
  withoutBuild,
} from '../../../meta';
import type { PartyLoadoutRecord, RecruitPick } from '../../../meta';
import { defaultPicks, kitIdsFor, startingPicks, weaponKindForRange } from '../../../sim';
import { Explain } from '../../codex/Explain';
import { Button, Tooltip } from '../../kit';
import { cx } from '../../kit/cx';
import { PARTY_HUES } from '../../map/glyphs';
import { lockText, optionLabel, sortTacticOptions } from '../../tactics/optionInfo';
import { applyPreparePartyLoadout } from '../loadoutApply';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';
import { classOptionLabel, raceOptionLabel, slotPreviewParts } from './attributePreview';

const RANDOM = '';

/** " (ranged, 6 tiles, two-handed)" for a ranged or two-handed weapon in a kit, in words (ETH-208); empty for anything else. */
function handsText(id: string): string {
  if (!ITEMS.has(id)) return '';
  const item = ITEMS.get(id);
  const range = weaponRange(item);
  const parts = [...(range === undefined ? [] : ['ranged', `${range} tiles`]), ...(isTwoHanded(item) ? ['two-handed'] : [])];
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

export function PartyPanel({ profile, choices, update, setLinkedBuilds, unlinkBuildSlot, onOpenTab }: PreparePanelProps) {
  const size = partySize(profile);
  const classes = availableClasses(profile);
  const races = availableRaces(profile);
  const slots = choices.party.slots;
  const stamps = ownsStamps(profile);
  const showTalents = ownsTalentTrees(profile);
  const start = upgradeStartConfig(withOptIns(profile, choices.optIns));
  const stanceId = choices.party.stance ?? DEFAULT_STANCE;
  const formationName = tacticName(choices.party.formation ?? DEFAULT_FORMATION);
  const lockedCount = Math.max(0, MAX_PARTY_SIZE - size);
  const stanceOptions = tacticsOn('stance');
  const savedLoadouts = savedPartyLoadouts(profile);
  const starterLoadouts = LOADOUTS.all();
  const defaultLoadoutId = savedLoadouts[0]?.id ?? starterLoadouts[0]?.id ?? '';
  const [selectedLoadoutId, setSelectedLoadoutId] = useState<string>(defaultLoadoutId);
  const [loadoutStatus, setLoadoutStatus] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const effectiveLoadoutId = partyLoadoutById(profile, selectedLoadoutId) !== undefined ? selectedLoadoutId : defaultLoadoutId;
  const selectedLoadout = partyLoadoutById(profile, effectiveLoadoutId);
  const selectedLoadoutHint = (() => {
    if (selectedLoadout === undefined) return 'Apply a starter or saved party loadout.';
    if (isShippedLoadoutId(selectedLoadout.id)) return (selectedLoadout as LoadoutDef).description;
    const rec = selectedLoadout as PartyLoadoutRecord;
    const squad =
      rec.roster !== undefined && rec.roster.length > 0
        ? `Squad: ${rec.roster.map((r) => (r.classId !== null && CLASSES.has(r.classId) ? CLASSES.get(r.classId).name : 'Random')).join(', ')} · `
        : '';
    return `${squad}${tacticName(rec.stance)} · ${tacticName(rec.formation)} · ${rec.slots.length} ${rec.slots.length === 1 ? 'slot' : 'slots'}`;
  })();

  const applySelectedLoadout = () => {
    if (selectedLoadout === undefined) return;
    const slotClasses = Array.from({ length: Math.min(size, MAX_PARTY_SIZE) }, (_, i) => {
      const pick = slots[i] ?? RANDOM_PICK;
      return pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
    });
    const res = applyPreparePartyLoadout({
      profile,
      party: choices.party,
      loadout: selectedLoadout,
      slotCount: Math.min(size, MAX_PARTY_SIZE),
      slotClasses,
      update,
      setLinkedBuilds,
    });
    const skippedText = formatSkippedOptions(
      res.skipped,
      slotClasses.map((cls, i) => (cls === undefined ? `Slot ${i + 1}` : `Slot ${i + 1} (${cls.name})`)),
    );
    const parts = [`Applied "${selectedLoadout.name}".`];
    if (res.note !== undefined && res.note !== '') parts.push(res.note);
    if (skippedText !== '') parts.push(`⚠ Skipped: ${skippedText}.`);
    setLoadoutStatus({ tone: skippedText !== '' ? 'warn' : 'ok', text: parts.join(' ') });
  };

  const setStance = (nextStance: string) => {
    const { stance: _old, ...rest } = choices.party;
    void _old;
    update('party', nextStance === DEFAULT_STANCE ? rest : { ...rest, stance: nextStance });
  };

  const kitText = (cls: ClassDef | undefined, stamp: StampId | undefined, ownRange: string | undefined): string | undefined => {
    if (cls?.kit === undefined) return undefined;
    if (!start.kitTier && !start.kitEnchant && start.trinket !== true && !stamps) return undefined;
    const ids = kitIdsFor(cls.id, { tier: start.kitTier, trinket: start.trinket });
    const isMain = (id: string) => ITEMS.has(id) && gearSlots(ITEMS.get(id)).includes('mainHand');
    // The weapon worn is the one the slot's Range pick wants, as `createRun` gives the kit; the other kind rides in the pack.
    const wield = weaponKindForRange(startingPicks(cls.id, {}, ownRange === undefined ? {} : { range: ownRange }).range) ?? 'melee';
    const mains = ids.filter(isMain);
    const wornMain = mains.length > 1 ? (mains.find((id) => (weaponRange(ITEMS.get(id)) !== undefined ? 'ranged' : 'melee') === wield) ?? mains[0]) : mains[0];
    const weaponIdx = ids.findIndex((id) => id === wornMain);
    const defenseIdx = ids.findIndex((id) => ITEMS.has(id) && ITEMS.get(id).category === 'armor');
    return ids
      .map((id, idx) => {
        const name = ITEMS.has(id) ? ITEMS.get(id).name : id;
        const plus = (idx === weaponIdx && start.kitEnchant?.includes('weapon') === true) || (idx === defenseIdx && start.kitEnchant?.includes('defense') === true);
        const marked = stamps && stamp !== undefined && ((idx === weaponIdx && STAMPS[stamp].piece === 'weapon') || (idx === defenseIdx && STAMPS[stamp].piece === 'defense'));
        return `${name}${plus ? ' +1' : ''}${marked ? ` (${stamp})` : ''}${handsText(id)}`;
      })
      .join(', ');
  };

  const setSlot = (i: number, pick: RecruitPick) => {
    const next = Array.from({ length: Math.max(slots.length, i + 1) }, (_, j) => slots[j] ?? RANDOM_PICK);
    next[i] = pick;
    update('party', { ...choices.party, slots: next });
  };

  return (
    <>
      <p className={styles.note}>
        {size === 1 ? 'One adventurer descends.' : `${size} adventurers descend together.`} Anything left on Random is a
        new recruit with a random name.
      </p>
      <div className={styles.partyLoadoutRow} role="region" aria-label="Quick party loadout">
        <div className={styles.partyLoadoutControls}>
          <label className={styles.label} htmlFor="embark-party-loadout">
            Loadout
          </label>
          <select
            id="embark-party-loadout"
            aria-label="Party loadout"
            className={styles.partyLoadoutSelect}
            value={effectiveLoadoutId}
            onChange={(e) => {
              setSelectedLoadoutId(e.currentTarget.value);
              setLoadoutStatus(null);
            }}
          >
            {savedLoadouts.length > 0 && (
              <optgroup label="Saved loadouts">
                {savedLoadouts.map((rec) => (
                  <option key={rec.id} value={rec.id}>
                    {rec.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Starter loadouts">
              {starterLoadouts.map((def) => (
                <option key={def.id} value={def.id}>
                  {def.name}
                </option>
              ))}
            </optgroup>
          </select>
          <Tooltip content={selectedLoadoutHint}>
            <Button
              variant="secondary"
              disabledReason={selectedLoadout === undefined ? 'Select a loadout first.' : null}
              onClick={applySelectedLoadout}
            >
              Apply
            </Button>
          </Tooltip>
        </div>
        {loadoutStatus !== null && (
          <p role="status" className={styles.partyLoadoutStatus} data-tone={loadoutStatus.tone}>
            {loadoutStatus.text}
          </p>
        )}
      </div>
      <div className={styles.partyMetaRow}>
        <div className={styles.partyStanceControls}>
          <label className={styles.inlineField}>
            <span className={styles.label}>Stance</span>
            <select
              aria-label="Party stance"
              value={stanceId}
              onChange={(e) => setStance(e.currentTarget.value)}
            >
              {sortTacticOptions(stanceOptions, (def) => def.id !== stanceId && !isTacticAvailable(profile, def.id)).map((def) => {
                const locked = def.id !== stanceId && !isTacticAvailable(profile, def.id);
                return (
                  <option key={def.id} value={def.id} disabled={locked} title={locked ? lockText(def.id) : def.description}>
                    {optionLabel(def, locked, null)}
                  </option>
                );
              })}
            </select>
          </label>
          <span className={styles.note}>
            Formation: <strong>{formationName}</strong>
          </span>
        </div>
        {onOpenTab !== undefined && (
          <Tooltip content="Adjust party stance, formation, tactics loadouts, and talent trees.">
            <Button variant="ghost" onClick={() => onOpenTab('builds')}>
              Edit builds
            </Button>
          </Tooltip>
        )}
      </div>
      <ol className={styles.slots}>
        {Array.from({ length: size }, (_, i) => {
          const pick = slots[i] ?? RANDOM_PICK;
          const selectedClass = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
          const selectedRace = pick.raceId === null ? undefined : races.find((r) => r.id === pick.raceId);
          const effectiveStamp = isStampId(pick.stamp) ? pick.stamp : selectedClass?.stamp;
          const parts = slotPreviewParts(selectedClass, selectedRace, kitText(selectedClass, effectiveStamp, pick.tactics?.range));
          const classMastery = selectedClass === undefined ? undefined : masteryOf(profile, selectedClass.id);
          const effectiveTalents = selectedClass === undefined ? undefined : effectiveSlotTalents(profile, selectedClass.id, pick.talents);
          const talentCount = selectedClass !== undefined && showTalents ? pointsSpent(effectiveTalents ?? {}) : undefined;
          const unspent = Math.max(0, (classMastery?.points ?? 0) - (talentCount ?? 0));
          const talentParts = [
            ...(talentCount === undefined
              ? showTalents && selectedClass === undefined
                ? ['Talents rolled when you descend']
                : []
              : [`Talents ${talentCount}/${classMastery?.points ?? 0}${unspent > 0 ? ` (${unspent} unspent)` : ''}`]),
            ...((classMastery?.overflowHp ?? 0) > 0 ? [`+${classMastery?.overflowHp} HP Mastery`] : []),
          ];

          const detailParts = [
            ...(parts.kit !== null ? [`Kit: ${parts.kit}`] : []),
            ...(parts.supplies !== null ? [`Supplies: ${parts.supplies}`] : []),
            ...parts.traits,
            ...talentParts,
          ];

          const resolvedTactics = (() => {
            if (selectedClass === undefined) return null;
            const base = defaultPicks(selectedClass.id);
            const own = playablePicks(profile, pick.tactics, { classId: selectedClass.id, talents: effectiveTalents ?? {} });
            return {
              role: tacticName(own?.role ?? base.role),
              range: tacticName(own?.range ?? base.range),
            };
          })();

          const hue = PARTY_HUES[i % PARTY_HUES.length] as string;

          return (
            <li key={i} className={styles.slot} data-stamps={stamps ? 'true' : undefined}>
              <span className={styles.slotNumber} style={{ '--swatch': hue } as CSSProperties}>
                {i + 1}
              </span>
              <label className={cx(styles.field, styles.fieldClass)}>
                <span className={styles.label}>Class</span>
                <select
                  name={`slot-${i}-class`}
                  value={selectedClass?.id ?? RANDOM}
                  onChange={(e) => {
                    const classId = e.currentTarget.value === RANDOM ? null : e.currentTarget.value;
                    if (classId === pick.classId) return;
                    setSlot(i, { ...withoutBuild(pick), classId });
                    unlinkBuildSlot(i);
                  }}
                >
                  <option value={RANDOM}>Random</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {classOptionLabel(c, masteryOf(profile, c.id).level)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={cx(styles.field, styles.fieldRace)}>
                <span className={styles.label}>Race</span>
                <select
                  name={`slot-${i}-race`}
                  value={selectedRace?.id ?? RANDOM}
                  onChange={(e) => setSlot(i, { ...pick, raceId: e.currentTarget.value === RANDOM ? null : e.currentTarget.value })}
                >
                  <option value={RANDOM}>Random</option>
                  {races.map((r) => (
                    <option key={r.id} value={r.id}>
                      {raceOptionLabel(r)}
                    </option>
                  ))}
                </select>
              </label>
              {stamps && (
                <label className={cx(styles.field, styles.fieldStamp)}>
                  <span className={styles.label}>Forge Stamp</span>
                  <select
                    name={`slot-${i}-stamp`}
                    value={pick.stamp ?? RANDOM}
                    title="A stamp worked into this adventurer's starting kit. Keen goes on the main-hand item, Warding and Nimble on the first armor piece."
                    onChange={(e) => setSlot(i, { ...pick, stamp: isStampId(e.currentTarget.value) ? e.currentTarget.value : null })}
                  >
                    <option value={RANDOM}>
                      {selectedClass?.stamp === undefined ? 'Class default' : `Class default (${STAMPS[selectedClass.stamp].name})`}
                    </option>
                    {STAMP_IDS.map((s) => (
                      <option key={s} value={s}>
                        {STAMPS[s].name}: {STAMPS[s].text}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span className={styles.summary}>
                {selectedClass !== undefined ? <Explain id={selectedClass.id} reveal /> : 'any class'}
                {' · '}
                {selectedRace !== undefined ? <Explain id={selectedRace.id} reveal /> : 'any race'}
                {stamps && effectiveStamp !== undefined && (
                  <>
                    {' · '}
                    <Explain id={STAMPS[effectiveStamp].enchantment} reveal />
                  </>
                )}
              </span>
              <div className={styles.preview} data-random={parts.resolved ? undefined : 'true'}>
                {!parts.resolved ? (
                  <span>Attributes rolled on descent{talentParts.length > 0 ? ` · ${talentParts.join(' · ')}` : ''}</span>
                ) : (
                  <>
                    {selectedClass !== undefined && (
                      <p className={styles.classBlurb}>{selectedClass.description}</p>
                    )}
                    <div className={styles.statsLine}>
                      {parts.stats.length > 0 ? (
                        <ul className={styles.statChips} aria-label="Starting stats">
                          {parts.stats.map((chip) => (
                            <li
                              key={chip.abbr}
                              className={cx(styles.statChip, chip.tone === 'hp' && styles.statHp, chip.tone === 'mp' && styles.statMp)}
                            >
                              <Tooltip content={chip.hint}>
                                <span tabIndex={0}>
                                  <span className={styles.statAbbr}>{chip.abbr}</span> {chip.value}
                                </span>
                              </Tooltip>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className={styles.note}>No attribute modifiers</span>
                      )}
                      {parts.qualifier !== null && <span className={styles.note}>{parts.qualifier}</span>}
                    </div>
                    {detailParts.length > 0 && <p className={styles.kitLine}>{detailParts.join(' · ')}</p>}
                  </>
                )}
              </div>
              {selectedClass !== undefined && resolvedTactics !== null && (
                <div className={styles.slotActions}>
                  <span className={styles.slotTacticsSummary}>
                    {resolvedTactics.role} · {resolvedTactics.range}
                  </span>
                  {onOpenTab !== undefined && (
                    <div className={styles.slotButtons}>
                      <Tooltip content="Edit this adventurer's role, range, focus, and habits.">
                        <Button variant="ghost" onClick={() => onOpenTab('builds', i)}>
                          Tactics
                        </Button>
                      </Tooltip>
                      {showTalents && (
                        <Tooltip content="Spend or adjust this adventurer's talent points.">
                          <Button variant={unspent > 0 ? 'secondary' : 'ghost'} onClick={() => onOpenTab('builds', i)}>
                            {unspent > 0 ? `Talents (${unspent} unspent)` : 'Talents'}
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {lockedCount > 0 && (
          <li className={styles.slot} data-locked="true">
            <span className={styles.slotNumberLocked} aria-hidden="true">
              +
            </span>
            <div className={styles.lockedRow}>
              <span className={styles.locked}>
                <span aria-hidden="true">🔒 </span>
                Locked: {lockedCount} more {lockedCount === 1 ? 'slot' : 'slots'} — raise the{' '}
                {CAPACITY_INFO.partySize.name.toLowerCase()} in Town
              </span>
              {onOpenTab !== undefined && (
                <Button variant="ghost" onClick={() => onOpenTab('town')}>
                  Open Town
                </Button>
              )}
            </div>
          </li>
        )}
      </ol>
    </>
  );
}
