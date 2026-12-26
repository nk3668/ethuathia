/**
 * The tactics flags of the balance harness (ETH-165): their parsing and errors, the picks and run
 * config each builds, the tactics metrics on hand-built runs and events, and the sweep.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASS_LOREKEEPER,
  CLASS_REAVER,
  CLASS_VANGUARD,
  classTactics,
  FOCUS_STRONGEST,
  LOADOUT_BOLD,
  LOADOUT_CAREFUL,
  LOADOUTS,
  MAX_HABITS,
  NEUTRAL_PICKS,
  RANGE_BACK_LINE,
  ROLE_TANK,
  tacticsOn,
} from '../../src/content';
import { addToInventory, createRun, getEntity, getFloor, getMemory, snapshot, spawnMonster, startingPicks, step } from '../../src/sim';
import type { AiActor, EntityId, SimEvent, Snapshot } from '../../src/sim';
import {
  buildHeadlessConfig,
  controlKind,
  flagReason,
  formatTactics,
  formatTacticsSweep,
  headlessParty,
  loadoutNote,
  mixedParty,
  parseSimArgs,
  partyOptions,
  USAGE,
  runSeed,
  summarizeReport,
  summarizeTactics,
  sweepConfigs,
  sweepConflicts,
  tacticsSweepRow,
  TacticsTracker,
  withDeltas,
} from '../../tools/headless';
import { buildHeadlessProfile } from '../../tools/headless';
import { runTacticsSweep } from '../../tools/parallel';

const args = (...flags: string[]) => parseSimArgs(flags);

describe('tactics flags: parsing', () => {
  it('reads --range and --focus with or without the prefix, and names the valid options for another axis', () => {
    expect(args('--range', 'back_line').range).toBe('tactic.back_line');
    expect(args('--range', 'tactic.front_line').range).toBe('tactic.front_line');
    expect(args('--focus', 'strongest').focus).toBe('tactic.strongest');
    expect(args().range).toBeNull();
    expect(() => args('--range', 'strongest')).toThrow(/--range "strongest" is not a range\. Available: tactic\.front_line/);
    expect(() => args('--focus', 'tank')).toThrow(/--focus "tank" is not a focus\. Available: .*tactic\.weakest/);
    expect(() => args('--role', 'back_line')).toThrow(/not a role/);
  });

  it('reads --habit as a list, within the habit slots and with no exclusive pair', () => {
    expect(args('--habit', 'treasure_hunter').habits).toEqual(['tactic.treasure_hunter']);
    expect(args('--habit', 'treasure_hunter, tactic.finisher', '--habit-slots', '2').habits).toEqual(['tactic.treasure_hunter', 'tactic.finisher']);
    expect(args('--habit', 'treasure_hunter,finisher,curious', '--habit-slots', '3').habitSlots).toBe(3);
    expect(args().habits).toEqual([]);
    // One slot to start: two habits need --habit-slots, and the message says so.
    expect(() => args('--habit', 'treasure_hunter,finisher')).toThrow(/2 habits, but only 1 habit slot.*--habit-slots/);
    expect(() => args('--habit', 'treasure_hunter,finisher,curious,bodyguard,sparing_with_potions', '--habit-slots', '4')).toThrow(/5 habits/);
    // The content's own message for an exclusive pair.
    expect(() => args('--habit', 'quick_to_quaff,sparing_with_potions', '--habit-slots', '2')).toThrow(
      /habit "tactic\.quick_to_quaff" can't be taken with "tactic\.sparing_with_potions"/,
    );
    expect(() => args('--habit', 'treasure_hunter,treasure_hunter', '--habit-slots', '2')).toThrow(/picked twice/);
    // The slots hint only helps when more habits than slots were asked for, and not past the most slots there are.
    const messageOf = (...flags: string[]): string => {
      try {
        args(...flags);
      } catch (error) {
        return (error as Error).message;
      }
      return '';
    };
    expect(messageOf('--habit', 'quick_to_quaff,sparing_with_potions', '--habit-slots', '2')).not.toContain('--habit-slots');
    expect(messageOf('--habit', 'treasure_hunter,treasure_hunter', '--habit-slots', '2')).not.toContain('--habit-slots');
    expect(messageOf('--habit', 'treasure_hunter,finisher,curious,bodyguard,sparing_with_potions', '--habit-slots', '4')).not.toContain('--habit-slots');
    expect(messageOf('--habit', 'treasure_hunter,finisher')).toContain('--habit-slots');
    expect(() => args('--habit', 'tank')).toThrow(/not a habit/);
    expect(() => args('--habit', 'treasure_hunter,,finisher')).toThrow(/empty habit/);
    expect(() => args('--habit', '')).toThrow(/comma-separated list of habits/);
    expect(() => args('--habit-slots', '0')).toThrow(/--habit-slots must be a whole number from 1 to 4/);
    expect(() => args('--habit-slots', String(MAX_HABITS + 1))).toThrow(/--habit-slots/);
    expect(() => args('--habit-slots', 'two')).toThrow(/--habit-slots/);
  });

  it('reads --tactics, --loadout and --tactics-sweep', () => {
    expect(args().tactics).toBe('defaults');
    expect(args('--tactics', 'none').tactics).toBe('none');
    expect(args('--tactics', 'defaults').tactics).toBe('defaults');
    expect(() => args('--tactics', 'some')).toThrow(/--tactics must be none or defaults, got "some"/);
    expect(args('--loadout', 'bold').loadout).toBe(LOADOUT_BOLD.id);
    expect(args('--loadout', 'loadout.careful').loadout).toBe(LOADOUT_CAREFUL.id);
    expect(args().loadout).toBeNull();
    expect(() => args('--loadout', 'reckless')).toThrow(/--loadout "reckless" is not a loadout\. Available: loadout\.careful, loadout\.bold, loadout\.greedy/);
    expect(args('--tactics-sweep').tacticsSweep).toBe(true);
    expect(args().tacticsSweep).toBe(false);
  });

  it('refuses flag combinations that would silently override each other', () => {
    expect(() => args('--tactics', 'none', '--loadout', 'bold')).toThrow(/--tactics none.*--loadout/);
    expect(args('--tactics', 'defaults', '--loadout', 'bold').loadout).toBe(LOADOUT_BOLD.id);
    // --rules cautious replaces the tactic rule rows, so no tactics flag can mean anything with it.
    expect(args('--rules', 'cautious').rules).toBe('cautious');
    expect(() => args('--rules', 'cautious', '--role', 'controller')).toThrow(/--rules cautious.*--role/);
    expect(() => args('--rules', 'cautious', '--habit', 'curious')).toThrow(/--habit/);
    expect(() => args('--rules', 'cautious', '--stance', 'delve', '--loadout', 'bold')).toThrow(/--loadout|--stance/);
    expect(() => args('--rules', 'cautious', '--tactics-sweep')).toThrow(/--tactics-sweep/);
    expect(() => args('--rules', 'cautious', '--tactics', 'none')).toThrow(/--tactics/);
  });

  it('lists each tactics flag once in the usage text, under the Tactics heading', () => {
    for (const flag of ['--stance ID', '--formation ID']) expect(USAGE.split(`\n  ${flag} `).length - 1).toBe(1);
    expect(USAGE.indexOf('\n  --stance ID')).toBeGreaterThan(USAGE.indexOf('Tactics (named'));
  });

  it('reads --classes: the list sets the party size, and conflicts are errors', () => {
    expect(args().classes).toBeNull();
    expect(args('--classes', 'vanguard,class.lorekeeper,reaver,outrider')).toMatchObject({
      classes: ['class.vanguard', 'class.lorekeeper', 'class.reaver', 'class.outrider'],
      party: 4,
    });
    expect(args('--classes', 'reaver').party).toBe(1);
    expect(args('--classes', 'vanguard,reaver', '--party', '2').party).toBe(2);
    expect(args('--classes', 'vanguard,reaver', '--race', 'human').raceId).toBe('race.human');
    expect(() => args('--classes', 'vanguard,reaver', '--party', '3')).toThrow(/names 2 classes.*not --party 3/);
    expect(() => args('--classes', 'vanguard,reaver', '--class', 'outrider')).toThrow(/can not be combined with --class or --recruits/);
    expect(() => args('--classes', 'vanguard,reaver', '--recruits')).toThrow(/can not be combined with --class or --recruits/);
    expect(() => args('--classes', 'vanguard,wizard')).toThrow(/--classes "wizard" is not a class\. Available: class\.vanguard/);
    expect(() => args('--classes', 'vanguard,,reaver')).toThrow(/is not a class/);
    expect(() => args('--classes', 'vanguard,reaver,outrider,lorekeeper,vanguard')).toThrow(/5 classes, but a party has at most 4/);
    expect(() => args('--classes', '')).toThrow(/comma-separated list of classes/);
  });
});

describe('tactics flags: the config each builds', () => {
  const picks = (config: ReturnType<typeof buildHeadlessConfig>) => config.party.map((m) => m.tactics);

  it('leaves a plain run alone: no picks, no habit slots, no party tactics', () => {
    const config = buildHeadlessConfig({ party: headlessParty(3) });
    expect(picks(config)).toEqual([undefined, undefined, undefined]);
    expect(config.tactics).toBeUndefined();
    expect(config.habitSlots).toBeUndefined();
  });

  it('--tactics none gives every adventurer the neutral picks, whatever their class', () => {
    const party = mixedParty([CLASS_VANGUARD.id, CLASS_LOREKEEPER.id, CLASS_REAVER.id]);
    const config = buildHeadlessConfig({ party, tactics: 'none' });
    expect(picks(config)).toEqual([NEUTRAL_PICKS, NEUTRAL_PICKS, NEUTRAL_PICKS]);
    // ...which are the plain baseline: the class defaults are a different build for at least one class here.
    expect([CLASS_VANGUARD, CLASS_LOREKEEPER, CLASS_REAVER].map((c) => classTactics(c)).some((p) => p.role !== NEUTRAL_PICKS.role)).toBe(true);
    expect(picks(buildHeadlessConfig({ party, tactics: 'defaults' }))).toEqual([undefined, undefined, undefined]);
  });

  it('--role, --range and --focus replace one axis and keep the class build on the others', () => {
    const party = mixedParty([CLASS_VANGUARD.id, CLASS_REAVER.id]);
    const config = buildHeadlessConfig({ party, range: RANGE_BACK_LINE.id, focus: FOCUS_STRONGEST.id });
    for (const [i, id] of [CLASS_VANGUARD.id, CLASS_REAVER.id].entries()) {
      const base = classTactics(i === 0 ? CLASS_VANGUARD : CLASS_REAVER);
      expect(id).toBeTruthy();
      // Only the overridden fields are stored (`RunConfig` is hashed, so a full set would differ from main's); the class fills the rest.
      expect(config.party[i]?.tactics).toEqual({ range: RANGE_BACK_LINE.id, focus: FOCUS_STRONGEST.id });
      expect(startingPicks(id, undefined, config.party[i]?.tactics)).toMatchObject({ role: base.role, range: RANGE_BACK_LINE.id, focus: FOCUS_STRONGEST.id, habits: [...base.habits] });
    }
    const asTank = buildHeadlessConfig({ party, role: ROLE_TANK.id, tactics: 'none' });
    expect(picks(asTank)).toEqual([{ ...NEUTRAL_PICKS, role: ROLE_TANK.id }, { ...NEUTRAL_PICKS, role: ROLE_TANK.id }]);
  });

  it('--habit takes a list within --habit-slots, which also sets the run\'s slots', () => {
    const party = headlessParty(2);
    const habits = ['tactic.treasure_hunter', 'tactic.finisher'];
    const config = buildHeadlessConfig({ party, habits, habitSlots: 2 });
    expect(config.habitSlots).toBe(2);
    expect(picks(config).map((p) => p?.habits)).toEqual([habits, habits]);
    // More habits than the profile's one slot is an error, naming the adventurer.
    expect(() => buildHeadlessConfig({ party, habits })).toThrow(/Brannoc's tactics can't be played: 2 habits, but only 1 habit slot/);
    expect(() => buildHeadlessConfig({ party, habits: ['tactic.quick_to_quaff', 'tactic.sparing_with_potions'], habitSlots: 2 })).toThrow(
      /can't be taken with/,
    );
  });

  it('counts the profile\'s own habit slots when --habit-slots is left out: the Guild Hall\'s Habit Tutor', () => {
    expect(() => args('--habit', 'treasure_hunter,finisher')).toThrow(/only 1 habit slot/);
    const tutored = args('--upgrades', 'upgrade.rule_clerk!', '--habit', 'treasure_hunter,finisher');
    expect(tutored.habitSlots).toBeNull();
    expect(tutored.habits).toEqual(['tactic.treasure_hunter', 'tactic.finisher']);
    const config = buildHeadlessConfig({ party: headlessParty(1), upgrades: tutored.upgrades, habits: tutored.habits });
    expect(config.party[0]?.tactics?.habits).toEqual(tutored.habits);
    // Three habits still need a third slot.
    expect(() => args('--upgrades', 'upgrade.rule_clerk!', '--habit', 'treasure_hunter,finisher,curious')).toThrow(/3 habits, but only 2 habit slots/);
  });

  it('stores only the overridden fields without --tactics none or a loadout, so --compare hashes match main', () => {
    const party = mixedParty([CLASS_VANGUARD.id]);
    expect(picks(buildHeadlessConfig({ party, role: 'tactic.controller' }))).toEqual([{ role: 'tactic.controller' }]);
    expect(picks(buildHeadlessConfig({ party, habits: ['tactic.curious'], habitSlots: 1 }))).toEqual([{ habits: ['tactic.curious'] }]);
    // The picks are still validated whole: a Controller with a bad habit pairing is refused.
    expect(() => buildHeadlessConfig({ party, habits: ['tactic.quick_to_quaff', 'tactic.sparing_with_potions'], habitSlots: 2 })).toThrow(/can't be taken with/);
  });

  it('--loadout puts slot i on member i, applies its stance and formation, and the per-axis flags win', () => {
    const party = mixedParty([CLASS_VANGUARD.id, CLASS_LOREKEEPER.id, CLASS_REAVER.id]);
    const config = buildHeadlessConfig({ party, loadout: LOADOUT_BOLD.id });
    expect(config.tactics).toEqual({ stance: LOADOUT_BOLD.stance, formation: LOADOUT_BOLD.formation });
    expect(picks(config)).toEqual(LOADOUT_BOLD.slots.slice(0, 3).map((s) => ({ ...s, habits: [...s.habits] })));

    // A party smaller than the loadout takes its first slots; a stance flag overrides its stance.
    const solo = buildHeadlessConfig({ party: party.slice(0, 1), loadout: LOADOUT_CAREFUL.id, stance: 'tactic.delve', role: 'tactic.healer' });
    expect(solo.party).toHaveLength(1);
    expect(solo.party[0]?.tactics).toEqual({ ...LOADOUT_CAREFUL.slots[0], role: 'tactic.healer', habits: [...(LOADOUT_CAREFUL.slots[0]?.habits ?? [])] });
    expect(solo.tactics).toEqual({ stance: 'tactic.delve', formation: LOADOUT_CAREFUL.formation });

    // The habit flag replaces the slot's habits.
    const swapped = buildHeadlessConfig({ party: party.slice(0, 2), loadout: LOADOUT_BOLD.id, habits: ['tactic.curious'] });
    expect(picks(swapped).map((p) => p?.habits)).toEqual([['tactic.curious'], ['tactic.curious']]);
  });

  it('prints nothing for a shipped loadout that applies whole', () => {
    const profile = buildHeadlessProfile('fresh');
    for (const def of LOADOUTS.all()) expect(loadoutNote({ loadout: def.id }, headlessParty(4), profile)).toBeNull();
    expect(loadoutNote({}, headlessParty(4), profile)).toBeNull();
  });

  it('--classes fields member i as class i, the first n for a smaller sweep size, and marks the party mixed', () => {
    const ids = [CLASS_VANGUARD.id, CLASS_LOREKEEPER.id, CLASS_REAVER.id, 'class.outrider'];
    expect(mixedParty(ids, 'race.fenling').map((m) => [m.classId, m.raceId])).toEqual(ids.map((id) => [id, 'race.fenling']));
    const options = partyOptions(4, { classes: ids });
    expect(options.mixed).toBe(true);
    expect(buildHeadlessConfig(options).party.map((m) => m.classId)).toEqual(ids);
    expect(partyOptions(2, { classes: ids }).party?.map((m) => m.classId)).toEqual(ids.slice(0, 2));
    expect(partyOptions(2, { classes: null }).mixed).toBeUndefined();
  });

  it('reports the per-class breakdown for --classes', () => {
    const result = runSeed(1, { cap: 150, ...partyOptions(2, { classes: [CLASS_VANGUARD.id, CLASS_REAVER.id] }) });
    expect(result.members?.map((m) => m.classId)).toEqual([CLASS_VANGUARD.id, CLASS_REAVER.id]);
    expect(formatTactics(summarizeTactics([result]))).toContain('tactic option');
    expect(runSeed(1, { cap: 150, party: headlessParty(2) }).members).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// Metrics

const WIDTH = 30;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];

/** Runs a hand-built hall for `turns` game turns, feeding a tracker, and returns it. */
function playHall(classId: string, role: string | undefined, supplies: [string, number][], turns: number) {
  const state = createRun(
    { party: [{ name: 'Mira', classId, raceId: 'race.human', ...(role === undefined ? {} : { tactics: { role } }) }], floorText: HALL, depth: 1, monsters: false },
    1,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const startingPods = hero.inventory?.items.filter((item) => item.def === 'item.thunderpod').reduce((sum, item) => sum + item.qty, 0);
  for (const [def, qty] of supplies) addToInventory(hero, { def, qty });
  spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 1 });
  const tracker = new TacticsTracker(snapshot(state));
  for (let i = 0; i < turns; i++) {
    const before = snapshot(state);
    tracker.record(step(state, []), before);
  }
  return { ...tracker.result(), startingPods };
}

describe('tactics metrics on a hand-built hall', () => {
  it('lets a default Runeward use Aegis to control a real foe with its starting kit', () => {
    const result = playHall('class.runeward', undefined, [], 40);
    expect(result.startingPods).toBe(1);
    expect(result.hits['tactic.aegis']).toBeGreaterThan(0);
    expect(result.control.stuns).toBe(1);
    expect(result.control.foeTurnsLost).toBeGreaterThan(0);
  });

  it('counts the Controller\'s decisions, the stun it lands and the turns the foe loses', () => {
    const result = playHall('class.reaver', 'tactic.controller', [['item.thunderpod', 1]], 40);
    expect(result.inPlay['tactic.controller']).toBe(1);
    expect(result.hits['tactic.controller']).toBeGreaterThan(0);
    expect(result.control.stuns).toBe(1);
    expect(result.control.foeTurnsLost).toBeGreaterThan(0);
    expect(result.control.turns).toBeGreaterThan(0);
  });

  it('counts a Controller with nothing to throw as a fallback, with no control landed', () => {
    const result = playHall('class.reaver', 'tactic.controller', [], 40);
    expect(result.fallbacks['tactic.controller']).toBeGreaterThan(0);
    expect(result.control.stuns).toBe(0);
    expect(result.control.slows + result.control.blinds).toBe(0);
  });
});

describe('tactics metrics on events', () => {
  const picks = startingPicks('class.vanguard');
  const member = (id: number, x: number, alive = true) =>
    ({ id, alive, floor: 'd1', pos: { x, y: 1 }, tactics: picks }) as unknown as Snapshot['party'][number];
  const snap = (...party: Snapshot['party']): Snapshot => ({ party }) as unknown as Snapshot;
  const fired = (actor: number, action: string, extra: Partial<Extract<SimEvent, { type: 'ruleFired' }>> = {}): SimEvent =>
    ({ type: 'ruleFired', actor, rule: { set: 'baseline', index: 0 }, condition: 'cond.always', action, detail: 'x', ...extra }) as SimEvent;
  const fell = (actor: number, x: number): SimEvent => ({ type: 'fell', actor, name: 'n', floor: 'd1', pos: { x, y: 1 }, depth: 1, killer: null }) as SimEvent;

  it('splits flee episodes into escapes, returns to the fight and catches, and counts toward-steps and rests', () => {
    const tracker = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    const before = snap(member(1, 1), member(2, 2));
    tracker.record(
      [
        fired(1, 'act.flee', { detail: 'running from a rat, fleeing toward Mira' }),
        fired(1, 'act.hold_position'),
        fired(1, 'act.attack_adjacent'),
        fired(1, 'act.flee'),
        fired(1, 'act.explore'),
        fired(2, 'act.flee'),
        fell(2, 2),
        fired(1, 'act.rest', { condition: 'cond.recovering' }),
        // A monster's decisions are not the party's.
        fired(99, 'act.flee'),
      ],
      before,
    );
    expect(tracker.result().flee).toEqual({ starts: 3, escapes: 1, returns: 1, catches: 1, toward: 1, rests: 1 });
  });

  it('counts rest episodes, not rest turns, from every recovery rule', () => {
    const tracker = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    const rest = (actor: number, condition: string) => fired(actor, 'act.rest', { condition });
    tracker.record(
      [
        rest(1, 'cond.recovering'),
        rest(1, 'cond.recovering'),
        rest(1, 'cond.recovering'),
        fired(1, 'act.explore'),
        rest(1, 'cond.cycle_blocked'),
        rest(1, 'cond.cycle_blocked_leaving'),
        // Two adventurers resting are two episodes; a rest from another rule (boxed in) is not one of these.
        rest(2, 'cond.cycle_blocked_leaving'),
        fired(2, 'act.wait'),
        rest(2, 'cond.boxed_in'),
      ],
      snap(member(1, 1), member(2, 2)),
    );
    expect(tracker.result().flee.rests).toBe(3);
  });

  it('ends a flight in a return to the fight for Reckless\'s charge and the Tank\'s guard, and ignores urgent one-turn rules', () => {
    const tracker = new TacticsTracker(snap(member(1, 1), member(2, 2), member(3, 3)));
    tracker.record(
      [
        fired(1, 'act.flee'),
        fired(1, 'act.charge'),
        fired(2, 'act.flee'),
        fired(2, 'act.guard_front'),
        // A quaff, a back-off, an ability, a ration or a drop mid-flight neither ends the flight nor starts one.
        fired(3, 'act.flee'),
        fired(3, 'act.quaff_healing'),
        fired(3, 'act.back_off'),
        fired(3, 'act.use_ability'),
        fired(3, 'act.eat_ration'),
        fired(3, 'act.drop_lowest'),
        fired(3, 'act.flee'),
        fired(1, 'act.quaff_healing'),
      ],
      snap(member(1, 1), member(2, 2), member(3, 3)),
    );
    expect(tracker.result().flee).toMatchObject({ starts: 3, returns: 2, escapes: 0, catches: 0 });
    tracker.record([fired(3, 'act.explore')], snap(member(1, 1), member(2, 2), member(3, 3)));
    expect(tracker.result().flee).toMatchObject({ starts: 3, returns: 2, escapes: 1 });
    // A death after neutral rules is still a catch.
    const caught = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    caught.record([fired(1, 'act.flee'), fired(1, 'act.quaff_healing'), fell(1, 1)], snap(member(1, 1), member(2, 2)));
    expect(caught.result().flee).toMatchObject({ starts: 1, catches: 1, escapes: 0 });
  });

  it('judges isolation by where allies are when the member falls, after the moves earlier in the same step', () => {
    const move = (actor: number, x: number): SimEvent => ({ type: 'moved', actor, from: { x: 0, y: 1 }, to: { x, y: 1 } }) as SimEvent;
    // The ally was beside the member before the step, and walked off before the fall: isolated.
    const left = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    left.record([move(2, 40), fell(1, 1)], snap(member(1, 1), member(2, 2)));
    expect(left.result().isolatedDeaths).toBe(1);
    // The ally was far, and closed in before the fall: not isolated.
    const closed = new TacticsTracker(snap(member(1, 1), member(2, 40)));
    closed.record([move(2, 2), fell(1, 1)], snap(member(1, 1), member(2, 40)));
    expect(closed.result().isolatedDeaths).toBe(0);
    // A swap puts the other member at the swapper's old tile.
    const swapped = new TacticsTracker(snap(member(1, 1), member(2, 40), member(3, 41)));
    swapped.record(
      [{ type: 'swapped', actor: 3, other: 2, from: { x: 2, y: 1 }, to: { x: 41, y: 1 } } as SimEvent, fell(1, 1)],
      snap(member(1, 1), member(2, 40), member(3, 41)),
    );
    expect(swapped.result().isolatedDeaths).toBe(0);
    // Taking the stairs puts the ally on another floor; the position is carried on later moves too.
    const stairs = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    stairs.record([{ type: 'tookStairs', actor: 2, dir: 'down', from: 'd1', to: 'd2', depth: 2, pos: { x: 2, y: 1 } } as SimEvent, fell(1, 1)], snap(member(1, 1), member(2, 2)));
    expect(stairs.result().isolatedDeaths).toBe(1);
    // The tracker remembers positions across steps.
    const later = new TacticsTracker(snap(member(1, 1), member(2, 2)));
    later.record([move(2, 40)], snap(member(1, 1), member(2, 2)));
    later.record([fell(1, 1)], snap(member(1, 1), member(2, 40)));
    expect(later.result().isolatedDeaths).toBe(1);
  });

  it('says tactic rule rows were replaced under --rules cautious, instead of listing 0 hits', () => {
    const live = runSeed(2, { cap: 150, party: headlessParty(2) });
    expect(live.tactics?.rulesReplaced).toBeUndefined();
    expect(formatTactics(summarizeTactics([live]))).toContain('tactic option');
    const cautious = runSeed(2, { cap: 150, party: headlessParty(2), rules: 'cautious' });
    expect(cautious.tactics?.rulesReplaced).toBe(true);
    const text = formatTactics(summarizeTactics([cautious]));
    expect(text).toContain('replaced the tactic rule rows');
    expect(text).not.toContain('tactic option');
    expect(text).toContain('Fleeing, per run:');
  });

  it('counts control by the kind of status, on foes only, and the Softens targets throws', () => {
    expect(controlKind('status.stunned')).toBe('stun');
    expect(controlKind('status.hobbled')).toBe('slow');
    expect(controlKind('status.dazzled')).toBe('blind');
    expect(controlKind('status.poisoned')).toBeNull();
    expect(controlKind('status.nope')).toBeNull();
    const tracker = new TacticsTracker(snap(member(1, 1)));
    const applied = (actor: number, status: string, turns: number): Extract<SimEvent, { type: 'statusApplied' }> => ({ type: 'statusApplied', turn: 1, actor, status, turns, potency: 1, mode: 'new' });
    tracker.record(
      [
        applied(50, 'status.stunned', 2),
        applied(50, 'status.hobbled', 6),
        { ...applied(50, 'status.hobbled', 3), selfApplied: true },
        applied(51, 'status.dazzled', 4),
        applied(51, 'status.poisoned', 5),
        applied(1, 'status.stunned', 2),
        { type: 'turnLost', actor: 50, status: 'status.stunned' } as SimEvent,
        { type: 'turnLost', actor: 1, status: 'status.stunned' } as SimEvent,
        { type: 'statusResisted', actor: 50, status: 'status.stunned', by: 'status.steadied' } as SimEvent,
        fired(1, 'act.soften_target'),
      ],
      snap(member(1, 1)),
    );
    expect(tracker.result().control).toEqual({ stuns: 1, slows: 1, blinds: 1, turns: 12, foeTurnsLost: 1, blocked: 1, softens: 1 });
  });

  it('counts a death as isolated only when an ally lived and none was within the leash', () => {
    const near = new TacticsTracker(snap(member(1, 1), member(2, 31)));
    near.record([fell(1, 1)], snap(member(1, 1), member(2, 31)));
    expect(near.result().isolatedDeaths).toBe(0);
    const far = new TacticsTracker(snap(member(1, 1), member(2, 32)));
    far.record([fell(1, 1)], snap(member(1, 1), member(2, 32)));
    expect(far.result().isolatedDeaths).toBe(1);
    // The last survivor's death, and a solo run's, are not about the formation.
    const last = new TacticsTracker(snap(member(1, 1), member(2, 32)));
    last.record([fell(2, 32), fell(1, 1)], snap(member(1, 1), member(2, 32)));
    expect(last.result().isolatedDeaths).toBe(1);
    const solo = new TacticsTracker(snap(member(1, 1)));
    solo.record([fell(1, 1)], snap(member(1, 1)));
    expect(solo.result().isolatedDeaths).toBe(0);
  });

  it('attributes a trace note to the option whose name starts it', () => {
    const tracker = new TacticsTracker(snap(member(1, 1)));
    tracker.record(
      [
        fired(1, 'act.attack_adjacent', { skipped: ['Controller: no control abilities, fighting normally', 'Casters: no caster next to me, striking the weakest', 'ignoring a moth'] }),
        fired(1, 'act.attack_adjacent', { rule: { set: 'own', index: 0, option: 'tactic.tank' } }),
      ],
      snap(member(1, 1)),
    );
    const result = tracker.result();
    expect(result.fallbacks).toEqual({ 'tactic.controller': 1, 'tactic.casters': 1 });
    expect(result.hits).toEqual({ 'tactic.tank': 1 });
    expect(result.inPlay['tactic.steady']).toBe(1);
  });

  it('summarizes per option and per run, flags a lone survivor, and stays empty for an older report', () => {
    const tracker = new TacticsTracker(snap(member(1, 1)));
    tracker.record([fired(1, 'act.attack_adjacent', { rule: { set: 'own', index: 0, option: 'tactic.tank' } })], snap(member(1, 1)));
    const base = runSeed(1, { cap: 20, party: headlessParty(2) });
    const results = [
      { ...base, tactics: { ...tracker.result(), inPlay: { 'tactic.tank': 2, 'tactic.front_line': 2 } }, loneSurvivor: true as const },
      { ...base, seed: 2, tactics: { ...tracker.result(), inPlay: { 'tactic.tank': 2, 'tactic.front_line': 2 }, hits: {} } },
    ];
    const summary = summarizeTactics(results);
    expect(summary?.loneSurvivorCaps).toBe(1);
    expect(summary?.options.find((o) => o.id === 'tactic.tank')).toMatchObject({ axis: 'role', fielded: 4, runs: 2, hitsPerRun: 0.5 });
    expect(summary?.options.find((o) => o.id === 'tactic.front_line')?.hitsPerRun).toBeNull();
    expect(summarizeReport(results).tactics).toEqual(summary);
    expect(flagReason(results[0] as (typeof results)[0])).toContain('lone survivor');
    expect(flagReason(results[1] as (typeof results)[0]) ?? '').not.toContain('lone survivor');
    // An older report has no counts: no block, no crash.
    const older = { ...base };
    delete older.tactics;
    expect(summarizeTactics([older])).toBeUndefined();
    expect(formatTactics(summarizeTactics([older]))).toBe('');
  });

  it('records the counts on a real run, in the report and its JSON', () => {
    const result = runSeed(2, { cap: 400, party: headlessParty(2) });
    expect(result.tactics?.inPlay['tactic.bulwark']).toBe(2);
    expect(result.tactics?.hits['tactic.bulwark']).toBeGreaterThan(0);
    const roundTrip = JSON.parse(JSON.stringify(result)) as typeof result;
    expect(roundTrip.tactics).toEqual(result.tactics);
    expect(formatTactics(summarizeTactics([result]))).toMatch(/Fleeing, per run:.*\nControl, per run:.*\nIsolated deaths/);
  });
});

// ---------------------------------------------------------------------------------------------
// The sweep

describe('--tactics-sweep', () => {
  it('lists the configurations from content: no tactics, class defaults, each loadout, stance and formation', () => {
    const labels = sweepConfigs().map((c) => c.label);
    expect(labels.slice(0, 2)).toEqual(['no tactics', 'class defaults']);
    expect(labels).toHaveLength(2 + LOADOUTS.all().length + tacticsOn('stance').length - 1 + tacticsOn('formation').length - 1);
    expect(labels).not.toContain('stance Steady');
    expect(labels).not.toContain('formation Spread out');
    expect(labels).toContain('loadout Bold');
    expect(labels).toContain('stance Delve');
    expect(labels).toContain('formation Stick together');
    expect(sweepConfigs()[0]?.options).toEqual({ tactics: 'none' });
  });

  it('refuses the flags it sets itself', () => {
    expect(sweepConflicts(args())).toBeNull();
    expect(sweepConflicts(args('--habit-slots', '2'))).toBeNull();
    expect(sweepConflicts(args('--role', 'tank', '--habit', 'curious'))).toMatch(/--role, --habit itself/);
    expect(sweepConflicts(args('--range', 'back_line'))).toMatch(/--range itself/);
    expect(sweepConflicts(args('--focus', 'strongest'))).toMatch(/--focus itself/);
    expect(sweepConflicts(args('--stance', 'delve'))).toMatch(/--stance itself on each line/);
    expect(sweepConflicts({ ...args(), tactics: 'none', loadout: LOADOUT_BOLD.id })).toMatch(/--tactics, --loadout/);
  });

  it('computes each line against the class defaults of the same party size', () => {
    const base = runSeed(1, { cap: 30, party: headlessParty(1) });
    const win = { ...base, end: 'victory' as const };
    const loss = { ...base, end: 'wipe' as const };
    const rows = withDeltas([
      tacticsSweepRow('class defaults', 1, [win, loss]),
      tacticsSweepRow('stance Delve', 1, [win, win]),
      tacticsSweepRow('class defaults', 2, [loss, loss]),
      tacticsSweepRow('stance Delve', 2, [win, loss]),
    ]);
    expect(rows.map((r) => r.deltaWinPct)).toEqual([0, 50, 0, 50]);
    const table = formatTacticsSweep(rows, true);
    expect(table).toMatch(/^party\s+configuration\s+runs\s+win %\s+vs defaults/);
    expect(table).toMatch(/\n\s*1\s+stance Delve\s+2\s+100\.0\s+\+50\.0/);
    expect(table).toMatch(/\n\s*2\s+class defaults\s+2\s+0\.0\s+0\.0/);
    expect(formatTacticsSweep(rows.slice(0, 2), false)).toMatch(/^configuration\s+runs/);
  });

  it('prints one line per configuration on shared seeds, and the grid with the party column', async () => {
    const base = { from: 1, seeds: 2, cap: 120, preset: 'fresh' as const, upgrades: [], rules: 'baseline' as const, jobs: 1 };
    const table = await runTacticsSweep(base, [2]);
    const lines = sweepConfigs().map((c) => c.label);
    for (const label of lines) expect(table).toContain(label);
    expect(table).not.toMatch(/^party/);
    const grid = await runTacticsSweep({ ...base, classes: [CLASS_VANGUARD.id, CLASS_REAVER.id] }, [1, 2]);
    expect(grid).toMatch(/^party\s+configuration/);
    expect(grid.split('\n').filter((l) => /^\s*\d+\s+class defaults/.test(l))).toHaveLength(2);
  }, 180_000);
});
