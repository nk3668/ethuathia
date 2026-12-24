// @vitest-environment jsdom
/**
 * Possessed casting, shooting, throwing, target picker, tactical warnings, tablet strip,
 * Options Controls, and KeyboardHelpModal (ETH-206).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineAbility } from '../../src/content';
import {
  applyStatus,
  createRun,
  ensureFloor,
  getEntity,
  InlineHost,
  isAsleep,
  moveEntity,
  newItem,
  perceiveParty,
  performAction,
  snapshot,
  spawnMonster,
  stateHash,
} from '../../src/sim';
import type { ActorEntity, Command, RunState, SimEventBody } from '../../src/sim';
import { castProblem } from '../../src/sim/abilities/cast';
import { dropPartyMember, scene } from '../sim/resurrectionScene';
import type { CastRequest } from '../../src/sim/abilities/cast';
import { confirmTargeting, triggerAbility, triggerThrowOrder } from '../../src/ui/input/actions';
import { evaluateCursor } from '../../src/ui/input/targetEval';
import { areaTilesAt } from '../../src/ui/input/targetSight';
import type { CursorEvaluation, TargetingState } from '../../src/ui/input/targeting';
import { glyphStyle } from '../../src/ui/map/glyphs';
import { buildScene, cellGlyph, changedTiles, GlyphTable, TargetMark } from '../../src/ui/map/scene';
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
    selected: null,
    drawerOpen: false,
    openWindow: null,
    targeting: null,
    palette: null,
    helpOpen: false,
    actionNotice: null,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  unbind?.();
  unbind = null;
  host?.dispose();
  host = null;
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

/** The character a US keyboard types for code, as KeyboardEvent.key (the keymap's letter and ? keys read it). */
function typed(code: string, shiftKey: boolean): string {
  if (code.startsWith('Key')) return shiftKey ? code.slice(3) : code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Slash') return shiftKey ? '?' : '/';
  if (code === 'BracketLeft') return '[';
  if (code === 'BracketRight') return ']';
  if (code === 'Space') return ' ';
  return code;
}

const key = (code: string, shiftKey = false, character = typed(code, shiftKey)) =>
  act(() => {
    fireEvent.keyDown(window, { code, key: character, shiftKey });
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
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, undefined, { asleep: true });
    perceiveParty(state);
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
          affected: [{ x: 3, y: 1, asleep: true }],
          cursor: { x: 3, y: 1 },
          cursorValid: true,
        },
      },
      glyphs,
    );
    expect(s2.targetMask?.[1 * snap.floor.width + 2]).toBe(TargetMark.InRange);
    const sleeperCell = snap.floor.width + 3;
    const sleeperMarks = TargetMark.CursorValid | TargetMark.Affected | TargetMark.AffectedSleeper;
    expect((s2.targetMask?.[sleeperCell] ?? 0) & sleeperMarks).toBe(sleeperMarks);
    expect(glyphStyle(glyphs.id(cellGlyph(s2.codes[sleeperCell] as number))).ch).toBe('z');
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

  it('casts a self ability with Shift+1 without changing speed, and Shift+2 opens the Shield Bash picker', () => {
    startInteractive();
    const snap0 = useSimStore.getState().snapshot;
    const miraId = snap0?.party[0]?.id ?? 0;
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

    // Shift+2 opens Shield Bash targeting (enemy mode, range 1). With no enemy in reach, Enter refuses and keeps the picker open.
    key('Digit2', true);
    expect(useUiStore.getState().targeting).toMatchObject({ mode: 'enemy', source: { kind: 'cast', abilityId: 'ability.shield_bash' } });
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('No enemy on this tile');

    const turnBefore = useSimStore.getState().snapshot?.turn;
    key('Enter');
    expect(useUiStore.getState().targeting).not.toBeNull();
    expect(useSimStore.getState().snapshot?.turn).toBe(turnBefore);

    // Escape cancels targeting and takes the refusal's notice with it.
    expect(useUiStore.getState().actionNotice).toBe('No enemy on this tile');
    key('Escape');
    expect(useUiStore.getState().targeting).toBeNull();
    expect(useUiStore.getState().actionNotice).toBeNull();
    expect(screen.queryByText('No enemy on this tile')).toBeNull();
  });

  describe('with a foe next to the possessed adventurer', () => {
    /** Mira (Vanguard) at (1,1) with a gloam rat at (2,1), possessed, and the store's send recorded. */
    function setup() {
      const state = createRun(
        {
          party: [
            {
              name: 'Mira',
              classId: 'class.vanguard',
              raceId: 'race.human',
              abilities: ['ability.second_wind', 'ability.shield_bash'],
            },
          ],
          depth: 2,
          floorText: OPEN_ROOM,
          monsters: false,
        },
        1,
      );
      const mira = getEntity(state, state.party[0] as number) as ActorEntity;
      const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 });
      mira.ai = { ...(mira.ai as NonNullable<ActorEntity['ai']>), possessed: true };
      perceiveParty(state);
      useUiStore.getState().select(mira.id);
      useSimStore.getState().receiveSnapshot(snapshot(state));
      const sent: Command[] = [];
      const realSend = useSimStore.getState().send;
      useSimStore.setState({ send: (command: Command) => void sent.push(command) });
      render(<AppShell />);
      return { state, mira, rat, sent, restore: () => useSimStore.setState({ send: realSend }) };
    }

    it('Shift+2 then Enter casts Shield Bash on the foe, a request the sim accepts', () => {
      const { state, mira, rat, sent, restore } = setup();
      try {
        key('Digit2', true);
        expect(useUiStore.getState().targeting).toMatchObject({ mode: 'enemy', cursor: rat.pos });
        expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Gloam rat');
        expect(sent).toHaveLength(0);
        key('Enter');
        const action = { id: 'cast', ability: 'ability.shield_bash', target: rat.id };
        expect(sent).toEqual([{ type: 'playerAction', actor: mira.id, action }]);
        expect(castProblem(state, mira, action as CastRequest)).toBeNull();
        expect(useUiStore.getState().targeting).toBeNull();
        expect(useUiStore.getState().actionNotice).toBeNull();
      } finally {
        restore();
      }
    });

    it('another Shift+digit switches the picker to that ability, and the opening key again confirms', () => {
      const { mira, rat, sent, restore } = setup();
      try {
        key('Digit2', true);
        expect(useUiStore.getState().targeting?.source).toMatchObject({ abilityId: 'ability.shield_bash' });
        // Shift+9 names no ability: the picker stays, with a notice.
        key('Digit9', true);
        expect(useUiStore.getState().targeting?.source).toMatchObject({ abilityId: 'ability.shield_bash' });
        expect(useUiStore.getState().actionNotice).toBe('No ability in slot 9');
        // Shift+1 is Second Wind (a self ability): it casts at once and the picker closes.
        key('Digit1', true);
        expect(useUiStore.getState().targeting).toBeNull();
        expect(sent).toEqual([{ type: 'playerAction', actor: mira.id, action: { id: 'cast', ability: 'ability.second_wind' } }]);
        // Shift+2 twice: the second press confirms.
        key('Digit2', true);
        key('Digit2', true);
        expect(sent[1]).toEqual({
          type: 'playerAction',
          actor: mira.id,
          action: { id: 'cast', ability: 'ability.shield_bash', target: rat.id },
        });
      } finally {
        restore();
      }
    });

    it('the palette picks a row by the letter typed (AZERTY A is on the Q key) and still lets Space pause', () => {
      const { sent, restore } = setup();
      try {
        useSimStore.getState().setSpeed(1);
        key('KeyM');
        expect(screen.getByRole('dialog', { name: 'Cast ability' }).getAttribute('aria-modal')).toBe('true');
        expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Cast ability' }));
        key('Space');
        expect(useSimStore.getState().speed).toBe(0);
        // The key marked 'b' is the second row, whatever its place: Shield Bash opens its picker.
        key('KeyA', false, 'b');
        expect(useUiStore.getState().palette).toBeNull();
        expect(useUiStore.getState().targeting?.source).toMatchObject({ abilityId: 'ability.shield_bash' });
        expect(sent).toHaveLength(0);
      } finally {
        restore();
      }
    });

    it('? opens the shortcuts by the character typed, wherever the layout puts it', () => {
      const { restore } = setup();
      try {
        key('Minus', true, '?');
        expect(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeTruthy();
        key('Minus', true, '?');
        expect(screen.queryByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeNull();
      } finally {
        restore();
      }
    });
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
    act(() => useUiStore.getState().setHeroTab('gear'));
    const details = within(screen.getByRole('region', { name: 'Side panel' }));
    fireEvent.click(details.getByRole('button', { name: 'Shoot' }));
    expect(useUiStore.getState().targeting?.source.kind).toBe('shoot');
    key('Escape');

    fireEvent.click(details.getAllByRole('button', { name: 'Throw' })[0] as HTMLElement);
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
    expect(banner.textContent).toContain('Affects Mira · 1 target');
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

describe('Live Throw Order targeting (ETH-276)', () => {
  function setup() {
    const state = createRun({
      party: [
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human', abilities: ['ability.second_wind'] },
      ],
      depth: 2,
      floorText: OPEN_ROOM,
      monsters: false,
    }, 1);
    const [miraId, bramId] = state.party;
    if (miraId === undefined || bramId === undefined) throw new Error('Expected two adventurers');
    const mira = getEntity(state, miraId) as ActorEntity;
    const bram = getEntity(state, bramId) as ActorEntity;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 });
    mira.inventory = { items: [newItem('item.thunderpod', 1)] };
    perceiveParty(state);
    useSimStore.getState().setSpeed(1);
    useUiStore.getState().select(mira.id);
    const publish = (floor = mira.floor) => act(() => useSimStore.getState().receiveSnapshot(snapshot(state, { floor })));
    publish();
    render(<AppShell />);
    const send = vi.spyOn(useSimStore.getState(), 'send');
    act(() => triggerThrowOrder(mira.id, 0));
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Ordering Mira');
    return { state, mira, bram, rat, publish, send };
  }

  it('keeps aim through events and snapshots and consumes cast hotkeys', () => {
    const { state, mira, bram, rat, publish, send } = setup();
    const aim = useUiStore.getState().targeting;
    key('Digit1', true);
    expect(useUiStore.getState().targeting).toBe(aim);

    act(() => useSimStore.getState().receiveEvents([{ type: 'waited', actor: mira.id, turn: 1 }]));
    expect(useUiStore.getState().targeting).toBe(aim);
    state.turn += 1;
    publish();
    expect(useUiStore.getState().targeting).toBe(aim);

    bram.ai = { ...(bram.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    publish();
    key('Digit1', true);
    key('Digit9', true);
    expect(useUiStore.getState().targeting).toBe(aim);
    expect(send).not.toHaveBeenCalled();

    key('Enter');
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'orderGear', actor: mira.id, order: 'throw', index: 0, target: rat.id });
    expect(useUiStore.getState().targeting).toBeNull();
  });

  it('keeps the order when toggling another adventurer and closes it when possessing the thrower', () => {
    const { mira, bram, publish, send } = setup();
    const aim = useUiStore.getState().targeting;
    act(() => useUiStore.getState().select(bram.id));
    key('KeyP');
    expect(send).toHaveBeenLastCalledWith({ type: 'possess', actor: bram.id });
    expect(useUiStore.getState().targeting).toBe(aim);

    const previousAi = bram.ai as NonNullable<ActorEntity['ai']>;
    bram.ai = { ...previousAi, possessed: true };
    publish();
    key('KeyP');
    expect(send).toHaveBeenLastCalledWith({ type: 'release', actor: bram.id });
    expect(useUiStore.getState().targeting).toBe(aim);
    bram.ai = previousAi;
    publish();
    expect(useUiStore.getState().targeting).toBe(aim);

    act(() => useUiStore.getState().select(mira.id));
    key('KeyP');
    expect(send).toHaveBeenLastCalledWith({ type: 'possess', actor: mira.id });
    expect(screen.queryByRole('status', { name: 'Targeting' })).toBeNull();
  });

  it('blocks confirmation with a visible notice if another flask replaces the selected slot', () => {
    const { mira, publish, send } = setup();
    mira.inventory = { items: [newItem('item.hobbling_tar', 1)] };
    publish();
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Reopen Throw from the current pack');
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveProperty('disabled', true);
    key('Enter');
    expect(send).not.toHaveBeenCalled();
    expect(useUiStore.getState().targeting).not.toBeNull();
    key('Escape');
    expect(useUiStore.getState().targeting).toBeNull();
  });

  it('keeps the picker when the viewed floor changes and requires the opening floor to confirm', () => {
    const { state, publish, send } = setup();
    const aim = useUiStore.getState().targeting;
    ensureFloor(state, 'd2');
    publish('d2');
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Return to the floor where you opened Throw');
    key('KeyD');
    key('BracketRight');
    expect(useUiStore.getState().targeting).toBe(aim);
    act(() => confirmTargeting({ x: 1, y: 2 }));
    expect(useUiStore.getState().targeting).toBe(aim);
    key('Enter');
    expect(send).not.toHaveBeenCalled();
    publish();
    key('Enter');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(['dies', 'changes floor', 'becomes possessed', 'ends the run', 'resets the run'] as const)(
    'closes the picker when the thrower %s',
    (change) => {
      const { state, mira, publish } = setup();
      switch (change) {
        case 'dies':
          mira.actor.hp = 0;
          break;
        case 'changes floor':
          ensureFloor(state, 'd2');
          moveEntity(state, mira.id, 'd2', { x: 1, y: 1 });
          break;
        case 'becomes possessed':
          mira.ai = { ...(mira.ai as NonNullable<ActorEntity['ai']>), possessed: true };
          break;
        case 'ends the run':
          state.domains.run.end = { outcome: 'wipe', turn: state.turn, cause: 'Test run ended', depth: 1 };
          break;
        case 'resets the run':
          act(() => useSimStore.getState().reset());
          break;
      }
      if (change !== 'resets the run') publish();
      expect(screen.queryByRole('status', { name: 'Targeting' })).toBeNull();
    },
  );
});

describe('Sleepers in the possessed picker (ETH-264)', () => {
  const taunt = 'ability.vanguard_taunt';
  const cleave = 'ability.reaver_cleave';
  const mire = 'ability.mire_rune';
  const noiseWarning = 'Cast noise may wake nearby sleepers.';

  function setup(floorTexts = [OPEN_ROOM, OPEN_ROOM]) {
    const state = createRun({
      party: [
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', abilities: [taunt, mire, cleave] },
        { name: 'Scout', classId: 'class.outrider', raceId: 'race.human' },
      ],
      depth: 2,
      floorTexts,
      monsters: false,
    }, 1);
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    const scout = getEntity(state, state.party[1] as number) as ActorEntity;
    mira.actor.mp = 20;
    mira.ai = { ...(mira.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    const sleeper = (x: number, y: number, floor = 'd1') =>
      spawnMonster(state, 'monster.gloam_rat', floor, { x, y }, undefined, { asleep: true }) as ActorEntity;
    const aim = (abilityId = taunt, mode: TargetingState['mode'] = 'areaSelf', cursor = mira.pos): TargetingState => ({
      actor: mira.id, floor: mira.floor, source: { kind: 'cast', abilityId }, mode, range: mode === 'tile' ? 4 : 0, radius: 2, cursor,
    });
    return { state, mira, scout, sleeper, aim };
  }

  function performPreview(state: RunState, caster: ActorEntity, result: CursorEvaluation): SimEventBody[] {
    if (result.request === undefined) throw new Error(result.reason ?? 'Preview has no cast request');
    const events: SimEventBody[] = [];
    performAction(state, caster, result.request, (e) => events.push(e));
    return events;
  }

  it('confirms Taunt against one sleeper on the diagonal radius edge', () => {
    const { state, mira, sleeper } = setup();
    const rat = sleeper(3, 3);
    perceiveParty(state);
    useSimStore.getState().receiveSnapshot(snapshot(state));
    const events: SimEventBody[] = [];
    const realSend = useSimStore.getState().send;
    useSimStore.setState({ send: (command) => {
      if (command.type === 'playerAction') performAction(state, mira, command.action, (e) => events.push(e));
    } });
    try {
      render(<AppShell />);
      act(() => triggerAbility(taunt));
      const banner = screen.getByRole('status', { name: 'Targeting' });
      expect(banner.textContent).toContain('Affects Gloam rat (asleep) · 1 target');
      expect(banner.textContent).toContain(noiseWarning);
      expect(events).toHaveLength(0);

      fireEvent.click(within(banner).getByRole('button', { name: 'Confirm' }));
      expect(events).toContainEqual(expect.objectContaining({ type: 'abilityUsed', ability: taunt, targets: [rat.id] }));
      expect(events).toContainEqual(expect.objectContaining({ type: 'statusApplied', actor: rat.id, status: 'status.taunted' }));
      expect(isAsleep(rat)).toBe(false);
      expect(useUiStore.getState().targeting).toBeNull();
    } finally {
      useSimStore.setState({ send: realSend });
    }
  });

  it('matches the mixed Taunt preview to the sim and excludes out-of-area or non-hostile actors', () => {
    const { state, mira, scout, sleeper, aim } = setup();
    moveEntity(state, scout.id, 'd1', { x: 2, y: 1 });
    const awake = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 1, y: 2 });
    const rat = sleeper(3, 3);
    sleeper(4, 1);
    const neutral = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 2 }) as ActorEntity;
    neutral.actor.faction = 'neutral';
    const dead = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 2 }) as ActorEntity;
    dead.actor.hp = 0;
    ensureFloor(state, 'd2');
    sleeper(3, 3, 'd2');
    perceiveParty(state);
    const snap = snapshot(state);
    const result = evaluateCursor(snap, aim(), mira.pos);
    expect(result.affected.map((a) => a.id)).toEqual([awake.id, rat.id]);
    expect(result.warnings).toContain(noiseWarning);
    useSimStore.getState().receiveSnapshot(snap);
    render(<AppShell />);
    act(() => triggerAbility(taunt));
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Affects Moss tender and Gloam rat (asleep) · 2 targets');

    const events = performPreview(state, mira, result);
    expect(events).toContainEqual(expect.objectContaining({ type: 'abilityUsed', targets: [awake.id, rat.id] }));
  });

  it.each(['a wall', 'a closed door'])('keeps %s between the caster and a party-visible sleeper out of the affected set', (obstacle) => {
    const row = obstacle === 'a wall' ? '#...@#....#' : '#...@+....#';
    const room = ['###########', '#....#....#', row, '#....#....#', '#........>#', '###########'];
    const { state, mira, scout, sleeper, aim } = setup([room, room]);
    moveEntity(state, scout.id, 'd1', { x: 7, y: 2 });
    const rat = sleeper(6, 2);
    const awake = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 2 });
    perceiveParty(state);
    const snap = snapshot(state);
    expect(snap.floor.actors.some((a) => a.id === rat.id)).toBe(true);
    const result = evaluateCursor(snap, aim(), mira.pos);
    expect(result.affected.map((a) => a.id)).toEqual([awake.id]);
    expect(result.warnings).toContain(noiseWarning);
    const events = performPreview(state, mira, result);
    expect(events).toContainEqual(expect.objectContaining({ type: 'abilityUsed', targets: [awake.id] }));
  });

  it('aims Cleave directly at a sleeper and splashes another sleeper beyond its cast range', () => {
    const { state, mira, scout, sleeper, aim } = setup();
    moveEntity(state, scout.id, 'd1', { x: 2, y: 2 });
    const primary = sleeper(2, 1);
    const secondary = sleeper(3, 2);
    sleeper(4, 2);
    perceiveParty(state);
    const snap = snapshot(state);
    useSimStore.getState().receiveSnapshot(snap);
    render(<AppShell />);
    act(() => triggerAbility(cleave));
    expect(useUiStore.getState().targeting?.cursor).toEqual(primary.pos);
    expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Target: Gloam rat (asleep)');

    const targeting = { ...aim(cleave, 'enemy', primary.pos), range: 1, radius: 1 };
    const result = evaluateCursor(snap, targeting, primary.pos);
    expect(result.affected.map((a) => a.id)).toEqual([primary.id, secondary.id]);
    const scoutHp = scout.actor.hp;
    const secondaryHp = secondary.actor.hp;
    const events = performPreview(state, mira, result);
    expect(events).toContainEqual(expect.objectContaining({ type: 'abilityUsed', targets: [primary.id, secondary.id] }));
    expect(secondary.actor.hp).toBeLessThan(secondaryHp);
    expect(scout.actor.hp).toBe(scoutHp);
  });

  it('keeps the picker open and sends no command when an immediate area has no foes', () => {
    const { state, mira, sleeper } = setup();
    const rat = sleeper(4, 1);
    perceiveParty(state);
    useSimStore.getState().receiveSnapshot(snapshot(state));
    const originalState = stateHash(state);
    const sent: Command[] = [];
    const realSend = useSimStore.getState().send;
    useSimStore.setState({ send: (command) => void sent.push(command) });
    try {
      render(<AppShell />);
      act(() => triggerAbility(taunt, undefined, { code: 'Digit4', shift: true }));
      const banner = screen.getByRole('status', { name: 'Targeting' });
      expect(banner.textContent).toContain('No foes within 2 tiles');
      expect(banner.textContent).not.toContain('Enter or Confirm to cast');
      const confirm = within(banner).getByRole('button', { name: 'Confirm' });
      expect((confirm as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(confirm);
      key('Enter');
      key('Digit4', true);
      act(() => confirmTargeting(rat.pos));
      expect(useUiStore.getState().targeting).toMatchObject({ mode: 'areaSelf', cursor: mira.pos });
      expect(sent).toEqual([]);
      expect(stateHash(state)).toBe(originalState);
      expect(castProblem(state, mira, { id: 'cast', ability: taunt })).toBe('Taunt has nothing to affect');
    } finally {
      useSimStore.setState({ send: realSend });
    }
  });

  it('warns at the impact’s noise boundary only for visible sleepers and still allows an empty zone', () => {
    const { state, mira, scout, sleeper, aim } = setup([CORNER_MAP, CORNER_MAP]);
    moveEntity(state, scout.id, 'd1', { x: 7, y: 3 });
    const rat = sleeper(10, 2);
    perceiveParty(state);
    const snap = snapshot(state);
    expect(snap.floor.actors.some((a) => a.id === rat.id)).toBe(true);
    const stateBeforeAim = stateHash(state);
    const edge = aim(mire, 'tile', { x: 2, y: 1 });
    const edgeResult = evaluateCursor(snap, edge, edge.cursor);
    expect(edgeResult).toMatchObject({ valid: true, affected: [], warnings: [noiseWarning] });
    expect(evaluateCursor(snap, edge, mira.pos).warnings).toEqual([]);
    expect(stateHash(state)).toBe(stateBeforeAim);

    moveEntity(state, scout.id, 'd1', { x: 2, y: 2 });
    perceiveParty(state);
    const hiddenSnap = snapshot(state);
    expect(hiddenSnap.floor.actors.some((a) => a.id === rat.id)).toBe(false);
    expect(evaluateCursor(hiddenSnap, edge, edge.cursor).warnings).toEqual([]);
    const events = performPreview(state, mira, edgeResult);
    expect(events).toContainEqual(expect.objectContaining({ type: 'zoneCreated', pos: edge.cursor }));
  });

  it('warns on possessed and ordered throw previews when visible sleepers are within noise range', () => {
    const { state, mira, scout, sleeper } = setup([CORNER_MAP, CORNER_MAP]);
    mira.inventory = { items: [newItem('item.thunderpod', 1)] };
    moveEntity(state, scout.id, 'd1', { x: 7, y: 3 });
    const rat = sleeper(10, 2);
    const foeNear = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 });
    const foeFar = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 1, y: 2 });
    perceiveParty(state);
    const snap = snapshot(state);
    const stateBeforeAim = stateHash(state);
    const throwSource: TargetingState['source'] = {
      kind: 'throw',
      packIndex: 0,
      itemDef: 'item.thunderpod',
      itemName: 'Thunderpod',
    };
    const possessedThrow: TargetingState = {
      actor: mira.id,
      floor: mira.floor,
      source: throwSource,
      mode: 'enemy',
      range: 5,
      radius: 0,
      cursor: foeNear.pos,
    };

    expect(evaluateCursor(snap, possessedThrow, foeNear.pos)).toMatchObject({
      valid: true,
      warnings: ['Throw noise may wake nearby sleepers.'],
    });
    expect(evaluateCursor(snap, possessedThrow, foeFar.pos)).toMatchObject({
      valid: true,
      warnings: [],
    });
    expect(stateHash(state)).toBe(stateBeforeAim);

    delete mira.ai?.possessed;
    perceiveParty(state);
    const orderSnap = snapshot(state);
    const orderedThrow: TargetingState = {
      ...possessedThrow,
      source: { ...throwSource, order: { who: 'Mira' } },
    };
    expect(evaluateCursor(orderSnap, orderedThrow, foeNear.pos)).toMatchObject({
      valid: true,
      warnings: ['Throw noise may wake nearby sleepers.'],
    });

    moveEntity(state, scout.id, 'd1', { x: 2, y: 2 });
    perceiveParty(state);
    const hiddenSnap = snapshot(state);
    expect(hiddenSnap.floor.actors.some((a) => a.id === rat.id)).toBe(false);
    expect(evaluateCursor(hiddenSnap, possessedThrow, foeNear.pos).warnings).toEqual([]);
  });
});

describe('Call Back (fallenAlly) in the possessed picker (ETH-206, ETH-173)', () => {
  /** A possessed Lorekeeper with the capstone, her Vanguard friend fallen next to her, and the store's send recorded. */
  function setup(opts: { reagents: number; body?: boolean }) {
    const { state, lore, van } = scene({ reagents: opts.reagents });
    if (opts.body !== false) dropPartyMember(state, van);
    else van.pos = { x: 8, y: 2 };
    lore.actor.mp = 99;
    lore.ai = { ...(lore.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    perceiveParty(state);
    useUiStore.getState().select(lore.id);
    useSimStore.getState().receiveSnapshot(snapshot(state));
    const sent: Command[] = [];
    const realSend = useSimStore.getState().send;
    useSimStore.setState({ send: (command: Command) => void sent.push(command) });
    render(<AppShell />);
    const slot = (snapshot(state).party[0]?.abilities.filter((a) => !a.triggered) ?? []).findIndex((a) => a.id === 'ability.call_back');
    return { state, lore, van, sent, slot, restore: () => useSimStore.setState({ send: realSend }) };
  }

  it('Shift+n marks the body, Enter sends the cast the sim accepts', () => {
    const { state, lore, van, sent, slot, restore } = setup({ reagents: 1 });
    try {
      expect(slot).toBeGreaterThanOrEqual(0);
      key('Digit' + String(slot + 1), true);
      expect(useUiStore.getState().targeting).toMatchObject({ mode: 'fallenAlly', range: 1, cursor: van.pos });
      expect(screen.getByRole('status', { name: 'Targeting' }).textContent).toContain('Bram (fallen)');
      key('Enter');
      const action = { id: 'cast', ability: 'ability.call_back', target: van.id };
      expect(sent).toEqual([{ type: 'playerAction', actor: lore.id, action }]);
      expect(castProblem(state, lore, action as CastRequest)).toBeNull();
      expect(useUiStore.getState().targeting).toBeNull();
    } finally {
      restore();
    }
  });

  it('says why when no body is in reach, and when there is no Calling salt', () => {
    const far = setup({ reagents: 1, body: false });
    try {
      key('Digit' + String(far.slot + 1), true);
      expect(useUiStore.getState().targeting).toBeNull();
      expect(useUiStore.getState().actionNotice).toBe('No fallen ally within 1 tile to call back');
    } finally {
      far.restore();
      cleanup();
    }
    const dry = setup({ reagents: 0 });
    try {
      key('Digit' + String(dry.slot + 1), true);
      expect(useUiStore.getState().targeting).toBeNull();
      expect(useUiStore.getState().actionNotice).toBe('Call Back needs Calling salt');
      expect(dry.sent).toHaveLength(0);
    } finally {
      dry.restore();
    }
  });
});
