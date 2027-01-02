/**
 * One party slot on Embark (ETH-397). Closed, it is one row: slot badge, class, race, starting
 * stats and anything that needs attention, in words. Open, it adds the full setup (`HeroSetup`).
 */
import { useId } from 'react';
import { isStampId } from '../../../content';
import type { ClassDef, RaceDef } from '../../../content';
import { adventurerName, effectiveSlotTalents, masteryOf, ownsStamps, ownsTalentTrees, pointsSpent } from '../../../meta';
import type { HeroPreview, Profile, RecruitPick } from '../../../meta';
import { Button, Tooltip } from '../../kit';
import { cx } from '../../kit/cx';
import { SlotBadge } from '../../shell/SlotBadge';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';
import { statChips } from './attributePreview';
import type { KitOptions } from './heroKit';
import rowStyles from './HeroRow.module.css';
import { HeroSetup } from './HeroSetup';

export interface HeroRowProps {
  readonly slot: number;
  readonly profile: Profile;
  readonly pick: RecruitPick;
  readonly classes: readonly ClassDef[];
  readonly races: readonly RaceDef[];
  readonly start: KitOptions['start'];
  readonly preview: HeroPreview | undefined;
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  readonly onPick: (pick: RecruitPick) => void;
  readonly unlinkBuildSlot: (slot: number) => void;
  readonly onOpenTab: PreparePanelProps['onOpenTab'];
}

/** What the note after the stats means. */
function qualifierHint(rolledTalents: boolean): string {
  return rolledTalents
    ? 'A random recruit rolls talents when you descend. They are not counted here, and some raise the whole party.'
    : 'Each range covers everything a random pick can roll.';
}

export function HeroRow(props: HeroRowProps) {
  const { slot, profile, pick, classes, races, preview, open, onToggle } = props;
  const bodyId = useId();
  const name = adventurerName(profile, pick);
  const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
  const race = pick.raceId === null ? undefined : races.find((r) => r.id === pick.raceId);
  const stamps = ownsStamps(profile);
  const stamp = isStampId(pick.stamp) ? pick.stamp : cls?.stamp;

  const showTalents = ownsTalentTrees(profile);
  const mastery = cls === undefined ? undefined : masteryOf(profile, cls.id);
  const spent = cls === undefined || !showTalents ? undefined : pointsSpent(effectiveSlotTalents(profile, cls.id, pick.talents));
  const unspent = spent === undefined ? 0 : Math.max(0, (mastery?.points ?? 0) - spent);

  const stats = preview?.stats ?? null;
  // Say what a range covers, only where the numbers really do vary.
  const ranged = stats !== null && Object.values(stats).some((r) => r.min !== r.max);
  const qualifiers = [
    ...(ranged && race === undefined ? ['any race'] : []),
    ...(ranged && cls === undefined ? ['any class'] : []),
    ...(stats !== null && preview?.beforeRolledTalents === true ? ['before rolled talents'] : []),
  ];

  return (
    <li className={rowStyles.row}>
      <div className={rowStyles.head}>
        <Button variant="ghost" className={rowStyles.toggle} aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(!open)}>
          <SlotBadge slot={slot + 1} />
          <span className="sr-only">{slot + 1} </span>
          <span className={rowStyles.name}>{[...(name === undefined ? [] : [name]), cls?.name ?? 'Random class', race?.name ?? 'Random race'].join(' · ')}</span>
          <span aria-hidden="true" className={rowStyles.chevron}>
            {open ? '▾' : '▸'}
          </span>
        </Button>
        {stats === null ? (
          <span className={styles.note}>Attributes rolled on descent</span>
        ) : (
          <ul className={styles.statChips} aria-label="Starting stats">
            {statChips(stats).map((chip) => (
              <li key={chip.abbr} className={cx(styles.statChip, chip.tone === 'hp' && styles.statHp, chip.tone === 'mp' && styles.statMp)}>
                <Tooltip content={chip.hint}>
                  <span tabIndex={0}>
                    <span className={styles.statAbbr}>{chip.abbr}</span> {chip.value}
                  </span>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
        {qualifiers.length > 0 && (
          <Tooltip content={qualifierHint(preview?.beforeRolledTalents === true)}>
            <span tabIndex={0} className={styles.note}>
              ({qualifiers.join(', ')})
            </span>
          </Tooltip>
        )}
        {unspent > 0 && (
          <Tooltip content="Spend them on the Builds tab: open this row and press Talents.">
            <span tabIndex={0} className={rowStyles.attention}>
              <span aria-hidden="true">! </span>
              {unspent} unspent talent {unspent === 1 ? 'point' : 'points'}
            </span>
          </Tooltip>
        )}
      </div>
      <div id={bodyId} className={rowStyles.body} hidden={!open}>
        {open && (
          <HeroSetup {...props} cls={cls} race={race} stamp={stamp} stamps={stamps} showTalents={showTalents} talentsSpent={spent} unspent={unspent} />
        )}
      </div>
    </li>
  );
}
