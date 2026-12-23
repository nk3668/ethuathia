import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ATTRIBUTE_IDS, attributeDef, attributeDefId, CLASSES, STATUSES, statusResistMode } from '../../content';
import type { AttributeId, StatusDef } from '../../content';
import { ARMOR_HALF_POINT, groupLabel, groupStatParts, isStatId, roundedText, scaleModifier, STAT_IDS, STAT_INFO } from '../../sim';
import type { EntityId, LevelView, MemberStatsView, StatId, StatPart } from '../../sim';
import { attributeEffectText, growthLine, signed, xpSourcesText } from '../codex/attributeText';
import { Bar, Tooltip } from '../kit';
import { HIT_FLASH_MS, REDUCED_MOTION_QUERY } from '../map/MapCanvas';
import { useSimStore } from '../stores/simStore';
import styles from './PartyColumn.module.css';
import { contentName } from './text';
import { useMediaQuery } from './useMediaQuery';

export interface PartyColumnProps {
  /** One line per member (number, name, HP) instead of the full card. */
  compact: boolean;
}

const TRIGGER_WHEN: Readonly<Record<string, string>> = {
  'trigger.turn_start': 'each turn',
  'trigger.turn_end': 'at turn end',
  'trigger.hit': 'on hit',
  'trigger.struck': 'when struck',
};

/** Potency-scaled effect lines for a status tooltip (damage/healing per turn, stat changes, control cues). */
function statusEffectLines(def: StatusDef, potency: number): string[] {
  const lines: string[] = [];
  if (def.disables === true) lines.push('Loses turns while active');
  else if (def.disables === 'abilities') lines.push('Cannot use abilities');
  if (def.immobilizes === true) lines.push('Cannot move or flee');
  if (def.guards === true) lines.push('Redirects blows to an adjacent guard');
  if (def.behavior === 'taunt') lines.push('Forced to focus on the taunter');
  else if (def.behavior === 'fear') lines.push('Forced to flee');

  for (const m of def.bundle.modifiers ?? []) {
    if (!isStatId(m.stat)) continue;
    const scaled = Math.round(scaleModifier(m.op, m.value, potency) * 100) / 100;
    const label = STAT_INFO[m.stat].label;
    if (m.op === 'add') {
      lines.push(`${label} ${scaled >= 0 ? '+' : '−'}${Math.abs(scaled)}${STAT_INFO[m.stat].percent === true ? '%' : ''}`);
    } else {
      lines.push(`${label} ×${scaled}`);
    }
  }

  for (const t of def.bundle.triggers ?? []) {
    const when = TRIGGER_WHEN[t.on] ?? t.on;
    for (const e of t.effects) {
      if (e.kind === 'damage') {
        const amt = Math.max(1, Math.round(e.amount * potency));
        lines.push(`Deals ${amt} damage ${when}`);
      } else if (e.kind === 'heal') {
        const amt = Math.max(1, Math.round(e.amount * potency));
        lines.push(`Heals ${amt} HP ${when}`);
      } else if (e.kind === 'restoreMp') {
        const amt = Math.max(1, Math.round(e.amount * potency));
        lines.push(`Restores ${amt} MP ${when}`);
      } else if (e.kind === 'applyStatus') {
        const target = STATUSES.has(e.status) ? STATUSES.get(e.status).name : contentName(e.status);
        lines.push(`Applies ${target} (${e.turns}t) ${when}`);
      }
    }
  }
  return lines;
}

/** Briefly flashes a status chip whenever `statusApplied` hits this adventurer. */
function useStatusFlashes(memberId: EntityId): Record<string, number> {
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const [flashes, setFlashes] = useState<Record<string, number>>({});
  const lastSeqRef = useRef(useSimStore.getState().nextSeq);

  useEffect(() => {
    if (reducedMotion) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clearTimer = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    };
    const schedulePrune = (nextMap: Record<string, number>) => {
      clearTimer();
      const now = performance.now();
      const times = Object.values(nextMap).filter((t) => t > now);
      if (times.length === 0) return;
      const earliest = Math.min(...times);
      timer = setTimeout(() => {
        const cur = performance.now();
        setFlashes((prev) => {
          const filtered: Record<string, number> = {};
          for (const [k, until] of Object.entries(prev)) {
            if (until > cur) filtered[k] = until;
          }
          schedulePrune(filtered);
          return filtered;
        });
      }, Math.max(1, earliest - now));
    };

    const unsub = useSimStore.subscribe((s) => {
      if (s.nextSeq < lastSeqRef.current) {
        lastSeqRef.current = 0;
        clearTimer();
        setFlashes({});
      }
      if (s.nextSeq <= lastSeqRef.current) return;
      const fromSeq = lastSeqRef.current;
      lastSeqRef.current = s.nextSeq;
      const until = performance.now() + HIT_FLASH_MS;
      const hits: string[] = [];
      for (const item of s.events) {
        if (item.seq < fromSeq) continue;
        if (item.event.type === 'statusApplied' && item.event.actor === memberId) {
          hits.push(item.event.status);
        }
      }
      if (hits.length === 0) return;
      setFlashes((prev) => {
        const next = { ...prev };
        for (const st of hits) next[st] = until;
        schedulePrune(next);
        return next;
      });
    });

    return () => {
      unsub();
      clearTimer();
    };
  }, [memberId, reducedMotion]);

  return reducedMotion ? {} : flashes;
}

/**
 * A member's dedicated status line with color-coded chips and turns remaining (docs/VISUAL-DESIGN.md §3.2,
 * ETH-384). Always shown on full cards (`None` when clear, without emitting an empty list) and flashes
 * freshly applied statuses with scaled damage/effect tooltips on hover.
 */
export function StatusBadges({ id, compact = false }: { id: EntityId; compact?: boolean }) {
  const key = useSimStore((s) =>
    (s.snapshot?.domains.stats.members[id]?.statuses ?? [])
      .map((st) => `${st.status} ${st.remaining} ${st.potency} ${st.shield ?? ''}`)
      .join('|'),
  );
  const flashes = useStatusFlashes(id);
  if (key === '') {
    if (compact) return null;
    return (
      <div className={styles.statusRow} data-empty="true">
        <span className={styles.statusRowLabel}>Statuses</span>
        <span className={styles.statusNone}>None</span>
      </div>
    );
  }
  return (
    <div className={styles.statusRow}>
      {!compact && <span className={styles.statusRowLabel}>Statuses</span>}
      <ul className={styles.statuses} aria-label="Statuses">
        {key.split('|').map((entry, i) => {
          const [statusId = '', remaining = '0', potency = '1', shieldStr = ''] = entry.split(' ');
          const def = STATUSES.has(statusId) ? STATUSES.get(statusId) : undefined;
          const name = def?.name ?? contentName(statusId);
          const turns = Number(remaining);
          const potencyNum = Number(potency);
          const shield = shieldStr === '' ? null : Number(shieldStr);
          const effectLines = def === undefined ? [] : statusEffectLines(def, potencyNum);
          const flashing = flashes[statusId] !== undefined;
          return (
            <li key={`${statusId}-${i}`}>
              <Tooltip
                content={
                  <>
                    <strong>{name}</strong>
                    {potency !== '1' && <> ×{potency}</>}
                    {def?.harmful ? ' (harmful)' : ' (helpful)'}
                    {effectLines.length > 0 && (
                      <div className={styles.statusTooltipEffect}>{effectLines.join(' · ')}</div>
                    )}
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
                <span
                  className={styles.status}
                  style={def ? ({ '--swatch': def.glyph.color } as CSSProperties) : undefined}
                  data-harmful={def?.harmful || undefined}
                  data-flash={flashing || undefined}
                  tabIndex={0}
                >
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
    </div>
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
