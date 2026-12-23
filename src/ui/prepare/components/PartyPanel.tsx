/**
 * The party panel (CLAUDE.md §2, step 1): one row per party slot the Guild Hall allows, each
 * with a class and a race to recruit, or "Random". Slots the party can't use yet are listed
 * locked, with what opens them.
 */
import { CAPACITY_INFO, gearSlots, isStampId, isTwoHanded, ITEMS, STAMP_IDS, STAMPS, weaponRange } from '../../../content';
import type { ClassDef, StampId } from '../../../content';
import {
  availableClasses,
  availableRaces,
  effectiveSlotTalents,
  masteryOf,
  MAX_PARTY_SIZE,
  ownsStamps,
  ownsTalentTrees,
  partySize,
  pointsSpent,
  RANDOM_PICK,
  upgradeStartConfig,
  withOptIns,
  withoutBuild,
} from '../../../meta';
import type { RecruitPick } from '../../../meta';
import { kitIdsFor, startingPicks, weaponKindForRange } from '../../../sim';
import { Explain } from '../../codex/Explain';
import { SlotBadge } from '../../shell/SlotBadge';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';
import { classOptionLabel, raceOptionLabel, slotAttributePreview } from './attributePreview';

const RANDOM = '';

/** " (ranged, 6 tiles, two-handed)" for a ranged or two-handed weapon in a kit, in words (ETH-208); empty for anything else. */
function handsText(id: string): string {
  if (!ITEMS.has(id)) return '';
  const item = ITEMS.get(id);
  const range = weaponRange(item);
  const parts = [...(range === undefined ? [] : ['ranged', `${range} tiles`]), ...(isTwoHanded(item) ? ['two-handed'] : [])];
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

export function PartyPanel({ profile, choices, update, unlinkBuildSlot }: PreparePanelProps) {
  const size = partySize(profile);
  const classes = availableClasses(profile);
  const races = availableRaces(profile);
  const slots = choices.party.slots;
  const stamps = ownsStamps(profile);
  const start = upgradeStartConfig(withOptIns(profile, choices.optIns));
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
      <ol className={styles.slots}>
        {Array.from({ length: MAX_PARTY_SIZE }, (_, i) => {
          if (i >= size) {
            return (
              <li key={i} className={styles.slot} data-locked="true">
                <span className={styles.slotNumber}>{i + 1}</span>
                <span className={styles.locked}>
                  <span aria-hidden="true">🔒 </span>Locked: raise the {CAPACITY_INFO.partySize.name.toLowerCase()} in Town
                </span>
              </li>
            );
          }
          const pick = slots[i] ?? RANDOM_PICK;
          const selectedClass = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
          const selectedRace = pick.raceId === null ? undefined : races.find((r) => r.id === pick.raceId);
          const effectiveStamp = isStampId(pick.stamp) ? pick.stamp : selectedClass?.stamp;
          const preview = slotAttributePreview(selectedClass, selectedRace, kitText(selectedClass, effectiveStamp, pick.tactics?.range));
          const classMastery = selectedClass === undefined ? undefined : masteryOf(profile, selectedClass.id);
          const talentCount =
            selectedClass !== undefined && ownsTalentTrees(profile)
              ? pointsSpent(effectiveSlotTalents(profile, selectedClass.id, pick.talents))
              : undefined;
          const unspent = Math.max(0, (classMastery?.points ?? 0) - (talentCount ?? 0));
          const talentParts = [
            ...(talentCount === undefined
              ? ownsTalentTrees(profile) && selectedClass === undefined
                ? ['Talents rolled when you descend']
                : []
              : [`Talents ${talentCount}/${classMastery?.points ?? 0}${unspent > 0 ? ` (${unspent} unspent)` : ''}`]),
            ...((classMastery?.overflowHp ?? 0) > 0 ? [`+${classMastery?.overflowHp} HP Mastery`] : []),
          ];
          return (
            <li key={i} className={styles.slot}>
              <SlotBadge slot={i + 1} className={styles.slotBadge} />
              <span className="sr-only">{i + 1}</span>
              <label className={styles.field}>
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
                      {classOptionLabel(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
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
                <label className={styles.field}>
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
              <span className={styles.preview} data-random={preview.resolved ? undefined : 'true'}>
                {preview.text}
                {talentParts.length > 0 && ` · ${talentParts.join(' · ')}`}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

