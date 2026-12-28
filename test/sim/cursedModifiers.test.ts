/**
 * Simulation tests for ETH-105 (mid-run cursed modifiers):
 * - T0 identity when `cursedModifiers` is off
 * - Unanswered prompt invariance (`prompts: true` vs `false`)
 * - Placement isolation, depth bounds, two-depths secrecy, and no duplicate rare curses
 * - Prompt accept/refuse, stance defaults (Reckless / Plunder / Steady / Cautious / Delve), possession
 * - Every single curse mechanic: Black well, Glass Pact, One-Way Door, Death's Wake (incl. lethal fall),
 *   Gilded Yoke, Flickering Dark, Blood-Roused Dark
 * - Run Summary (`omensOf`), `historySlice` v11->v12 migration, and `winWithOmens` staying Prepare-only
 */
import { describe, expect, it } from 'vitest';
import {
  CLASS_VANGUARD,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  ENCOUNTER_BLACK_WELL,
  ENCOUNTER_CRACKED_MIRROR,
  ENCOUNTER_GILDED_SCALES,
  ENCOUNTER_LATCHING_ARCH,
  ENCOUNTER_MOURNING_CENSER,
  ENCOUNTER_RUSTED_HANDBELL,
  ENCOUNTER_SNUFFED_LANTERN,
  FEATURE_MOURNING_CENSER,
  MONSTER_GLOAM_RAT,
  OMEN_GLOOM,
  RACE_HUMAN,
} from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import { historySlice } from '../../src/meta/slices/history';
import {
  applyCursedModifier,
  createRun,
  cursedOfferAt,
  curseVerdict,
  deserialize,
  emptyRunResult,
  ensureFloor,
  getStat,
  gildedYokeGoldAmount,
  killActor,
  onDeathsWake,
  promptId,
  rewardMultiplier,
  runReport,
  serialize,
  snapshot,
  spawnMonster,
  stateHash,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, EncounterEntity, RunConfig, RunState, SimEvent } from '../../src/sim';
import { checkBelowHalf } from '../../src/sim/stats/effects';
import { omensOf, reportFromRecord } from '../../src/ui/shell/runSummaryText';

const SMALL_FLOOR = [
  '#########',
  '#.......#',
  '#...@...#',
  '#.......#',
  '#.......#',
  '#########',
];

function makeState(overrides: Partial<RunConfig> = {}, seed = 42): RunState {
  return createRun(
    {
      party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }],
      floorTexts: [SMALL_FLOOR],
      monsters: false,
      ...overrides,
    },
    seed,
  );
}

function partyActor(state: RunState): ActorEntity {
  const id = state.party[0];
  if (id === undefined) throw new Error('No party actor');
  return state.entities[id] as ActorEntity;
}

function findEncounter(state: RunState, floorId: string, encounterId: string): EncounterEntity {
  const floor = state.floors[floorId];
  if (floor === undefined) throw new Error(`Floor ${floorId} not built`);
  for (const id of floor.entities) {
    const e = state.entities[id];
    if (e?.feature?.kind === 'encounter' && e.feature.encounter === encounterId) return e as EncounterEntity;
  }
  throw new Error(`Encounter ${encounterId} not found on ${floorId}`);
}

function useInteract(state: RunState, entity: EncounterEntity): SimEvent[] {
  const actor = partyActor(state);
  actor.pos = { x: entity.pos.x - 1, y: entity.pos.y };
  return step(state, [
    { type: 'possess', actor: actor.id },
    { type: 'playerAction', actor: actor.id, action: { id: 'interact', pos: { ...entity.pos } } },
    { type: 'release', actor: actor.id },
  ]);
}

describe('ETH-105 cursed modifiers — identity, placement & secrecy', () => {
  it('keeps stateHash identical when cursedModifiers is unset', () => {
    const a = createRun({ party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], dungeonId: DUNGEON_OLD_DELVE.id, depth: 9 }, 7);
    const b = createRun({ party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], dungeonId: DUNGEON_OLD_DELVE.id, depth: 9 }, 7);
    for (let i = 0; i < 40; i++) {
      step(a, []);
      step(b, []);
    }
    expect(stateHash(a)).toBe(stateHash(b));
  });

  it('never places cursed encounters on floor 1 or bottom floor, and never duplicates rare curses in Underfold', () => {
    let foundAny = false;
    const seenIds = new Set<string>([
      ENCOUNTER_BLACK_WELL.id,
      ENCOUNTER_CRACKED_MIRROR.id,
      ENCOUNTER_LATCHING_ARCH.id,
      ENCOUNTER_MOURNING_CENSER.id,
      ENCOUNTER_GILDED_SCALES.id,
      ENCOUNTER_SNUFFED_LANTERN.id,
      ENCOUNTER_RUSTED_HANDBELL.id,
    ]);
    for (let seed = 1; seed <= 30; seed++) {
      const state = createRun(
        { party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], dungeonId: DUNGEON_UNDERFOLD.id, cursedModifiers: true },
        seed,
      );
      const rareSeen: string[] = [];
      for (let d = 1; d <= 21; d++) {
        const fid = `d${d}`;
        if (state.dungeon.nodes[fid] === undefined) continue;
        ensureFloor(state, fid);
        const floor = state.floors[fid];
        const cursed = (floor?.entities ?? [])
          .map((id) => state.entities[id])
          .filter((e): e is EncounterEntity => e?.feature?.kind === 'encounter' && seenIds.has(e.feature.encounter));
        if (d === 1 || d === 21) expect(cursed).toHaveLength(0);
        for (const c of cursed) {
          foundAny = true;
          if (c.feature.encounter !== ENCOUNTER_BLACK_WELL.id) rareSeen.push(c.feature.encounter);
        }
      }
      expect(new Set(rareSeen).size).toBe(rareSeen.length);
    }
    expect(foundAny).toBe(true);
  });

  it('preserves two-depths secrecy: different rolled depths place identical cursed encounters on shallow floors', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const a = createRun({ party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], dungeonId: DUNGEON_OLD_DELVE.id, depth: 9, cursedModifiers: true }, seed);
      const b = createRun({ party: [{ name: 'Mira', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], dungeonId: DUNGEON_OLD_DELVE.id, depth: 12, cursedModifiers: true }, seed);
      const list = (s: RunState) => {
        const out: string[] = [];
        for (let d = 2; d <= 6; d++) {
          ensureFloor(s, `d${d}`);
          for (const id of s.floors[`d${d}`]?.entities ?? []) {
            const e = s.entities[id];
            if (e?.feature?.kind === 'encounter' && e.feature.encounter.startsWith('encounter.') && e.feature.encounter !== 'encounter.fountain') {
              out.push(`d${d}:${e.feature.encounter}:${JSON.stringify(e.feature.data ?? null)}`);
            }
          }
        }
        return out;
      };
      expect(list(a)).toEqual(list(b));
    }
  });
});

describe('ETH-105 cursed modifiers — prompts, stances & invariance', () => {
  it('keeps non-prompt events identical when prompts are on and unanswered', () => {
    const base = makeState({
      cursedModifiers: true,
      placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const asked = makeState({
      cursedModifiers: true,
      prompts: true,
      placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const strip = (ev: SimEvent[]) => ev.filter((e) => !e.type.startsWith('prompt'));
    const e1: SimEvent[] = [];
    const e2: SimEvent[] = [];
    for (let i = 0; i < 6; i++) {
      e1.push(...step(base, []));
      e2.push(...step(asked, []));
    }
    expect(strip(e2)).toEqual(strip(e1));
    expect(e2.some((e) => e.type === 'promptOpened' && e.kind === 'curse')).toBe(true);
  });

  it('applies approved stance defaults: Reckless accepts, Plunder checks 70% HP, Steady/Cautious/Delve refuse', () => {
    const check = (stance: string, hpFrac = 1): boolean => {
      const s = makeState({
        tactics: { stance },
        placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
      });
      const hero = partyActor(s);
      if (hpFrac < 1) hero.actor.hp = Math.floor(statValue(s, hero, 'hp') * hpFrac);
      return curseVerdict(s, hero, { x: 5, y: 2 }, true).accept;
    };
    expect(check('tactic.reckless')).toBe(true);
    expect(check('tactic.plunder', 1)).toBe(true);
    expect(check('tactic.plunder', 0.5)).toBe(false);
    expect(check('tactic.steady')).toBe(false);
    expect(check('tactic.cautious')).toBe(false);
    expect(check('tactic.delve')).toBe(false);
  });

  it('lets player prompt answer override a Steady stance and closes prompt on accept', () => {
    const state = makeState({
      prompts: true,
      tactics: { stance: 'tactic.steady' },
      placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    step(state, []);
    const snap = snapshot(state);
    const p = snap.domains.prompts.open.find((x) => x.kind === 'curse');
    expect(p).toBeDefined();
    if (p === undefined) return;
    expect(p.id).toBe(promptId('curse', 'd1', { x: 5, y: 2 }));
    expect(p.stance.choice).toBe('refuse');

    const answerEvents = step(state, [{ type: 'answerPrompt', prompt: p.id, choice: 'accept' }]);
    expect(answerEvents.some((e) => e.type === 'promptAnswered' && e.choice === 'accept')).toBe(true);
    for (let i = 0; i < 15 && rewardMultiplier(state) === 1; i++) step(state, []);
    expect(rewardMultiplier(state)).toBeCloseTo(1.35);
  });
});

describe('ETH-105 cursed modifiers — all 7 mechanics', () => {
  it('Black well raises an unowned Omen by +2 ranks and caps an existing rank-1 Omen at max', () => {
    const s1 = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_BLACK_WELL.id, depth: 1, pos: { x: 5, y: 2 }, data: { omen: OMEN_GLOOM.id, delta: 2 } }],
    });
    const well1 = findEncounter(s1, 'd1', ENCOUNTER_BLACK_WELL.id);
    const offer1 = cursedOfferAt(s1, 'd1', well1.pos);
    expect(offer1?.curseName).toBe('Gloom II');
    const ev1 = useInteract(s1, well1);
    expect(ev1.some((e) => e.type === 'cursedBargainTaken' && e.label === 'Gloom II')).toBe(true);
    expect(rewardMultiplier(s1)).toBeCloseTo(1.2);
    expect(s1.domains.stats.runModifiers.find((m) => m.key === OMEN_GLOOM.id)?.source.label).toContain('rank 2');

    // Existing rank 1 + delta 2 => rank 3 (max), replaced cleanly without duplication.
    const s2 = makeState({
      omens: [{ id: OMEN_GLOOM.id, rank: 1 }],
      placedEncounters: [{ encounter: ENCOUNTER_BLACK_WELL.id, depth: 1, pos: { x: 5, y: 2 }, data: { omen: OMEN_GLOOM.id, delta: 2 } }],
    });
    const well2 = findEncounter(s2, 'd1', ENCOUNTER_BLACK_WELL.id);
    useInteract(s2, well2);
    expect(s2.domains.stats.runModifiers.filter((m) => m.key === OMEN_GLOOM.id)).toHaveLength(1);
    expect(rewardMultiplier(s2)).toBeCloseTo(1.3);
  });

  it('Glass Pact lowers Max HP by 30% and raises Damage by 50% for everyone', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const hero = partyActor(state);
    const rat = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 2, y: 1 }) as ActorEntity;
    if (rat.stats !== undefined) rat.stats.base.damage = 4;
    const heroHpBefore = statValue(state, hero, 'hp');
    const heroDmgBefore = statValue(state, hero, 'damage');
    const ratDmgBefore = statValue(state, rat, 'damage');
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_CRACKED_MIRROR.id));
    expect(statValue(state, hero, 'hp')).toBeLessThan(heroHpBefore);
    expect(statValue(state, hero, 'damage')).toBeGreaterThan(heroDmgBefore);
    expect(statValue(state, rat, 'damage')).toBeGreaterThan(ratDmgBefore);
    expect(hero.actor.hp).toBeLessThanOrEqual(statValue(state, hero, 'hp'));
    expect(rewardMultiplier(state)).toBeCloseTo(1.35);
  });

  it('One-Way Door stays silent while descending and buffs monsters when heading out', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_LATCHING_ARCH.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const rat = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 2, y: 1 }) as ActorEntity;
    const hpBefore = statValue(state, rat, 'hp');
    const spdBefore = statValue(state, rat, 'speed');
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_LATCHING_ARCH.id));
    expect(statValue(state, rat, 'hp')).toBe(hpBefore);
    expect(statValue(state, rat, 'speed')).toBe(spdBefore);
    state.domains.run.leaving = { turn: state.turn, reason: 'ordered', by: null, announced: true };
    expect(statValue(state, rat, 'hp')).toBeGreaterThan(hpBefore);
    expect(statValue(state, rat, 'speed')).toBe(spdBefore + 20);
  });

  it('Death’s Wake buffs nearby kin and settles lethal backlash cleanly on an adjacent hero', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_MOURNING_CENSER.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_MOURNING_CENSER.id));
    const hero = partyActor(state);
    hero.pos = { x: 3, y: 2 };
    hero.actor.hp = 2;
    const victim = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 4, y: 2 }) as ActorEntity;
    const kin = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 5, y: 2 }) as ActorEntity;
    const events: SimEvent[] = [];
    const fallen = onDeathsWake(state, victim, 'd1', victim.pos, (e) => events.push({ ...e, turn: state.turn }));
    expect(kin.stats?.statuses.some((s) => s.status === 'status.hasted')).toBe(true);
    expect(kin.stats?.statuses.some((s) => s.status === 'status.emboldened')).toBe(true);
    expect(fallen).toHaveLength(1);
    const firstFallen = fallen[0];
    expect(firstFallen?.id).toBe(hero.id);
    if (firstFallen !== undefined) {
      killActor(state, firstFallen, (e) => events.push({ ...e, turn: state.turn }), { cause: FEATURE_MOURNING_CENSER.id, killer: null });
    }
    expect(events.some((e) => e.type === 'damaged' && e.source === FEATURE_MOURNING_CENSER.id)).toBe(true);
  });

  it('Gilded Yoke boosts gold finds by 50% and slows party Speed by -1 per 30 gold (capped at -25)', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_GILDED_SCALES.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const hero = partyActor(state);
    const speedBefore = statValue(state, hero, 'speed');
    expect(gildedYokeGoldAmount(state, 10)).toBe(10);
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_GILDED_SCALES.id));
    expect(gildedYokeGoldAmount(state, 10)).toBe(15);
    state.domains.items.gold = 90;
    expect(statValue(state, hero, 'speed')).toBe(speedBefore - 3);
    expect(getStat(state, hero, 'speed').parts.some((p) => p.source.label === 'Gilded Yoke' && p.value === -3)).toBe(true);
    state.domains.items.gold = 2000;
    expect(statValue(state, hero, 'speed')).toBe(speedBefore - 25);
  });

  it('Flickering Dark cycles 12 bright / 12 Eclipse turns and emits eclipseShifted once per shift', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_SNUFFED_LANTERN.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const hero = partyActor(state);
    const rat = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 2, y: 1 }) as ActorEntity;
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_SNUFFED_LANTERN.id));
    const brightSight = statValue(state, hero, 'sight');
    const brightAcc = statValue(state, rat, 'accuracy');
    state.turn = 12;
    const events = step(state, []);
    expect(statValue(state, hero, 'sight')).toBe(brightSight - 4);
    expect(statValue(state, rat, 'accuracy')).toBe(brightAcc + 3);
    expect(events.filter((e) => e.type === 'eclipseShifted' && e.phase === 'eclipse')).toHaveLength(1);
    state.turn = 24;
    const backEvents = step(state, []);
    expect(statValue(state, hero, 'sight')).toBe(brightSight);
    expect(backEvents.filter((e) => e.type === 'eclipseShifted' && e.phase === 'bright')).toHaveLength(1);
  });

  it('Blood-Roused Dark triggers trigger.below_half once per monster via SOURCE_RUN', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_RUSTED_HANDBELL.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const rat = spawnMonster(state, MONSTER_GLOAM_RAT.id, 'd1', { x: 2, y: 1 }) as ActorEntity;
    useInteract(state, findEncounter(state, 'd1', ENCOUNTER_RUSTED_HANDBELL.id));
    rat.actor.hp = Math.max(1, Math.floor(statValue(state, rat, 'hp') / 2) - 1);
    const firstEvents: SimEvent[] = [];
    checkBelowHalf(state, rat, (e) => firstEvents.push({ ...e, turn: state.turn }));
    const statuses = rat.stats?.statuses.map((s) => s.status) ?? [];
    expect(statuses).toContain('status.hasted');
    expect(statuses).toContain('status.fortified');
    expect(statuses).toContain('status.warded');
    // Second call must not re-fire (`fireOnce`).
    const secondEvents: SimEvent[] = [];
    checkBelowHalf(state, rat, (e) => secondEvents.push({ ...e, turn: state.turn }));
    expect(secondEvents).toHaveLength(0);
    expect(rewardMultiplier(state)).toBeCloseTo(1.4);
  });

  it('round-trips STATE_VERSION 78 serialization and preserves curses in Run Summary & historySlice v13', () => {
    const state = makeState({
      placedEncounters: [{ encounter: ENCOUNTER_CRACKED_MIRROR.id, depth: 1, pos: { x: 5, y: 2 } }],
    });
    const mirror = findEncounter(state, 'd1', ENCOUNTER_CRACKED_MIRROR.id);
    applyCursedModifier(state, partyActor(state), mirror, 'curse.glass_pact', () => undefined);
    const loaded = deserialize(serialize(state));
    expect(loaded.domains.stats.cursesTaken).toEqual([{ id: 'curse.glass_pact', label: 'Glass Pact' }]);

    // Run end records curses even with zero Prepare Omens.
    loaded.domains.run.end = { outcome: 'victory', turn: loaded.turn, cause: 'Won', depth: 1 };
    const report = runReport(loaded);
    const summary = omensOf(report);
    expect(summary?.curses).toEqual([{ id: 'curse.glass_pact', label: 'Glass Pact' }]);
    expect(summary?.multiplier).toBeCloseTo(1.35);

    // History slice v12->v13 migration keeps old records intact and stores new `curses`.
    const v12 = { totals: { runs: 0, victories: 0, retreats: 0, wipes: 0, turns: 0, deepestDepth: 0 }, recent: [] };
    expect(historySlice.migrations?.[13]?.(v12)).toEqual(v12);
    const profile = applyRunResult(newProfile(), { ...emptyRunResult('victory'), extras: { ...report.result.extras } });
    const latest = profile.history.recent[0];
    expect(latest).toBeDefined();
    if (latest === undefined) return;
    expect(latest.omens?.curses).toEqual([{ id: 'curse.glass_pact', label: 'Glass Pact' }]);
    const rebuilt = omensOf(reportFromRecord(latest));
    expect(rebuilt?.curses).toEqual([{ id: 'curse.glass_pact', label: 'Glass Pact' }]);
    // winWithOmens milestone must remain Prepare-only (no Prepare Omens => not unlocked).
    expect(profile.milestones.unlocked.some((u) => u.id === 'omen.thriving_dark')).toBe(false);
  });
});
