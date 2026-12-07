import { useEffect, useRef, useState } from 'react';
import { ABILITIES } from '../../content';
import type { AbilityDef } from '../../content';
import type { AbilityView, EntityId } from '../../sim';
import { ExplainCard } from '../codex/Explain';
import { triggerAbility } from '../input/actions';
import { keyHint } from '../input/keymap';
import { abilityBlockerFrom, silencingStatusOn } from '../input/targeting';
import { Tooltip } from '../kit';
import { HIT_FLASH_MS, REDUCED_MOTION_QUERY } from '../map/MapCanvas';
import { useSimStore } from '../stores/simStore';
import styles from './PartyAbilities.module.css';
import { useMediaQuery } from './useMediaQuery';

type ChipState = 'ready' | 'cooldown' | 'low-mp' | 'blocked';

function chipState(
  view: AbilityView,
  def: AbilityDef | undefined,
  mp: number,
  silenced: string | null,
  blocker: string | null,
): ChipState {
  if (view.triggered) {
    if (view.usedThisFloor === true) return 'blocked';
    return view.cooldown > 0 ? 'cooldown' : 'ready';
  }
  if (silenced !== null || (def?.strike?.weapon === 'ranged' && view.range < 1)) return 'blocked';
  if (view.cooldown > 0) return 'cooldown';
  if (mp < view.mp) return 'low-mp';
  return blocker === null ? 'ready' : 'blocked';
}

function talentDeltaNote(name: string, def: AbilityDef, view: AbilityView): string | null {
  const parts: string[] = [];
  if (typeof def.range === 'number' && view.range !== def.range) {
    parts.push(`Range ${view.range} tiles (base ${def.range})`);
  }
  if (typeof def.radius === 'number' && view.radius !== def.radius) {
    parts.push(`Radius ${view.radius} tiles (base ${def.radius})`);
  }
  if (view.maxCooldown !== def.cooldown) {
    parts.push(`${view.maxCooldown}-turn cooldown (base ${def.cooldown})`);
  }
  const baseMp = def.mp ?? 0;
  if (view.mp !== baseMp) {
    parts.push(`${view.mp} MP (base ${baseMp})`);
  }
  return parts.length === 0 ? null : `For ${name}: ${parts.join(', ')}.`;
}

function liveStateLine(view: AbilityView, mp: number, maxMp: number, blocker: string | null): string {
  if (view.triggered) {
    if (view.usedThisFloor === true) return 'Triggered passive · already used on this floor';
    if (view.cooldown > 0) return `Triggered passive · recovering (${view.cooldown}t)`;
    return 'Triggered passive · armed';
  }
  if (blocker !== null) return blocker;
  return view.mp > 0 ? `Ready (${view.mp} MP; ${mp}/${maxMp} MP)` : 'Ready';
}

function chipMetaText(view: AbilityView, state: ChipState): { shown: string; spoken: string } {
  if (view.triggered) {
    if (view.usedThisFloor === true) return { shown: 'Auto · Used', spoken: 'Triggered passive, already used on this floor' };
    if (view.cooldown > 0) return { shown: `Auto · ${view.cooldown}t`, spoken: `Triggered passive, ${view.cooldown} turns cooldown` };
    return { shown: 'Auto', spoken: 'Triggered passive, ready' };
  }
  if (state === 'cooldown') {
    return {
      shown: `${view.cooldown}t`,
      spoken: `${view.cooldown} ${view.cooldown === 1 ? 'turn' : 'turns'} cooldown`,
    };
  }
  if (state === 'low-mp') {
    return {
      shown: `${view.mp} MP ✗`,
      spoken: `Needs ${view.mp} MP`,
    };
  }
  if (state === 'blocked') {
    return {
      shown: view.mp > 0 ? `${view.mp} MP · ⊘` : '⊘',
      spoken: 'Unavailable',
    };
  }
  return view.mp > 0 ? { shown: `${view.mp} MP`, spoken: `${view.mp} MP, ready` } : { shown: '', spoken: 'Ready' };
}

function useAbilityFlashes(memberId: EntityId): Record<string, number> {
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
        if (
          (item.event.type === 'abilityUsed' || item.event.type === 'abilityTriggered') &&
          item.event.actor === memberId
        ) {
          hits.push(item.event.ability);
        }
      }
      if (hits.length === 0) return;
      setFlashes((prev) => {
        const next = { ...prev };
        for (const ab of hits) next[ab] = until;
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

interface MemberAbilitiesSlice {
  mp: number;
  maxMp: number;
  abilities: AbilityView[];
  silenced: string | null;
}

/**
 * The party card's ability row (ETH-206): active abilities first (clickable to cast/aim when
 * possessed), triggered passives after, with non-color-only state indicators and full Codex +
 * live talent-delta tooltips.
 */
export function PartyAbilities({ id, name, possessed }: { id: EntityId; name: string; possessed: boolean }) {
  const key = useSimStore((s) => {
    const snap = s.snapshot;
    const m = snap?.party.find((member) => member.id === id);
    if (snap === null || m === undefined || !m.alive || m.abilities.length === 0) return '';
    const slice: MemberAbilitiesSlice = {
      mp: m.mp,
      maxMp: m.maxMp,
      abilities: m.abilities,
      silenced: silencingStatusOn(snap, id),
    };
    return JSON.stringify(slice);
  });
  const flashes = useAbilityFlashes(id);
  if (key === '') return null;
  const slice = JSON.parse(key) as MemberAbilitiesSlice;

  const active = slice.abilities.filter((a) => !a.triggered);
  const passive = slice.abilities.filter((a) => a.triggered);
  const ordered = [...active, ...passive];
  const slotIndex = new Map(active.map((a, idx) => [a.id, idx]));

  return (
    <ul className={styles.abilities} aria-label="Abilities">
      {ordered.map((view) => {
        const def = ABILITIES.has(view.id) ? ABILITIES.get(view.id) : undefined;
        const label = def?.name ?? view.id;
        const blocker = view.triggered ? null : abilityBlockerFrom(view, slice.mp, slice.silenced);
        const state = chipState(view, def, slice.mp, slice.silenced, blocker);
        const meta = chipMetaText(view, state);
        const slot = slotIndex.get(view.id);
        const slotHint = slot !== undefined && slot < 9 ? keyHint({ type: 'castSlot', slot }) : { keys: '', hint: '' };
        const delta = def === undefined ? null : talentDeltaNote(name, def, view);
        const stateLine = liveStateLine(view, slice.mp, slice.maxMp, blocker);
        const flashing = flashes[view.id] !== undefined;

        const tooltipContent = (
          <>
            <ExplainCard id={view.id} fields="all" reveal />
            <div className={styles.tooltipFooter}>
              {delta !== null && <span>{delta}</span>}
              <span className={styles.tooltipState}>{stateLine}</span>
              {possessed && !view.triggered && blocker === null && (
                <span>
                  Click{slotHint.hint !== '' ? ` or press ${slotHint.keys}` : ''} to {def?.target === 'self' ? 'use' : 'aim'}.
                </span>
              )}
            </div>
          </>
        );

        const inner = (
          <>
            {possessed && slot !== undefined && slot < 9 && (
              <span className={styles.slotKey} aria-hidden="true">
                ⇧{slot + 1}
              </span>
            )}
            <span>{label}</span>
            {meta.shown !== '' && (
              <span className={styles.meta} aria-hidden="true">
                {meta.shown}
              </span>
            )}
            <span className="sr-only"> ({meta.spoken})</span>
          </>
        );

        if (possessed && !view.triggered) {
          if (blocker !== null) {
            return (
              <li key={view.id}>
                <Tooltip content={tooltipContent}>
                  <span tabIndex={0} className={styles.chipWrap}>
                    <button
                      type="button"
                      disabled
                      className={styles.chip}
                      data-state={state}
                      data-flash={flashing || undefined}
                      aria-keyshortcuts={slotHint.keys || undefined}
                    >
                      {inner}
                    </button>
                  </span>
                </Tooltip>
              </li>
            );
          }
          return (
            <li key={view.id}>
              <Tooltip content={tooltipContent}>
                <button
                  type="button"
                  className={styles.chip}
                  data-state={state}
                  data-flash={flashing || undefined}
                  aria-keyshortcuts={slotHint.keys || undefined}
                  onClick={() => triggerAbility(view.id, slot)}
                >
                  {inner}
                </button>
              </Tooltip>
            </li>
          );
        }

        return (
          <li key={view.id}>
            <Tooltip content={tooltipContent}>
              <span
                tabIndex={0}
                className={styles.chip}
                data-state={state}
                data-triggered={view.triggered || undefined}
                data-flash={flashing || undefined}
              >
                {inner}
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
