import type { Ref } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EQUIP_SLOTS } from '../../content';
import type { EntityId } from '../../sim';
import { Explain } from '../codex/Explain';
import { keyHint } from '../input/keymap';
import { togglePossession } from '../input/useKeymap';
import { Bar, Button, Tabs, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { HERO_TABS, useUiStore } from '../stores/uiStore';
import type { HeroTab } from '../stores/uiStore';
import { MemberTactics } from '../tactics/MemberTactics';
import type { BuildLinks } from '../tactics/useTactics';
import { QueuedGives } from './GiveControls';
import styles from './HeroDetails.module.css';
import { FloorTag, IntentLine, LowHpFlag, UNTRAINED_TEXT } from './memberParts';
import { PartyAbilities } from './PartyAbilities';
import { EquippedGear, Pack } from './PartyPack';
import { AttributeChips, CombatStats, LevelBadge, StatusBadges, XpBar } from './PartyStats';
import { SlotBadge } from './SlotBadge';
import { contentName } from './text';
import { useMember, useUntrained } from './useMember';

export interface HeroDetailsProps {
  id: EntityId;
  /** 1-based party slot. */
  slot: number;
  links: BuildLinks;
  backRef: Ref<HTMLButtonElement>;
  onBack(): void;
}

/**
 * The selected adventurer in the right panel (docs/VISUAL-DESIGN.md §3.3, ETH-395): who they are and
 * Possess at the top, then their stats and abilities, gear and pack, and tactics.
 */
export function HeroDetails({ id, slot, links, backRef, onBack }: HeroDetailsProps) {
  const member = useMember(id);
  const untrained = useUntrained(member);
  const tab = useUiStore((s) => s.heroTab);
  const setHeroTab = useUiStore((s) => s.setHeroTab);
  const counts = useSimStore(
    useShallow((s) => {
      const pack = s.snapshot?.domains.items.members[id];
      return { equipped: pack?.equipped.length ?? 0, items: pack?.items.length ?? 0 };
    }),
  );
  if (!member) return null;
  const { name, alive, possessed } = member;

  const tactics = <MemberTactics id={id} links={links} />;
  const content: Record<HeroTab, { label: string; content: React.ReactNode }> = {
    stats: {
      label: 'Stats',
      content: (
        <div className={styles.section}>
          <XpBar id={id} name={name} />
          <AttributeChips id={id} />
          <CombatStats id={id} />
          <PartyAbilities id={id} name={name} possessed={possessed} />
        </div>
      ),
    },
    gear: {
      label: `Gear (${counts.equipped}/${EQUIP_SLOTS.length}) · Pack (${counts.items})`,
      content: (
        <div className={styles.section}>
          <EquippedGear id={id} possessed={possessed} />
          <Pack id={id} possessed={possessed} />
        </div>
      ),
    },
    tactics: { label: 'Tactics', content: tactics },
  };

  return (
    <div className={styles.hero}>
      <div>
        <Button ref={backRef} variant="ghost" onClick={onBack}>
          <span aria-hidden="true">‹ </span>Back to party
        </Button>
      </div>
      <header className={styles.header}>
        <h3 className={styles.name}>
          <SlotBadge slot={slot} /> {name}
        </h3>
        <LevelBadge id={id} classId={member.classId} />
        <p className={styles.kind}>
          <Explain id={member.raceId}>{contentName(member.raceId)}</Explain> <Explain id={member.classId}>{contentName(member.classId)}</Explain>
          {member.role !== null && <> · {member.role}</>}
        </p>
        <FloorTag member={member} />
      </header>
      {untrained && (
        <Tooltip content={UNTRAINED_TEXT}>
          <p className={styles.untrained} tabIndex={0}>
            Not yet trained by the guild
          </p>
        </Tooltip>
      )}
      {alive && possessed && (
        <p className={styles.possessedBanner}>
          <span aria-hidden="true">◉ </span>Possessed{member.awaitingInput && ' · your move'}
        </p>
      )}
      {member.lowHp && (
        <div>
          <LowHpFlag />
        </div>
      )}
      <Bar label="HP" tone="hp" value={member.hp} max={member.maxHp} shield={member.ward} ariaLabel={`${name}'s HP`} />
      {member.maxMp > 0 && <Bar label="MP" tone="mp" value={member.mp} max={member.maxMp} ariaLabel={`${name}'s MP`} />}
      {alive ? (
        <>
          <StatusBadges id={id} />
          <IntentLine member={member} className={styles.intent} />
          <div>
            <PossessButton id={id} name={name} possessed={possessed} />
          </div>
          <Tabs
            label={`${name} details`}
            items={HERO_TABS.map((t) => ({ id: t, ...content[t] }))}
            value={tab}
            onChange={(next) => setHeroTab(next as HeroTab)}
          />
        </>
      ) : (
        <>
          <p className={styles.dead}>✝ Dead</p>
          <FallenGives id={id} />
          {tactics}
        </>
      )}
    </div>
  );
}

/**
 * Possess or release this adventurer (ETH-066), the same as `P` with them selected or a
 * double-click on them on the map.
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
    <section className={styles.section} aria-label="Queued gives">
      <QueuedGives id={id} share={{ gives }} />
    </section>
  );
}
