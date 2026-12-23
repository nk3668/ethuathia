/**
 * Top party loadout bar (ETH-164, docs/VISUAL-DESIGN.md §5.1): choose a starter or saved party
 * loadout, apply it cleanly (reporting any locked or over-limit options skipped), or save, rename,
 * and delete player party loadouts inline without browser dialogs.
 */
import { useId, useState } from 'react';
import { CLASSES, LOADOUT_HELP, LOADOUTS, TACTICS } from '../../content';
import type { LoadoutDef } from '../../content';
import {
  formatSkippedOptions,
  isShippedLoadoutId,
  MAX_SAVED_PARTY_LOADOUTS,
  partyLoadoutById,
  savedPartyLoadouts,
} from '../../meta';
import type { PartyLoadoutRecord, PartyLoadoutRosterSlot, PartyLoadoutSlot, Profile, SkippedOption } from '../../meta';
import { Explain } from '../codex/Explain';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { LoadoutInlineEditor, LoadoutStatusNotice, TipButton } from './LoadoutBarShared';
import type { InlineEditorMode, LoadoutStatus } from './LoadoutBarShared';
import styles from './tactics.module.css';

export interface PartyLoadoutBarProps {
  readonly profile: Profile;
  readonly disabled?: boolean;
  readonly disabledReason?: string | null;
  readonly onApply: (loadout: LoadoutDef | PartyLoadoutRecord) => {
    readonly skipped: readonly SkippedOption[];
    readonly note?: string;
  };
  readonly captureCurrent: () => {
    readonly stance: string;
    readonly formation: string;
    readonly slots: readonly PartyLoadoutSlot[];
    readonly roster?: readonly PartyLoadoutRosterSlot[];
  };
  readonly allowRoster?: boolean;
  readonly slotNames?: readonly string[];
}

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

export function PartyLoadoutBar({
  profile,
  disabled,
  disabledReason,
  onApply,
  captureCurrent,
  allowRoster,
  slotNames,
}: PartyLoadoutBarProps) {
  const selectId = useId();
  const savePartyLoadout = useProfileStore((s) => s.savePartyLoadout);
  const renamePartyLoadout = useProfileStore((s) => s.renamePartyLoadout);
  const deletePartyLoadout = useProfileStore((s) => s.deletePartyLoadout);

  const shipped = LOADOUTS.all();
  const saved = savedPartyLoadouts(profile);
  const defaultId = shipped[0]?.id ?? saved[0]?.id ?? '';

  const [selectedId, setSelectedId] = useState<string>(defaultId);
  const [mode, setMode] = useState<InlineEditorMode>({ kind: 'idle' });
  const [includeRoster, setIncludeRoster] = useState(true);
  const [status, setStatus] = useState<LoadoutStatus | null>(null);

  const effectiveId = partyLoadoutById(profile, selectedId) !== undefined ? selectedId : defaultId;
  const selected = partyLoadoutById(profile, effectiveId);
  const savedRecord = selected !== undefined && !isShippedLoadoutId(selected.id) ? (selected as PartyLoadoutRecord) : undefined;
  const full = saved.length >= MAX_SAVED_PARTY_LOADOUTS;

  const handleApply = () => {
    if (selected === undefined) return;
    const res = onApply(selected);
    const skippedSummary = formatSkippedOptions(res.skipped, slotNames);
    const parts = [`Applied "${selected.name}".`];
    if (res.note !== undefined && res.note !== '') parts.push(res.note);
    if (skippedSummary !== '') parts.push(`⚠ Skipped: ${skippedSummary}.`);
    setStatus({ tone: skippedSummary !== '' ? 'warn' : 'ok', text: parts.join(' ') });
  };

  const handleSubmitName = () => {
    if (mode.kind !== 'save' && mode.kind !== 'rename') return;
    try {
      if (mode.kind === 'save') {
        const snapshot = captureCurrent();
        const record = savePartyLoadout({
          name: mode.draft,
          stance: snapshot.stance,
          formation: snapshot.formation,
          slots: snapshot.slots,
          ...(allowRoster && includeRoster && snapshot.roster !== undefined ? { roster: snapshot.roster } : {}),
        });
        setSelectedId(record.id);
        setMode({ kind: 'idle' });
        const refs = record.slots.filter((s) => s.kind === 'ref').length;
        const linkNote = refs > 0 ? ` (${refs} linked ${refs === 1 ? 'build' : 'builds'})` : '';
        const squadNote = record.roster !== undefined ? ' with squad classes & races' : '';
        setStatus({ tone: 'ok', text: `Saved party loadout "${record.name}"${squadNote}${linkNote}.` });
      } else if (savedRecord !== undefined) {
        renamePartyLoadout(savedRecord.id, mode.draft);
        setMode({ kind: 'idle' });
        setStatus({ tone: 'ok', text: `Renamed loadout to "${mode.draft.trim().replace(/\s+/g, ' ')}".` });
      }
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleConfirmDelete = () => {
    if (savedRecord === undefined) return;
    const deletedName = savedRecord.name;
    deletePartyLoadout(savedRecord.id);
    setSelectedId(defaultId);
    setMode({ kind: 'idle' });
    setStatus({ tone: 'ok', text: `Deleted loadout "${deletedName}".` });
  };

  const refCount = savedRecord?.slots.filter((s) => s.kind === 'ref').length ?? 0;

  return (
    <section className={styles.group} aria-label="Party loadouts">
      <div className={styles.bar}>
        <div className={styles.barRow}>
          <label htmlFor={selectId} className={styles.barLabel}>
            Loadout
          </label>
          <Tooltip content={LOADOUT_HELP.party.about}>
            <select
              id={selectId}
              name="party-loadout"
              aria-label="Party loadout"
              className={styles.barSelect}
              value={effectiveId}
              onChange={(e) => {
                setSelectedId(e.currentTarget.value);
                setMode({ kind: 'idle' });
              }}
            >
              <optgroup label="Starter loadouts">
                {shipped.map((def) => (
                  <option key={def.id} value={def.id}>
                    {def.name}
                  </option>
                ))}
              </optgroup>
              {saved.length > 0 && (
                <optgroup label="Saved loadouts">
                  {saved.map((rec) => (
                    <option key={rec.id} value={rec.id}>
                      {rec.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Tooltip>
          <div className={styles.barControls}>
            <TipButton
              variant="primary"
              disabledReason={disabled ? (disabledReason ?? 'Loadouts cannot be applied right now.') : selected === undefined ? 'Select a loadout first.' : null}
              tooltip="Apply the selected party loadout to your party. Locked or extra habits are skipped."
              onClick={handleApply}
            >
              Apply
            </TipButton>
            <TipButton
              disabledReason={full ? `Saved loadout limit (${MAX_SAVED_PARTY_LOADOUTS}) reached.` : null}
              tooltip="Save the party's current stance, formation and slot tactics as a named loadout."
              onClick={() => {
                setMode({ kind: 'save', draft: '' });
                setStatus(null);
              }}
            >
              Save as…
            </TipButton>
            {savedRecord !== undefined && (
              <>
                <TipButton
                  tooltip={`Rename "${savedRecord.name}".`}
                  onClick={() => {
                    setMode({ kind: 'rename', draft: savedRecord.name });
                    setStatus(null);
                  }}
                >
                  Rename
                </TipButton>
                <TipButton
                  tooltip={`Delete "${savedRecord.name}".`}
                  onClick={() => {
                    setMode({ kind: 'delete' });
                    setStatus(null);
                  }}
                >
                  Delete
                </TipButton>
              </>
            )}
          </div>
        </div>

        {selected !== undefined && (
          <p className={styles.preview}>
            {savedRecord === undefined ? (
              <>
                <Explain id={selected.id} /> — {(selected as LoadoutDef).description}
              </>
            ) : (
              <>
                {savedRecord.roster !== undefined && savedRecord.roster.length > 0 && (
                  <>
                    Squad:{' '}
                    {savedRecord.roster
                      .map((r) => (r.classId !== null && CLASSES.has(r.classId) ? CLASSES.get(r.classId).name : 'Random'))
                      .join(', ')}{' '}
                    ·{' '}
                  </>
                )}
                {tacticName(savedRecord.stance)} · {tacticName(savedRecord.formation)} · {savedRecord.slots.length}{' '}
                {savedRecord.slots.length === 1 ? 'slot' : 'slots'}
                {refCount > 0 && ` (${refCount} linked ${refCount === 1 ? 'build' : 'builds'})`}
              </>
            )}
          </p>
        )}

        <LoadoutInlineEditor
          mode={mode}
          nameLabel="Loadout name"
          placeholder="New loadout name…"
          deleteTargetName={savedRecord?.name ?? ''}
          saveExtra={
            allowRoster ? (
              <label className={styles.rosterToggle}>
                <input
                  type="checkbox"
                  checked={includeRoster}
                  onChange={(e) => setIncludeRoster(e.currentTarget.checked)}
                />
                Include classes &amp; races
              </label>
            ) : undefined
          }
          onDraftChange={(draft) => setMode((prev) => (prev.kind === 'save' || prev.kind === 'rename' ? { ...prev, draft } : prev))}
          onSubmitName={handleSubmitName}
          onConfirmDelete={handleConfirmDelete}
          onCancel={() => setMode({ kind: 'idle' })}
        />

        <LoadoutStatusNotice status={status} />
      </div>
    </section>
  );
}
