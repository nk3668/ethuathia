// @vitest-environment jsdom
/** The Pale Orchard in the Codex (ETH-416): hidden until met, and a hatch discovers its ability only with both sides seen. */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ABILITIES, killTiersFor, MONSTERS } from '../../src/content';
import { discoveriesOf } from '../../src/sim/run/codex';
import { createRun, spawnMonster } from '../../src/sim';
import type { ActorEntity, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { CodexModal } from '../../src/ui/codex/CodexPanel';
import abilityRenderer from '../../src/ui/codex/renderers/ability';
import monsterRenderer from '../../src/ui/codex/renderers/monster';
import { resetProfileStore } from '../../src/ui/stores/profileStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

function reset() {
  cleanup();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  resetProfileStore();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null });
}

beforeEach(reset);
afterEach(reset);

describe('the Pale Orchard in the Codex', () => {
  it('lists the Duskwings as unknown until the party meets them', () => {
    useUiStore.setState({ openWindow: 'codex' });
    render(<CodexModal />);
    for (const id of ['monster.ashwing_cloud', 'monster.husk_nurse', 'monster.orchard_queen', 'family.duskwings']) {
      const row = document.querySelector(`[data-entry="${id}"]`);
      expect(row, id).not.toBeNull();
      expect(row?.textContent).toContain('???');
    }
  });

  const ROOM = ['################', '#..............#', '#..............#', '#@.............#', '#..............#', '#..............#', '################'];

  /** Has a nurse at `at` cast Hatch on `floorText`, and returns every event of it. */
  function hatch(floorText: string[], at: { x: number; y: number }, blockers: number[] = []): SimEvent[] {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText, depth: 1 }, 1);
    const nurse = spawnMonster(state, 'monster.husk_nurse', 'd1', at) as ActorEntity;
    for (const x of blockers) spawnMonster(state, 'monster.orchard_drover', 'd1', { x, y: at.y });
    const events: SimEvent[] = [];
    runCast(state, nurse, ABILITIES.get('ability.m_hatch'), undefined, (body) => events.push({ ...body, turn: state.turn } as SimEvent));
    return events;
  }

  it.each([
    ['neither is seen', ['#########', '#@..#...#', '#...#...#', '#...#...#', '#########'], { x: 6, y: 2 }, [], false, false],
    ['only the nurse is seen', ['#########', '#@......#', '#####.###', '#####.###', '#########'], { x: 5, y: 1 }, [6, 4], true, false],
    ['only the cloud is seen', ['#########', '#@......#', '#####...#', '#########'], { x: 6, y: 2 }, [], false, true],
    ['both are seen', ROOM, { x: 8, y: 3 }, [], true, true],
  ] as const)('discovers Hatch from a real cast only with both in sight: %s', (_name, map, at, blockers, sawNurse, sawCloud) => {
    const events = hatch([...map], at, [...blockers]);
    expect(events.some((e) => e.type === 'abilityUsed' && e.ability === 'ability.m_hatch')).toBe(true);
    const hatched = events.find((e) => e.type === 'hatched');
    expect([hatched?.type === 'hatched' && hatched.actor !== undefined, hatched?.type === 'hatched' && hatched.brood !== undefined]).toEqual([sawNurse, sawCloud]);
    const both = sawNurse && sawCloud;
    expect(hatched?.type === 'hatched' ? hatched.ability : undefined).toBe(both ? 'ability.m_hatch' : undefined);
    expect(events.flatMap((e) => discoveriesOf(e))).toEqual(both ? [{ id: 'ability.m_hatch', mark: 'used' }] : []);
  });

  it('says what the nurse, the Queen’s veil and a hatched cloud do', () => {
    const field = (id: string, label: string) => monsterRenderer.fields?.(MONSTERS.get(id)).find((f) => f.label === label);
    expect(field('monster.husk_nurse', 'Behavior')?.value).toContain('Hatches help in a fight');
    const traits = field('monster.orchard_queen', 'Traits');
    expect(traits?.value).toContain('Veiled');
    expect(traits?.value).toContain('while an Ashwing cloud of its group lives');
    expect(traits?.minKills).toBe(killTiersFor(MONSTERS.get('monster.orchard_queen')).stats);
    expect(MONSTERS.get('monster.ashwing_cloud').description).toContain('pays no XP, Trophies or loot');
    const effects = abilityRenderer.fields?.(ABILITIES.get('ability.m_hatch')).find((f) => f.label === 'Effects');
    expect(effects?.value).toContain('brings out an Ashwing cloud beside the user (2 at most; it pays nothing)');
  });
});
