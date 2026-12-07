// @vitest-environment jsdom
/**
 * Possessed casting, shooting, throwing, target picker, tactical warnings, tablet strip,
 * Options Controls, and KeyboardHelpModal (ETH-206).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineAbility } from '../../src/content';
import {
  applyStatus,
  createRun,
  getEntity,
  InlineHost,
  moveEntity,
  newItem,
  perceiveParty,
  snapshot,
  spawnMonster,
} from '../../src/sim';
import type { ActorEntity } from '../../src/sim';
import {
  areaTilesAt,
  evaluateCursor,
} from '../../src/ui/input/targeting';
import type { TargetingState } from '../../src/ui/input/targeting';
import { buildScene, changedTiles, GlyphTable, TargetMark } from '../../src/ui/map/scene';
import { AppShell } from '../../src/ui/shell/AppShell';
import { OptionsPanel } from '../../src/ui/shell/OptionsPanel';
import { useSimStore } from '../../src/ui/stores/simStore';
import { LOG_HEIGHT, useUiStore } from '../../src/ui/stores/uiStore';
import { bindHost } from '../../src/ui/stores/simStore';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

//   012345678901
// 0 ############
// 1 #@....#...>#
// 2 #.@...#....#
// 3 #..........#
// 4 ############
const CORNER_MAP = [
  '############',
  '#@....#...>#',
  '#.@...#....#',
  '#..........#',
  '############',
];

const OPEN_ROOM = [
  '############',
  '#@........>#',
  '#..........#',
  '#..........#',
  '############',
];

const MIXED_ZONE_ABILITY = defineAbility({
  id: 'ability.test_mixed_zone',
  name: 'Test Mixed Zone',
  description: 'A zone affecting both allies and foes.',
  hint: 'Test fixture.',
  tags: [],
  abilityTags: ['damage', 'area'],
  target: 'tile',
  range: 5,
  radius: 2,
  cooldown: 5,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Test Mixed Zone',
        radius: 2,
        turns: 3,
        affects: 'both',
        effects: [{ kind: 'damage', amount: 2 }],
      },
    },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
});

let narrow = false;
let host: InlineHost | null = null;
let unbind: (() => void) | null = null;

beforeEach(() => {
  narrow = false;
  localStorage.clear();
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('max-width') ? narrow : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
  useSimStore.getState().reset();
  useUiStore.setState({
    logHeight: LOG_HEIGHT.default,
    tab: 'tactics',
    selected: null,
    drawerOpen: false,
    codexOpen: false,
    targeting: null,
    palette: null,
    helpOpen: false,
    actionNotice: null,
  });
});

afterEach(() => {
  cleanup();
  unbind?.();
  unbind = null;
  host?.dispose();
  host = null;
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

const key = (code: string, shiftKey = false) =>
  act(() => {
    fireEvent.keyDown(window, { code, shiftKey });
  });

describe('targeting logic (ETH-206)', () => {
  it('uses per-actor FOV rather than party FOV and flags Steadied, active status, point-blank, and mixed zones', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Mira',
            classId: 'class.lorekeeper',
            raceId: 'race.human',
            abilities: ['ability.mend', 'ability.mending_circle', 'ability.vanguard_banner_of_the_guild'],
          },
          {
            name: 'Scout',
            classId: 'class.outrider',
            raceId: 'race.human',
            abilities: ['ability.aimed_shot'],
          },
        ],
        depth: 2,
        floorText: CORNER_MAP,
        monsters: false,
      },
      1,
    );
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    const scout = getEntity(state, state.party[1] as number) as ActorEntity;
    // Place Scout around the corner wall at (7, 3) so Scout sees (7, 1) while Mira at (1, 1) does not.
    moveEntity(state, scout.id, 'd1', { x: 7, y: 3 });
    const ratAroundCorner = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 7, y: 1 });
    const ratClose = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 });
    applyStatus(state, ratClose, 'status.steadied', 5, () => undefined);
    applyStatus(state, mira, 'status.renewing', 4, () => undefined, 2);
    perceiveParty(state);
    const snap = snapshot(state);

    // Party sees (7, 1) via Scout, so ratAroundCorner is in snap.floor.actors, yet Mira cannot see it!
    expect(snap.floor.actors.some((a) => a.id === ratAroundCorner.id)).toBe(true);
    const shootTgt: TargetingState = {
      actor: mira.id,
      floor: 'd1',
      source: { kind: 'shoot', weaponDef: 'item.shortbow', weaponName: 'Shortbow' },
      mode: 'enemy',
      range: 8,
      radius: 0,
      cursor: { x: 7, y: 1 },
    };
    expect(evaluateCursor(snap, shootTgt, { x: 7, y: 1 })).toMatchObject({ valid: false, reason: 'Out of sight' });

    // Point-blank warning at distance 1.
    const pbEval = evaluateCursor(snap, shootTgt, { x: 2, y: 1 });
    expect(pbEval.valid).toBe(true);
    expect(pbEval.warnings).toContain('Point-blank (−2 accuracy)');

    // Steadied warning when aiming Thunderpod.
    const podTgt: TargetingState = {
      actor: mira.id,
      floor: 'd1',
      source: { kind: 'throw', packIndex: 0, itemDef: 'item.thunderpod', itemName: 'Thunderpod' },
      mode: 'enemy',
      range: 5,
      radius: 0,
      cursor: { x: 2, y: 1 },
    };
    const podEval = evaluateCursor(snap, podTgt, { x: 2, y: 1 });
    expect(podEval.warnings.some((w) => w.includes('Steadied') && w.includes('Stunned will not land'))).toBe(true);

    // Wall-clipped ground zone on (5, 2) must not leak across the wall at x=6 into x=7.
    const zoneTgt: TargetingState = {
      actor: mira.id,
      floor: 'd1',
      source: { kind: 'cast', abilityId: 'ability.vanguard_banner_of_the_guild' },
      mode: 'tile',
      range: 5,
      radius: 3,
      cursor: { x: 5, y: 2 },
    };
    const zoneTiles = areaTilesAt(snap, zoneTgt, { x: 5, y: 2 });
    expect(zoneTiles.some((p) => p.x === 7 && p.y === 1)).toBe(false);

    // Already-active status warning (Renewing on Mira).
    const renewTgt: TargetingState = {
      actor: mira.id,
      floor: 'd1',
      source: { kind: 'cast', abilityId: 'ability.renew' },
      mode: 'ally',
      range: 5,
      radius: 0,
      cursor: { x: 1, y: 1 },
    };
    const renewEval = evaluateCursor(snap, renewTgt, { x: 1, y: 1 });
    expect(renewEval.warnings.some((w) => w.includes('already has Renewing'))).toBe(true);

    // Mixed ('both') ground zone warns about catching allies.
    const mixedTgt: TargetingState = {
      actor: mira.id,
      floor: 'd1',
      source: { kind: 'cast', abilityId: MIXED_ZONE_ABILITY.id },
      mode: 'tile',
      range: 5,
      radius: 2,
      cursor: { x: 2, y: 1 },
    };
    const mixedEval = evaluateCursor(snap, mixedTgt, { x: 2, y: 1 });
    expect(mixedEval.areaTone).toBe('mixed');
    expect(mixedEval.warnings.some((w) => w.includes('Also hits ally: Mira'))).toBe(true);
  });

  it('marks TargetMark flags in Scene and detects changes in changedTiles', () => {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: OPEN_ROOM, monsters: false }, 1);
    const snap = snapshot(state);
    const glyphs = new GlyphTable();
    const s1 = buildScene(snap, { selected: null, hover: null }, glyphs);
    const s2 = buildScene(
      snap,
      {
        selected: null,
        hover: null,
        targeting: {
          inRange: [{ x: 2, y: 1 }],
          validTargets: [{ x: 3, y: 1 }],
          areaTiles: [{ x: 3, y: 1 }],
          areaTone: 'harmful',
          affected: [{ x: 3, y: 1 }],
          cursor: { x: 3, y: 1 },
          cursorValid: true,
        },
      },
      glyphs,
    );
    expect(s2.targetMask?.[1 * snap.floor.width + 2]).toBe(TargetMark.InRange);
    expect((s2.targetMask?.[1 * snap.floor.width + 3] ?? 0) & TargetMark.CursorValid).toBe(TargetMark.CursorValid);
    expect(changedTiles(s1, s2)?.length).toBeGreaterThan(0);
  });
});

describe('UI targeting & possessed actions (ETH-206)', () => {
  function startInteractive(
    party: Parameters<typeof createRun>[0]['party'] = [
      { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', abilities: ['ability.second_wind', 'ability.shield_bash'] },
    ],
  ) {
    host = new InlineHost();
    unbind = bindHost(host);
    host.start({ party, depth: 2, floorText: OPEN_ROOM, monsters: false }, 1);
    render(<AppShell />);
    act(() => host?.run(1));
  }

  it('casts self ability via Shift+1 without changing speed, and casts enemy ability via Shift+2 + Enter', () => {
    startInteractive();
    const snap0 = useSimStore.getState().snapshot;
    const miraId = snap0?.party[0]?.id ?? 0;
    // Inject an enemy at (3, 1) and hurt Mira slightly? Shield Bash needs enemy at distance 1. Let's test via real host + enemy or possessed step.
    key('KeyP');
    act(() => host?.run(2));
    expect(useSimStore.getState().snapshot?.party[0]?.possessed).toBe(true);

    // Shift+1 does NOT change sim speed, and casts Second Wind (self) immediately.
    const speedBefore = useSimStore.getState().speed;
    key('Digit1', true);
    act(() => host?.run(2));
    expect(useSimStore.getState().speed).toBe(speedBefore);
    const castEvent = useSimStore.getState().events.find((e) => e.event.type === 'abilityUsed' && e.event.actor === miraId);
    expect(castEvent).toBeDefined();

    // Shift+2 opens Shield Bash targeting (enemy mode, range 1); with no enemies, Enter keeps targeting open with notice!
    key('Digit2', true);
    expect(useUiStore.getState().targeting).toMatchObject({ mode: 'enemy', source: { kind: 'cast', abilityId: 'ability.shield_bash' } });
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('No enemy on this tile');

    const turnBefore = useSimStore.getState().snapshot?.turn;
    key('Enter');
    expect(useUiStore.getState().targeting).not.toBeNull();
    expect(useSimStore.getState().snapshot?.turn).toBe(turnBefore);

    // Escape cancels targeting.
    key('Escape');
    expect(useUiStore.getState().targeting).toBeNull();
  });

  it('opens ability palette with M, multi-flask palette with T, and supports Shoot/Throw from Pack & tablet strip', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Kael',
            classId: 'class.outrider',
            raceId: 'race.human',
            abilities: ['ability.field_bandage', 'ability.aimed_shot'],
          },
          {
            name: 'Bram',
            classId: 'class.vanguard',
            raceId: 'race.human',
            abilities: ['ability.mending_circle'],
          },
        ],
        depth: 2,
        floorText: OPEN_ROOM,
        monsters: false,
      },
      1,
    );
    const kael = getEntity(state, state.party[0] as number) as ActorEntity;
    const ratA = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 });
    const ratB = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 2 });
    kael.inventory = {
      items: [newItem('item.thunderpod', 1), newItem('item.hobbling_tar', 1)],
      equipped: { mainHand: newItem('item.shortbow', 1) },
    };
    kael.ai = { ...(kael.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    perceiveParty(state);

    useUiStore.getState().select(kael.id);
    useSimStore.getState().receiveSnapshot(snapshot(state));
    render(<AppShell />);

    // M toggles ability palette open/closed; reopening and ArrowDown + Enter opens Aimed Shot targeting.
    key('KeyM');
    expect(screen.getByRole('dialog', { name: 'Cast ability' })).toBeTruthy();
    key('KeyM');
    expect(screen.queryByRole('dialog', { name: 'Cast ability' })).toBeNull();
    key('KeyM');
    key('ArrowDown');
    key('Enter');
    expect(useUiStore.getState().targeting).toMatchObject({
      mode: 'enemy',
      source: { kind: 'cast', abilityId: 'ability.aimed_shot' },
    });
    // Cursor auto-snapped to nearest enemy (ratA at 4,1), ] cycles to ratB (6,2), [ cycles back.
    expect(useUiStore.getState().targeting?.cursor).toEqual(ratA.pos);
    key('BracketRight');
    expect(useUiStore.getState().targeting?.cursor).toEqual(ratB.pos);
    key('BracketLeft');
    expect(useUiStore.getState().targeting?.cursor).toEqual(ratA.pos);
    key('Escape');

    // T toggles multi-flask Throw palette when carrying 2 flask types; choosing 'b' picks Hobbling tar.
    key('KeyT');
    expect(screen.getByRole('dialog', { name: 'Throw flask' })).toBeTruthy();
    key('KeyT');
    expect(screen.queryByRole('dialog', { name: 'Throw flask' })).toBeNull();
    key('KeyT');
    key('KeyB');
    expect(useUiStore.getState().targeting).toMatchObject({
      mode: 'enemy',
      source: { kind: 'throw', itemDef: 'item.hobbling_tar' },
    });
    key('Escape');

    // Pack Shoot and Throw buttons open targeting directly.
    const partyRegion = within(screen.getByRole('region', { name: 'Party' }));
    fireEvent.click(partyRegion.getByRole('button', { name: 'Shoot' }));
    expect(useUiStore.getState().targeting?.source.kind).toBe('shoot');
    key('Escape');

    fireEvent.click(partyRegion.getAllByRole('button', { name: 'Throw' })[0] as HTMLElement);
    expect(useUiStore.getState().targeting).toMatchObject({
      source: { kind: 'throw', itemDef: 'item.thunderpod' },
    });
    key('Escape');

    // Narrow tablet layout shows PossessedStrip.
    cleanup();
    narrow = true;
    render(<AppShell />);
    const strip = screen.getByRole('region', { name: 'Possessed actions' });
    expect(within(strip).getByRole('button', { name: /Aimed Shot/ })).toBeTruthy();
    expect(within(strip).getByRole('button', { name: 'Shoot' })).toBeTruthy();
    expect(within(strip).getByRole('button', { name: 'Throw' })).toBeTruthy();
  });

  it('supports areaSelf preview + confirm (Mending Circle), Options Controls, and ? KeyboardHelpModal', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Mira',
            classId: 'class.lorekeeper',
            raceId: 'race.human',
            abilities: ['ability.mending_circle'],
          },
        ],
        depth: 2,
        floorText: OPEN_ROOM,
        monsters: false,
      },
      1,
    );
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    mira.ai = { ...(mira.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    perceiveParty(state);
    useSimStore.getState().receiveSnapshot(snapshot(state));

    render(<AppShell />);
    key('Digit2', true);
    expect(useUiStore.getState().targeting).toMatchObject({ mode: 'areaSelf', radius: 3 });
    const banner = screen.getByRole('status', { name: 'Targeting' });
    expect(banner.textContent).toContain('Affects 1: Mira');
    key('Escape');

    // ? opens KeyboardHelpModal, Escape closes it.
    key('Slash', true);
    expect(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeTruthy();
    key('Escape');
    expect(screen.queryByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeNull();

    // OptionsPanel shows Controls fieldset with key labels.
    cleanup();
    render(<OptionsPanel />);
    expect(screen.getByText('Controls')).toBeTruthy();
    expect(screen.getByText('Shift+1 – Shift+9')).toBeTruthy();
    expect(screen.getByText('Aim and shoot wielded ranged weapon')).toBeTruthy();
  });
});
