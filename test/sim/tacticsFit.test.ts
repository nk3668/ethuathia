/**
 * Class fit for tactics (ETH-038): class-only options (`requires`), talent-gated options (a talent's
 * `{ kind: 'tactic' }` grant), good-fit bonuses (`favors`), where each is enforced, and the four
 * class roles at work (Bulwark, Skirmisher, Berserker, Warden) on a hand-built hall with a fixed seed.
 */
import { describe, expect, it } from 'vitest';
import {
  bonusText,
  CLASS_KIND,
  CLASS_VANGUARD,
  CLASSES,
  defineTactic,
  defineTalent,
  fitChecker,
  picksProblems,
  TACTICS,
  tacticFitContentProblems,
  tacticFitProblem,
  TALENTS,
  TREE_VANGUARD_BULWARK,
} from '../../src/content';
import {
  applyAdventurerBuild,
  applyPartyLoadout,
  formatSkippedOptions,
  mergeAppliedSlotPicks,
  newProfile,
  playablePicks,
} from '../../src/meta';
import {
  addToInventory,
  checkGame,
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  defaultPicks,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  newItem,
  ruleDecide,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { getStat } from '../../src/sim/stats/getStat';
import { regenMp } from '../../src/sim/abilities/regen';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';
const GNAWER = 'monster.bone_gnawer';

const BERSERKER = 'tactic.berserker';
const BULWARK = 'tactic.bulwark';
const SKIRMISHER = 'tactic.skirmisher';
const WARDEN = 'tactic.warden';
const AEGIS = 'tactic.aegis';
const TIDEWEAVER = 'tactic.tideweaver';
const PYRECASTER = 'tactic.pyrecaster';

// A test-only talent-gated role and the test-only talent that grants it (the tree items add real ones, ETH-200 to ETH-204).
const GATED = defineTactic({
  id: 'tactic.test_talent_role',
  name: 'Test Stand',
  description: 'A test-only role granted by a talent.',
  hint: 'Test only.',
  tags: [],
  axis: 'role',
  rows: [{ condition: { id: 'cond.ally_ahead' }, action: { id: 'act.guard_front' } }],
});
const GATE_TALENT = defineTalent({
  id: 'talent.test_role_gate',
  name: 'Test Gate',
  description: 'Test only: grants the Test Stand role.',
  hint: 'Test only.',
  tags: [],
  tree: TREE_VANGUARD_BULWARK.id,
  kind: 'upgrade',
  row: 1,
  column: 9,
  grants: [{ kind: 'tactic', tactic: GATED.id }],
});

const member = (name: string, classId: string, tactics: AdventurerConfig['tactics'] = {}, more: Partial<AdventurerConfig> = {}): AdventurerConfig => ({
  name,
  classId,
  raceId: 'race.human',
  tactics,
  ...more,
});

function party(...members: AdventurerConfig[]): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  return { state, actors: state.party.map((id) => getEntity(state, id as EntityId) as AiActor) };
}

const at = (state: RunState, who: ActorEntity, x: number, y: number) => moveEntity(state, who.id, 'd1', { x, y });
const foe = (state: RunState, def: string, x: number, y: number): ActorEntity => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const hurtTo = (e: ActorEntity, hp: number) => {
  e.actor.hp = hp;
};

describe('class-only options', () => {
  it('has one class-only role per class, free of any Library node, and the class default uses it', () => {
    expect(checkGame()).toEqual([]);
    for (const [id, role] of [
      ['class.vanguard', BULWARK],
      ['class.outrider', SKIRMISHER],
      ['class.reaver', BERSERKER],
      ['class.lorekeeper', WARDEN],
      ['class.runeward', AEGIS],
      ['class.mistcaller', TIDEWEAVER],
    ] as const) {
      expect(TACTICS.get(role).requires?.classes).toEqual([id]);
      expect(defaultPicks(id).role).toBe(role);
      expect(picksProblems(defaultPicks(id), undefined, undefined, fitChecker({ classId: id, talents: {} }))).toEqual([]);
    }
    expect(tacticFitContentProblems(CLASSES.all())).toEqual([]);
  });

  it('may have several per class, and the content check wants at least one', () => {
    expect(tacticFitContentProblems([{ id: 'class.nobody' }])).toEqual(['class "class.nobody": has no class-only tactic option']);
  });

  it('names who may take an option, class first', () => {
    const berserker = TACTICS.get(BERSERKER);
    expect(tacticFitProblem(berserker, { classId: 'class.reaver' })).toBeNull();
    expect(tacticFitProblem(berserker, { classId: 'class.vanguard' })).toMatchObject({ reason: 'wrongClass', label: 'Reaver only', text: 'Berserker is for the Reaver only.' });
    expect(tacticFitProblem(TACTICS.get('tactic.tank'), { classId: 'class.reaver' })).toBeNull();
  });

  it('is refused by createRun and setTactics for another class, and changes nothing', () => {
    expect(() => createRun({ party: [member('Van', 'class.vanguard', { role: BERSERKER })], floorText: HALL, depth: 1, monsters: false }, 1)).toThrow('Berserker is for the Reaver only');
    const { state, actors } = party(member('Van', 'class.vanguard'));
    const van = actors[0] as AiActor;
    const before = JSON.stringify(van.ai.tactics);
    step(state, [{ type: 'setTactics', actor: van.id, role: BERSERKER }]);
    expect(JSON.stringify(van.ai.tactics)).toBe(before);
    step(state, [{ type: 'setTactics', actor: van.id, role: 'tactic.tank' }]);
    expect(van.ai.tactics?.role).toBe('tactic.tank');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is flagged by the invariant if a stored pick names another class option', () => {
    const { state, actors } = party(member('Van', 'class.vanguard'));
    (actors[0] as AiActor).ai.tactics = { ...((actors[0] as AiActor).ai.tactics as NonNullable<AiActor['ai']['tactics']>), role: BERSERKER };
    expect(checkInvariants(state).join('\n')).toContain('Berserker is for the Reaver only');
  });
});

describe('class-only options in loadouts, saved builds and class changes', () => {
  const profile = newProfile();
  const build = { role: BERSERKER, range: 'tactic.front_line', focus: 'tactic.weakest', habits: [] as string[] };

  it('drops the pick with a note for another class, and keeps it for its own', () => {
    const wrong = applyAdventurerBuild(profile, build, { classId: 'class.vanguard' });
    expect(wrong.picks.role).toBeUndefined();
    expect(wrong.skipped).toEqual([expect.objectContaining({ axis: 'role', id: BERSERKER, reason: 'wrongClass', fitLabel: 'Reaver only' })]);
    expect(formatSkippedOptions(wrong.skipped)).toBe('Berserker (Reaver only)');
    expect(applyAdventurerBuild(profile, build, { classId: 'class.reaver' })).toMatchObject({ picks: { role: BERSERKER }, skipped: [] });
  });

  it('drops a class-only habit the same way', () => {
    defineTactic({ id: 'tactic.test_reaver_habit', name: 'Test Habit', description: 'Test.', hint: 'Test.', tags: [], axis: 'habit', requires: { classes: ['class.reaver'] } });
    const res = applyAdventurerBuild(profile, { ...build, role: 'tactic.damage', habits: ['tactic.test_reaver_habit'] }, { classId: 'class.outrider' });
    expect(res.picks.habits).toEqual([]);
    expect(res.skipped).toEqual([expect.objectContaining({ axis: 'habit', reason: 'wrongClass' })]);
  });

  it('applies a party loadout slot by slot against each slot class', () => {
    const slot = { kind: 'inline' as const, build: { ...build, talents: {} } };
    const loadout = { id: 'party_loadout.1', name: 'Test', stance: 'tactic.steady', formation: 'tactic.stick_together', slots: [slot, slot] };
    const res = applyPartyLoadout(profile, loadout, { slotClasses: ['class.reaver', 'class.vanguard'] });
    expect(res.slots[0]?.picks.role).toBe(BERSERKER);
    expect(res.slots[1]?.picks.role).toBeUndefined();
    expect(formatSkippedOptions(res.skipped, ['Rea', 'Van'])).toBe('Van: Berserker (Reaver only)');
  });

  it('does not keep an existing pick the class cannot take when merging', () => {
    const merged = mergeAppliedSlotPicks(profile, { role: BERSERKER }, { habits: [] }, { classId: 'class.vanguard', talents: {} });
    expect(merged.role).toBeUndefined();
    expect(mergeAppliedSlotPicks(profile, { role: BERSERKER }, { habits: [] }, { classId: 'class.reaver', talents: {} }).role).toBe(BERSERKER);
  });

  it('drops a stored class-only pick when the class in the slot changes, so the class default applies', () => {
    const picks = { role: BERSERKER, range: 'tactic.front_line' };
    expect(playablePicks(profile, picks, { classId: 'class.vanguard', talents: {} })).toEqual({ range: 'tactic.front_line' });
    expect(playablePicks(profile, picks, { classId: 'class.reaver', talents: {} })).toEqual(picks);
    expect(playablePicks(profile, { role: BERSERKER }, { classId: 'class.vanguard', talents: {} })).toBeUndefined();
  });
});

describe('talent-gated options', () => {
  const profile = newProfile();
  const build = { role: GATED.id, range: 'tactic.front_line', focus: 'tactic.weakest', habits: [] as string[] };

  it('needs the talent that grants it', () => {
    expect(tacticFitProblem(GATED, { classId: 'class.vanguard', talents: {} })).toMatchObject({ reason: 'needsTalent', label: 'needs the Test Gate talent' });
    expect(tacticFitProblem(GATED, { classId: 'class.vanguard', talents: { [GATE_TALENT.id]: 1 } })).toBeNull();
  });

  it('is refused by createRun without the talent and played with it', () => {
    expect(() => createRun({ party: [member('Van', 'class.vanguard', { role: GATED.id })], floorText: HALL, depth: 1, monsters: false }, 1)).toThrow('needs the Test Gate talent');
    const { state, actors } = party(member('Van', 'class.vanguard', { role: GATED.id }, { talents: { [GATE_TALENT.id]: 1 } }));
    expect((actors[0] as AiActor).ai.tactics?.role).toBe(GATED.id);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is listed in a build as needing the talent, and kept once the adventurer holds it', () => {
    const lacking = applyAdventurerBuild(profile, build, { classId: 'class.vanguard', talents: {} });
    expect(lacking.picks.role).toBeUndefined();
    expect(formatSkippedOptions(lacking.skipped)).toBe('Test Stand (needs the Test Gate talent)');
    expect(applyAdventurerBuild(profile, build, { classId: 'class.vanguard', talents: { [GATE_TALENT.id]: 1 } }).picks.role).toBe(GATED.id);
  });

  it('is dropped from a stored build when a rebuild removes the node between runs', () => {
    expect(playablePicks(profile, { role: GATED.id }, { classId: 'class.vanguard', talents: { [GATE_TALENT.id]: 1 } })).toEqual({ role: GATED.id });
    expect(playablePicks(profile, { role: GATED.id }, { classId: 'class.vanguard', talents: {} })).toBeUndefined();
  });

  it('never appears in a class default build', () => {
    const bad = { ...CLASS_VANGUARD, tactics: { role: GATED.id, range: 'tactic.front_line', focus: 'tactic.weakest', habits: [] } };
    expect(CLASS_KIND.check?.([bad]).join('\n')).toContain('needs the Test Gate talent');
    expect(TALENTS.has(GATE_TALENT.id)).toBe(true);
  });
});

describe('good fit', () => {
  const parts = (state: RunState, who: ActorEntity, stat: 'armor' | 'accuracy' | 'evasion' | 'mp' | 'damage') => getStat(state, who, stat).parts.map((p) => p.source.label);

  it('adds the favored picks bonus, named, and drops it on a swap', () => {
    const { state, actors } = party(member('Van', 'class.vanguard'));
    const van = actors[0] as AiActor;
    expect(parts(state, van, 'armor')).toContain('Good fit: Bulwark');
    expect(parts(state, van, 'accuracy')).toContain('Good fit: Protect allies');
    step(state, [{ type: 'setTactics', actor: van.id, role: 'tactic.damage', focus: 'tactic.weakest' }]);
    expect(parts(state, van, 'armor')).not.toContain('Good fit: Bulwark');
    expect(parts(state, van, 'accuracy')).not.toContain('Good fit: Protect allies');
    step(state, [{ type: 'setTactics', actor: van.id, role: 'tactic.tank' }]);
    expect(parts(state, van, 'armor')).toContain('Good fit: Tank');
  });

  it('gives the bonus only to a class the option favors', () => {
    const { state, actors } = party(member('Rea', 'class.reaver', { role: 'tactic.tank' }));
    expect(parts(state, actors[0] as AiActor, 'armor')).not.toContain('Good fit: Tank');
  });

  it('grants nothing when the run switches fit bonuses off (the harness tactics none), and gives it back otherwise', () => {
    const neutral = { role: 'tactic.damage', range: 'tactic.front_line', focus: 'tactic.nearest' };
    const build = (noFitBonus: boolean) => {
      const state = createRun({ party: [member('Rea', 'class.reaver', neutral)], floorText: HALL, depth: 1, monsters: false, ...(noFitBonus ? { noFitBonus } : {}) }, 1);
      return { state, rea: getEntity(state, state.party[0] as EntityId) as AiActor };
    };
    const on = build(false);
    expect(parts(on.state, on.rea, 'damage')).toContain('Good fit: Front line');
    const off = build(true);
    expect(parts(off.state, off.rea, 'damage')).not.toContain('Good fit: Front line');
  });

  it('gives only Mistcallers the Damage MP recovery bonus and removes it on a role switch', () => {
    const { state, actors } = party(member('Mist', 'class.mistcaller'), member('Van', 'class.vanguard', { role: 'tactic.damage' }));
    const [mist, van] = actors as [AiActor, AiActor];
    expect(statValue(state, mist, 'mpRecovery')).toBe(0);
    expect(statValue(state, van, 'mpRecovery')).toBe(0);
    expect(bonusText(TACTICS.get('tactic.damage'), 'class.mistcaller')).toBe('+1 MP recovery');

    step(state, [{ type: 'setTactics', actor: mist.id, role: 'tactic.damage' }]);
    expect(statValue(state, mist, 'mpRecovery')).toBe(1);
    expect(getStat(state, mist, 'mpRecovery').parts.map((p) => p.source.label)).toContain('Good fit: Damage');
    step(state, [{ type: 'setTactics', actor: mist.id, role: TIDEWEAVER }]);
    expect(statValue(state, mist, 'mpRecovery')).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('disables the Mistcaller Damage bonus when class fit is switched off', () => {
    const state = createRun({
      party: [member('Mist', 'class.mistcaller', { role: 'tactic.damage' })],
      floorText: HALL,
      depth: 1,
      monsters: false,
      noFitBonus: true,
    }, 1);
    const mist = getEntity(state, state.party[0] as EntityId) as AiActor;
    expect(statValue(state, mist, 'mpRecovery')).toBe(0);
  });

  it.each([
    [TIDEWEAVER, 8],
    ['tactic.damage', 7],
    [PYRECASTER, 5],
  ] as const)('recovers MP every 3 calm turns and %s has a %i-turn fight interval', (role, fightInterval) => {
    const { state, actors } = party(member('Mist', 'class.mistcaller', { role }));
    const mist = actors[0] as AiActor;
    at(state, mist, 2, 1);
    const checkInterval = (interval: number) => {
      mist.actor.mp = 0;
      delete mist.actor.mpClock;
      const ctx = { state, actor: mist, emit: () => undefined, events: [] };
      for (let i = 1; i < interval; i++) {
        regenMp(ctx);
        expect(mist.actor.mp).toBe(0);
      }
      regenMp(ctx);
      expect(mist.actor.mp).toBe(1);
    };
    checkInterval(3);
    foe(state, RAT, 6, 1);
    checkInterval(fightInterval);
  });

  it('gives each class its table of favored picks, one per axis', () => {
    const { state, actors } = party(member('Rid', 'class.outrider'), member('Lor', 'class.lorekeeper'), member('Rea', 'class.reaver', { habits: ['tactic.finisher'] }));
    const [rid, lor, rea] = actors as [AiActor, AiActor, AiActor];
    expect(parts(state, rid, 'accuracy')).toContain('Good fit: Back line');
    expect(parts(state, lor, 'evasion')).toContain('Good fit: Back line');
    expect(parts(state, lor, 'mp')).toContain('Good fit: Warden');
    expect(parts(state, rea, 'damage')).toContain('Good fit: Front line');
    expect(parts(state, rea, 'accuracy')).toContain('Good fit: Finisher');
    const run = party(member('Run', 'class.runeward'));
    expect(parts(run.state, run.actors[0] as AiActor, 'mp')).toContain('Good fit: Aegis');
    const mist = party(member('Mis', 'class.mistcaller'), member('MisHeal', 'class.mistcaller', { role: 'tactic.healer' }));
    expect(parts(mist.state, mist.actors[0] as AiActor, 'mp')).toContain('Good fit: Tideweaver');
    expect(parts(mist.state, mist.actors[0] as AiActor, 'evasion')).toContain('Good fit: Back line');
    expect(parts(mist.state, mist.actors[1] as AiActor, 'mp')).toContain('Good fit: Healer');
  });

  it('restricts Pyrecaster to Mistcaller, grants +3 MP recovery, and casts/shoots before stepping', () => {
    expect(tacticFitProblem(TACTICS.get(PYRECASTER), { classId: 'class.vanguard' })).toMatchObject({
      reason: 'wrongClass',
      text: 'Pyrecaster is for the Mistcaller only.',
    });
    expect(bonusText(TACTICS.get(PYRECASTER), 'class.mistcaller')).toBe('+3 MP recovery');

    const { state, actors } = party(member('Pyre', 'class.mistcaller', { role: PYRECASTER }));
    const pyre = actors[0] as AiActor;
    expect(statValue(state, pyre, 'mpRecovery')).toBe(3);
    at(state, pyre, 2, 1);
    foe(state, RAT, 6, 1);
    const cast = chooseRule({ state, actor: pyre });
    expect(cast?.action).toBe('act.cast_ability');
    expect(cast?.request).toMatchObject({ id: 'cast', ability: 'ability.ember_bolt' });

    pyre.actor.cooldowns = { 'ability.ember_bolt': 2 };
    const shot = chooseRule({ state, actor: pyre });
    expect(shot?.action).toBe('act.shoot');

    step(state, [{ type: 'setTactics', actor: pyre.id, role: TIDEWEAVER }]);
    expect(statValue(state, pyre, 'mpRecovery')).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is credited for its casts whatever it wields, and asks for what the baseline alone would (ETH-371)', () => {
    for (const weapon of ['item.sling', 'item.ashwood_staff', null]) {
      for (const tiles of [2, 4, 5, 6, 7]) {
        for (const ready of [true, false]) {
          const { state, actors } = party(member('Pyre', 'class.mistcaller', { role: PYRECASTER }));
          const pyre = actors[0] as AiActor;
          const inventory = pyre.inventory as { items: unknown[]; equipped: Record<string, unknown> };
          inventory.items = [];
          if (weapon === null) delete inventory.equipped.mainHand;
          else inventory.equipped.mainHand = newItem(weapon);
          if (!ready) pyre.actor.cooldowns = { 'ability.ember_bolt': 2 };
          at(state, pyre, 2, 1);
          foe(state, RAT, 2 + tiles, 1);
          const label = `${weapon ?? 'empty hand'}, ${tiles} tiles, ${ready ? 'ready' : 'recovering'}`;

          const chosen = chooseRule({ state, actor: pyre });
          const alone = chooseRule({ state, actor: { ...pyre, ai: { ...pyre.ai, rules: [] } } });
          expect(chosen?.request, label).toEqual(alone?.request);

          const casts = ready && tiles <= 6;
          const shoots = !casts && weapon === 'item.sling' && tiles <= 4;
          expect(chosen?.request.id === 'cast', label).toBe(casts);
          expect(chosen?.request.id === 'shoot', label).toBe(shoots);
          expect(chosen?.rule.set, label).toBe(casts || shoots ? 'own' : 'baseline');
          if (casts || shoots) {
            expect(chosen?.rule.option, label).toBe(PYRECASTER);
            expect(chosen?.detail, label).toMatch(/^Pyrecaster: /);
          }
        }
      }
    }
  });

  it('holds its cast and shot rows with a foe next to it or the line of fire blocked', () => {
    const pillar = HALL.map((row, y) => (y === 1 ? `${row.slice(0, 4)}#${row.slice(5)}` : row));
    const setup = (floorText: string[]) => {
      const state = createRun({ party: [member('Pyre', 'class.mistcaller', { role: PYRECASTER })], floorText, depth: 1, monsters: false }, 1);
      const terrain = getFloor(state, 'd1').terrain.cells;
      const memory = getMemory(state, 'd1').terrain.cells;
      for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
      const pyre = getEntity(state, state.party[0] as EntityId) as AiActor;
      at(state, pyre, 2, 1);
      return { state, pyre };
    };
    const ownRow = (state: RunState, pyre: AiActor) => {
      const rule = chooseRule({ state, actor: pyre })?.rule;
      return rule?.set === 'own' && rule.option === PYRECASTER;
    };

    // The same foe fires the rows in the open hall, and not from behind a pillar.
    const open = setup(HALL);
    foe(open.state, RAT, 6, 1);
    expect(ownRow(open.state, open.pyre)).toBe(true);
    const blocked = setup(pillar);
    foe(blocked.state, RAT, 6, 1);
    expect(ownRow(blocked.state, blocked.pyre)).toBe(false);

    // A clear far target isn't enough once another foe is adjacent, with the spell ready or recovering.
    foe(open.state, RAT, 3, 1);
    expect(ownRow(open.state, open.pyre)).toBe(false);
    open.pyre.actor.cooldowns = { 'ability.ember_bolt': 2 };
    expect(ownRow(open.state, open.pyre)).toBe(false);
  });

  it('gains 1 MP every 5 turns with a foe in sight, against 8 without the role', () => {
    const gainTurns = (role: string): number[] => {
      const { state, actors } = party(member('Pyre', 'class.mistcaller', { role }));
      const pyre = actors[0] as AiActor;
      at(state, pyre, 2, 1);
      foe(state, RAT, 8, 1);
      pyre.actor.mp = 0;
      let turns = 0;
      const gained: number[] = [];
      for (let i = 0; i < 20; i++) {
        const before = pyre.actor.mp;
        // Pace back and forth (a wait would count double) while the rat stands still in sight.
        step(state, [], {
          decide: ({ actor }) => {
            if (actor.id !== pyre.id) return { id: 'wait' };
            turns += 1;
            return { id: 'move', dir: { x: turns % 2 === 1 ? 1 : -1, y: 0 } };
          },
        });
        expect(pyre.pos.x).toBe(i % 2 === 0 ? 3 : 2);
        if (pyre.actor.mp > before) {
          expect(pyre.actor.mp - before).toBe(1);
          gained.push(turns);
        }
      }
      expect(turns).toBe(20);
      expect(checkInvariants(state)).toEqual([]);
      return gained;
    };

    expect(gainTurns(PYRECASTER)).toEqual([5, 10, 15, 20]);
    expect(gainTurns(TIDEWEAVER)).toEqual([8, 16]);
  });
});

describe('Bulwark', () => {
  it('steps up like a Tank, and stuns the most dangerous foe next to it before ordinary blows', () => {
    const { state, actors } = party(member('Van', 'class.vanguard'), member('Ally', 'class.reaver', { role: 'tactic.damage' }));
    const [van, ally] = actors as [AiActor, AiActor];
    at(state, van, 2, 1);
    at(state, ally, 8, 1);
    foe(state, RAT, 9, 1);
    const guard = chooseRule({ state, actor: van });
    expect(guard?.action).toBe('act.guard_front');
    expect(guard?.rule).toMatchObject({ set: 'own', option: BULWARK });
    const rat = foe(state, RAT, 3, 1);
    const bash = chooseRule({ state, actor: van });
    expect(bash?.action).toBe('act.disable_foe');
    expect(bash?.request).toMatchObject({ id: 'cast', ability: 'ability.shield_bash', target: rat.id });
    expect(bash?.detail).toMatch(/^Bulwark: disabling the gloam rat/);
  });

  it('says so and fights as a Tank when it has nothing that controls', () => {
    const { state, actors } = party(member('Van', 'class.vanguard'));
    const van = actors[0] as AiActor;
    delete (van.adventurer as { abilities?: string[] }).abilities;
    at(state, van, 2, 1);
    foe(state, RAT, 4, 1);
    const choice = chooseRule({ state, actor: van });
    expect(choice?.action).not.toBe('act.disable_foe');
    expect(choice?.skipped).toContain('Bulwark: no controlling abilities, fighting normally');
  });

  it('does not bash ahead of something more urgent (the healing it needs)', () => {
    const { state, actors } = party(member('Van', 'class.vanguard'));
    const van = actors[0] as AiActor;
    at(state, van, 2, 1);
    foe(state, RAT, 3, 1);
    hurtTo(van, 1);
    expect(chooseRule({ state, actor: van })?.action).not.toBe('act.disable_foe');
  });
});

describe('Skirmisher', () => {
  it('uses the ready ranged ability, then the plain shot, with the bow in hand and nothing adjacent', () => {
    const { state, actors } = party(member('Rid', 'class.outrider'));
    const rid = actors[0] as AiActor;
    expect(rid.ai.tactics?.range).toBe('tactic.back_line');
    at(state, rid, 2, 1);
    const rat = foe(state, RAT, 7, 1);
    const aimed = chooseRule({ state, actor: rid });
    expect(aimed?.action).toBe('act.cast_ability');
    expect(aimed?.request).toMatchObject({ id: 'cast', ability: 'ability.aimed_shot', target: rat.id });
    expect(aimed?.rule).toMatchObject({ option: SKIRMISHER });
    rid.actor.cooldowns = { 'ability.aimed_shot': 5 };
    const shot = chooseRule({ state, actor: rid });
    expect(shot?.action).toBe('act.shoot');
    expect(shot?.rule).toMatchObject({ option: SKIRMISHER });
    expect(shot?.request).toMatchObject({ id: 'shoot', target: rat.id });
  });

  it('shoots rather than stepping back behind an ally, which a plain Back-line Damage adventurer does', () => {
    const build = (role: string) => {
      const { state, actors } = party(member('Rid', 'class.outrider', { role }), member('Ally', 'class.reaver', { role: 'tactic.damage' }));
      const [rid, ally] = actors as [AiActor, AiActor];
      at(state, rid, 5, 1);
      at(state, ally, 7, 1);
      foe(state, RAT, 8, 1);
      rid.actor.cooldowns = { 'ability.aimed_shot': 5 };
      return chooseRule({ state, actor: rid });
    };
    expect(build(SKIRMISHER)?.action).toBe('act.shoot');
    expect(build('tactic.damage')?.action).toBe('act.hold_range');
  });

  it('does nothing with a foe adjacent, or with the knife in hand (Front line)', () => {
    const adjacent = party(member('Rid', 'class.outrider'));
    const rid = adjacent.actors[0] as AiActor;
    at(adjacent.state, rid, 2, 1);
    foe(adjacent.state, RAT, 3, 1);
    expect(chooseRule({ state: adjacent.state, actor: rid })?.rule).not.toMatchObject({ option: SKIRMISHER });
    const knife = party(member('Rid', 'class.outrider', { range: 'tactic.front_line' }));
    const k = knife.actors[0] as AiActor;
    at(knife.state, k, 2, 1);
    foe(knife.state, RAT, 7, 1);
    expect(chooseRule({ state: knife.state, actor: k })?.rule).not.toMatchObject({ option: SKIRMISHER });
  });
});

describe('Berserker', () => {
  it('walks at the nearest foe in sight, and says so', () => {
    const { state, actors } = party(member('Rea', 'class.reaver'));
    const rea = actors[0] as AiActor;
    at(state, rea, 2, 1);
    foe(state, RAT, 9, 1);
    const choice = chooseRule({ state, actor: rea });
    expect(choice?.action).toBe('act.charge');
    expect(choice?.rule).toMatchObject({ option: BERSERKER });
    expect(choice?.detail).toMatch(/^Berserker: charging the gloam rat/);
  });

  it('does not charge at low HP, with a foe already next to it, or on the neutral build', () => {
    const low = party(member('Rea', 'class.reaver'));
    const rea = low.actors[0] as AiActor;
    at(low.state, rea, 2, 1);
    foe(low.state, RAT, 9, 1);
    hurtTo(rea, 1);
    expect(chooseRule({ state: low.state, actor: rea })?.action).not.toBe('act.charge');
    const next = party(member('Rea', 'class.reaver'));
    const r2 = next.actors[0] as AiActor;
    at(next.state, r2, 2, 1);
    foe(next.state, RAT, 3, 1);
    expect(chooseRule({ state: next.state, actor: r2 })?.action).toBe('act.attack_adjacent');
    const neutral = party(member('Rea', 'class.reaver', { role: 'tactic.damage' }));
    const n = neutral.actors[0] as AiActor;
    at(neutral.state, n, 2, 1);
    foe(neutral.state, RAT, 9, 1);
    expect(chooseRule({ state: neutral.state, actor: n })?.action).not.toBe('act.charge');
  });
});

describe('Warden', () => {
  const setup = () => {
    const { state, actors } = party(member('Lor', 'class.lorekeeper'), member('Van', 'class.vanguard', { role: 'tactic.damage' }));
    const [lor, van] = actors as [AiActor, AiActor];
    at(state, lor, 2, 1);
    at(state, van, 3, 1);
    return { state, lor, van };
  };

  it('heals a hurt ally first', () => {
    const { state, lor, van } = setup();
    foe(state, GNAWER, 8, 1);
    hurtTo(van, 4);
    const choice = chooseRule({ state, actor: lor });
    expect(choice?.request).toMatchObject({ id: 'cast', target: van.id });
    expect(choice?.rule).toMatchObject({ option: WARDEN });
  });

  it('uses the default starting Thunderpod first and follows with tar on a Steadied foe', () => {
    const { state, actors } = party(member('Lor', 'class.lorekeeper'));
    const lor = actors[0] as AiActor;
    const threat = foe(state, 'monster.thurifer', 5, 1);
    expect(lor.ai.tactics?.role).toBe(WARDEN);
    expect(lor.inventory?.items.filter((i) => i.def === 'item.thunderpod' || i.def === 'item.hobbling_tar')).toMatchObject([
      { def: 'item.thunderpod', qty: 1, kit: true },
      { def: 'item.hobbling_tar', qty: 1, kit: true },
    ]);
    const throws: string[] = [];
    let tarOnSteadied = false;
    for (let i = 0; i < 12 && throws.length < 2; i++) {
      const events = step(state, [], { decide: (ctx) => {
        // Hold the foe in range so the Warden can demonstrate the ordinary action sequence.
        if (ctx.actor.id !== lor.id) return { id: 'wait' };
        const request = ruleDecide(ctx);
        if (request.id === 'throw' && lor.inventory?.items[request.index]?.def === 'item.hobbling_tar') {
          tarOnSteadied = threat.stats?.statuses.some((s) => s.status === 'status.steadied') === true;
        }
        return request;
      } });
      for (const event of events) {
        if (event.type === 'thrown' && event.actor === lor.id && event.target === threat.id) throws.push(event.item);
      }
    }
    expect(throws).toEqual(['item.thunderpod', 'item.hobbling_tar']);
    expect(tarOnSteadied).toBe(true);
    expect(threat.stats?.statuses.some((s) => s.status === 'status.hobbled')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('throws its Thunderpod at the most dangerous foe in range once nobody needs mending, and says so when it has none', () => {
    const { state, lor } = setup();
    const gnawer = foe(state, GNAWER, 6, 1);
    foe(state, RAT, 5, 1);
    const choice = chooseRule({ state, actor: lor });
    expect(choice?.action).toBe('act.disable_foe');
    expect(choice?.request).toMatchObject({ id: 'throw', target: gnawer.id });
    expect(choice?.detail).toMatch(/^Warden: disabling the bone gnawer, the most dangerous, with Thunderpod/);
    lor.inventory = { items: (lor.inventory?.items ?? []).filter((i) => i.def !== 'item.thunderpod' && i.def !== 'item.hobbling_tar') };
    const none = chooseRule({ state, actor: lor });
    expect(none?.action).not.toBe('act.disable_foe');
    expect(none?.skipped).toContain('Warden: no controlling abilities, fighting normally');
  });
});

describe('ETH-220 review fixes for ETH-038', () => {
  it('clamps MP and clears mpClock when setTactics drops Warden +2 MP bonus mid-run', () => {
    const { state, actors } = party(member('Lor', 'class.lorekeeper'));
    const lor = actors[0] as AiActor;
    const wardenMax = statValue(state, lor, 'mp');
    lor.actor.mp = wardenMax;
    lor.actor.mpClock = 1; // Simulate an in-flight clock below full MP if it wasn't at full before swap or manual lower.
    lor.actor.mp = wardenMax - 1;
    step(state, [{ type: 'setTactics', actor: lor.id, role: 'tactic.damage' }]);
    const damageMax = statValue(state, lor, 'mp');
    expect(damageMax).toBe(wardenMax - 2);
    expect(lor.actor.mp).toBe(damageMax);
    expect(lor.actor.mpClock).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Skirmisher yields shooting to leave a harmful zone or take urgent healing actions', () => {
    const { state, actors } = party(member('Rid', 'class.outrider'));
    const rid = actors[0] as AiActor;
    rid.actor.cooldowns = { 'ability.aimed_shot': 5 };
    at(state, rid, 2, 1);
    foe(state, RAT, 7, 1);
    createGroundZone(
      state,
      {
        floor: rid.floor,
        pos: { x: 2, y: 1 },
        radius: 0,
        turns: 3,
        name: 'Acid Pool',
        source: 'monster.test_acid',
        faction: 'monster',
        owner: 1,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 2 }],
      },
      () => undefined,
    );
    expect(chooseRule({ state, actor: rid })?.action).toBe('act.leave_zone');

    // Out of zone, hurt between flee (25%) and urgent-heal (35%) thresholds with an identified healing draught: yields shot to drink.
    const healState = createRun(
      { party: [member('Rid', 'class.outrider')], floorText: HALL, depth: 1, monsters: false, startKnown: ['potion'] },
      1,
    );
    const healTerrain = getFloor(healState, 'd1').terrain.cells;
    const healMemory = getMemory(healState, 'd1').terrain.cells;
    for (let i = 0; i < healTerrain.length; i++) healMemory[i] = (healTerrain[i] as number) + 1;
    const hRid = getEntity(healState, healState.party[0] as EntityId) as AiActor;
    hRid.actor.cooldowns = { 'ability.aimed_shot': 5, 'ability.field_bandage': 5 };
    at(healState, hRid, 4, 1);
    foe(healState, RAT, 8, 1);
    addToInventory(hRid, newItem('item.mending_draught', 1));
    hurtTo(hRid, Math.floor(statValue(healState, hRid, 'hp') * 0.3));
    expect(chooseRule({ state: healState, actor: hRid })?.action).toBe('act.quaff_healing');
  });

  it('rejects duplicate class ids across favors entries in TACTIC_KIND', async () => {
    const { TACTIC_KIND } = await import('../../src/content');
    const dup = {
      id: 'tactic.test_dup_favors',
      name: 'Dup Favors',
      description: 'Test duplicate favors.',
      hint: 'Test.',
      tags: [],
      axis: 'role' as const,
      favors: [
        { classes: ['class.vanguard'], bonus: [{ stat: 'armor', op: 'add', value: 1 }] },
        { classes: ['class.vanguard'], bonus: [{ stat: 'damage', op: 'add', value: 1 }] },
      ],
    };
    expect(TACTIC_KIND.schema.safeParse(dup).success).toBe(false);
  });
});
