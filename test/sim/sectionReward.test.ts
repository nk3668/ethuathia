/** Using an open bonus section's reward, and what each stance does after it (ETH-383). */
import { beforeAll, describe, expect, it } from 'vitest';
import { BONUS_SECTION_KIND, BONUS_SECTIONS } from '../../src/content';
import { checkInvariants, CONDITIONS, deserialize, moveEntity, runOver, serialize, spawnMonster, stateHash, step } from '../../src/sim';
import type { AiActor, AiCtx, Command, Entity, RunState, SimEvent } from '../../src/sim';
import { BASELINE_RULES } from '../../src/sim/ai/engine';
import { RALLY_BASELINE } from '../../src/sim/combat/rally';
import { visitBar } from '../../src/sim/floors/sectionBar';
import { registerTestSection, TEST_SECTION_ID, TEST_STRONGBOX_GOLD, TEST_STRONGBOX_ID } from '../../tools/testSection';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { D1, fired, floorOf, inSection, livingParty, member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';

beforeAll(() => registerTestSection());
withoutClassAbilities();

const chestOf = (state: RunState): Entity | undefined =>
  Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'encounter' && e.feature.encounter === TEST_STRONGBOX_ID);

/** Whether the party's memory holds the strongbox, unused. */
function knowsChest(state: RunState): boolean {
  const chest = chestOf(state);
  if (chest === undefined) return false;
  const part = state.memory[D1]?.features[chest.pos.y * floorOf(state).terrain.width + chest.pos.x]?.feature;
  return part?.kind === 'encounter' && part.usesLeft === 1;
}

/** A run stopped on the visit at the moment the party first knows where the strongbox is. */
function sighted(stance = 'tactic.steady', depth = 2): RunState {
  const state = setup({ stance, depth });
  until(state, () => stageOf(state) === 'inside' && knowsChest(state));
  return state;
}

/** Tiles of the section's ground that are open and that the party has not seen. */
function unseen(state: RunState): number {
  const { area } = sectionOf(state);
  const { width, cells } = floorOf(state).terrain;
  const seen = state.memory[D1]?.terrain.cells ?? [];
  let n = 0;
  for (let y = area.y; y < area.y + area.h; y++) {
    for (let x = area.x; x < area.x + area.w; x++) if (seen[y * width + x] === 0 && cells[y * width + x] !== 0) n++;
  }
  return n;
}

/** Runs until the party leaves floor `d1`. */
function finish(state: RunState): SimEvent[] {
  return until(state, (next) => {
    expect(checkInvariants(state)).toEqual([]);
    return runOver(state) || ofType(next, 'floorEntered').length > 0;
  });
}

const rewardFired = (events: readonly SimEvent[]) => fired(events).filter((e) => e.action === 'act.use_section_reward');
const exploring = (events: readonly SimEvent[]) => fired(events).filter((e) => e.detail.startsWith('Reach: exploring'));
const order = (state: RunState, stance: string): SimEvent[] => step(state, [{ type: 'setTactics', stance } as Command]);
const holds = (state: RunState, actor: AiActor): boolean => CONDITIONS.get('cond.section_reward').evaluate({ state, actor } as AiCtx, undefined).ok;

describe.each([
  { floor: 'a floor with stairs down', depth: 2 },
  { floor: 'the bottom floor', depth: 1 },
])('after the reward, on $floor', ({ depth }) => {
  it.each(['tactic.steady', 'tactic.plunder'])('%s opens the strongbox and explores the rest', (stance) => {
    const state = sighted(stance, depth);
    expect(unseen(state)).toBeGreaterThan(0);
    const gold = state.domains.items.gold;
    const events = finish(state);
    expect(ofType(events, 'encounterUsed')).toHaveLength(1);
    expect(state.domains.items.gold).toBeGreaterThanOrEqual(gold + TEST_STRONGBOX_GOLD);
    expect(rewardFired(events)[0]?.detail).toMatch(/^Open the test strongbox: /);
    expect(ofType(events, 'sectionLeft')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(unseen(state)).toBe(0);
    expect(stageOf(state)).toBe('done');
  });

});

describe('leaving after the reward', () => {
  it.each([
    { stance: 'tactic.cautious', name: 'Cautious', depth: 2 },
    { stance: 'tactic.cautious', name: 'Cautious', depth: 1 },
    { stance: 'tactic.reckless', name: 'Reckless', depth: 2 },
  ])('$name opens the strongbox and leaves the rest (depth $depth)', ({ stance, name, depth }) => {
    const state = sighted(stance, depth);
    const events = finish(state);
    expect(ofType(events, 'encounterUsed')).toHaveLength(1);
    expect(ofType(events, 'sectionLeft')).toEqual([expect.objectContaining({ section: TEST_SECTION_ID, floor: D1, reason: `${name} leaves once the reward is claimed` })]);
    const left = events.findIndex((e) => e.type === 'sectionLeft');
    expect(exploring(events.slice(left))).toEqual([]);
    expect(unseen(state)).toBeGreaterThan(0);
    expect(livingParty(state).filter((m) => inSection(state, m))).toEqual([]);
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'stuck')).toEqual([]);
  });
});

describe('on the bottom floor, explored before the strongbox is reached', () => {
  // A member far behind has nothing left to regroup for, and must not turn the party for home instead.
  it('still opens it before anyone heads out', () => {
    const state = sighted('tactic.reckless', 1);
    const events = finish(state);
    const used = events.findIndex((e) => e.type === 'encounterUsed');
    expect(used).toBeGreaterThanOrEqual(0);
    expect(events.slice(0, used).filter((e) => e.type === 'turnedBack')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
  });
});

describe('the rule', () => {
  it('goes ahead of exploring the section, indexed after the section rows that were there', () => {
    const state = sighted();
    const events = finish(state);
    const first = BASELINE_RULES.length + RALLY_BASELINE.length;
    for (const e of fired(events)) {
      if (e.rule.set !== 'baseline') continue;
      if (e.rule.index < BASELINE_RULES.length) expect(BASELINE_RULES[e.rule.index]?.action.id).toBe(e.action);
      else expect(e.action).toBe(['act.visit_section', 'act.await_section', 'act.use_section_reward'][e.rule.index - first]);
    }
    expect(rewardFired(events).map((e) => e.rule.index)).toContain(first + 2);
  });

  it('yields to a fight next to the adventurer', () => {
    const state = sighted();
    const lead = member(state, 0);
    const beside = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: lead.pos.x + dx, y: lead.pos.y + dy })));
    const at = beside.find((p) => floorOf(state).terrain.cells[p.y * floorOf(state).terrain.width + p.x] !== 0 && livingParty(state).every((m) => m.pos.x !== p.x || m.pos.y !== p.y));
    const foe = spawnMonster(state, 'monster.plinth_colossus', D1, at as { x: number; y: number }) as AiActor;
    foe.ai.rules = [];
    const events = until(state, (next) => fired(next).some((e) => e.actor === lead.id), 20);
    expect(fired(events).filter((e) => e.actor === lead.id).map((e) => e.action)).not.toContain('act.use_section_reward');
    expect(chestOf(state)?.feature).toMatchObject({ usesLeft: 1 });
  });

  it('holds only on a visit, never heading out, behind a possessed lead, after fleeing or for a stance that stays out', () => {
    const state = sighted();
    const lead = member(state, 0);
    expect(holds(state, lead)).toBe(true);
    const visits = state.domains.floors.sectionVisits as Record<string, string>;
    for (const stage of ['gathering', 'fled']) {
      visits[D1] = stage;
      expect(holds(state, lead), stage).toBe(false);
    }
    Reflect.deleteProperty(visits, D1);
    expect(holds(state, lead), 'no visit').toBe(false);
    visits[D1] = 'done';
    expect(holds(state, lead), 'an errand once done').toBe(true);
    visits[D1] = 'inside';

    state.domains.run.leaving = 'retreat' as never;
    expect(holds(state, lead), 'heading out').toBe(false);
    state.domains.run.leaving = null;
    lead.ai.possessed = true;
    expect(holds(state, member(state, 1)), 'behind a possessed lead').toBe(false);
    delete lead.ai.possessed;
    for (const stance of ['tactic.delve', 'tactic.fall_back']) {
      order(state, stance);
      expect(holds(state, lead), stance).toBe(false);
    }
  });

  it('is not tried by a party that never visits, though it knows the strongbox', () => {
    const state = sighted();
    delete state.domains.floors.sectionVisits;
    order(state, 'tactic.delve');
    const events = finish(state);
    expect(rewardFired(events)).toEqual([]);
    expect(ofType(events, 'encounterUsed')).toEqual([]);
  });
});

describe('a change of mind, a possessed user and coming back', () => {
  /** A run just after the strongbox was opened by the AI. */
  function claimed(stance: string): RunState {
    const state = sighted(stance);
    until(state, (next) => ofType(next, 'encounterUsed').length > 0);
    return state;
  }

  it('counts a stance changed after the reward from then on', () => {
    const state = claimed('tactic.steady');
    step(state, []);
    expect(stageOf(state)).toBe('inside');
    const events = order(state, 'tactic.cautious');
    events.push(...finish(state));
    expect(ofType(events, 'sectionLeft')).toHaveLength(1);
    expect(unseen(state)).toBeGreaterThan(0);
  });

  it('does not reopen a visit already left', () => {
    const state = claimed('tactic.cautious');
    until(state, () => stageOf(state) === 'done', 20);
    const events = order(state, 'tactic.steady');
    events.push(...finish(state));
    expect(exploring(events)).toEqual([]);
    expect(stageOf(state)).toBe('done');
  });

  it('still lets the party run errands in the section it has left', () => {
    const state = claimed('tactic.cautious');
    until(state, () => stageOf(state) === 'done', 20);
    const lead = member(state, 0);
    const { area } = sectionOf(state);
    expect(visitBar(state, lead, 'errand')).toBeNull();
    expect(visitBar(state, lead, 'explore')?.(area.x + 1, area.y + 1)).toBe(true);
  });

  /** Takes member `i`, puts it beside the strongbox, has it open it and lets it go. */
  function openByHand(state: RunState, i: number): SimEvent[] {
    const actor = member(state, i);
    step(state, [{ type: 'possess', actor: actor.id }]);
    const chest = chestOf(state) as Entity;
    const beside = { x: chest.pos.x - 1, y: chest.pos.y };
    const other = livingParty(state).find((m) => m.id !== actor.id && m.pos.x === beside.x && m.pos.y === beside.y);
    if (other !== undefined) moveEntity(state, other.id, D1, { ...actor.pos });
    moveEntity(state, actor.id, D1, beside);
    const events = step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } }]);
    for (let n = 0; n < 20 && chestOf(state)?.feature?.kind === 'encounter' && (chestOf(state)?.feature as { usesLeft: number }).usesLeft > 0; n++) {
      events.push(...step(state, []));
    }
    expect(ofType(events, 'encounterUsed')).toEqual([expect.objectContaining({ actor: actor.id })]);
    events.push(...step(state, [{ type: 'release', actor: actor.id } as Command]));
    return events;
  }

  it.each([
    { stance: 'tactic.cautious', leaves: 1 },
    { stance: 'tactic.steady', leaves: 0 },
  ])('follows a possessed member using it ($stance)', ({ stance, leaves }) => {
    const state = sighted(stance);
    const events = openByHand(state, 2);
    events.push(...finish(state));
    expect(rewardFired(events)).toEqual([]);
    expect(ofType(events, 'sectionLeft')).toHaveLength(leaves);
    expect(unseen(state) > 0).toBe(leaves === 1);
  });

  it('sets off for an opened and claimed section only under a stance that explores the rest', () => {
    for (const stance of ['tactic.cautious', 'tactic.steady']) {
      const state = sighted(stance);
      until(state, (next) => ofType(next, 'encounterUsed').length > 0);
      // As a return to a floor the party never visited, whose reward was claimed by hand.
      delete state.domains.floors.sectionVisits;
      for (const m of livingParty(state)) moveEntity(state, m.id, D1, { ...m.pos });
      const events = finish(state);
      expect(rewardFired(events)).toEqual([]);
      if (stance === 'tactic.cautious') {
        expect(ofType(events, 'sectionEntered')).toEqual([]);
        expect(stageOf(state)).toBeUndefined();
        expect(fired(events).map((e) => e.detail)).toContainEqual(expect.stringContaining('so passing the Test Hall (Cautious leaves once the reward is claimed)'));
      } else {
        expect(unseen(state)).toBe(0);
      }
    }
  });

  it.each(['before', 'after'])('plays on the same after a reload %s the use', (when) => {
    const state = when === 'before' ? sighted('tactic.cautious') : claimed('tactic.cautious');
    const loaded = deserialize(serialize(state));
    const events = finish(state);
    expect(finish(loaded)).toEqual(events);
    expect(stateHash(loaded)).toBe(stateHash(state));
    expect(ofType(events, 'sectionLeft')).toHaveLength(1);
  });
});

describe('BonusSectionDef.reward', () => {
  it('names an encounter, checked as a reference', () => {
    expect(BONUS_SECTION_KIND.refs?.(BONUS_SECTIONS.get(TEST_SECTION_ID))).toContainEqual({ path: 'reward', kind: 'encounter', id: TEST_STRONGBOX_ID });
  });
});
