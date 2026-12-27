/**
 * The record of a run's decision prompts (ETH-226) and the answers in it: a leaf module, so that any
 * rule file can ask what the player chose without importing the prompt kinds. The rules that read an
 * answer are the ones that would otherwise ask the stance.
 */
import type { Pos } from '../../core';
import type { EntityId, FloorId, RunState } from '../state';

/** The kinds of moment that ask. Each has one entry in `PROMPT_KINDS` (`kinds.ts`). */
export const TACTICS_PROMPT_KIND_IDS = ['fork', 'reach', 'reward', 'cache'] as const;
export const PROMPT_KIND_IDS = [...TACTICS_PROMPT_KIND_IDS, 'extraFloor'] as const;
export type PromptKind = (typeof PROMPT_KIND_IDS)[number];

export interface PromptRecord {
  /** The player's choice. Never set for a fork, whose order is `dungeon.routeOrders`. */
  answer?: string;
  /** Set for a fork once the player has given an order there, so the stance isn't credited with the route. */
  answered?: true;
  /** The member the player is controlling at the moment, or led off its floor: what happens then isn't the stance's. */
  byHand?: EntityId;
  /** The moment has passed. It is never asked again. */
  closed?: true;
  /** What the stance would do, as last read while the moment stood. `said`: another log line already gives it. */
  stance?: { choice: string; reason: string; said?: true };
}

export interface PromptsState {
  /** By prompt id. Absent until the first prompt opens. */
  moments?: Record<string, PromptRecord>;
}

/** A moment's id, e.g. `reach:d3` or `cache:d3:12,7`. A floor has one of each but the caches, which are told apart by marker. */
export function promptId(kind: PromptKind, floor: FloorId, at?: Pos): string {
  return at === undefined ? `${kind}:${floor}` : `${kind}:${floor}:${at.x},${at.y}`;
}

/** What `promptId` made `id` of, or `null` if it made no such thing. */
export function readPromptId(id: string): { kind: PromptKind; floor: FloorId; at?: Pos } | null {
  const [kind, floor, tile, ...rest] = id.split(':');
  if (!(PROMPT_KIND_IDS as readonly string[]).includes(kind as string) || !floor || rest.length > 0) return null;
  if (tile === undefined) return { kind: kind as PromptKind, floor };
  const parts = tile.split(',').map(Number);
  const [x, y] = parts;
  if (parts.length !== 2 || !Number.isInteger(x) || !Number.isInteger(y)) return null;
  return { kind: kind as PromptKind, floor, at: { x: x as number, y: y as number } };
}

/** The player's answer to the prompt `id`, or `undefined` while the stance has it. */
export function promptAnswer(state: RunState, id: string): string | undefined {
  return state.domains.prompts?.moments?.[id]?.answer;
}

/**
 * Drops a "Go in" at `floor`'s Reach: the player has since changed the stance with the party inside, and
 * that order calls the visit off as it would have with no prompt.
 */
export function forgetGoIn(state: RunState, floor: FloorId): void {
  const record = state.domains.prompts?.moments?.[promptId('reach', floor)];
  if (record?.answer === 'go') delete record.answer;
}
