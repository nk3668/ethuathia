/**
 * Flag-driven mechanics for rare mid-run cursed modifiers (ETH-105):
 * - **Gilded Yoke** (`curse.gilded_yoke`): +50% gold finds, and −1 Speed per 30 gold carried (up to −25).
 * - **Flickering Dark** (`curse.flickering_dark`): deterministic 24-turn rhythm (12 bright / 12 Eclipse:
 *   party −4 Sight, monsters +3 Accuracy, +2 Damage).
 * - **Death's Wake** (`curse.deaths_wake`): when a monster dies, living monsters within 3 tiles gain
 *   Hasted (3t) and Emboldened (4t), and adjacent living party members take 15% of Max HP (2–10 dmg).
 *
 * Every hook returns immediately with zero RNG and zero state changes when its flag is off.
 */
import {
  DEATHS_WAKE_EMBOLDEN_TURNS,
  DEATHS_WAKE_HASTE_TURNS,
  DEATHS_WAKE_HP_PERCENT,
  DEATHS_WAKE_MAX_DAMAGE,
  DEATHS_WAKE_MIN_DAMAGE,
  DEATHS_WAKE_RADIUS,
  FEATURE_GILDED_SCALES,
  FEATURE_MOURNING_CENSER,
  FEATURE_SNUFFED_LANTERN,
  FLICKERING_DARK_CYCLE,
  FLICKERING_DARK_ECLIPSE_START,
  FLICKERING_DARK_MONSTER_ACCURACY,
  FLICKERING_DARK_MONSTER_DAMAGE,
  FLICKERING_DARK_PARTY_SIGHT,
  GILDED_YOKE_GOLD_BONUS_PERCENT,
  GILDED_YOKE_GOLD_PER_SPEED,
  GILDED_YOKE_MAX_PENALTY,
} from '../../content';
import type { Pos } from '../../core';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { partyVisible } from '../perception';
import type { ActorEntity, FloorId, RunState } from '../state';
import { runEffect } from './effects';
import { statValue } from './getStat';
import { runFlag } from './runModifiers';
import { applyStatus } from './statuses';
import type { StatProvider } from './types';

export const FLAG_DEATHS_WAKE = 'curse.deaths_wake';
export const FLAG_GILDED_YOKE = 'curse.gilded_yoke';
export const FLAG_FLICKERING_DARK = 'curse.flickering_dark';

export type EclipsePhase = 'bright' | 'eclipse';

/** True during the Eclipse half of Flickering Dark's 24-turn rhythm (turns 12..23 mod 24). */
export function isEclipseTurn(turn: number): boolean {
  return ((turn % FLICKERING_DARK_CYCLE) + FLICKERING_DARK_CYCLE) % FLICKERING_DARK_CYCLE >= FLICKERING_DARK_ECLIPSE_START;
}

export function eclipsePhaseAt(turn: number): EclipsePhase {
  return isEclipseTurn(turn) ? 'eclipse' : 'bright';
}

/** Gold gained after Gilded Yoke's +50% bonus (exact `baseAmount` when the curse is off). */
export function gildedYokeGoldAmount(state: RunState, baseAmount: number): number {
  if (!runFlag(state, FLAG_GILDED_YOKE)) return baseAmount;
  return Math.ceil(baseAmount * (1 + GILDED_YOKE_GOLD_BONUS_PERCENT / 100));
}

/** Gilded Yoke: slows every party actor by −1 Speed per 30 gold carried, capped at −25. */
export const PROVIDER_GILDED_YOKE: StatProvider = {
  id: 'stats.gilded_yoke',
  contribute(state, entity, stat, sink) {
    if (stat !== 'speed' || entity.actor?.faction !== 'party' || !runFlag(state, FLAG_GILDED_YOKE)) return;
    const penalty = Math.min(GILDED_YOKE_MAX_PENALTY, Math.floor(state.domains.items.gold / GILDED_YOKE_GOLD_PER_SPEED));
    if (penalty > 0) sink('add', -penalty, FEATURE_GILDED_SCALES.id, 'Gilded Yoke');
  },
};

/** Flickering Dark: during Eclipse, party −4 Sight; monsters +3 Accuracy and +2 Damage. */
export const PROVIDER_FLICKERING_DARK: StatProvider = {
  id: 'stats.flickering_dark',
  contribute(state, entity, stat, sink) {
    if (entity.actor === undefined || !runFlag(state, FLAG_FLICKERING_DARK) || !isEclipseTurn(state.turn)) return;
    if (entity.actor.faction === 'party') {
      if (stat === 'sight') sink('add', FLICKERING_DARK_PARTY_SIGHT, FEATURE_SNUFFED_LANTERN.id, 'Flickering Dark (Eclipse)');
    } else if (entity.actor.faction === 'monster') {
      if (stat === 'accuracy') sink('add', FLICKERING_DARK_MONSTER_ACCURACY, FEATURE_SNUFFED_LANTERN.id, 'Flickering Dark (Eclipse)');
      else if (stat === 'damage') sink('add', FLICKERING_DARK_MONSTER_DAMAGE, FEATURE_SNUFFED_LANTERN.id, 'Flickering Dark (Eclipse)');
    }
  },
};

/** Emits `eclipseShifted` once whenever Flickering Dark crosses between bright and Eclipse turns. */
export function tickFlickeringDark(state: RunState, emit: Emit): void {
  if (!runFlag(state, FLAG_FLICKERING_DARK)) return;
  const slice = state.domains.stats;
  const phase = eclipsePhaseAt(state.turn);
  if (slice.eclipsePhase === undefined) {
    slice.eclipsePhase = phase;
    return;
  }
  if (slice.eclipsePhase !== phase) {
    slice.eclipsePhase = phase;
    emit({ type: 'eclipseShifted', phase });
  }
}

function chebyshev(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Death's Wake: called right after a slain monster is removed from its floor. Buffs nearby living
 * monsters (`Hasted` 3t, `Emboldened` 4t within 3 tiles) and lashes adjacent living party members
 * for 15% of the slain foe's Max HP (clamped to 2–10 dmg, absorbed by shields). Returns any party
 * members dropped to 0 HP so the caller can settle their fall cleanly through `killActor`.
 */
export function onDeathsWake(state: RunState, victim: ActorEntity, floor: FloorId, pos: Pos, emit: Emit): ActorEntity[] {
  if (!runFlag(state, FLAG_DEATHS_WAKE) || victim.monster === undefined || victim.actor.faction !== 'monster') return [];
  const visible = partyVisible(state, floor);
  const floorData = getFloor(state, floor);
  for (const id of floorData.entities) {
    const other = state.entities[id];
    if (other?.actor === undefined || other.actor.hp <= 0 || other.actor.faction !== 'monster') continue;
    if (chebyshev(other.pos, pos) > DEATHS_WAKE_RADIUS) continue;
    const seen = visible.get(other.pos.x, other.pos.y) === 1;
    applyStatus(state, other, 'status.hasted', DEATHS_WAKE_HASTE_TURNS, emit, 1, true, undefined, undefined, false, !seen);
    applyStatus(state, other, 'status.emboldened', DEATHS_WAKE_EMBOLDEN_TURNS, emit, 1, true, undefined, undefined, false, !seen);
  }
  const backlash = Math.max(
    DEATHS_WAKE_MIN_DAMAGE,
    Math.min(DEATHS_WAKE_MAX_DAMAGE, Math.floor((statValue(state, victim, 'hp') * DEATHS_WAKE_HP_PERCENT) / 100)),
  );
  const fallen: ActorEntity[] = [];
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor === undefined || member.actor.hp <= 0 || member.floor !== floor) continue;
    if (chebyshev(member.pos, pos) > 1) continue;
    runEffect(
      {
        state,
        emit,
        self: member.id,
        source: FEATURE_MOURNING_CENSER.id,
        potency: 1,
        origin: { kind: 'direct', actor: null },
      },
      { kind: 'damage', amount: backlash },
    );
    if (member.actor.hp <= 0) fallen.push(member as ActorEntity);
  }
  return fallen;
}
