/** Bounties found in the dungeon (ETH-030) stay off the board, out of config checks and out of a Rematch. */
import { describe, expect, it } from 'vitest';
import { BOUNTIES } from '../../src/content';
import { bountyBoard, buildRunConfig, completeRunChoices, defaultRunChoices, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { bountyConfigProblems, rematchBounties } from '../../src/meta/prepare/bounties';
import renderer from '../../src/ui/codex/renderers/bounty';

const found = BOUNTIES.all().filter((d) => d.found !== undefined);
const PUFFS = 'bounty.found_spore_puffs';
const DELVE = 'dungeon.old_delve';

/** A profile that has met everything, so only being found keeps one off the board. */
const knowsAll = (runs: number): Profile => {
  const profile = newProfile();
  const entries = Object.fromEntries(found.flatMap((d) => (d.objective.kind === 'count' ? [[String(d.objective.match?.victimDef), ['seen' as const]]] : [])));
  return {
    ...profile,
    codex: { ...profile.codex, entries: { ...profile.codex.entries, ...entries } },
    history: { ...profile.history, totals: { ...profile.history.totals, runs } },
  };
};

describe('found bounties', () => {
  it('never reach the board', () => {
    expect(found.length).toBeGreaterThan(20);
    for (let run = 0; run < 200; run++) {
      for (const dungeon of [DELVE, 'dungeon.underfold']) expect(bountyBoard(knowsAll(run), dungeon).filter((d) => d.found !== undefined)).toEqual([]);
    }
  });

  it('can’t be taken by a run config, and a Rematch drops them', () => {
    const profile = knowsAll(0);
    const config = buildRunConfig(profile, defaultRunChoices(), 1);
    expect(bountyConfigProblems({ ...config, bounties: [PUFFS] }, DELVE)).toEqual([`bounty "${PUFFS}" is found in the dungeon, not taken from the board`]);
    expect(rematchBounties(profile, { ...config, bounties: [PUFFS] }, config)).toEqual([]);
    expect(buildRunConfig(profile, completeRunChoices({ bounties: { bountyIds: [PUFFS] } }), 1).bounties).toBeUndefined();
  });

  it('come with givers on every run Prepare builds', () => {
    expect(buildRunConfig(newProfile(), defaultRunChoices(), 1).bountyEncounters).toBe(true);
  });

  it.each([PUFFS, 'bounty.found_delve_gold', 'bounty.found_delve_elite'])('lists %s in the Codex only once taken', (id) => {
    const def = BOUNTIES.get(id);
    const profile = knowsAll(0);
    expect(renderer.visible?.(def, profile, profile.codex.entries)).toBe(false);
    const taken: Profile = { ...profile, codex: { ...profile.codex, entries: { ...profile.codex.entries, [id]: ['seen'] } } };
    expect(renderer.visible?.(def, taken, taken.codex.entries)).toBe(true);
    expect(renderer.fields?.(def)[0]).toMatchObject({ label: 'Found in', value: 'The Old Delve' });
  });
});
