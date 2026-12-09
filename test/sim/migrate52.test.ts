/**
 * The 51 -> 52 save migration (ETH-042): a living Lantern cap or Shroudweaver saved before the
 * re-themes loads with the new rules and MP pool, and can cast its new hex.
 */
import { describe, expect, it } from 'vitest';
import { checkInvariants, createRun, deserialize, getEntity, serialize, spawnMonster, step, STATE_VERSION } from '../../src/sim';
import type { ActorEntity, SimEvent } from '../../src/sim';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

/** The caster rules and pool as a build before ETH-042 saved them. */
const OLD_CASTER_RULES = [
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.fall_back' }, enabled: true },
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' }, enabled: true },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.cast_bolt' }, enabled: true },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.wander' }, enabled: true },
];

/** The parts of a saved monster this test edits. */
interface RawSave {
  version: number;
  entities: Record<string, { ai: { rules: unknown }; stats: { base: Record<string, number> }; actor: { hp: number; mp: number; cooldowns?: Record<string, number> } }>;
}

/** A version 51 save with a living `def` at (5, 3) and the hero at (1, 3), and the monster's id. */
function oldSave(def: string): { text: string; id: number } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete hero.ai.tactics;
  }
  const monster = spawnMonster(state, def, 'd1', { x: 5, y: 3 }) as ActorEntity;
  const raw = JSON.parse(serialize(state)) as RawSave;
  raw.version = 51;
  const e = raw.entities[String(monster.id)] as RawSave['entities'][string];
  e.ai.rules = OLD_CASTER_RULES;
  e.stats.base = Object.fromEntries(Object.entries(e.stats.base).filter(([k]) => k !== 'mp'));
  e.actor.mp = 0;
  e.actor.cooldowns = { 'ability.m_spore_flash': 3 };
  return { text: JSON.stringify(raw), id: monster.id };
}

describe('migrate 51 to 52', () => {
  for (const [def, ability, status] of [
    ['monster.lantern_cap', 'ability.m_spore_dazzle', 'status.dazzled'],
    ['monster.shroudweaver', 'ability.m_grave_chill', 'status.chilled'],
  ] as const) {
    it(`a living ${def} loads with its new rules and pool and casts its hex`, () => {
      const { text, id } = oldSave(def);
      const state = deserialize(text);
      expect(state.version).toBe(STATE_VERSION);
      const monster = getEntity(state, id) as ActorEntity;
      expect(monster.ai?.rules.map((r) => r.action.id)).toEqual(expect.arrayContaining(['act.hex_foe', 'act.blast_area', 'act.keep_distance']));
      expect(monster.actor.mp).toBeGreaterThan(0);
      expect(monster.stats?.base.mp).toBe(monster.actor.mp);
      expect(monster.actor.cooldowns?.['ability.m_spore_flash']).toBeUndefined();
      const events: SimEvent[] = [];
      for (let i = 0; i < 4; i++) {
        events.push(...step(state, []));
        expect(checkInvariants(state)).toEqual([]);
      }
      expect(events.some((e) => e.type === 'abilityUsed' && e.actor === id && e.ability === ability)).toBe(true);
      expect(events.some((e) => e.type === 'statusApplied' && e.status === status)).toBe(true);
    });
  }

  it('leaves dead monsters and unknown defs alone', () => {
    const { text, id } = oldSave('monster.lantern_cap');
    const raw = JSON.parse(text) as RawSave;
    (raw.entities[String(id)] as RawSave['entities'][string]).actor.hp = 0;
    const state = deserialize(JSON.stringify(raw));
    expect((getEntity(state, id) as ActorEntity).ai?.rules.map((r) => r.action.id)).not.toContain('act.hex_foe');
  });
});
