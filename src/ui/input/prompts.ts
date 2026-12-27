/**
 * Answering a decision prompt (ETH-226). A route fork's answer is its route order (`routeOrder.ts`); the
 * rest are sent as `answerPrompt`, and shown at once as a route order is.
 */
import { readPromptId } from '../../sim';
import type { PromptView } from '../../sim';
import { useSimStore } from '../stores/simStore';
import type { AskedAnswers } from '../stores/simStore';

/** `prompt` with the choice last asked for, where the sim hasn't answered yet. */
export function withAskedAnswer(prompt: PromptView, asked: AskedAnswers): PromptView {
  const answer = asked[prompt.id];
  return answer === undefined ? prompt : { ...prompt, answer };
}

/** Chooses `choice` at `prompt`, and resumes a run that was only waiting on it. */
export function choose(prompt: PromptView, choice: string): void {
  const { error, send, askAnswer, releasePrompt, askedAnswers } = useSimStore.getState();
  if (error !== null) return;
  const current = withAskedAnswer(prompt, askedAnswers).answer;
  if (prompt.kind === 'fork') {
    // As on the map, choosing the ordered staircase again takes the order back.
    const route = current === choice ? null : (choice as 'usual' | 'alternate');
    askAnswer(prompt.id, route);
    send({ type: 'orderRoute', floor: readPromptId(prompt.id)?.floor as string, route });
    if (route !== null) releasePrompt(prompt.id);
    return;
  }
  if (current !== choice) {
    askAnswer(prompt.id, choice);
    send({ type: 'answerPrompt', prompt: prompt.id, choice });
  }
  releasePrompt(prompt.id);
}
