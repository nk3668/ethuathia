/**
 * A profile with real progress in every one of its slices (ETH-309), so a test can damage one and
 * tell whether the others came through. Two finished runs give history, records and the Codex; the
 * rest is set directly.
 */
import { applyRunResult, newProfile, saveAdventurerBuild, savePartyLoadout, startRun } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { InlineHost } from '../../src/sim';
import type { RunReport } from '../../src/sim';

/** `profile` after one run that turns round at once and walks out. */
export function playRun(profile: Profile, seed: number): Profile {
  const started = startRun(profile, profile.prepare.choices, seed);
  const host = new InlineHost();
  const reports: RunReport[] = [];
  host.onRunEnded((report) => reports.push(report));
  host.start(started.config, seed);
  host.send({ type: 'retreat' });
  host.run(5000);
  const report = reports[0];
  if (report === undefined) throw new Error('the run did not end');
  return applyRunResult(started.profile, report.result);
}

export function richProfile(): Profile {
  let profile = playRun(playRun(newProfile(), 3), 4);
  profile = {
    ...profile,
    currencies: { renown: 700, trophies: 3, fragments: 2, favor: { 'deity.dawn': 5 } },
    upgrades: { owned: ['upgrade.training_grounds'], ranks: {} },
    codex: { ...profile.codex, entries: { 'monster.gloam_rat': ['seen', 'killed'] }, kills: { 'monster.gloam_rat': 4 } },
    settings: { autoRestart: true },
    milestones: { unlocked: [{ id: 'building.smithy', run: 1 }] },
    prepare: { choices: { ...profile.prepare.choices, party: { slots: [{ classId: 'class.fighter', raceId: 'race.human' }] } } },
    mastery: { classes: { 'class.fighter': { xp: 900, runs: 2 } } },
    supplies: { stock: { 'item.calling_salt': 1 } },
    lostCharts: { owned: ['chart.bell_ledger'] },
    goal: { pinned: 'upgrade.training_grounds' },
  };
  const build = saveAdventurerBuild(profile, {
    name: 'Holder',
    role: 'tactic.role_vanguard',
    range: 'tactic.range_melee',
    focus: 'tactic.focus_nearest',
    habits: [],
  });
  return savePartyLoadout(build.profile, {
    name: 'The usual',
    stance: 'tactic.stance_balanced',
    formation: 'tactic.formation_loose',
    slots: [{ kind: 'ref', buildId: build.record.id }],
  }).profile;
}
