/**
 * Command-line parsing for the tactics flags (`--stance`, `--formation`, `--role`, `--range`,
 * `--focus`, `--habit`, `--tactics`, `--loadout`, `--classes`). Each option flag takes an id with or
 * without its prefix (`tactic.`, `loadout.`, `class.`) and names the valid choices when it is wrong.
 */
import { CLASSES, LOADOUTS, MASTERY_TALENT_CAP, MAX_HABITS, NEUTRAL_PICKS, picksProblems, TACTICS, tacticsOn, TALENTS, talentMaxRank } from '../../src/content';
import type { TacticAxis } from '../../src/content';
import { MAX_PARTY } from './config';
import type { TacticsMode } from './tactics';

const NOUN: Record<TacticAxis, string> = {
  stance: 'a stance',
  formation: 'a formation',
  role: 'a role',
  range: 'a range',
  focus: 'a focus',
  habit: 'a habit',
};

/** Reads one option of `axis` named by `flag`: the full id or the part after the dot. Throws a readable `Error` listing the choices. */
export function parseTacticOption(flag: string, axis: TacticAxis, raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `tactic.${raw}`;
  if (TACTICS.has(id) && TACTICS.get(id).axis === axis) return id;
  throw new Error(`${flag} "${raw}" is not ${NOUN[axis]}. Available: ${tacticsOn(axis).map((t) => t.id).join(', ')}`);
}

/**
 * Reads `--habit`: a comma-separated list of habits, at most `slots` of them, none exclusive with
 * another. The messages are the content's own (`picksProblems`). An empty list is no habits.
 */
export function parseHabits(raw: string | undefined, slots: number): string[] {
  if (raw === undefined) return [];
  if (raw.trim() === '') throw new Error('--habit must be a comma-separated list of habits, e.g. treasure_hunter,finisher');
  const habits = raw.split(',').map((part) => {
    const name = part.trim();
    if (name === '') throw new Error('--habit must not contain empty habit ids');
    return parseTacticOption('--habit', 'habit', name) as string;
  });
  const problems = picksProblems({ ...NEUTRAL_PICKS, habits }, undefined, slots);
  if (problems.length > 0) throw new Error(`--habit: ${problems.join('; ')}${habits.length > slots && slots < MAX_HABITS ? ' (raise the slots with --habit-slots)' : ''}`);
  return habits;
}

/** Reads `--tactics`: `defaults` (each class's own build) when absent, or `none` (the plain baseline AI). */
export function parseTacticsMode(raw: string | undefined): TacticsMode {
  if (raw === undefined || raw === 'defaults') return 'defaults';
  if (raw === 'none') return 'none';
  throw new Error(`--tactics must be none or defaults, got "${raw}"`);
}

/** Reads `--loadout`: a shipped loadout id, with or without the `loadout.` prefix. */
export function parseLoadout(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `loadout.${raw}`;
  if (LOADOUTS.has(id)) return id;
  throw new Error(`--loadout "${raw}" is not a loadout. Available: ${LOADOUTS.all().map((d) => d.id).join(', ')}`);
}

/** Reads `--classes`: 1 to `MAX_PARTY` class ids, with or without the `class.` prefix, member *i* being class *i*. */
export function parseClassList(raw: string | undefined): string[] | null {
  if (raw === undefined) return null;
  if (raw.trim() === '') throw new Error('--classes must be a comma-separated list of classes, e.g. vanguard,lorekeeper');
  const ids = raw.split(',').map((part) => {
    const name = part.trim();
    const id = name.includes('.') ? name : `class.${name}`;
    if (name === '' || !CLASSES.has(id)) {
      throw new Error(`--classes "${name}" is not a class. Available: ${CLASSES.all().map((d) => d.id).join(', ')}`);
    }
    return id;
  });
  if (ids.length > MAX_PARTY) throw new Error(`--classes names ${ids.length} classes, but a party has at most ${MAX_PARTY}`);
  return ids;
}

/** Parsed per-slot specification from `--talents` (ETH-088). */
export type TalentSpec =
  | { kind: 'none' }
  | { kind: 'random'; level: number }
  | { kind: 'explicit'; ranks: Record<string, number> };

function parseTalentSegment(segment: string): TalentSpec {
  if (segment === 'none') return { kind: 'none' };
  if (segment === 'default' || segment.startsWith('default:')) {
    throw new Error(`--talents "${segment}": there are no default builds any more, use random or random:N (ETH-217)`);
  }
  if (segment === 'random') return { kind: 'random', level: MASTERY_TALENT_CAP };
  if (segment.startsWith('random:')) {
    const rawLevel = segment.slice('random:'.length).trim();
    if (!/^\d+$/.test(rawLevel)) {
      throw new Error(`--talents "${segment}": Mastery level must be a whole number >= 0, got "${rawLevel}"`);
    }
    const level = Number(rawLevel);
    if (!Number.isSafeInteger(level)) {
      throw new Error(`--talents "${segment}": Mastery level "${rawLevel}" is out of range`);
    }
    return { kind: 'random', level };
  }

  const ranks: Record<string, number> = {};
  for (const part of segment.split(',')) {
    const trimmed = part.trim();
    if (trimmed === '') throw new Error('--talents must not contain empty talent ids');
    const [idPart = '', rankPart, ...extra] = trimmed.split(':');
    const rawId = idPart.trim();
    if (extra.length > 0 || rawId === '') {
      throw new Error(`--talents "${trimmed}" must be id or id:rank`);
    }
    const id = rawId.startsWith('talent.') ? rawId : `talent.${rawId}`;
    if (!TALENTS.has(id)) {
      throw new Error(`--talents "${rawId}" is not a known talent`);
    }
    if (Object.hasOwn(ranks, id)) {
      throw new Error(`--talents lists "${id}" more than once`);
    }
    const max = talentMaxRank(TALENTS.get(id));
    let rank = 1;
    if (rankPart !== undefined) {
      const rawRank = rankPart.trim();
      if (!/^\d+$/.test(rawRank)) {
        throw new Error(`--talents "${id}": rank must be 1 to ${max}, got "${rankPart}"`);
      }
      rank = Number(rawRank);
      if (!Number.isSafeInteger(rank) || rank < 1 || rank > max) {
        throw new Error(`--talents "${id}": rank must be 1 to ${max}, got "${rankPart}"`);
      }
    }
    ranks[id] = rank;
  }
  return { kind: 'explicit', ranks };
}

/**
 * Parses `--talents SPEC[;SPEC...]`: either one build shared across every party member or a
 * semicolon-separated list of per-member builds (1 to `MAX_PARTY`). Each build is `none`, `random`,
 * `random:N` (Mastery level `N`), or `id[:rank],...` (`talent.` prefix optional).
 */
export function parseTalents(raw: string | undefined): TalentSpec[] | null {
  if (raw === undefined) return null;
  if (raw.trim() === '') {
    throw new Error('--talents must not be empty (use none, random, random:N, or id[:rank],...)');
  }
  const segments = raw.split(';').map((part) => part.trim());
  if (segments.some((s) => s === '')) {
    throw new Error('--talents must not contain empty ;-separated entries');
  }
  if (segments.length > MAX_PARTY) {
    throw new Error(`--talents names ${segments.length} builds, but a party has at most ${MAX_PARTY}`);
  }
  return segments.map(parseTalentSegment);
}
