/**
 * The real-time half of decision prompts (ETH-226): tells the host which kinds pause the run, starts the
 * player's wait when it has, and resumes when the wait is over. The sim knows nothing of either.
 *
 * The host stops on the very step a prompt opens. A wait of 0, a kind set to “Let tactics decide” and Max
 * speed never stop it, and a run that auto-pause or the player has already paused gets no countdown.
 */
import { EXTRA_FLOOR_PROMPT, PROMPT_KIND_IDS, readPromptId } from '../../sim';
import type { PromptKind, SimHost, Unsubscribe } from '../../sim';
import { useSimStore } from '../stores/simStore';
import { PROMPT_WAIT, useUiStore } from '../stores/uiStore';

/** The kinds the host is to pause on. */
export function heldKinds(wait: number, byTactics: readonly string[]): PromptKind[] {
  return wait === 0 ? [] : PROMPT_KIND_IDS.filter((kind) => kind === EXTRA_FLOOR_PROMPT || !byTactics.includes(kind));
}

/** Watches `host` until the returned function is called. */
export function watchPromptPause(host: SimHost): Unsubscribe {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tell = () => {
    const { promptWait, promptsByTactics } = useUiStore.getState();
    host.setPromptHold?.(heldKinds(promptWait, promptsByTactics));
  };
  tell();

  const offOptions = useUiStore.subscribe((state, prev) => {
    if (state.promptWait === prev.promptWait && state.promptsByTactics === prev.promptsByTactics) return;
    tell();
    // A prompt no longer asked about leaves the screen, so nothing may stay waiting on it.
    for (const id of useSimStore.getState().promptHold?.ids ?? []) {
      const kind = readPromptId(id)?.kind;
      if (kind !== undefined && kind !== EXTRA_FLOOR_PROMPT && state.promptsByTactics.includes(kind)) useSimStore.getState().releasePrompt(id);
    }
  });
  const offHeld = host.onHeld?.((ids) => {
    const { promptWait, promptsByTactics } = useUiStore.getState();
    const seconds = promptWait === PROMPT_WAIT.untilAnswered ? null : promptWait;
    const kinds = heldKinds(promptWait, promptsByTactics);
    // The options may have changed while the message was on its way.
    const stillAsked = ids.filter((id) => {
      const prompt = readPromptId(id);
      return prompt !== null && kinds.includes(prompt.kind);
    });
    const sim = useSimStore.getState();
    if (stillAsked.length > 0) sim.holdForPrompts(stillAsked, seconds);
    else host.setSpeed(sim.speed);
  });
  const offHold = useSimStore.subscribe((state, prev) => {
    const until = state.promptHold?.until;
    if (until === prev.promptHold?.until) return;
    clearTimeout(timer);
    if (typeof until !== 'number') return;
    timer = setTimeout(
      () => {
        const sim = useSimStore.getState();
        if (sim.promptHold?.until === until) sim.setSpeed(sim.resumeSpeed);
      },
      Math.max(0, until - Date.now()),
    );
  });

  return () => {
    clearTimeout(timer);
    offOptions();
    offHeld?.();
    offHold();
  };
}
