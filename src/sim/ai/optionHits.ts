/**
 * How often each tactic option decided something in a run (ETH-196), tallied from the `ruleFired`
 * events a host receives. Only options with rule rows (stances, roles, habits) can fire; range,
 * focus and formation options shape every decision and have no count. The sim keeps no counter:
 * a counter in the run state would change every state hash, and the count is only for display.
 * The tooltips (UI) and the balance harness (`tools/`) read it, so both show the same numbers.
 */
import type { SimEvent } from '../events';

/** Decisions by option id. */
export type OptionHits = Readonly<Record<string, number>>;

export const NO_HITS: OptionHits = {};

/** `hits` plus the option-tagged `ruleFired` events in `events`; the same object if there are none. */
export function tallyOptionHits(hits: OptionHits, events: readonly SimEvent[]): OptionHits {
  let next: Record<string, number> | null = null;
  for (const event of events) {
    if (event.type !== 'ruleFired' || event.rule.option === undefined) continue;
    next ??= { ...hits };
    next[event.rule.option] = (next[event.rule.option] ?? 0) + 1;
  }
  return next ?? hits;
}
