/**
 * An open party row (ETH-397): class, race and Forge Stamp picks, Codex links, the class blurb,
 * kit, traits and talents, the current tactics and the jumps to the Builds tab.
 */
import { isStampId, RACE_TRAIT_INFO, STAMP_IDS, STAMPS, TACTICS } from '../../../content';
import type { ClassDef, RaceDef, StampId } from '../../../content';
import { effectiveSlotTalents, masteryOf, playablePicks, withoutBuild } from '../../../meta';
import { AdventurerPicker } from './AdventurerPicker';
import { defaultPicks } from '../../../sim';
import { kitLine } from '../../codex/attributeText';
import { Explain } from '../../codex/Explain';
import { Button, Tooltip } from '../../kit';
import { cx } from '../../kit/cx';
import styles from '../panels.module.css';
import { classOptionLabel, raceOptionLabel } from './attributePreview';
import { heroKitText } from './heroKit';
import type { HeroRowProps } from './HeroRow';
import rowStyles from './HeroRow.module.css';

const RANDOM = '';

function tacticName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : id;
}

interface HeroSetupProps extends HeroRowProps {
  readonly cls: ClassDef | undefined;
  readonly race: RaceDef | undefined;
  readonly stamp: StampId | undefined;
  readonly stamps: boolean;
  readonly showTalents: boolean;
  /** Talent points this slot's build spends, or `undefined` with no class or no talent trees. */
  readonly talentsSpent: number | undefined;
  readonly unspent: number;
}

export function HeroSetup(props: HeroSetupProps) {
  const { slot: i, profile, pick, classes, races, start, onPick, unlinkBuildSlot, onOpenTab } = props;
  const { cls, race, stamp, stamps, showTalents, talentsSpent, unspent } = props;
  const mastery = cls === undefined ? undefined : masteryOf(profile, cls.id);

  const kit = cls === undefined ? '' : heroKitText(cls, { start, stamps, stamp, ownRange: pick.tactics?.range });
  const details = [
    ...(kit === '' ? [] : [`Kit: ${kit}`]),
    ...(cls?.supplies === undefined ? [] : [`Supplies: ${kitLine(cls.supplies)}`]),
    ...(race?.traits ?? []).map((t) => RACE_TRAIT_INFO[t].shortLabel),
    ...(talentsSpent === undefined
      ? showTalents && cls === undefined
        ? ['Talents rolled when you descend']
        : []
      : [`Talents ${talentsSpent}/${mastery?.points ?? 0}${unspent > 0 ? ` (${unspent} unspent)` : ''}`]),
    ...((mastery?.overflowHp ?? 0) > 0 ? [`+${mastery?.overflowHp} HP Mastery`] : []),
  ];

  const tactics = (() => {
    if (cls === undefined) return null;
    const base = defaultPicks(cls.id);
    const own = playablePicks(profile, pick.tactics, { classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, pick.talents) });
    return `${tacticName(own?.role ?? base.role)} · ${tacticName(own?.range ?? base.range)}`;
  })();

  return (
    <>
      <AdventurerPicker {...props} />
      <div className={rowStyles.fields} data-stamps={stamps ? 'true' : undefined}>
        <label className={styles.field}>
          <span className={styles.label}>Class</span>
          <select
            name={`slot-${i}-class`}
            value={cls?.id ?? RANDOM}
            disabled={pick.recordId !== undefined}
            onChange={(e) => {
              const classId = e.currentTarget.value === RANDOM ? null : e.currentTarget.value;
              if (classId === pick.classId) return;
              onPick({ ...withoutBuild(pick), classId });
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
        <label className={styles.field}>
          <span className={styles.label}>Race</span>
          <select
            name={`slot-${i}-race`}
            value={race?.id ?? RANDOM}
            disabled={pick.recordId !== undefined}
            onChange={(e) => onPick({ ...pick, raceId: e.currentTarget.value === RANDOM ? null : e.currentTarget.value })}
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
          <label className={cx(styles.field, rowStyles.stamp)}>
            <span className={styles.label}>Forge Stamp</span>
            <select
              name={`slot-${i}-stamp`}
              value={pick.stamp ?? RANDOM}
              title="A stamp worked into this adventurer's starting kit. Keen goes on the main-hand item, Warding and Nimble on the first armor piece."
              onChange={(e) => onPick({ ...pick, stamp: isStampId(e.currentTarget.value) ? e.currentTarget.value : null })}
            >
              <option value={RANDOM}>{cls?.stamp === undefined ? 'Class default' : `Class default (${STAMPS[cls.stamp].name})`}</option>
              {STAMP_IDS.map((s) => (
                <option key={s} value={s}>
                  {STAMPS[s].name}: {STAMPS[s].text}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <span className={styles.summary}>
        {cls !== undefined ? <Explain id={cls.id} reveal /> : 'any class'}
        {' · '}
        {race !== undefined ? <Explain id={race.id} reveal /> : 'any race'}
        {stamps && stamp !== undefined && (
          <>
            {' · '}
            <Explain id={STAMPS[stamp].enchantment} reveal />
          </>
        )}
      </span>
      {(cls !== undefined || details.length > 0) && (
        <div className={styles.preview}>
          {cls !== undefined && <p className={styles.classBlurb}>{cls.description}</p>}
          {details.length > 0 && <p className={styles.kitLine}>{details.join(' · ')}</p>}
        </div>
      )}
      {tactics !== null && (
        <div className={styles.slotActions}>
          <span className={styles.slotTacticsSummary}>{tactics}</span>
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
    </>
  );
}
