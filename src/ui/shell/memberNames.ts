/**
 * Party members' names inside log sentences (ETH-380). Event wordings build plain strings, so
 * each name goes in between private-use marker characters that carry the member's id, and the
 * finished parts are split back into member parts here. The sentence itself never changes.
 */
import { CONTENT_KINDS } from '../../content';
import type { EntityId, SimEvent } from '../../sim';
import type { LogPart, NameOf } from './logText/types';

/** A party member, listed in party order: the place in the list gives the slot. */
export interface PartyName {
  id: EntityId;
  name: string;
}

const OPEN = '\uE000';
const SEPARATOR = '\uE001';
const CLOSE = '\uE002';
const MARKED = /\uE000(\d+)\uE001([^\uE002]*)\uE002/g;

/** Event fields that are whole sentences or clauses the sim wrote, which may name members. */
const FREE_TEXT = ['detail', 'note', 'why', 'reason', 'cause'] as const;

/** Of those, the fields that other events fill with a code a wording compares (`why: 'dead'`). A code has no spaces. */
const MAY_BE_CODE: ReadonlySet<string> = new Set(['why', 'reason', 'cause']);

/** Events whose `name` is the name of the adventurer `actor`. */
const NAMES_ACTOR: ReadonlySet<SimEvent['type']> = new Set(['leveledUp', 'kitIssued', 'crateIssued', 'fell', 'revived']);

function mark(id: EntityId, name: string): string {
  return `${OPEN}${id}${SEPARATOR}${name}${CLOSE}`;
}

/** `name`, marked when `id` is a party member. */
function markMember(id: EntityId, name: string, party: readonly PartyName[]): string {
  return party.some((m) => m.id === id) ? mark(id, name) : name;
}

/** `nameOf`, with party members' names marked. */
export function markedNameOf(nameOf: NameOf, party: readonly PartyName[]): NameOf {
  return (id) => markMember(id, nameOf(id), party);
}

/** Content names of more than one word, any of which may hold a member's name ("Marrow pie"). */
let longNames: readonly string[] | undefined;

function contentPhrases(): readonly string[] {
  longNames ??= CONTENT_KINDS.flatMap((kind) => kind.registry.all().map((def) => def.name)).filter((name) => /[^\p{L}\p{N}_]/u.test(name));
  return longNames;
}

/** Whether the `name` at `at` in `text` is part of a longer content name standing there, plural or not. */
function inContentName(text: string, at: number, name: string): boolean {
  return contentPhrases().some((phrase) => {
    if (phrase.length <= name.length) return false;
    for (let offset = phrase.indexOf(name); offset >= 0; offset = phrase.indexOf(name, offset + 1)) {
      const start = at - offset;
      if (start < 0 || !text.startsWith(phrase, start)) continue;
      if (/[\p{L}\p{N}_]/u.test(text.charAt(start - 1))) continue;
      if (/^(?:e?s)?(?![\p{L}\p{N}_])/u.test(text.slice(start + phrase.length))) return true;
    }
    return false;
  });
}

/**
 * Marks members' names where they stand as whole words in `text`, the longest name first. A name
 * two members share is left alone, since the text can't say which one it means, and so is one
 * that is part of a longer content name.
 */
function markFreeText(text: string, party: readonly PartyName[]): string {
  const unique = party.filter((m) => m.name !== '' && party.filter((o) => o.name === m.name).length === 1);
  if (unique.length === 0) return text;
  const names = unique
    .map((m) => m.name)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${names.join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
  return text.replace(pattern, (found: string, at: number) =>
    inContentName(text, at, found) ? found : mark((unique.find((m) => m.name === found) as PartyName).id, found),
  );
}

/**
 * A copy of `event` with members' names marked in the fields that carry them, for wordings that
 * read the event rather than `nameOf`. Only the wording may see the copy.
 */
export function markEvent(event: SimEvent, party: readonly PartyName[]): SimEvent {
  const copy: Record<string, unknown> = { ...event };
  for (const field of FREE_TEXT) {
    const value = copy[field];
    if (typeof value !== 'string' || (MAY_BE_CODE.has(field) && !/\s/.test(value))) continue;
    copy[field] = markFreeText(value, party);
  }
  if (NAMES_ACTOR.has(event.type)) {
    const named = event as Extract<SimEvent, { type: 'fell' | 'leveledUp' }>;
    copy.name = markMember(named.actor, named.name, party);
  }
  if (event.type === 'runStarted') {
    copy.party = event.party.map((m) => ({ ...m, name: markMember(m.actor, m.name, party) }));
  }
  if (event.type === 'fell' && event.killer !== null) {
    const { killer } = event;
    copy.killer = {
      ...killer,
      ...(killer.kind === 'adventurer' && killer.id !== null ? { name: markMember(killer.id, killer.name, party) } : {}),
      ...(killer.source?.kind === 'adventurer'
        ? { source: { ...killer.source, name: markMember(killer.source.id, killer.source.name, party) } }
        : {}),
    };
  }
  return copy as unknown as SimEvent;
}

/** Splits every marked name out of `parts` as a member part, leaving no marker behind. */
export function splitMembers(parts: readonly LogPart[], party: readonly PartyName[]): LogPart[] {
  return parts.flatMap((part): LogPart[] => {
    if (typeof part !== 'string') {
      if (!('ref' in part) || part.label === undefined) return [part];
      return [{ ...part, label: part.label.replace(MARKED, '$2') }];
    }
    const out: LogPart[] = [];
    let from = 0;
    for (const match of part.matchAll(MARKED)) {
      const [whole, rawId, text] = match as unknown as [string, string, string];
      if (match.index > from) out.push(part.slice(from, match.index));
      const id = Number(rawId) as EntityId;
      out.push({ member: id, slot: party.findIndex((m) => m.id === id) + 1, text });
      from = match.index + whole.length;
    }
    if (from === 0) return [part];
    if (from < part.length) out.push(part.slice(from));
    return out;
  });
}
