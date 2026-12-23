/** What the player is shown of the Trial Hall (ETH-308): the log lines, the champion's tooltip and the glyphs. */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_CHALLENGE_STONE, FEATURE_TRIAL_ARCH, MONSTERS } from '../../src/content';
import { snapshot, step } from '../../src/sim';
import type { ActorEntity, SimEvent } from '../../src/sim';
import { describeTile } from '../../src/ui/map/scene';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { champion, hallRun, member, onlyHall, strike } from '../sim/trialHallSetup';
import { coveredCodePoints } from './fontCmap';

afterEach(() => vi.restoreAllMocks());

describe('the Trial Hall on screen', () => {
  it('logs the strike and the win, and says the champion is an elite with no gear', () => {
    onlyHall();
    const state = hallRun();
    const events: SimEvent[] = [...strike(state)];
    const boss = champion(state) as ActorEntity;
    const tile = describeTile(snapshot(state), boss.pos);
    expect(tile?.things.join(' ')).toContain('Champion: an elite with no gear');
    expect(tile?.things.join(' ')).not.toContain('better loot');
    boss.actor.hp = 0;
    for (let i = 0; i < 20; i++) events.push(...step(state, [{ type: 'playerAction', actor: member(state, 1).id, action: { id: 'wait' } }]));
    const text = events.map((e) => describeEvent(e, () => 'Ana').text).join('\n');
    expect(text).toContain('Ana strikes the challenge stone.');
    expect(text).toContain('Something stirs near the challenge stone.');
    expect(text).toContain('is beaten: each survivor on the floor earns 28 XP, and every class in the party gains 75 Mastery XP at run end (both before bonuses).');
    expect(text).toContain('Challenge stone: +10 Chart Fragments.');
    expect(text).toContain('XP (the challenge won).');
  });

  it('has its glyphs in both bundled weights of the map font', () => {
    const files = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
    const chars = [
      FEATURE_TRIAL_ARCH.states?.sealed?.ch,
      FEATURE_TRIAL_ARCH.states?.open?.ch,
      FEATURE_CHALLENGE_STONE.states?.ready?.ch,
      FEATURE_CHALLENGE_STONE.states?.spent?.ch,
      MONSTERS.get('monster.trial_champion').glyph.ch,
      MONSTERS.get('monster.trial_second').glyph.ch,
    ];
    expect(chars).toEqual(['Þ', 'þ', 'Ð', 'ð', 'C', 'c']);
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(files, `jetbrains-mono-latin-${weight}-normal.woff2`));
      for (const ch of chars) expect(covered.has((ch as string).codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });
});
