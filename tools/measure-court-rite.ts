/**
 * Offline deterministic spike measurement for ETH-348:
 * Measures how often Vow-keepers encounter opportunities to cast `ability.m_rite_of_absolution`,
 * how often they cast it (counted separately from `ability.m_warding_rite`), how often it removes
 * harmful statuses, and what limits prevent casts when afflicted allies exist.
 *
 * Strictly enforces <= 20 seeds per invocation per M6.1 wave rules.
 *
 * Usage:
 *   tsx tools/measure-court-rite.ts <ordinary|forced_ordinary|forced_control> <seedStart> <seedCount> [stepCap] [forcedLevel]
 */
import { execSync } from 'node:child_process';
import { classTalentTrees, STATUSES, TALENTS } from '../src/content';
import type { AdventurerConfig, ActorEntity, Command, DecideCtx, EntityId, FloorId, RunState, SimEvent } from '../src/sim';
import {
  canSee,
  createRun,
  ensureFloor,
  ruleDecide,
  runOver,
  runReport,
  step,
} from '../src/sim';
import { cooldownLeft } from '../src/sim/abilities/state';
import { silencedBy } from '../src/sim/abilities/neighbours';
import { inLineOfFire } from '../src/sim/abilities/targets';
import { distance, visibleEnemies } from '../src/sim/combat/rules';
import { isAsleep } from '../src/sim/combat/wake';
import { getFloor } from '../src/sim/entities';
import { partyVisible, perceive } from '../src/sim/perception';
import { statValue } from '../src/sim/stats/getStat';
import { grantXp, xpForLevel } from '../src/sim/stats/leveling';

const RITE_ID = 'ability.m_rite_of_absolution';
const WARDING_RITE_ID = 'ability.m_warding_rite';
const VOW_KEEPER_ID = 'monster.vow_keeper';
const COURT_STRATUM = 'stratum.hollow_court';
const RITE_MP = 2;
const RITE_RANGE = 4;

type Mode = 'ordinary' | 'forced_ordinary' | 'forced_control';

const ORDINARY_PARTY: AdventurerConfig[] = [
  { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
  { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
  { name: 'Oren', classId: 'class.lorekeeper', raceId: 'race.human' },
  { name: 'Tamsin', classId: 'class.reaver', raceId: 'race.human' },
];

function findTalents(classId: string, wantAbilities: readonly string[]): Record<string, number> {
  const treeIds = new Set(classTalentTrees(classId).map((tree) => tree.id));
  const picked: Record<string, number> = {};
  for (const t of TALENTS.all()) {
    if (!treeIds.has(t.tree) || t.locked !== undefined) continue;
    if (t.grants.some((g) => g.kind === 'ability' && wantAbilities.includes(g.ability))) {
      picked[t.id] = 1;
    }
  }
  return picked;
}

function buildControlParty(): AdventurerConfig[] {
  return [
    {
      name: 'Brannoc',
      classId: 'class.vanguard',
      raceId: 'race.human',
      talents: findTalents('class.vanguard', ['ability.vanguard_taunt', 'ability.vanguard_sunder']),
    },
    {
      name: 'Mira',
      classId: 'class.outrider',
      raceId: 'race.human',
      talents: findTalents('class.outrider', ['ability.outrider_pinning_shot', 'ability.outrider_hamstring']),
    },
    {
      name: 'Oren',
      classId: 'class.lorekeeper',
      raceId: 'race.human',
      talents: findTalents('class.lorekeeper', ['ability.frailty']),
    },
    {
      name: 'Sera',
      classId: 'class.mistcaller',
      raceId: 'race.human',
      talents: findTalents('class.mistcaller', ['ability.kindle', 'ability.grasping_tide']),
    },
  ];
}

function isHarmfulActiveStatus(statusId: string): boolean {
  if (!STATUSES.has(statusId)) return false;
  const s = STATUSES.get(statusId);
  return s.harmful && s.untilSpent !== true;
}

function movePartyToCourtFloor(state: RunState, targetDepth: number, targetLevel: number): FloorId {
  const floorId: FloorId = `d${targetDepth}`;
  const floor = ensureFloor(state, floorId);
  const ents = Object.values(state.entities);
  const stairsUp = ents.find((e) => e.floor === floorId && e.feature?.kind === 'stairs' && e.feature.dir === 'up');
  const { width, height, cells } = floor.terrain;
  const isOpen = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && cells[y * width + x] === 1;
  const occupied = new Set<string>();
  for (const e of ents) {
    if (e.floor === floorId && e.actor !== undefined && e.actor.hp > 0) {
      occupied.add(`${e.pos.x},${e.pos.y}`);
    }
  }
  const basePos = stairsUp?.pos ?? { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const queue = [basePos];
  const seen = new Set<string>([`${basePos.x},${basePos.y}`]);
  const spots: { x: number; y: number }[] = [];
  while (queue.length > 0 && spots.length < state.party.length) {
    const p = queue.shift();
    if (p === undefined) break;
    const key = `${p.x},${p.y}`;
    if (isOpen(p.x, p.y) && !occupied.has(key)) {
      spots.push(p);
      occupied.add(key);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const np = { x: p.x + dx, y: p.y + dy };
    const nk = `${np.x},${np.y}`;
    if (!seen.has(nk) && isOpen(np.x, np.y)) { seen.add(nk); queue.push(np); }
    }
  }

  const noop = (): void => undefined;
  for (let i = 0; i < state.party.length; i++) {
    const id = state.party[i] as EntityId;
    const member = state.entities[id];
    if (member?.actor === undefined) continue;
    const oldFloor = getFloor(state, member.floor);
    oldFloor.entities = oldFloor.entities.filter((eid) => eid !== id);
    member.floor = floorId;
    member.pos = spots[i] ?? { ...basePos };
    floor.entities.push(id);
    if (targetLevel > 1) {
      const xpNeeded = xpForLevel(targetLevel) - (member.growth?.xp ?? 0);
      if (xpNeeded > 0) grantXp(state, member, xpNeeded, 'depth', 'probe', noop);
      member.actor.hp = statValue(state, member, 'hp');
      member.actor.mp = statValue(state, member, 'mp');
    }
    if (member.ai !== undefined) {
      member.ai.memory.intent = null;
      member.ai.memory.last = null;
      member.ai.memory.still = 0;
      member.ai.memory.waited = 0;
      member.ai.memory.dropped = null;
      member.ai.memory.waitingFor = null;
    }
  }
  state.domains.floors.arrived[floorId] = state.turn;
  state.domains.floors.deepest = Math.max(state.domains.floors.deepest, targetDepth);
  for (const id of state.party) perceive(state, id);
  return floorId;
}

interface LimitCounts {
  no_afflicted_ally: number;
  only_self_afflicted: number;
  only_asleep_ally_afflicted: number;
  enemy_not_visible: number;
  silenced: number;
  cooldown: number;
  no_mp: number;
  out_of_range: number;
  no_los: number;
  eligible_cast: number;
  eligible_not_chosen: number;
}

function emptyLimits(): LimitCounts {
  return {
    no_afflicted_ally: 0,
    only_self_afflicted: 0,
    only_asleep_ally_afflicted: 0,
    enemy_not_visible: 0,
    silenced: 0,
    cooldown: 0,
    no_mp: 0,
    out_of_range: 0,
    no_los: 0,
    eligible_cast: 0,
    eligible_not_chosen: 0,
  };
}

function inc(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

function main(): void {
  const args = process.argv.slice(2);
  const mode = (args[0] ?? 'ordinary') as Mode;
  if (mode !== 'ordinary' && mode !== 'forced_ordinary' && mode !== 'forced_control') {
    throw new Error(`Unknown mode "${String(mode)}"`);
  }
  const seedStart = Number(args[1] ?? 1);
  const seedCount = Number(args[2] ?? 20);
  const stepCap = Number(args[3] ?? (mode === 'ordinary' ? 25000 : 2500));
  const forcedLevel = Number(args[4] ?? 12);
  const full = args.includes('--full');

  if (!Number.isInteger(seedCount) || seedCount < 1 || seedCount > 20) {
    throw new Error(`Strict seed limit violated: requested ${seedCount} seeds (must be 1..20)`);
  }

  const partyConfig = mode === 'forced_control' ? buildControlParty() : ORDINARY_PARTY;
  const revision = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();

  const totals = {
    seeds: seedCount,
    seedRange: [seedStart, seedStart + seedCount - 1] as const,
    runsReachingCourt: 0,
    courtFloorsEntered: 0,
    vowKeepersSpawnedOnCourt: 0,
    vowKeepersSeenByParty: 0,
    vowKeepersEngaged: 0,
    vowKeepersKilledTotal: 0,
    vowKeepersKilledWithoutCastingRite: 0,
    vowKeepersKilledWithMpLeft: 0,
    vowKeepersKilledNoCastWithMpLeft: 0,
    vowKeeperDecisions: 0,
    vowKeeperEngagedDecisions: 0,
    riteCasts: 0,
    distinctKeepersCastingRite: 0,
    wardingRiteCastsTotal: 0,
    wardingRiteCastsByVowKeeper: 0,
    riteCastsRemovingStatus: 0,
    statusesCleansedByRite: 0,
    statusesCleansedBreakdown: {} as Record<string, number>,
    afflictionsAppliedToCourtAllies: 0,
    afflictionsAppliedByStatus: {} as Record<string, number>,
    afflictionsAppliedBySource: {} as Record<string, number>,
    afflictionsAppliedToVowKeeperSelf: 0,
    distinctAlliesAfflictedWhileKeeperAlive: 0,
    keeperActions: {} as Record<string, number>,
    keeperTemplates: {} as Record<string, number>,
    eligibleNotChosenSamples: [] as { seed: number; turn: number; mp: number; templates: string[]; req: unknown; keeperStatuses: string[]; targetCount: number; targetStatuses: string[][] }[],
    eligibleNotChosenByTemplate: {} as Record<string, number>,
    partyOnFirstCourtEntry: [] as { seed: number; depth: number; meanLevel: number; memberLevels: number[] }[],
    limitsAllDecisions: emptyLimits(),
    limitsEngagedDecisions: emptyLimits(),
    perTargetLimitAllEngaged: { silenced: 0, cooldown: 0, no_mp: 0, out_of_range: 0, no_los: 0, eligible_cast_target: 0, eligible_other_target: 0 },
    outcomes: {} as Record<string, number>,
    deepestFloors: [] as number[],
  };

  const perSeed: {
    seed: number; reachedCourt: boolean; courtSpan: string; courtFloorsEntered: number; deepest: number;
    steps: number; outcome: string; keepersSpawned: number; keepersSeen: number; keepersEngaged: number;
    engagedDecisions: number; afflictionsOnAllies: number; riteCasts: number; riteCastsRemovingStatus: number;
    statusesCleansed: number; wardingRiteCasts: number; wardingByKeeper: number;
  }[] = [];

  for (let i = 0; i < seedCount; i++) {
    const seed = seedStart + i;
    const state = createRun(
      {
        party: partyConfig,
        dungeonId: 'dungeon.underfold',
        contracts: ['contract.recover_relic'],
        traps: true,
        bountyEncounters: true,
        cursedModifiers: true,
        sporeBeds: true,
        legendaries: true,
        prompts: true,
      },
      seed,
    );

    const courtSpan = state.dungeon.strata.find((s) => s.stratum === COURT_STRATUM);
    if (courtSpan === undefined) throw new Error('Hollow Court stratum missing in dungeon.underfold');
    const courtFloorIds = new Set<string>();
    for (let d = courtSpan.from; d <= courtSpan.to; d++) courtFloorIds.add(`d${d}`);
    const enteredCourtFloors = new Set<string>();

    if (mode !== 'ordinary') {
      enteredCourtFloors.add(movePartyToCourtFloor(state, courtSpan.from, forcedLevel));
    }

    const keepersSpawned = new Set<EntityId>();
    const keepersSeen = new Set<EntityId>();
    const keepersEngaged = new Set<EntityId>();
    const keepersCastRite = new Set<EntityId>();
    const keepersKilled = new Set<EntityId>();
    const keepersKilledWithMp = new Set<EntityId>();
    const keepersKilledNoCast = new Set<EntityId>();
    const keepersKilledNoCastWithMp = new Set<EntityId>();
    const keeperTemplatesSeen = new Set<EntityId>();
    const lastKeeperMp = new Map<EntityId, number>();
    const alliesAfflictedWhileKeeperAlive = new Set<EntityId>();
    let recordedCourtEntry = false;

    let seedRiteCasts = 0;
    let seedWardingCasts = 0;
    let seedWardingByKeeper = 0;
    let seedCleansedStatuses = 0;
    let seedCleansedCasts = 0;
    let seedAfflictionsOnAllies = 0;
    let seedEngagedDecisions = 0;
    let reachedCourt = enteredCourtFloors.size > 0;
    let endOutcome = 'cap';
    let steps = 0;

    const recordPartyEntry = (depth: number): void => {
      if (recordedCourtEntry) return;
      recordedCourtEntry = true;
      const memberLevels = state.party.map((id) => state.entities[id]?.growth?.level ?? 1);
      const meanLevel = memberLevels.reduce((a, b) => a + b, 0) / Math.max(1, memberLevels.length);
      totals.partyOnFirstCourtEntry.push({ seed, depth, meanLevel, memberLevels });
    };

    const scanKeepersOnFloor = (floorId: FloorId): void => {
      const floor = state.floors[floorId];
      if (floor === undefined) return;
      const partyVis = partyVisible(state, floorId);
      for (const eid of floor.entities) {
        const e = state.entities[eid];
        if (e?.def !== VOW_KEEPER_ID) continue;
        keepersSpawned.add(e.id);
        if (e.actor !== undefined) lastKeeperMp.set(e.id, e.actor.mp);
        if (!keeperTemplatesSeen.has(e.id)) {
          keeperTemplatesSeen.add(e.id);
          const overlay = e.monster?.overlay?.templates ?? [];
          const key = overlay.length === 0 ? 'plain' : [...overlay].sort().join('+');
          inc(totals.keeperTemplates, key);
        }
        if (partyVis.get(e.pos.x, e.pos.y) === 1) keepersSeen.add(e.id);
      }
    };

    const wrappedDecide = (ctx: DecideCtx) => {
      const req = ruleDecide(ctx);
      const actor = ctx.actor;
      if (actor.def === VOW_KEEPER_ID && (courtFloorIds.has(actor.floor) || mode !== 'ordinary')) {
        keepersSpawned.add(actor.id);
        lastKeeperMp.set(actor.id, actor.actor.mp);
        totals.vowKeeperDecisions++;
        const actionKey = req.id === 'cast' ? `cast:${req.ability}` : req.id;
        inc(totals.keeperActions, actionKey);

        const enemyVisible = visibleEnemies(state, actor).length > 0;
        if (enemyVisible) {
          keepersEngaged.add(actor.id);
          seedEngagedDecisions++;
          totals.vowKeeperEngagedDecisions++;
        }

        const castRite = req.id === 'cast' && req.ability === RITE_ID;
        const floor = getFloor(state, actor.floor);
        const sameFactionAllies = floor.entities
          .map((id) => state.entities[id])
          .filter(
            (e): e is ActorEntity =>
              e?.actor !== undefined &&
              e.id !== actor.id &&
              e.actor.hp > 0 &&
              e.actor.faction === actor.actor.faction,
          );
        const selfHarmful = (actor.stats?.statuses ?? []).some((s) => isHarmfulActiveStatus(s.status));
        const afflictedAwake = sameFactionAllies.filter(
          (e) => !isAsleep(e) && (e.stats?.statuses ?? []).some((s) => isHarmfulActiveStatus(s.status)),
        );
        const afflictedAsleep = sameFactionAllies.filter(
          (e) => isAsleep(e) && (e.stats?.statuses ?? []).some((s) => isHarmfulActiveStatus(s.status)),
        );

        const silenced = silencedBy(actor) !== null;
        const cdLeft = cooldownLeft(actor, RITE_ID);
        const lowMp = actor.actor.mp < RITE_MP;

        const recordInto = (bucket: LimitCounts, recordSkipTemplate: boolean): void => {
          if (castRite) {
            bucket.eligible_cast++;
            return;
          }
          if (afflictedAwake.length === 0) {
            if (afflictedAsleep.length > 0) bucket.only_asleep_ally_afflicted++;
            else if (selfHarmful) bucket.only_self_afflicted++;
            else bucket.no_afflicted_ally++;
            return;
          }
          if (!enemyVisible) {
            bucket.enemy_not_visible++;
            return;
          }
          if (silenced) {
            bucket.silenced++;
            return;
          }
          if (cdLeft > 0) {
            bucket.cooldown++;
            return;
          }
          if (lowMp) {
            bucket.no_mp++;
            return;
          }
          const inRange = afflictedAwake.filter((t) => distance(t.pos, actor.pos) <= RITE_RANGE);
          if (inRange.length === 0) {
            bucket.out_of_range++;
            return;
          }
          const inLos = inRange.filter((t) => inLineOfFire(state, actor, t, RITE_RANGE) && canSee(state, actor, t.pos));
          if (inLos.length === 0) {
            bucket.no_los++;
            return;
          }
          bucket.eligible_not_chosen++;
          if (recordSkipTemplate) {
            const tmpls = actor.monster?.overlay?.templates ?? [];
            const tmplKey = tmpls.length === 0 ? 'plain' : [...tmpls].sort().join('+');
            inc(totals.eligibleNotChosenByTemplate, tmplKey);
            if (totals.eligibleNotChosenSamples.length < 5) {
              totals.eligibleNotChosenSamples.push({
                seed,
                turn: state.turn,
                mp: actor.actor.mp,
                templates: [...tmpls],
                req,
                keeperStatuses: (actor.stats?.statuses ?? []).map((s) => s.status),
                targetCount: inLos.length,
                targetStatuses: inLos.map((t) => (t.stats?.statuses ?? []).map((s) => s.status)),
              });
            }
          }
        };

        recordInto(totals.limitsAllDecisions, false);
        if (enemyVisible) {
          recordInto(totals.limitsEngagedDecisions, true);
          for (const t of afflictedAwake) {
            if (castRite && req.id === 'cast' && req.target === t.id) {
              totals.perTargetLimitAllEngaged.eligible_cast_target++;
            } else if (castRite) {
              totals.perTargetLimitAllEngaged.eligible_other_target++;
            } else if (silenced) {
              totals.perTargetLimitAllEngaged.silenced++;
            } else if (cdLeft > 0) {
              totals.perTargetLimitAllEngaged.cooldown++;
            } else if (lowMp) {
              totals.perTargetLimitAllEngaged.no_mp++;
            } else if (distance(t.pos, actor.pos) > RITE_RANGE) {
              totals.perTargetLimitAllEngaged.out_of_range++;
            } else if (!inLineOfFire(state, actor, t, RITE_RANGE)) {
              totals.perTargetLimitAllEngaged.no_los++;
            }
          }
        }
      }
      return req;
    };

    for (const fId of enteredCourtFloors) {
      scanKeepersOnFloor(fId);
      recordPartyEntry(courtSpan.from);
    }

    const commands: readonly Command[] = [];
    for (; steps < stepCap; steps++) {
      const events: SimEvent[] = step(state, commands, { decide: wrappedDecide });
      const activeFloors = new Set<FloorId>();
      for (const pid of state.party) {
        const p = state.entities[pid];
        if (p?.actor !== undefined && p.actor.hp > 0) activeFloors.add(p.floor);
      }
      for (const fId of activeFloors) {
        if (courtFloorIds.has(fId)) {
          reachedCourt = true;
          enteredCourtFloors.add(fId);
          recordPartyEntry(state.floors[fId]?.depth ?? courtSpan.from);
          scanKeepersOnFloor(fId);
        }
      }

      let stepRiteCast = false;
      let stepRiteRemoved = 0;

      for (const e of events) {
        if (e.type === 'floorEntered' && courtFloorIds.has(e.floor)) {
          reachedCourt = true;
          enteredCourtFloors.add(e.floor);
          recordPartyEntry(e.depth);
          scanKeepersOnFloor(e.floor);
        }
        if (e.type === 'abilityUsed') {
          if (e.ability === RITE_ID) {
            seedRiteCasts++;
            totals.riteCasts++;
            keepersCastRite.add(e.actor);
            lastKeeperMp.set(e.actor, Math.max(0, (lastKeeperMp.get(e.actor) ?? RITE_MP) - RITE_MP));
            stepRiteCast = true;
          }
          if (e.ability === WARDING_RITE_ID) {
            seedWardingCasts++;
            totals.wardingRiteCastsTotal++;
            if (e.actorDef === VOW_KEEPER_ID) {
              seedWardingByKeeper++;
              totals.wardingRiteCastsByVowKeeper++;
            }
          }
        }
        if (e.type === 'statusRemoved' && e.source === RITE_ID) {
          seedCleansedStatuses++;
          totals.statusesCleansedByRite++;
          inc(totals.statusesCleansedBreakdown, e.status);
          stepRiteRemoved++;
        }
        if (e.type === 'statusApplied' && isHarmfulActiveStatus(e.status)) {
          const inCourtNow = [...activeFloors].some((fId) => courtFloorIds.has(fId));
          const isMonsterActor = !state.party.includes(e.actor) && e.actorDef !== undefined;
          if (inCourtNow && isMonsterActor) {
            if (e.actorDef === VOW_KEEPER_ID) {
              totals.afflictionsAppliedToVowKeeperSelf++;
            } else {
              const aliveKeeperOnCourt = [...courtFloorIds].some((fId) => {
                const fl = state.floors[fId];
                return (
                  fl?.entities.some((eid) => {
                    const ent = state.entities[eid];
                    return ent?.def === VOW_KEEPER_ID && ent.actor !== undefined && ent.actor.hp > 0;
                  }) ?? false
                );
              });
              if (aliveKeeperOnCourt) {
                seedAfflictionsOnAllies++;
                totals.afflictionsAppliedToCourtAllies++;
                inc(totals.afflictionsAppliedByStatus, e.status);
                const holder = state.entities[e.actor];
                const active = holder?.stats?.statuses.find((s) => s.status === e.status);
                const srcKey =
                  active?.by === undefined
                    ? e.selfApplied === true
                      ? 'self'
                      : 'unknown'
                    : (active.by.ground ?? active.by.trap ?? active.by.def);
                inc(totals.afflictionsAppliedBySource, srcKey);
                alliesAfflictedWhileKeeperAlive.add(e.actor);
              }
            }
          }
        }
        if (e.type === 'killed' && e.victimDef === VOW_KEEPER_ID) {
          keepersKilled.add(e.victim);
          const mpLeft = lastKeeperMp.get(e.victim) ?? 0;
          if (!keepersCastRite.has(e.victim)) {
            keepersKilledNoCast.add(e.victim);
            if (mpLeft >= RITE_MP) keepersKilledNoCastWithMp.add(e.victim);
          }
          if (mpLeft >= RITE_MP) keepersKilledWithMp.add(e.victim);
        }
        if (e.type === 'runEnded') endOutcome = e.outcome;
      }

      if (stepRiteCast && stepRiteRemoved > 0) {
        seedCleansedCasts++;
        totals.riteCastsRemovingStatus++;
      }

      if (runOver(state)) {
        if (endOutcome === 'cap') endOutcome = runReport(state).result.outcome;
        break;
      }
      if (mode !== 'ordinary') {
        const anyInCourt = [...activeFloors].some((fId) => courtFloorIds.has(fId));
        if (!anyInCourt) {
          endOutcome = 'left_court';
          break;
        }
      }
    }

    if (reachedCourt) totals.runsReachingCourt++;
    totals.courtFloorsEntered += enteredCourtFloors.size;
    totals.vowKeepersSpawnedOnCourt += keepersSpawned.size;
    totals.vowKeepersSeenByParty += keepersSeen.size;
    totals.vowKeepersEngaged += keepersEngaged.size;
    totals.vowKeepersKilledTotal += keepersKilled.size;
    totals.vowKeepersKilledWithoutCastingRite += keepersKilledNoCast.size;
    totals.vowKeepersKilledWithMpLeft += keepersKilledWithMp.size;
    totals.vowKeepersKilledNoCastWithMpLeft += keepersKilledNoCastWithMp.size;
    totals.distinctKeepersCastingRite += keepersCastRite.size;
    totals.distinctAlliesAfflictedWhileKeeperAlive += alliesAfflictedWhileKeeperAlive.size;
    inc(totals.outcomes, endOutcome);
    totals.deepestFloors.push(state.domains.floors.deepest);

    perSeed.push({
      seed,
      reachedCourt,
      courtSpan: `${courtSpan.from}-${courtSpan.to}`,
      courtFloorsEntered: enteredCourtFloors.size,
      deepest: state.domains.floors.deepest,
      steps,
      outcome: endOutcome,
      keepersSpawned: keepersSpawned.size,
      keepersSeen: keepersSeen.size,
      keepersEngaged: keepersEngaged.size,
      engagedDecisions: seedEngagedDecisions,
      afflictionsOnAllies: seedAfflictionsOnAllies,
      riteCasts: seedRiteCasts,
      riteCastsRemovingStatus: seedCleansedCasts,
      statusesCleansed: seedCleansedStatuses,
      wardingRiteCasts: seedWardingCasts,
      wardingByKeeper: seedWardingByKeeper,
    });
  }

  const output = {
    mode,
    revision,
    stepCap,
    forcedLevel: mode === 'ordinary' ? null : forcedLevel,
    party: partyConfig.map((p) => ({ name: p.name, classId: p.classId, raceId: p.raceId, talents: Object.keys(p.talents ?? {}) })),
    totals: full ? totals : { ...totals, partyOnFirstCourtEntry: totals.partyOnFirstCourtEntry.slice(0, 3) },
    ...(full ? { perSeed } : {}),
  };
  console.log(JSON.stringify(output, null, 2));
}

main();
