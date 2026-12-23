/**
 * Sight at the curtain goes both ways or not at all (ETH-305): from every tile outside, over several
 * groves of both sides, A sees someone standing on the curtain exactly when they see A.
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_WILLOW_CURTAIN } from '../../src/content';
import type { Pos } from '../../src/core';
import { addEntity, computeFov, createRun, getEntity, getFloor, moveEntity, sightBlockers, snapshot, spawnMonster, zoneTiles } from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SectionSide, Snapshot } from '../../src/sim';
import { isValidTileTarget } from '../../src/sim/abilities/targets';
import { canSee } from '../../src/sim/combat/roles';
import { fieldOfView, partyVisible, sightRadius } from '../../src/sim/perception';
import { actorSightSet } from '../../src/ui/input/targetSight';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { built, dump, LARGE, SMALL } from './elderGroveSetup';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

interface Grove {
  state: RunState;
  hero: ActorEntity;
  curtain: Pos;
  inside: { x: number; y: number; w: number; h: number };
  width: number;
}

/** A built grove as a floor of its own, the hero at its way in. */
function grove(size: { w: number; h: number }, side: SectionSide, seed: number): Grove {
  const draft = built(size, side, 'middle', seed);
  const floorText = dump(draft).split('\n').map((row) => row.replace('E', '@').replace(/[MK|]/g, '.'));
  const state = createRun({ party: [HERO], floorText, monsters: false }, 1);
  const found = draft.features.find((f) => f.feature.kind === 'curtain');
  if (found?.feature.kind !== 'curtain') throw new Error('no curtain');
  const curtain = { x: found.pos.x - draft.area.x, y: found.pos.y - draft.area.y };
  const { inside: r } = found.feature;
  const inside = { x: r.x - draft.area.x, y: r.y - draft.area.y, w: r.w, h: r.h };
  addEntity(state, { def: FEATURE_WILLOW_CURTAIN.id, floor: 'd1', pos: curtain, feature: { kind: 'curtain', inside } });
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity, curtain, inside, width: size.w };
}

/** Every open tile outside the clearing that is within `radius` of the curtain. */
function outside({ state, curtain, inside: r }: Grove, radius: number): Pos[] {
  const { width, height, cells } = getFloor(state, 'd1').terrain;
  const out: Pos[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const within = (x - curtain.x) ** 2 + (y - curtain.y) ** 2 <= radius * radius + radius;
      const cleared = x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
      if (cells[y * width + x] !== 0 && within && !cleared && !(x === curtain.x && y === curtain.y)) out.push({ x, y });
    }
  }
  return out;
}

const GROVES = [1, 2, 3].flatMap((seed) => (['right', 'below'] as const).flatMap((side) => [SMALL, LARGE].map((size) => ({ size, side, seed }))));

describe('sight at the curtain', () => {
  it.each(GROVES)('goes both ways or not at all ($side, $size.w wide, seed $seed)', ({ size, side, seed }) => {
    const made = grove(size, side, seed);
    const { state, hero, curtain } = made;
    const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', hero.pos.x === 1 ? { x: 2, y: hero.pos.y } : { x: hero.pos.x, y: 2 }) as ActorEntity;
    const radius = Math.min(sightRadius(state, hero), sightRadius(state, monster));
    moveEntity(state, hero.id, 'd1', curtain);
    const { width, height, cells } = getFloor(state, 'd1').terrain;
    const snap = snapshot(state);
    const shown: Snapshot = {
      ...snap,
      floor: {
        ...snap.floor,
        terrain: Array.from(cells, (cell) => cell + 1) as never,
        visible: new Uint8Array(width * height).fill(1) as never,
        features: [{ pos: curtain, feature: { kind: 'curtain' } }] as never,
      },
    };
    const uiSees = (from: Pos, to: Pos) => actorSightSet({ ...shown, party: [{ ...(shown.party[0] as Snapshot['party'][number]), pos: from }] }, hero.id).has(to.y * width + to.x);

    let seen = 0;
    const wrong: string[] = [];
    for (const tile of outside(made, radius)) {
      moveEntity(state, monster.id, 'd1', tile);
      const out = canSee(state, monster, hero);
      const back = canSee(state, hero, monster);
      const at = `(${tile.x}, ${tile.y})`;
      if (out !== back) wrong.push(`${at} sim: ${out ? 'sees' : 'blind'} in, ${back ? 'sees' : 'blind'} out`);
      if (uiSees(tile, curtain) !== out || uiSees(curtain, tile) !== back) wrong.push(`${at} the UI differs`);
      // A tile to aim at, and a zone laid from outside.
      if (isValidTileTarget(state, monster, { range: radius, radius: 1 } as never, curtain) !== out) wrong.push(`${at} aimed at`);
      if (zoneTiles(state, 'd1', tile, 6).some((p) => p.x === curtain.x && p.y === curtain.y) && !out && Math.max(Math.abs(tile.x - curtain.x), Math.abs(tile.y - curtain.y)) <= 4) wrong.push(`${at} zone`);
      if (out) seen++;
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  });

  it('still draws and remembers the curtain from tiles that cannot see who stands on it', () => {
    const made = grove(SMALL, 'right', 1);
    const { state, hero, curtain, width } = made;
    const i = curtain.y * width + curtain.x;
    const plain = sightBlockers(state, 'd1');
    const { height } = getFloor(state, 'd1').terrain;
    const oneWay = outside(made, sightRadius(state, hero)).filter((tile) => {
      moveEntity(state, hero.id, 'd1', tile);
      const lit = computeFov({ width, height, origin: tile, radius: sightRadius(state, hero), blocksSight: (x, y) => plain(x, y) }).includes(i);
      const view = fieldOfView(state, hero).some((p) => p.x === curtain.x && p.y === curtain.y);
      return lit && !view;
    });
    // There are such tiles, so the test above has something to catch.
    expect(oneWay.length).toBeGreaterThan(0);
    moveEntity(state, hero.id, 'd1', oneWay[0] as Pos);
    expect(partyVisible(state, 'd1').cells[i]).toBe(1);
  });
});
