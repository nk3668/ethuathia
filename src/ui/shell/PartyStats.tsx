import { useShallow } from 'zustand/react/shallow';
import { ATTRIBUTE_IDS, attributeDef, attributeDefId, CLASSES, STATUSES, statusResistMode } from '../../content';
import type { AttributeId } from '../../content';
import { ARMOR_HALF_POINT, groupLabel, groupStatParts, roundedText, STAT_IDS, STAT_INFO } from '../../sim';
import type { EntityId, LevelView, MemberStatsView, StatId, StatPart } from '../../sim';
import { attributeEffectText, growthLine, signed, xpSourcesText } from '../codex/attributeText';
import { Bar, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import styles from './PartyColumn.module.css';
import { contentName } from './text';

export interface PartyColumnProps {
  /** One line per member (number, name, HP) instead of the full card. */
  compact: boolean;
}
/**
 * A member's timed statuses as badges with turns remaining (docs/VISUAL-DESIGN.md §3.2). The
 * selector returns one string, so the badges only re-render when a status or its turns change.
 */
export function StatusBadges({ id }: { id: EntityId }) {
  const key = useSimStore((s) =>
    (s.snapshot?.domains.stats.members[id]?.statuses ?? [])
      .map((st) => `${st.status} ${st.remaining} ${st.potency} ${st.shield ?? ''}`)
      .join('|'),
  );
  if (key === '') return null;
  return (
    <ul className={styles.statuses} aria-label="Statuses">
      {key.split('|').map((entry, i) => {
        const [statusId = '', remaining = '0', potency = '1', shieldStr = ''] = entry.split(' ');
        const def = STATUSES.has(statusId) ? STATUSES.get(statusId) : undefined;
        const name = def?.name ?? contentName(statusId);
        const turns = Number(remaining);
        const shield = shieldStr === '' ? null : Number(shieldStr);
        return (
          <li key={`${statusId}-${i}`}>
            <Tooltip
              content={
                <>
                  <strong>{name}</strong>
                  {potency !== '1' && <> ×{potency}</>}
                  {def?.harmful ? ' (harmful)' : ' (helpful)'}
                  <br />
                  {def?.description}
                  {def?.harmful && (
                    <>
                      <br />
                      {statusResistMode(def) === 'avoid'
                        ? 'Status resistance rolls to shrug this off whole.'
                        : 'Status resistance shortens its duration.'}
                    </>
                  )}
                  {shield !== null && (
                    <>
                      <br />
                      Absorbs {shield} more damage.
                    </>
                  )}
                  <br />
                  {def?.untilSpent === true ? 'Lasts until spent.' : `${turns} turn${turns === 1 ? '' : 's'} left.`}
                </>
              }
            >
              <span className={styles.status} data-harmful={def?.harmful || undefined} tabIndex={0}>
                <span aria-hidden="true" style={def ? { color: def.glyph.color } : undefined}>
                  {def?.glyph.ch ?? '•'}
                </span>{' '}
                {name}
                {shield !== null && <> {shield}</>} <span className={styles.statusTurns}>{def?.untilSpent === true ? 'until spent' : turns}</span>
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

/** One attribute as the card shows it, with what it is made of and what it adds, for the tooltip. */
interface AttributeChip {
  attribute: AttributeId;
  value: number;
  /** Class, race and own points: "Vanguard 11". */
  from: string[];
  /** Stats it adds to: "Max HP +6". */
  adds: string[];
  /** The whole totals combat uses where they aren't whole already: "Damage 2.4, rounded to 2 in combat" (ETH-181). */
  totals: string[];
}

function attributeChips(view: MemberStatsView | undefined): AttributeChip[] {
  if (view === undefined) return [];
  return ATTRIBUTE_IDS.map((attribute) => {
    const result = view.attributes[attribute];
    const source = attributeDefId(attribute);
    const adds: string[] = [];
    const totals: string[] = [];
    for (const stat of STAT_IDS) {
      // Summed per stat: a wielded weapon's scaling (ETH-082) credits its attribute's damage to it
      // and takes the unarmed attribute's back off, which nets to nothing on that chip.
      let total = 0;
      for (const part of view.stats[stat].parts) {
        if (part.source.id === source && part.op === 'add') total += part.value;
      }
      // Fractional formulas (ETH-177) leave float dust where the two scaling parts cancel.
      if (Math.round(total * 1000) !== 0) {
        adds.push(`${STAT_INFO[stat].label} ${signed(total)}${STAT_INFO[stat].percent === true ? '%' : ''}`);
        const text = roundedText(stat, view.stats[stat].raw);
        if (text.includes('rounded')) totals.push(`${STAT_INFO[stat].label} ${text}`);
      }
    }
    return {
      attribute,
      value: result.value,
      // A source that repeats (a ranked upgrade, ETH-180) is named once with its rank count.
      from: groupStatParts(result.parts).map((g, i) => `${groupLabel(g)} ${i === 0 ? g.value : signed(g.value)}`),
      adds,
      totals,
    };
  });
}

/**
 * A member's four attributes as compact chips ("BRN 12"), each with a tooltip saying where its
 * value comes from (class, race, training) and what it adds to each stat (ETH-033). The selector
 * returns one string, so the chips only re-render when a value or contribution changes.
 */
export function AttributeChips({ id }: { id: EntityId }) {
  const key = useSimStore((s) => JSON.stringify(attributeChips(s.snapshot?.domains.stats.members[id])));
  const chips = JSON.parse(key) as AttributeChip[];
  if (chips.length === 0) return null;
  return (
    <ul className={styles.attributes} aria-label="Attributes">
      {chips.map((chip) => {
        const def = attributeDef(chip.attribute);
        return (
          <li key={chip.attribute}>
            <Tooltip
              content={
                <>
                  <strong>
                    {def.name} {chip.value}
                  </strong>
                  <br />
                  {def.description}
                  {chip.from.length > 0 && (
                    <>
                      <br />
                      From: {chip.from.join(', ')}.
                    </>
                  )}
                  <br />
                  {chip.adds.length > 0 ? <>Adds: {chip.adds.join(', ')}.</> : <>Adds nothing at this value.</>}
                  {chip.totals.length > 0 && (
                    <>
                      <br />
                      Totals: {chip.totals.join('; ')}.
                    </>
                  )}
                  <br />
                  <span className={styles.attributeRule}>{attributeEffectText(chip.attribute)}.</span>
                </>
              }
            >
              <span className={styles.attribute} tabIndex={0} aria-label={`${def.name} ${chip.value}`}>
                <span className={styles.attributeAbbr}>{def.abbr}</span> {chip.value}
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

/** A member's level view, or `null` before the snapshot has one. Parsed from a selector string. */
function useLevel(id: EntityId): LevelView | null {
  const key = useSimStore((s) => {
    const level = s.snapshot?.domains.stats.members[id]?.level;
    return level === undefined ? '' : JSON.stringify(level);
  });
  return key === '' ? null : (JSON.parse(key) as LevelView);
}

/** "Lv 3", with a tooltip on XP and how levels grow the class's attributes (ETH-034). */
export function LevelBadge({ id, classId }: { id: EntityId; classId: string }) {
  const level = useLevel(id);
  if (level === null) return null;
  const growth = CLASSES.has(classId) ? growthLine(CLASSES.get(classId).growth) : null;
  return (
    <Tooltip
      placement="bottom"
      content={
        <>
          <strong>Level {level.level}</strong>
          <br />
          {level.xp} XP; level {level.level + 1} at {level.nextXp} XP.
          <br />
          {xpSourcesText()}
          {growth !== null && (
            <>
              <br />
              Each level rolls: {growth}.
            </>
          )}
        </>
      }
    >
      <span className={styles.level} tabIndex={0} aria-label={`Level ${level.level}`}>
        Lv {level.level}
      </span>
    </Tooltip>
  );
}

/** Progress through the current level as an XP bar (ETH-034). Levels have no cap (ETH-110). */
export function XpBar({ id, name }: { id: EntityId; name: string }) {
  const level = useLevel(id);
  if (level === null) return null;
  return (
    <Bar
      label="XP"
      tone="xp"
      value={level.xp - level.levelXp}
      max={level.nextXp - level.levelXp}
      ariaLabel={`${name}'s XP toward the next level`}
    />
  );
}

const COMBAT_STATS: readonly { stat: StatId; abbr: string }[] = [
  { stat: 'damage', abbr: 'DMG' },
  { stat: 'accuracy', abbr: 'ACC' },
  { stat: 'evasion', abbr: 'EVA' },
  { stat: 'armor', abbr: 'ARM' },
];

function formatPartBreakdown(parts: readonly StatPart[]): string[] {
  const grouped = groupStatParts(parts);
  return grouped.map((g) => {
    const label = groupLabel(g);
    if (g.op === 'mul') return `${label} ×${Math.round(g.value * 100) / 100}`;
    return `${label} ${signed(g.value)}`;
  });
}

function CombatStatTooltip({ id, stat }: { id: EntityId; stat: StatId }) {
  const res = useSimStore((s) => s.snapshot?.domains.stats.members[id]?.stats[stat]);
  if (res === undefined) return null;
  const info = STAT_INFO[stat];
  const exactNote = roundedText(stat, res.raw);
  const sources = formatPartBreakdown(res.parts);
  return (
    <>
      <strong>
        {info.label} {res.value}
      </strong>
      {stat === 'armor' && res.value > 0 && <> ({Math.round((100 * res.value) / (res.value + ARMOR_HALF_POINT))}% physical DR)</>}
      {exactNote.includes('rounded') && <> ({exactNote})</>}
      <br />
      {info.description}
      {sources.length > 0 && (
        <>
          <br />
          From: {sources.join(', ')}.
        </>
      )}
    </>
  );
}

/**
 * Compact mono combat-stats row (`DMG · ACC · EVA · ARM`) on the party card with full
 * stat-source breakdown tooltips from `snapshot.domains.stats.members[id].stats` (ETH-223).
 */
export function CombatStats({ id }: { id: EntityId }) {
  const values = useSimStore(
    useShallow((s) => {
      const stats = s.snapshot?.domains.stats.members[id]?.stats;
      if (stats === undefined) return null;
      return {
        damage: stats.damage.value,
        accuracy: stats.accuracy.value,
        evasion: stats.evasion.value,
        armor: stats.armor.value,
      };
    }),
  );
  if (values === null) return null;

  return (
    <ul className={styles.attributes} aria-label="Combat stats">
      {COMBAT_STATS.map(({ stat, abbr }) => {
        const info = STAT_INFO[stat];
        const value = values[stat as keyof typeof values];
        return (
          <li key={stat}>
            <Tooltip content={<CombatStatTooltip id={id} stat={stat} />}>
              <span className={styles.attribute} tabIndex={0} aria-label={`${info.label} ${value}`}>
                <span className={styles.attributeAbbr}>{abbr}</span> {value}
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
