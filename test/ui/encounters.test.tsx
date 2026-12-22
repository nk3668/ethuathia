// @vitest-environment jsdom
/** Encounters in the UI (ETH-116): fountain log lines and glyphs as before, and the choice picker on `F`. */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineEncounter, FEATURE_FOUNTAIN } from '../../src/content';
import { createRun, discoveriesOf, snapshot, step } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { POSSESSED_KEYS } from '../../src/ui/input/keymap';
import { runKeyAction } from '../../src/ui/input/useKeymap';
import { featureGlyphId } from '../../src/ui/map';
import { TargetingHud } from '../../src/ui/shell/TargetingHud';
import { describe as describeEvent, logLines, partsText } from '../../src/ui/shell/text';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

afterEach(() => {
  cleanup();
  useUiStore.getState().closePalette();
});

const nameOf = () => 'Mira';
const at = { floor: 'd1', pos: { x: 1, y: 1 } };
const fountain = { turn: 1, actor: 1, feature: 3, encounter: 'encounter.fountain', ...at };

describe('fountain log lines', () => {
  const line = (e: SimEvent) => partsText(describeEvent(e, nameOf).parts ?? []) || describeEvent(e, nameOf).text;

  it('read as they did before encounters', () => {
    const used = { ...fountain, type: 'encounterUsed' as const, choice: 'default', outcomeId: 'draught.mending' };
    expect(line({ ...used, left: 2 })).toBe('Mira drinks from the fountain: mending water (2 draughts left).');
    expect(line({ ...used, left: 1 })).toBe('Mira drinks from the fountain: mending water (1 draught left).');
    expect(line({ ...used, left: 0 })).toBe('Mira drinks from the fountain: mending water.');
    expect(line({ type: 'encounterSpent', turn: 1, feature: 3, encounter: 'encounter.fountain', ...at })).toBe('The fountain runs dry.');
  });

  it('say nothing on sighting one, though the Codex learns it', () => {
    const sighted: SimEvent = { ...fountain, type: 'encounterSighted' };
    expect(logLines([{ seq: 0, event: sighted }], nameOf)).toEqual([]);
    expect(discoveriesOf(sighted)).toEqual([{ id: FEATURE_FOUNTAIN.id, mark: 'seen' }]);
  });
});

describe('fountain glyph', () => {
  it('is flowing with uses left and dry without', () => {
    const view = (usesLeft: number) => ({
      pos: { x: 0, y: 0 },
      def: FEATURE_FOUNTAIN.id,
      feature: { kind: 'encounter' as const, encounter: 'encounter.fountain', usesLeft, used: 0 },
    });
    expect(featureGlyphId(view(2))).toBe('feature.fountain.flowing');
    expect(featureGlyphId(view(0))).toBe('feature.fountain.dry');
  });
});

describe('the choice picker', () => {
  const WELL = defineEncounter({
    id: 'encounter.test_well',
    name: 'Old well',
    description: 'A test well with two choices, one of them paid.',
    tags: [],
    feature: FEATURE_FOUNTAIN.id,
    reach: 'on',
    uses: 3,
    verb: { base: 'draw from', present: 'draws from', gerund: 'drawing from' },
    choices: [
      { id: 'sip', label: 'Sip carefully', outcome: { kind: 'gold', amount: 1 } },
      { id: 'toss', label: 'Toss in a coin', cost: { gold: 500 }, outcome: { kind: 'gold', amount: 2 } },
    ],
  });

  const BELL = defineEncounter({
    id: 'encounter.test_bell',
    name: 'Bell',
    description: 'A test bell, for a name that starts with a consonant.',
    tags: [],
    feature: FEATURE_FOUNTAIN.id,
    reach: 'adjacent',
    uses: 1,
    verb: { base: 'ring', present: 'rings', gerund: 'ringing' },
    outcome: { kind: 'gold', amount: 1 },
  });

  it('is sighted with the article its name takes', () => {
    const sighting = (encounter: string) => {
      const event: SimEvent = { ...fountain, type: 'encounterSighted', encounter };
      return partsText(describeEvent(event, nameOf).parts ?? []) || describeEvent(event, nameOf).text;
    };
    expect(sighting(WELL.id)).toBe('Mira sees an old well.');
    expect(sighting(BELL.id)).toBe('Mira sees a bell.');
  });

  /** A possessed hero standing on `encounter`, with its snapshot in the store. */
  function stand(encounter: string) {
    const state = createRun(
      {
        party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        floorText: ['#####', '#@..#', '#####'],
        depth: 1,
        placedEncounters: [{ encounter, depth: 1, pos: { x: 2, y: 1 } }],
      },
      7,
    );
    const hero = state.party[0] as number;
    const entity = state.entities[hero];
    if (entity === undefined) throw new Error('no hero');
    entity.pos = { x: 2, y: 1 };
    step(state, [{ type: 'possess', actor: hero }]);
    const send = vi.fn();
    useSimStore.setState({ snapshot: snapshot(state), send });
    return { hero, send };
  }

  const pressF = () => {
    const binding = POSSESSED_KEYS.find((b) => b.code === 'KeyF');
    if (binding === undefined) throw new Error('F is not bound');
    runKeyAction(binding.action);
  };

  it('opens on F for several choices, and sends the one picked', async () => {
    const { hero, send } = stand(WELL.id);
    render(<TargetingHud />);
    pressF();
    expect(send).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: 'Old well' })).toBeTruthy();
    expect((screen.getByRole('button', { name: /Toss in a coin/ }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: /Sip carefully/ }));
    expect(send).toHaveBeenCalledWith({ type: 'playerAction', actor: hero, action: { id: 'interact', choice: 'sip', pos: { x: 2, y: 1 } } });
    expect(useUiStore.getState().palette).toBeNull();
  });

  it('is skipped for a fountain, which F drinks from at once', () => {
    const { hero, send } = stand('encounter.fountain');
    pressF();
    expect(useUiStore.getState().palette).toBeNull();
    expect(send).toHaveBeenCalledWith({ type: 'playerAction', actor: hero, action: { id: 'interact' } });
  });
});
