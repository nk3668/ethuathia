/**
 * Roused return-trip monsters (ETH-355): the surge's title reads in front of a monster with no own
 * name ("the roused gloam rat") in the log, AI traces, inspect text and death causes, and the Codex
 * explains them for the dungeons that send them.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_UNDERFOLD, DUNGEONS, monsterDisplayNameOf } from '../../src/content';
import { createRun, deathPredicate, getEntity, getStat, killActor, killerOf, monsterName, snapshot, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, MonsterOverlay, RunState, SimEvent } from '../../src/sim';
import { nameOf } from '../../src/sim/ai/navigate';
import { buildScaledLocalSurgeOverlay } from '../../src/sim/combat/encounterSurge';
import { deathLine } from '../../src/sim/run/end';
import dungeonCodex from '../../src/ui/codex/renderers/dungeon';
import { describe as describeEvent } from '../../src/ui/shell/text';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#@........#', '#.........#', '#.........#', '###########'];

function setup(overlay: MonsterOverlay | undefined, x = 3): { state: RunState; hero: ActorEntity; rat: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x, y: 1 }, overlay) as ActorEntity;
  return { state, hero, rat };
}

const roused = (base?: MonsterOverlay) => buildScaledLocalSurgeOverlay(2, 10, base);

function collector(): { events: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (e) => events.push({ ...e, turn: 0 } as SimEvent) };
}

/** The log line of `type`, after `victim` is struck down by `killer`. */
function slay(state: RunState, victim: ActorEntity, killer: ActorEntity) {
  const { events, emit } = collector();
  victim.actor.hp = 0;
  killActor(state, victim, emit, { cause: killer.def, killer });
  const line = (type: SimEvent['type']) =>
    describeEvent(events.find((e) => e.type === type) as SimEvent, (id) => (id === state.party[0] ? 'Brannoc' : `#${id}`)).text;
  return { events, line };
}

describe('a Roused monster', () => {
  it('is named with the title in front, before any template', () => {
    expect(monsterName(setup(roused()).rat)).toBe('Roused gloam rat');
    expect(monsterName(setup(roused({ templates: ['template.venomous'] })).rat)).toBe('Roused venomous gloam rat');
  });

  it('keeps a title without a leading "the" in front, and leaves an own name or a unique first', () => {
    const id = 'monster.gloam_rat';
    expect(monsterDisplayNameOf(id, { title: 'Twice-risen' })).toBe('Twice-risen gloam rat');
    expect(monsterDisplayNameOf(id, { name: 'Vell', title: 'the Unbowed' })).toBe('Vell the Unbowed');
    expect(monsterDisplayNameOf('monster.ethan', { title: 'the Roused' })).toBe('Ethan the Roused');
  });

  it('reads naturally in the log, mid-sentence and at its start', () => {
    const { state, hero, rat } = setup(roused());
    const { line } = slay(state, rat, hero);
    expect(line('killed')).toBe('Brannoc kills the roused gloam rat.');
    expect(line('died')).toMatch(/^The roused gloam rat dies/);

    const templated = setup(roused({ templates: ['template.venomous'] }));
    const second = slay(templated.state, templated.rat, templated.hero);
    expect(second.line('killed')).toBe('Brannoc kills the roused venomous gloam rat.');
    expect(second.line('died')).toMatch(/^The roused venomous gloam rat, an elite, dies/);
  });

  it('reads naturally in an AI trace reason', () => {
    const { state, rat } = setup(roused(), 2);
    expect(nameOf(rat)).toBe('the roused gloam rat');
    const text = JSON.stringify([step(state, []), snapshot(state)]);
    expect(text).toContain('the roused gloam rat');
    expect(text).not.toContain('rat the');
  });

  it('reads naturally when inspected', () => {
    const { state, rat } = setup(roused());
    expect(snapshot(state).floor.actors.find((a) => a.id === rat.id)?.name).toBe('Roused gloam rat');
    expect(getStat(state, rat, 'hp').parts.map((p) => p.source.label)).toContain('Roused gloam rat');
  });

  it('reads naturally as a cause of death, in the log and the run summary', () => {
    const { state, hero, rat } = setup(roused(), 2);
    const { events } = slay(state, hero, rat);
    const killer = killerOf(state, hero, events, 0);
    const fell = { type: 'fell' as const, turn: 0, actor: hero.id, name: 'Brannoc', depth: 1, killer };
    expect(describeEvent(fell as unknown as SimEvent, () => 'Brannoc').text).toBe('Brannoc is slain by a roused gloam rat on floor 1.');
    // The summary's per-member line and its wipe cause.
    expect(deathPredicate(killer)).toBe('was slain by a roused gloam rat');
    expect(deathLine('Brannoc', killer, 1)).toBe('Brannoc was slain by a roused gloam rat on floor 1');
  });
});

describe('the Codex on the climb out', () => {
  const climbOut = (id: string) => dungeonCodex.fields?.(DUNGEONS.get(id)).find((f) => f.label === 'Climb out')?.hint ?? '';

  it('says no base stats grow only where none do', () => {
    for (const def of DUNGEONS.all()) {
      const roused = (def.encounters?.surge?.localShare ?? 0) > 0;
      expect(climbOut(def.id).includes("No monster's base stats grow")).toBe(!roused);
    }
  });

  it('explains Roused monsters and the pursuers in the Underfold', () => {
    const hint = climbOut(DUNGEON_UNDERFOLD.id);
    expect(hint).toContain('About 30% of the groups are Roused.');
    expect(hint).toContain('+4 HP, +0.85 damage and +0.35 accuracy, and +1 armor for every 3 points');
    expect(hint).toContain('the last floors it reached');
    expect(hint).toContain('the deepest strata');
  });
});
