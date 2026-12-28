/**
 * The prompts domain (ETH-226, docs/ARCHITECTURE.md "Decision prompts"): the moments at which the
 * game offers the watching player a choice. Listed last, so its step end sees what every other
 * domain did. The sim knows nothing of real time: how long a host waits is the host's and the UI's.
 */
import type { SimDomain } from '../domain';
import type { PromptsState } from './answers';
import { PROMPT_COMMANDS, promptsStepEnd, promptViews } from './rules';
import type { AnswerPromptCommand, PromptEvent, PromptView } from './rules';

export interface PromptsConfig {
  /** Decision prompts open in this run, as Prepare has them. Left out, none do. */
  prompts?: boolean;
}

export interface PromptsSnapshot {
  /** The prompts on screen now, oldest first. */
  open: PromptView[];
}

export interface PromptsTypes {
  event: PromptEvent;
  request: never;
  command: AnswerPromptCommand;
  state: PromptsState;
  snapshot: PromptsSnapshot;
}

export const PROMPTS_DOMAIN: SimDomain<PromptsTypes> = {
  actions: {},
  commands: PROMPT_COMMANDS,
  init: () => ({}),
  snapshot: ({ state }) => ({ open: promptViews(state) }),
  stepEnd: promptsStepEnd,
};
