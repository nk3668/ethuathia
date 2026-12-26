/**
 * The party panel (CLAUDE.md §2, step 1; ETH-384): the party's loadout, stance and formation, then
 * one expandable `HeroRow` per party slot the Guild Hall allows (ETH-397). The slots still locked
 * collapse into one summary row pointing to Town.
 */
import { useMemo, useState } from 'react';
import { CAPACITY_INFO, CLASSES, DEFAULT_FORMATION, DEFAULT_STANCE, LOADOUTS, TACTICS, tacticsOn } from '../../../content';
import type { LoadoutDef } from '../../../content';
import {
  availableClasses,
  availableRaces,
  formatSkippedOptions,
  isShippedLoadoutId,
  isTacticAvailable,
  MAX_PARTY_SIZE,
  partyLoadoutById,
  partySize,
  playablePartyTactic,
  previewParty,
  RANDOM_PICK,
  savedPartyLoadouts,
  upgradeStartConfig,
  withOptIns,
} from '../../../meta';
import type { PartyLoadoutRecord, RecruitPick } from '../../../meta';
import { Button, Tooltip } from '../../kit';
import { lockText, optionLabel, sortTacticOptions } from '../../tactics/optionInfo';
import { applyPreparePartyLoadout } from '../loadoutApply';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';
import { HeroRow } from './HeroRow';

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

export function PartyPanel({ profile, choices, update, setLinkedBuilds, unlinkBuildSlot, onOpenTab }: PreparePanelProps) {
  const size = partySize(profile);
  const classes = availableClasses(profile);
  const races = availableRaces(profile);
  const slots = choices.party.slots;
  const start = upgradeStartConfig(withOptIns(profile, choices.optIns));
  const stanceId = choices.party.stance ?? DEFAULT_STANCE;
  const formationName = tacticName(playablePartyTactic(profile, 'formation', choices.party.formation) ?? DEFAULT_FORMATION);
  const lockedCount = Math.max(0, MAX_PARTY_SIZE - size);
  const stanceOptions = tacticsOn('stance');
  const savedLoadouts = savedPartyLoadouts(profile);
  const starterLoadouts = LOADOUTS.all();
  const defaultLoadoutId = savedLoadouts[0]?.id ?? starterLoadouts[0]?.id ?? '';
  const [selectedLoadoutId, setSelectedLoadoutId] = useState<string>(defaultLoadoutId);
  const [loadoutStatus, setLoadoutStatus] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  // Rows the player opened or closed (ETH-397). Untouched, a lone hero's row is open and a bigger party's rows are closed.
  const [openRows, setOpenRows] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  // The preview starts real runs in the sim, so it is redone only when the profile or a choice changes.
  const previews = useMemo(() => previewParty(profile, choices), [profile, choices]);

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
        {Array.from({ length: size }, (_, i) => (
          <HeroRow
            key={i}
            slot={i}
            profile={profile}
            pick={slots[i] ?? RANDOM_PICK}
            classes={classes}
            races={races}
            start={start}
            preview={previews[i]}
            open={openRows.get(i) ?? size === 1}
            onToggle={(open) => setOpenRows((rows) => new Map(rows).set(i, open))}
            onPick={(pick) => setSlot(i, pick)}
            unlinkBuildSlot={unlinkBuildSlot}
            onOpenTab={onOpenTab}
          />
        ))}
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
