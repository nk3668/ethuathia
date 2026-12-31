/**
 * A flight that cannot shake its pursuer (ETH-320). A foe that is faster than the adventurer and keeps it within its
 * ranged reach (a Swift Hexspitting swarm) can be neither outrun nor caught, so flee and rush used to alternate for
 * thousands of turns. `updateThreatMemory` (`threat.ts`) counts the decisions of a flight spent in such a foe's reach and,
 * at `FLEE_FUTILE_TURNS`, records the pursuer in `AiMemory.futile`. The adventurer keeps fleeing other threats, or
 * ends the flight and fights if there are none (ETH-425). This file emits one `stuck` event and guards the memory's shape.
 *
 * The same memory holds the casters a cornered flight turned on (ETH-420): a hurt adventurer in a dead end rushed a caster,
 * the caster stepped back, the adventurer fled through the gap, and round again. Those casters and any remaining foes
 * the adventurer turns on after holding under fire (ETH-444) are listed in `futile.cornered` and
 * send no event: the rule is working, and the trace of `act.flee` says why it isn't running.
 */
import type { Emit } from '../events';
import type { EntityId } from '../state';
import type { AiCtx, AiMemory, RuleRef } from '../ai/types';
import { FLEE_FUTILE_MEMORY, FLEE_FUTILE_RUSHES, FLEE_FUTILE_TURNS } from './fleeConfig';

/** How a futile-flee give-up's `detail` starts: the harness (`--stuck-by-rule`, ETH-330) splits these out of the `stuck` events by it. */
export const FUTILE_FLEE_DETAIL = 'Ran from ';

/** Whether this pursuer's individual timeout still excludes it from flight. */
export function ignoresFutileFoe(futile: AiMemory['futile'], id: EntityId, turn: number): boolean {
  return futile !== undefined && turn < (futile.expiryByFoe?.[id] ?? futile.until) && futile.foes.includes(id);
}

/** Drop expired pursuers and compact the record when only one deadline remains. */
export function pruneFutileFoes(memory: AiMemory, turn: number): void {
  const futile = memory.futile;
  if (futile === undefined) return;
  if (turn >= futile.until) {
    delete memory.futile;
    return;
  }
  const earlier = futile.expiryByFoe;
  if (earlier === undefined) return;
  const active = futile.foes.filter((id) => turn < (earlier[id] ?? futile.until));
  if (active.length === futile.foes.length) return;
  futile.foes = active;
  if (futile.cornered !== undefined) {
    const cornered = futile.cornered.filter((id) => active.includes(id));
    if (cornered.length === 0) delete futile.cornered;
    else futile.cornered = cornered;
  }
  const remaining = Object.entries(earlier).filter(([, deadline]) => turn < deadline);
  if (remaining.length === 0) delete futile.expiryByFoe;
  else futile.expiryByFoe = Object.fromEntries(remaining);
}

/**
 * Append a newly abandoned chase, preserving the deadlines of earlier pursuers. `say` names faster pursuers for their
 * `stuck` event (ETH-320); `null` records casters a cornered flight turned on instead (ETH-420).
 */
export function rememberFutileFoes(memory: AiMemory, foes: EntityId[], turn: number, say: string | null): void {
  const until = turn + FLEE_FUTILE_MEMORY;
  const previous = memory.futile;
  if (previous === undefined) {
    memory.futile = say === null ? { foes, until, cornered: [...foes] } : { foes, until, say };
    return;
  }
  if (previous.until < until) {
    const expiryByFoe = previous.expiryByFoe ?? {};
    for (const id of previous.foes) expiryByFoe[id] ??= previous.until;
    previous.expiryByFoe = expiryByFoe;
  }
  previous.foes.push(...foes);
  previous.until = until;
  if (say === null) previous.cornered = [...(previous.cornered ?? []), ...foes];
  else previous.say = say;
}

/** Emits the one `stuck` event for a give-up `updateThreatMemory` just made, then clears its `say` note. */
export function checkFutileFlee({ actor }: AiCtx, emit: Emit, ruleIndex: () => number): void {
  // An expired `futile` may linger while the actor is possessed (no decisions, no cleanup): deliberate and harmless, the ignore predicate checks each deadline.
  const futile = actor.ai.memory.futile;
  if (futile?.say === undefined) return;
  const rule: RuleRef = { set: 'baseline', index: ruleIndex() };
  const detail =
    `${FUTILE_FLEE_DETAIL}${futile.say} for ${FLEE_FUTILE_TURNS} turns and it stayed in range: it is faster, so running can't shake it. ` +
    (actor.ai.memory.fleeing === null
      ? `Standing to fight it for up to ${FLEE_FUTILE_MEMORY} turns before running from it again.`
      : `The adventurer keeps fleeing other threats and ignores this pursuer when fleeing for up to ${FLEE_FUTILE_MEMORY} turns.`);
  delete futile.say;
  emit({ type: 'stuck', actor: actor.id, rule, action: 'act.flee', turns: FLEE_FUTILE_TURNS, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with `memory`'s futile-flight fields at `turn`, or null (the engine invariant). */
export function futileProblem(memory: AiMemory, turn: number, nextEntityId: number): string | null {
  const chased = memory.fleeing?.chased;
  if (chased !== undefined && (!Number.isSafeInteger(chased) || chased < 1 || chased >= FLEE_FUTILE_TURNS)) return `has invalid fleeing.chased ${chased}`;
  const rushed = memory.fleeing?.rushed;
  if (rushed !== undefined && (!Number.isSafeInteger(rushed) || rushed < 1 || rushed > FLEE_FUTILE_RUSHES)) return `has invalid fleeing.rushed ${rushed}`;
  const futile = memory.futile;
  if (futile === undefined) return null;
  const ids = Array.isArray(futile.foes) && futile.foes.length > 0 && futile.foes.every((id) => Number.isSafeInteger(id) && id >= 1 && id < nextEntityId);
  if (!ids || new Set(futile.foes).size !== futile.foes.length || !Number.isSafeInteger(futile.until) || futile.until > turn + FLEE_FUTILE_MEMORY) return 'has invalid futile';
  const cornered = futile.cornered;
  if (cornered !== undefined && (!Array.isArray(cornered) || cornered.length === 0 || new Set(cornered).size !== cornered.length || cornered.some((id) => !futile.foes.includes(id)))) {
    return 'has invalid futile cornered';
  }
  const expiry = futile.expiryByFoe;
  if (expiry !== undefined) {
    if (expiry === null || typeof expiry !== 'object' || Array.isArray(expiry)) return 'has invalid futile expiryByFoe';
    const entries = Object.entries(expiry);
    if (entries.length === 0 || entries.length >= futile.foes.length || entries.some(([key, until]) =>
      !futile.foes.some((id) => String(id) === key) || !Number.isSafeInteger(until) || until >= futile.until)) return 'has invalid futile expiryByFoe';
  }
  return null;
}
