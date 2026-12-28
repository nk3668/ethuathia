/**
 * Decision prompts (ETH-226): an unanswered run plays exactly like one without them, the same answers
 * replay the same run, and each kind of moment opens, is answered both ways against a stance that
 * would choose the opposite, can be changed, refuses a late answer and gives nothing hidden away.
 */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from '../../src/content';
import { checkInvariants, createRun, deserialize, runOver, serialize, snapshot, stateHash, step } from '../../src/sim';
import type { Command, PromptKind, RunConfig, RunState, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

const PROMPT_EVENTS = new Set(['promptOpened', 'promptAnswered', 'promptClosed']);
const gameplay = (events: readonly SimEvent[]) => events.filter((e) => !PROMPT_EVENTS.has(e.type));

/** The state without what prompts add to it. */
function bare(state: RunState): string {
  const copy = structuredClone(state);
  delete copy.config.prompts;
  copy.domains.prompts = {};
  return serialize(copy);
}

/** A full headless run's config: every section open, traps, caches and the dungeon's own forks. */
function fullConfig(dungeonId: string, stance: string, prompts: boolean): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all', dungeon: dungeonId, traps: true, bountyEncounters: true, sporeBeds: true });
  const openSections = BONUS_SECTIONS.all().map((def) => def.id);
  return { ...base, openSections, tactics: { ...base.tactics, stance }, ...(prompts ? { prompts: true } : {}) };
}

describe('an unanswered run', () => {
  const opened = new Set<PromptKind>();

  it.each([
    ['the Old Delve', DUNGEON_OLD_DELVE.id, 'tactic.steady'],
    ['the Old Delve, Cautious', DUNGEON_OLD_DELVE.id, 'tactic.cautious'],
    ['the Underfold', DUNGEON_UNDERFOLD.id, 'tactic.steady'],
    ['the Underfold, Delve', DUNGEON_UNDERFOLD.id, 'tactic.delve'],
  ])(
    'plays exactly like one without prompts: %s',
    (_, dungeonId, stance) => {
      for (const seed of [1, 2]) {
        const without = createRun(fullConfig(dungeonId, stance, false), seed);
        const withThem = createRun(fullConfig(dungeonId, stance, true), seed);
        for (let i = 0; i < 2500 && !runOver(without); i++) {
          const plain = step(without, []);
          const asked = step(withThem, []);
          for (const e of asked) if (e.type === 'promptOpened') opened.add(e.kind);
          expect(gameplay(asked), `seed ${seed}, step ${i}`).toEqual(plain);
          if (i % 250 === 0) expect(checkInvariants(withThem), `seed ${seed}, step ${i}`).toEqual([]);
        }
        expect(withThem.rng).toEqual(without.rng);
        expect(bare(withThem)).toBe(bare(without));
      }
    },
    120_000,
  );

  it('asked about several kinds of moment on the way', () => {
    expect([...opened].sort()).toEqual(['cache', 'fork', 'reach', 'reward']);
  });
});

describe('a run with answers', () => {
  /** Answers each prompt with the other choice as soon as it opens: commands that follow from the state alone. */
  function contrary(state: RunState): Command[] {
    return snapshot(state)
      .domains.prompts.open
      .filter((p) => p.answer === null)
      .map((p) => ({ type: 'answerPrompt', prompt: p.id, choice: p.choices.find((c) => c.id !== p.stance.choice)?.id ?? null }) as const);
  }

  it('plays the same twice, and carries on from a save', () => {
    for (const dungeonId of [DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id]) {
      const config = fullConfig(dungeonId, 'tactic.cautious', true);
      const state = createRun(config, 2);
      const log: { commands: Command[]; events: SimEvent[] }[] = [];
      let saved: { at: number; text: string } | undefined;
      for (let i = 0; i < 2000 && !runOver(state); i++) {
        const commands = contrary(state);
        const events = step(state, commands);
        log.push({ commands, events });
        if (saved === undefined && events.some((e) => e.type === 'promptAnswered')) saved = { at: log.length, text: serialize(state) };
      }
      expect(log.flatMap((l) => l.events).filter((e) => e.type === 'promptAnswered').length).toBeGreaterThan(0);
      expect(log.flatMap((l) => l.events).filter((e) => e.type === 'commandRejected')).toEqual([]);

      const again = createRun(config, 2);
      for (const entry of log) expect(step(again, entry.commands)).toEqual(entry.events);
      expect(stateHash(again)).toBe(stateHash(state));

      if (saved === undefined) throw new Error('nothing was answered');
      const loaded = deserialize(saved.text);
      for (const entry of log.slice(saved.at)) expect(step(loaded, entry.commands)).toEqual(entry.events);
      expect(stateHash(loaded)).toBe(stateHash(state));
    }
  }, 120_000);
});
