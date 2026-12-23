import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EQUIP_SLOTS } from '../../content';
import { isAvailable } from '../../meta';
import { NEAR_DEATH_FRACTION, optionName } from '../../sim';
import type { EntityId } from '../../sim';
import { Explain } from '../codex/Explain';
import { keyHint } from '../input/keymap';
import { floorDepthOf } from '../map/follow';
import { runKeyAction, togglePossession } from '../input/useKeymap';
import { Bar, Button, Card, Panel, Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './PartyColumn.module.css';
import { PartyAbilities } from './PartyAbilities';
import { EquippedGear, Pack } from './PartyPack';
import { SlotBadge } from './SlotBadge';
import { QueuedGives } from './GiveControls';
import { AttributeChips, CombatStats, LevelBadge, StatusBadges, XpBar } from './PartyStats';
import { intentView } from '../tactics/intentText';
import { contentName } from './text';

export interface PartyColumnProps {
  /** One line per member (number, name, HP) instead of the full card. */
  compact: boolean;
}

export type CardView = 'all' | 'stats' | 'gear' | 'pack';

/**
 * The party column (docs/VISUAL-DESIGN.md §3.2). Party cards get their full content (level,
 * status badges, intent links) in M1.
 */
export function PartyColumn({ compact }: PartyColumnProps) {
  const ids = useSimStore(useShallow((s) => s.snapshot?.party.map((m) => m.id) ?? []));
  const [chosenView, setChosenView] = useState<CardView | null>(null);
  const activeView: CardView = chosenView ?? (ids.length >= 3 ? 'stats' : 'all');
  return (
    <Panel
      title="Party"
      className={styles.column}
      actions={
        ids.length > 0 ? (
          <div role="group" aria-label="Cycle adventurers" className={styles.cycle}>
            <CycleButton step={-1} />
            <CycleButton step={1} />
          </div>
        ) : undefined
      }
    >
      {ids.length === 0 ? (
        <p className={styles.empty}>No adventurers yet.</p>
      ) : (
        <ol className={styles.list}>
          {ids.map((id, slot) => (
            <li key={id}>
              <PartyCard id={id} slot={slot + 1} compact={compact} cardView={activeView} onChangeView={setChosenView} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

const CYCLE_TEXT = {
  [-1]: { glyph: '‹', label: 'Previous adventurer' },
  [1]: { glyph: '›', label: 'Next adventurer' },
} as const;

/**
 * Selects the previous or next living adventurer, the same as its keys in the keymap (`Q`/`[` and
 * `E`/`]`). The map's follow camera and the selected card move with the selection.
 */
function CycleButton({ step }: { step: 1 | -1 }) {
  const { glyph, label } = CYCLE_TEXT[step];
  const keys = keyHint({ type: 'cycleSelection', step });
  return (
    <Tooltip
      placement="bottom"
      content={
        <>
          <strong>{label}</strong>
          <br />
          Select and follow the {step === 1 ? 'next' : 'previous'} living adventurer.
          {keys.hint && (
            <>
              <br />
              {keys.hint}
            </>
          )}
        </>
      }
    >
      <Button
        variant="ghost"
        className={styles.cycleButton}
        onClick={() => runKeyAction({ type: 'cycleSelection', step })}
        aria-keyshortcuts={keys.keys || undefined}
      >
        <span aria-hidden="true">{glyph}</span>
        <span className="sr-only">{label}</span>
      </Button>
    </Tooltip>
  );
}

interface PartyCardProps {
  id: EntityId;
  /** 1-based party slot, shown as the number badge. */
  slot: number;
  compact: boolean;
  cardView: CardView;
  onChangeView: (view: CardView) => void;
}

/** The fields a card shows, all primitives, so a card only re-renders when one changes. */
function useMember(id: EntityId) {
  return useSimStore(
    useShallow((s) => {
      const m = s.snapshot?.party.find((member) => member.id === id);
      if (!m) return null;
      const statuses = s.snapshot?.domains.stats.members[id]?.statuses ?? [];
      let ward = 0;
      for (const st of statuses) {
        if (st.shield !== undefined && st.shield > 0) ward += st.shield;
      }
      // A floor is shown only while some living member is on another one: for the living, while they
      // are split; for the fallen, while the others are elsewhere.
      const snap = s.snapshot;
      const split = snap?.party.some((other) => other.alive && other.floor !== m.floor) ?? false;
      return {
        depth: split && snap !== null ? floorDepthOf(m.floor, snap.floor, snap.domains.floors.deepest) : null,
        onMap: m.floor === snap?.floor.id,
        name: m.name,
        raceId: m.raceId,
        classId: m.classId,
        alive: m.alive,
        hp: m.hp,
        maxHp: m.maxHp,
        ward,
        mp: m.mp,
        maxMp: m.maxMp,
        intent: m.intent === null ? null : intentView(m.intent).text,
        rule: m.intent === null ? null : intentView(m.intent).via,
        role: m.tactics === null ? null : optionName(m.tactics.role),
        possessed: m.possessed,
        awaitingInput: m.awaitingInput,
      };
    }),
  );
}

/**
 * Which floor a member is on while a living member is on another (ETH-381). The floor the map shows is marked
 * with a ring glyph and a border, and says so to screen readers.
 */
function FloorTag({ name, alive, depth, onMap }: { name: string; alive: boolean; depth: number; onMap: boolean }) {
  const where = `${name} ${alive ? 'is' : 'fell'} on floor ${depth}`;
  return (
    <Tooltip
      content={
        onMap ? `${where}, the floor the map shows.` : `${where}, not the floor the map shows. Select their card to show it.`
      }
    >
      <span className={styles.floorTag} data-on-map={onMap || undefined} tabIndex={0}>
        {onMap && <span aria-hidden="true">◉ </span>}
        Floor {depth}
        {onMap && <span className="sr-only">, on the map</span>}
      </span>
    </Tooltip>
  );
}

/**
 * Possess or release this adventurer (ETH-066), the same as `P` with it selected or a
 * double-click on it on the map.
 */
function PossessButton({ id, name, possessed }: { id: EntityId; name: string; possessed: boolean }) {
  const keys = keyHint({ type: 'togglePossession' });
  return (
    <Tooltip
      content={
        <>
          <strong>{possessed ? `Release ${name}` : `Possess ${name}`}</strong>
          <br />
          {possessed
            ? 'Hand them back to the AI, which decides their next turn.'
            : 'Play them yourself: the run waits for your command at each of their turns. Move or attack with WASD (Q/E/Z/C diagonals), the arrows or the numpad; Shift+1–9 or M casts abilities, R shoots, T throws, G picks up, > and < take the stairs, F uses what is in reach (a fountain underfoot), V consumes a nearby corpse, . or X waits. Press ? for all keys.'}
          {keys.hint && (
            <>
              <br />
              {keys.hint}
            </>
          )}
        </>
      }
    >
      <Button
        variant="ghost"
        className={styles.possess}
        pressed={possessed}
        aria-keyshortcuts={keys.keys || undefined}
        onClick={() => {
          useUiStore.getState().select(id);
          togglePossession();
        }}
      >
        {possessed ? 'Release' : 'Possess'}
      </Button>
    </Tooltip>
  );
}

function FallenGives({ id }: { id: EntityId }) {
  const gives = useSimStore(useShallow((s) => s.snapshot?.domains.items.members[id]?.share?.gives ?? []));
  if (gives.length === 0) return null;
  return (
    <section className={styles.pack} aria-label="Queued gives">
      <QueuedGives id={id} share={{ gives }} />
    </section>
  );
}

function PartyCard({ id, slot, compact, cardView, onChangeView }: PartyCardProps) {
  const member = useMember(id);
  const counts = useSimStore(
    useShallow((s) => {
      const pack = s.snapshot?.domains.items.members[id];
      return { equipped: pack?.equipped.length ?? 0, items: pack?.items.length ?? 0 };
    }),
  );
  // A class or race the guild hasn't bought yet came as a teaser recruit (ETH-036).
  const untrained = useProfileStore((s) => member !== null && !(isAvailable(s.profile, member.classId) && isAvailable(s.profile, member.raceId)));
  const selectedId = useUiStore((s) => s.selected);
  const selected = selectedId === id;
  const select = useUiStore((s) => s.select);
  if (!member) return null;

  const showDetails = selected || (selectedId === null && slot === 1);
  const showStats = cardView === 'all' || cardView === 'stats';
  const showGear = cardView === 'all' || cardView === 'gear';
  const showPack = (cardView === 'all' && selected) || cardView === 'pack';

  const nameButton = (
    <button
      type="button"
      className={styles.name}
      aria-pressed={selected}
      onClick={() => select(selected ? null : id)}
    >
      <SlotBadge slot={slot} />
      {member.name}
    </button>
  );
  const lowHp = member.alive && member.maxHp > 0 && member.hp / member.maxHp < NEAR_DEATH_FRACTION;
  const floorTag =
    member.depth === null ? null : <FloorTag name={member.name} alive={member.alive} depth={member.depth} onMap={member.onMap} />;
  const hp = (
    <Bar
      label="HP"
      tone="hp"
      value={member.hp}
      max={member.maxHp}
      shield={member.ward}
      showValue={!compact}
      ariaLabel={`${member.name}'s HP`}
      className={compact ? styles.compactBar : undefined}
    />
  );

  if (compact) {
    return (
      <Card
        selected={selected}
        className={styles.compact}
        data-dead={!member.alive || undefined}
        data-low-hp={lowHp || undefined}
      >
        {nameButton}
        {member.alive ? (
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
        {member.alive && <StatusBadges id={id} compact />}
        {floorTag !== null && <div className={styles.compactFloor}>{floorTag}</div>}
      </Card>
    );
  }

  return (
    <Card
      selected={selected}
      className={styles.card}
      data-dead={!member.alive || undefined}
      data-low-hp={lowHp || undefined}
      data-possessed={(member.alive && member.possessed) || undefined}
      data-expanded={showDetails || undefined}
    >
      {member.alive && member.possessed && (
        <p className={styles.possessedBanner}>
          <span aria-hidden="true">◉ </span>Possessed{member.awaitingInput && ' · your move'}
        </p>
      )}
      <div className={styles.header}>
        <span className={styles.who}>
          {nameButton}
          {member.role !== null && <span className={styles.role}> · {member.role}</span>}
        </span>
        <span className={styles.headerMeta}>
          {lowHp && <span className={styles.lowHp}>⚠ Low HP</span>}
          <LevelBadge id={id} classId={member.classId} />
        </span>
      </div>
      <div className={styles.kindLine}>
        <p className={styles.kind}>
          <Explain id={member.raceId}>{contentName(member.raceId)}</Explain> <Explain id={member.classId}>{contentName(member.classId)}</Explain>
        </p>
        {floorTag}
      </div>
      {untrained && (
        <Tooltip content="A teaser recruit: a class or race a run has revealed but the town hasn't bought yet. It plays normally and earns Mastery for its class.">
          <p className={styles.untrained} tabIndex={0}>
            Not yet trained by the guild
          </p>
        </Tooltip>
      )}
      {hp}
      {member.maxMp > 0 && (
        <Bar label="MP" tone="mp" value={member.mp} max={member.maxMp} ariaLabel={`${member.name}'s MP`} />
      )}
      {member.alive && <StatusBadges id={id} />}
      {member.alive && showDetails && (
        <div className={styles.cardTabs} role="tablist" aria-label={`${member.name} view`}>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'stats', label: 'Stats' },
              { id: 'gear', label: `Gear (${counts.equipped}/${EQUIP_SLOTS.length})` },
              { id: 'pack', label: `Pack (${counts.items})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={cardView === t.id}
              className={styles.cardTab}
              onClick={() => {
                onChangeView(t.id);
                if ((t.id === 'gear' || t.id === 'pack') && !selected) select(id);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {member.alive && showDetails && showStats && <XpBar id={id} name={member.name} />}
      {member.alive && showDetails && showStats && <AttributeChips id={id} />}
      {member.alive && showDetails && showStats && <CombatStats id={id} />}
      {member.alive && showDetails && showStats && <PartyAbilities id={id} name={member.name} possessed={member.possessed} />}
      {member.alive && (
        <div className={styles.cardFooter}>
          <PossessButton id={id} name={member.name} possessed={member.possessed} />
          {!showDetails && (
            <button type="button" className={styles.detailsHint} onClick={() => select(id)}>
              Details ▸
            </button>
          )}
        </div>
      )}
      {member.alive ? (
        <p
          className={styles.intent}
          title={
            member.awaitingInput
              ? 'Waiting for your command · player'
              : member.intent === null
                ? 'Getting ready'
                : `${member.intent} · ${member.rule}`
          }
        >
          <span aria-hidden="true">➤ </span>
          {member.awaitingInput ? (
            <>
              Waiting for your command
              <span className={styles.rule}> · player</span>
            </>
          ) : member.intent === null ? (
            'Getting ready'
          ) : (
            <>
              {member.intent}
              <span className={styles.rule}> · {member.rule}</span>
            </>
          )}
        </p>
      ) : (
        <p className={styles.dead}>✝ Dead</p>
      )}
      {((member.alive && showDetails && (showGear || showPack)) || (!member.alive && selected)) && (
        <div className={styles.cardLower}>
          {member.alive && showDetails && showGear && (
            <EquippedGear
              id={id}
              selected={selected || cardView === 'gear'}
              possessed={member.possessed}
              showAllSlots={cardView === 'gear'}
              onSelect={() => {
                select(id);
                onChangeView('pack');
              }}
            />
          )}
          {member.alive && showDetails && showPack && <Pack id={id} possessed={member.possessed} />}
          {!member.alive && selected && <FallenGives id={id} />}
        </div>
      )}
    </Card>
  );
}
