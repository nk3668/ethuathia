import type { MouseEvent } from 'react';
import { FEATURE_COMPANION } from '../../content';
import { NEAR_DEATH_FRACTION } from '../../sim';
import type { CompanionView, EntityId } from '../../sim';
import { Bar, Card, Tooltip } from '../kit';
import { useUiStore } from '../stores/uiStore';
import { GoodsMarkers } from './GoodsMarker';
import { FloorTag, IntentLine, LowHpFlag, UNTRAINED_TEXT } from './memberParts';
import styles from './PartyCard.module.css';
import { LevelBadge, StatusBadges } from './PartyStats';
import { SlotBadge } from './SlotBadge';
import { contentName } from './text';
import { useMember, useUntrained } from './useMember';

/** Past this many marks and statuses, a card shows statuses as glyph and turns alone. */
const DENSE_OVER = 3;

export interface PartyCardProps {
  id: EntityId;
  /** 1-based party slot, shown as the number badge. */
  slot: number;
  compact: boolean;
  companions?: readonly CompanionView[];
}

/**
 * One adventurer in the party column (docs/VISUAL-DESIGN.md §3.2). It never changes size or
 * content when selected: their details open in the right panel (ETH-395).
 */
export function PartyCard({ id, slot, compact, companions }: PartyCardProps) {
  const member = useMember(id);
  const untrained = useUntrained(member);
  const selected = useUiStore((s) => s.selected === id);
  if (!member) return null;
  const { alive, lowHp, possessed } = member;

  const toggle = () => {
    const ui = useUiStore.getState();
    ui.select(selected ? null : id);
    // At wide widths a collapsed panel opens, so the details are there to read. The narrow drawer
    // stays shut: clicking a card there is also how you follow someone on the map.
    if (!selected && !compact) ui.setSidePanelCollapsed(false);
  };
  /** A click anywhere on the card selects, except on the card's own controls and tooltips. */
  const onCardClick = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('button, a, input, select, [tabindex]') === null) toggle();
  };

  const nameButton = (
    <button type="button" className={styles.name} aria-pressed={selected} onClick={toggle} title={member.name}>
      <SlotBadge slot={slot} />
      <span className={styles.nameText}>{member.name}</span>
    </button>
  );
  const hp = (
    <Bar
      label="HP"
      tone="hp"
      value={member.hp}
      max={member.maxHp}
      shield={member.ward}
      showValue={!compact}
      ariaLabel={`${member.name}'s HP`}
      className={compact ? styles.compactBar : styles.vital}
    />
  );

  const allies = companions !== undefined && companions.length > 0 && (
    <ul className={styles.companions} aria-label="Companions">
      {companions.map((companion) => (
        <li key={companion.id} className={styles.companion}>
          <span className={styles.nameText} title={companion.name}>{companion.name}</span>
          <Tooltip content={FEATURE_COMPANION.description}>
            <span className={styles.companionKind} tabIndex={0}>{companion.kind}</span>
          </Tooltip>
          <div className={styles.companionHp} title={`${companion.hp} of ${companion.maxHp} HP`}>
            <Bar label="HP" tone="hp" value={companion.hp} max={companion.maxHp} ariaLabel={`${companion.name} HP`} />
          </div>
        </li>
      ))}
    </ul>
  );

  if (compact) {
    return (
      <Card
        selected={selected}
        className={styles.compact}
        onClick={onCardClick}
        data-dead={!alive || undefined}
        data-low-hp={lowHp || undefined}
      >
        {nameButton}
        {alive ? (
          <div className={styles.compactHp}>
            {lowHp && (
              <span className={styles.lowHpCompact} title={`Low HP (under ${Math.round(NEAR_DEATH_FRACTION * 100)}%)`}>
                <span aria-hidden="true">⚠</span>
                <span className="sr-only">Low HP</span>
              </span>
            )}
            {hp}
          </div>
        ) : (
          <span className={styles.dead}>✝ Dead</span>
        )}
        {alive && <StatusBadges id={id} compact />}
        {alive && <GoodsMarkers id={id} name={member.name} />}
        {member.depth !== null && (
          <div className={styles.compactFloor}>
            <FloorTag member={member} />
          </div>
        )}
        {allies}
      </Card>
    );
  }

  const flags = alive ? Number(lowHp) + Number(possessed) + Number(untrained) : 0;

  return (
    <Card
      selected={selected}
      className={styles.card}
      onClick={onCardClick}
      data-dead={!alive || undefined}
      data-low-hp={lowHp || undefined}
      data-possessed={(alive && possessed) || undefined}
    >
      <div className={styles.head}>
        {nameButton}
        <span className={styles.about}>
          {member.role !== null && (
            <>
              <span className={styles.role}>{member.role}</span>
              <span className={styles.sep}> · </span>
            </>
          )}
          <span className={styles.className}>{contentName(member.classId)}</span>
        </span>
        <span className={styles.floor}>
          <FloorTag member={member} />
        </span>
        <span className={styles.level}>
          <LevelBadge id={id} classId={member.classId} />
        </span>
      </div>
      {hp}
      {member.maxMp > 0 && (
        <Bar label="MP" tone="mp" value={member.mp} max={member.maxMp} ariaLabel={`${member.name}'s MP`} className={styles.vital} />
      )}
      <div className={styles.flags} data-dense={(alive && flags + member.statusCount > DENSE_OVER) || undefined}>
        {!alive && <span className={styles.dead}>✝ Dead</span>}
        {lowHp && <LowHpFlag />}
        {alive && possessed && (
          <Tooltip
            content={member.awaitingInput ? 'You are playing them: the run waits for your command.' : 'You are playing them.'}
          >
            <span className={styles.possessed} tabIndex={0}>
              <span aria-hidden="true">◉ </span>Possessed
            </span>
          </Tooltip>
        )}
        {alive && untrained && (
          <Tooltip content={`Not yet trained by the guild. ${UNTRAINED_TEXT}`}>
            <span className={styles.untrained} tabIndex={0}>
              <span aria-hidden="true">⚑</span>
              <span className={styles.flagWord}> Untrained</span>
              <span className="sr-only">: not yet trained by the guild</span>
            </span>
          </Tooltip>
        )}
        {alive && <GoodsMarkers id={id} name={member.name} />}
        {alive && <StatusBadges id={id} compact />}
      </div>
      {alive && <IntentLine member={member} className={styles.intent} />}
      {allies}
    </Card>
  );
}
