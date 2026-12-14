/**
 * Per-adventurer / per-slot build bar (ETH-164, ETH-088): apply, save, rename, and delete individual
 * adventurer builds (`role`, `range`, `focus`, `habits`, plus `talents`).
 * Applying or saving links the slot to that build record so saving a party loadout references it.
 */
import { useId, useState } from 'react';
import { CLASSES, LOADOUT_HELP } from '../../content';
import { adventurerBuildIdNumber, formatSkippedOptions, MAX_SAVED_BUILDS, savedAdventurerBuilds } from '../../meta';
import type { AdventurerBuildData, AdventurerBuildId, AdventurerBuildRecord, Profile, SkippedOption } from '../../meta';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { LoadoutInlineEditor, LoadoutStatusNotice, TipButton } from './LoadoutBarShared';
import type { InlineEditorMode, LoadoutStatus } from './LoadoutBarShared';
import styles from './tactics.module.css';

export interface BuildBarProps {
  readonly profile: Profile;
  readonly slotLabel: string;
  readonly linkedBuildId?: AdventurerBuildId;
  readonly disabled?: boolean;
  readonly disabledReason?: string | null;
  readonly onApply: (build: AdventurerBuildRecord) => { readonly skipped: readonly SkippedOption[] };
  readonly captureCurrent: () => AdventurerBuildData;
  readonly onSaved?: (record: AdventurerBuildRecord) => void;
  readonly onDeleted?: (id: AdventurerBuildId) => void;
  readonly updateBuild?: { readonly classId: string; readonly onChanged: (id: AdventurerBuildId) => void };
}

type BuildEditorMode = InlineEditorMode | { readonly kind: 'update' };

export function BuildBar({
  profile,
  slotLabel,
  linkedBuildId,
  disabled,
  disabledReason,
  onApply,
  captureCurrent,
  onSaved,
  onDeleted,
  updateBuild,
}: BuildBarProps) {
  const selectId = useId();
  const saveAdventurerBuild = useProfileStore((s) => s.saveAdventurerBuild);
  const updateAdventurerBuild = useProfileStore((s) => s.updateAdventurerBuild);
  const renameAdventurerBuild = useProfileStore((s) => s.renameAdventurerBuild);
  const deleteAdventurerBuild = useProfileStore((s) => s.deleteAdventurerBuild);

  const builds = savedAdventurerBuilds(profile);
  const linkedBuild = linkedBuildId === undefined ? undefined : builds.find((b) => b.id === linkedBuildId);
  const [selectedId, setSelectedId] = useState<string>('');
  const [mode, setMode] = useState<BuildEditorMode>({ kind: 'idle' });
  const [status, setStatus] = useState<LoadoutStatus | null>(null);

  const effectiveId = builds.some((b) => b.id === selectedId) ? selectedId : (linkedBuild?.id ?? builds[0]?.id ?? '');
  const selected = builds.find((b) => b.id === effectiveId);
  const full = builds.length >= MAX_SAVED_BUILDS;
  const updateTargets = updateBuild === undefined ? [] : builds.filter((build) => build.classId === undefined || build.classId === updateBuild.classId);

  const handleApply = () => {
    if (selected === undefined) return;
    const res = onApply(selected);
    const skippedSummary = formatSkippedOptions(res.skipped);
    setStatus(
      skippedSummary === ''
        ? { tone: 'ok', text: `Applied build "${selected.name}".` }
        : { tone: 'warn', text: `Applied build "${selected.name}". ⚠ Skipped: ${skippedSummary}.` },
    );
  };

  const handleSubmitName = () => {
    if (mode.kind !== 'save' && mode.kind !== 'rename') return;
    try {
      if (mode.kind === 'save') {
        const record = saveAdventurerBuild({
          name: mode.draft,
          ...captureCurrent(),
        });
        setSelectedId(record.id);
        onSaved?.(record);
        setMode({ kind: 'idle' });
        setStatus({ tone: 'ok', text: `Saved build "${record.name}".` });
      } else if (selected !== undefined) {
        renameAdventurerBuild(selected.id, mode.draft);
        setMode({ kind: 'idle' });
        setStatus({ tone: 'ok', text: `Renamed build to "${mode.draft.trim().replace(/\s+/g, ' ')}".` });
      }
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleConfirmDelete = () => {
    if (selected === undefined) return;
    const deletedName = selected.name;
    const deletedId = selected.id;
    deleteAdventurerBuild(deletedId);
    onDeleted?.(deletedId);
    setSelectedId('');
    setMode({ kind: 'idle' });
    setStatus({ tone: 'ok', text: `Deleted build "${deletedName}".` });
  };

  const handleConfirmUpdate = (target: AdventurerBuildRecord) => {
    if (updateBuild === undefined) return;
    try {
      if (updateAdventurerBuild(target.id, captureCurrent())) updateBuild.onChanged(target.id);
      setSelectedId(target.id);
      setMode({ kind: 'idle' });
      setStatus({ tone: 'ok', text: `Updated build "${target.name}".` });
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <div className={styles.bar}>
      <div className={styles.barRow}>
        <label htmlFor={selectId} className={styles.barLabel}>
          Build
        </label>
        <Tooltip content={LOADOUT_HELP.build.about}>
          <select
            id={selectId}
            aria-label={`${slotLabel} build`}
            className={styles.barSelect}
            value={effectiveId}
            onChange={(e) => {
              setSelectedId(e.currentTarget.value);
              setMode({ kind: 'idle' });
            }}
          >
            {builds.length === 0 ? (
              <option value="">No saved builds yet</option>
            ) : (
              builds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))
            )}
          </select>
        </Tooltip>
        {linkedBuild !== undefined && (
          <Tooltip content={LOADOUT_HELP.linked.about}>
            <span className={styles.linkedBadge} tabIndex={0}>
              Linked: {linkedBuild.name}
            </span>
          </Tooltip>
        )}
        {linkedBuild === undefined && updateBuild !== undefined && <span className={styles.linkedBadge}>Custom</span>}
        <div className={styles.barControls}>
          <TipButton
            variant="secondary"
            disabledReason={
              disabled
                ? (disabledReason ?? 'Builds cannot be applied right now.')
                : selected === undefined
                  ? 'Save a build first to apply one.'
                  : null
            }
            tooltip="Apply this saved build's role, range, focus, habits and talents."
            onClick={handleApply}
          >
            Apply
          </TipButton>
          <TipButton
            disabledReason={full ? `Saved build limit (${MAX_SAVED_BUILDS}) reached.` : null}
            tooltip="Save these tactics picks and talents as a named adventurer build."
            onClick={() => {
              setMode({ kind: 'save', draft: '' });
              setStatus(null);
            }}
          >
            Save build…
          </TipButton>
          {updateBuild !== undefined && (
            <TipButton
              disabledReason={updateTargets.length === 0 ? 'Save a build for this class first.' : null}
              tooltip="Replace a saved build with this slot's current tactics and talents."
              onClick={() => {
                setMode({ kind: 'update' });
                setStatus(null);
              }}
            >
              Update Build
            </TipButton>
          )}
          {selected !== undefined && (
            <>
              <TipButton
                tooltip={`Rename "${selected.name}".`}
                onClick={() => {
                  setMode({ kind: 'rename', draft: selected.name });
                  setStatus(null);
                }}
              >
                Rename
              </TipButton>
              <TipButton
                tooltip={`Delete "${selected.name}". Party loadouts using it keep an embedded copy.`}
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

      {mode.kind === 'update' ? (
        <BuildUpdateEditor
          slotLabel={slotLabel}
          targets={updateTargets}
          profile={profile}
          onConfirm={handleConfirmUpdate}
          onCancel={() => setMode({ kind: 'idle' })}
        />
      ) : <LoadoutInlineEditor
        mode={mode}
        nameLabel={`${slotLabel} build name`}
        placeholder="New build name…"
        deleteTargetName={selected?.name ?? ''}
        deleteNote="Party loadouts using it keep an embedded copy."
        onDraftChange={(draft) => setMode((prev) => (prev.kind === 'save' || prev.kind === 'rename' ? { ...prev, draft } : prev))}
        onSubmitName={handleSubmitName}
        onConfirmDelete={handleConfirmDelete}
        onCancel={() => setMode({ kind: 'idle' })}
      />}

      <LoadoutStatusNotice status={status} />
    </div>
  );
}

interface BuildUpdateEditorProps {
  readonly slotLabel: string;
  readonly targets: readonly AdventurerBuildRecord[];
  readonly profile: Profile;
  readonly onConfirm: (target: AdventurerBuildRecord) => void;
  readonly onCancel: () => void;
}

function BuildUpdateEditor({ slotLabel, targets, profile, onConfirm, onCancel }: BuildUpdateEditorProps) {
  const targetLabelId = useId();
  const [targetId, setTargetId] = useState('');
  const target = targets.find((build) => build.id === targetId);
  const label = (build: AdventurerBuildRecord) => targets.some((other) => other.id !== build.id && other.name === build.name)
    ? `${build.name} (#${adventurerBuildIdNumber(build.id)})`
    : build.name;
  const refCount = target === undefined ? 0 : Object.values(profile.loadouts.party).filter((loadout) =>
    loadout.slots.some((slot) => slot.kind === 'ref' && slot.buildId === target.id)
  ).length;

  return (
    <div role="group" aria-label={`Update ${slotLabel} build`}>
      <div className={styles.nameForm}>
        <label htmlFor={targetLabelId}>Build to update</label>
        <select
          id={targetLabelId}
          className={styles.barSelect}
          value={target?.id ?? ''}
          onChange={(event) => setTargetId(event.currentTarget.value)}
        >
          <option value="">Choose a saved build</option>
          {targets.map((build) => (
            <option key={build.id} value={build.id}>
              {label(build)} · {build.classId === undefined ? 'Any class' : CLASSES.get(build.classId).name}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.confirmRow}>
        {target !== undefined && (
          <span role="status">
            Replace &ldquo;{label(target)}&rdquo;? {refCount} saved party {refCount === 1 ? 'loadout uses' : 'loadouts use'} this build.
          </span>
        )}
        <TipButton
          variant="primary"
          disabledReason={target === undefined ? 'Choose a saved build first.' : null}
          tooltip="Save the slot's current settings over this build."
          onClick={() => { if (target !== undefined) onConfirm(target); }}
        >
          Confirm update
        </TipButton>
        <TipButton variant="ghost" tooltip="Keep the saved build and cancel." onClick={onCancel}>
          Cancel
        </TipButton>
      </div>
    </div>
  );
}
