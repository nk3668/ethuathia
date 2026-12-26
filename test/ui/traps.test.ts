/** Traps as the player meets them (ETH-046): the Tripwire Ledger, Prepare's switch, the map, its tooltip and the log. */
import { describe, expect, it } from 'vitest';
import { TRAPS, TRAP_LEDGER_PERCENT, UPGRADE_TRIPWIRE_LEDGER, UPGRADES } from '../../src/content';
import { buildRunConfig } from '../../src/meta/prepare/build';
import { defaultRunChoices } from '../../src/meta/prepare';
import { applyRunResult, newProfile, purchase } from '../../src/meta';
import { createRun, emptyRunResult, getFloor, getMemory, snapshot, step } from '../../src/sim';
import { explored } from '../../src/sim/perception';
import { placeTraps } from '../../src/sim/traps/place';
import { planFloor } from '../../src/sim/floors/dungeon';
import { buildScene, describeTile, tileSubject } from '../../src/ui/map/scene';
import { shortNodeEffect } from '../../src/ui/town/nodeText';
import { featureGlyphId, glyphStyle } from '../../src/ui/map/glyphs';
import { describe as describeEvent, logLines } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { DART, hide, of, setup } from '../sim/trapsSetup';

withoutClassAbilities();

/** A long hall, walled off halfway, so the trap beyond the wall is out of sight. */
const WALLED = ['##############', '#@.....#.....#', '##############'];

describe('the Tripwire Ledger', () => {
  it('is a Cartographer node of three ranks, priced like Prospector’s Eye', () => {
    const eye = UPGRADES.get('upgrade.prospectors_eye');
    expect(UPGRADE_TRIPWIRE_LEDGER.cost).toEqual(eye.cost);
    expect(UPGRADE_TRIPWIRE_LEDGER.ranks).toEqual(eye.ranks);
    expect(UPGRADE_TRIPWIRE_LEDGER.building).toBe(eye.building);
  });

  it('starts its card with a capital and reads right midway in its description', () => {
    expect(shortNodeEffect(UPGRADE_TRIPWIRE_LEDGER)).toBe('Each trap on a floor has a 20% chance to be marked when the party arrives / rank');
    expect(UPGRADE_TRIPWIRE_LEDGER.description).toContain('With one rank, each trap on a floor');
  });

  it('marks about a fifth of the traps a rank, and keeps each rank’s marks at the next', () => {
    const shares: number[] = [];
    const marks: Set<string>[] = [];
    for (const ranks of [0, 1, 2, 3]) {
      let total = 0;
      const marked = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], depth: 4, traps: true, trapLedger: ranks }, seed);
        for (const floorId of Object.keys(state.dungeon.nodes)) {
          const node = state.dungeon.nodes[floorId] as { depth: number };
          for (const trap of placeTraps(state, floorId, planFloor(state, floorId), node.depth, 4)) {
            total++;
            if (trap.ledger === true) marked.add(`${seed}/${floorId}/${trap.pos.x},${trap.pos.y}`);
          }
        }
      }
      shares.push((100 * marked.size) / total);
      marks.push(marked);
    }
    expect(shares[0]).toBe(0);
    for (const ranks of [1, 2, 3]) {
      expect(Math.abs((shares[ranks] as number) - ranks * TRAP_LEDGER_PERCENT)).toBeLessThan(8);
      for (const mark of marks[ranks - 1] as Set<string>) expect(marks[ranks]?.has(mark)).toBe(true);
    }
  });

  it('shows a marked trap on unseen ground without the ground counting as seen or mapped', () => {
    const { state, party } = setup(WALLED);
    getFloor(state, 'd1').traps = [{ def: DART, pos: { x: 11, y: 1 }, percent: 10, ledger: true }];
    const before = explored(state, 'd1');
    party[0].ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const events = step(state, []);
    expect(of(events, 'trapFound')).toMatchObject([{ how: 'marked', trap: DART }]);
    expect(explored(state, 'd1').seen).toBe(before.seen);
    const memory = getMemory(state, 'd1');
    expect(memory.terrain.cells[1 * memory.terrain.width + 11]).toBe(0);
    expect(memory.mapped).toBeUndefined();
    expect(getFloor(state, 'd1').trapWork?.spots ?? []).toEqual([]);

    const snap = snapshot(state);
    const view = snap.floor.features.find((f) => f.def === DART);
    expect(view).toMatchObject({ marked: true });
    const pos = { x: 11, y: 1 };
    expect(describeTile(snap, pos)).toEqual({ pos, fog: 'mapped', things: ['Dart slit (armed): the party walks round it, and disarms it if it blocks the way', 'Unexplored'] });
    expect(tileSubject(snap, pos)).toBe(DART);
    const ids: string[] = [''];
    const scene = buildScene(snap, { selected: null, hover: null, focus: null }, { intern: (id: string) => ids.push(id) - 1, id: (i: number) => ids[i] ?? '' } as never);
    expect(ids).toContain(featureGlyphId(view as NonNullable<typeof view>));
    expect(scene).toBeDefined();
    expect(describeTile(snap, { x: 12, y: 1 })?.things).toEqual(['Unexplored']);
  });

  it('tells armed from spent by the character, not the color alone', () => {
    for (const trap of TRAPS.all()) expect(glyphStyle(`${trap.id}.armed`).ch).not.toBe(glyphStyle(`${trap.id}.spent`).ch);
  });
});

describe('a run Prepare starts', () => {
  it('has traps, and the Ledger’s ranks once bought', () => {
    const config = buildRunConfig(newProfile(), defaultRunChoices(), 5);
    expect(config.traps).toBe(true);
    expect(config).not.toHaveProperty('trapLedger');
    const open = applyRunResult(newProfile(), emptyRunResult('victory'));
    const guild = {
      ...open,
      milestones: { unlocked: [...open.milestones.unlocked, { id: 'building.cartographer', run: 1 }] },
      currencies: { ...open.currencies, fragments: 100 },
    };
    const owner = purchase(purchase(guild, UPGRADE_TRIPWIRE_LEDGER.id), UPGRADE_TRIPWIRE_LEDGER.id);
    expect(buildRunConfig(owner, defaultRunChoices(), 5).trapLedger).toBe(2);
  });
});

describe('the log', () => {
  const nameOf = () => 'Mira';
  const at = { turn: 1, actor: 1, trap: DART, floor: 'd1', pos: { x: 1, y: 1 } };

  it('says who found, sprang and disarmed which trap', () => {
    const text = (event: Parameters<typeof describeEvent>[0]) => describeEvent(event, nameOf).text;
    expect(text({ ...at, type: 'trapFound', how: 'noticed' })).toBe('Mira notices a dart slit.');
    expect(text({ ...at, type: 'trapFound', how: 'searched' })).toBe('Mira\'s search turns up a dart slit.');
    expect(text({ ...at, type: 'trapFound', how: 'marked' })).toBe('The Tripwire Ledger marks a dart slit on this floor.');
    expect(text({ ...at, type: 'trapSprung', actorDef: 'actor.adventurer' })).toBe('Mira springs a dart slit.');
    expect(text({ ...at, type: 'trapSprung', actorDef: 'actor.adventurer', disarming: true })).toBe('Mira fails to disarm a dart slit, and it springs.');
    expect(text({ ...at, type: 'trapDisarmed' })).toBe('Mira disarms a dart slit.');
  });

  it('names a trap as what killed a monster, and as what woke one', () => {
    const text = (event: Parameters<typeof describeEvent>[0]) => describeEvent(event, nameOf).text;
    const died = { turn: 1, type: 'died' as const, actor: 9, def: 'monster.pit_badger', name: 'Pit badger', cause: DART, killer: 1, floor: 'd1', pos: { x: 1, y: 1 } };
    expect(text(died)).toContain('dies, killed by a dart slit.');
    const woke = { turn: 1, type: 'monsterWoke' as const, monster: 9, def: 'monster.pit_badger', cause: 'clatter' as const, kin: 0, floor: 'd1', pos: { x: 1, y: 1 } };
    expect(text(woke)).toContain('wakes at the clatter of a trap.');
  });

  it('says nothing of a trap sprung out of sight', () => {
    const event = { ...at, type: 'trapSprung' as const, actorDef: 'monster.pit_badger', visible: false as const };
    expect(logLines([{ seq: 1, event }], nameOf)).toEqual([]);
  });
});

describe('hidden traps and decisions', () => {
  it('keeps every member’s choice the same however the unfound traps lie', () => {
    const floor = ['###########', '#@@.....>.#', '#.........#', '###########'];
    const base = setup(floor, 2);
    const trapped = setup(floor, 2);
    hide(trapped.state, 7, 2);
    hide(trapped.state, 9, 2, 'trap.snare');
    // Too far for either to notice on this first turn.
    expect(step(trapped.state, [])).toEqual(step(base.state, []));
  });
});
