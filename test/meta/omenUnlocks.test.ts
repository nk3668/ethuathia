/**
 * ETH-067: two Omens come from town nodes, and two are earned by winning with Omens worth +30% or more. The milestone
 * reads the Omens the run recorded, only a victory counts, and an Omen once earned outlasts any respec.
 */
import { describe, expect, it } from 'vitest';
import { describeMilestone, milestoneMet, OMEN_DRY_WELLS, OMEN_GLOOM, OMEN_SHORT_LEASH, OMEN_THRIVING_DARK, UPGRADE_DRY_WELLS, UPGRADE_GLOOM } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import { applyRunResult, availableOmens, lockedMilestoneOmens, milestoneProgress, newProfile, resetTree } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { createRun, emptyRunResult, getEntity, omenRankOn, runResult, step } from '../../src/sim';
import type { ActorEntity, EntityId, RunResult } from '../../src/sim';
import { unlockLines } from '../../src/ui/shell/runSummaryText';

/** The result of a run with these Omens on, ending as given: the `run.omens` record a real run writes. */
function result(outcome: RunResult['outcome'], omens: OmenSelection[]): RunResult {
  const state = createRun({ party: [{ name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' }], depth: 1, floorTexts: [['######', '#<@..#', '######']], monsters: false, omens }, 1);
  (getEntity(state, state.party[0] as EntityId) as ActorEntity).actor.hp = 0;
  step(state, []);
  const real = runResult(state);
  return { ...emptyRunResult(outcome), extras: { 'run.omens': real.extras['run.omens'] } };
}

/** +30% from three Omens of 10% each. */
const THIRTY: OmenSelection[] = [
  { id: 'omen.stalkers_ledger', rank: 1 },
  { id: OMEN_GLOOM.id, rank: 1 },
  { id: OMEN_DRY_WELLS.id, rank: 2 },
];
const UNDER: OmenSelection[] = [
  { id: OMEN_GLOOM.id, rank: 2 },
  { id: OMEN_DRY_WELLS.id, rank: 1 },
];
const EARNED = [OMEN_THRIVING_DARK.id, OMEN_SHORT_LEASH.id];
const open = (profile: Profile) => availableOmens(profile).map((d) => d.id);

describe('Omens earned by winning', () => {
  it('start locked, listed with how to earn them', () => {
    const fresh = newProfile();
    expect(open(fresh)).toEqual([]);
    expect(lockedMilestoneOmens(fresh).map((d) => [d.id, describeMilestone(d.unlock)])).toEqual(
      EARNED.map((id) => [id, 'Win a run with Omens worth +30% or more']),
    );
  });

  it('open on a victory with +30%, and the run summary says so', () => {
    const after = applyRunResult(newProfile(), result('victory', THIRTY));
    for (const id of EARNED) expect(open(after)).toContain(id);
    expect(lockedMilestoneOmens(after)).toEqual([]);
    expect(unlockLines(after).filter((l) => l.omen === true)).toMatchObject(
      EARNED.map((id) => ({ id, why: 'you won a run with Omens worth +30% or more' })),
    );
  });

  it('stay locked at +25%, and on a retreat or a wipe at any bonus', () => {
    for (const r of [result('victory', UNDER), result('retreat', THIRTY), result('wipe', THIRTY), result('victory', [])]) {
      expect(open(applyRunResult(newProfile(), r))).toEqual([]);
    }
  });

  it('count +29% as short and exactly +30% as enough', () => {
    const unlock = OMEN_SHORT_LEASH.unlock ?? { kind: 'winWithOmens' as const, bonus: 9 };
    const progress = milestoneProgress(newProfile());
    expect(milestoneMet(unlock, { ...progress, omenWinBonus: 0.29 })).toBe(false);
    expect(milestoneMet(unlock, { ...progress, omenWinBonus: 0.3 })).toBe(true);
    // A sum that misses the mark only by floating point still makes it.
    expect(milestoneMet(unlock, { ...progress, omenWinBonus: 0.3 - 1e-12 })).toBe(true);
    // Three rewards of 10% each.
    expect(milestoneProgress(newProfile(), result('victory', THIRTY)).omenWinBonus).toBeCloseTo(0.3, 10);
  });

  it('stay open through a respec, which does close a node’s Omen', () => {
    const won = applyRunResult(newProfile(), result('victory', THIRTY));
    const owned: Profile = { ...won, upgrades: { ...won.upgrades, owned: [...won.upgrades.owned, UPGRADE_GLOOM.id, UPGRADE_DRY_WELLS.id] } };
    const choices = { ...owned.prepare.choices, omens: { ranks: { [OMEN_GLOOM.id]: 1, [OMEN_SHORT_LEASH.id]: 2 } } };
    const reset = resetTree({ ...owned, prepare: { choices } }, 'building.library');
    expect(reset.prepare.choices.omens.ranks).toEqual({ [OMEN_SHORT_LEASH.id]: 2 });
    for (const id of EARNED) expect(open(reset)).toContain(id);
    expect(open(reset)).not.toContain(OMEN_GLOOM.id);
  });

  it('are read by the sim like any other once chosen', () => {
    const state = createRun({ party: [{ name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' }], depth: 1, omens: [{ id: OMEN_SHORT_LEASH.id, rank: 2 }] }, 1);
    expect(omenRankOn(state, OMEN_SHORT_LEASH.id)).toBe(2);
  });
});
