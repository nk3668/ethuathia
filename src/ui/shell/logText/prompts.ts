/** Log wording for the prompts domain's events (`src/sim/prompts/`, ETH-226). One entry per event type. */
import { BONUS_SECTIONS, ENCOUNTERS } from '../../../content';
import type { PromptEvent } from '../../../sim';
import type { LogTextRecord } from './types';

type About = Extract<PromptEvent, { type: 'promptClosed' }>;

/** The Reach's name, and its reward's in lower case. */
function names(section: string | undefined): { way: string; reward: string } {
  if (section === undefined || !BONUS_SECTIONS.has(section)) return { way: 'Reach', reward: 'reward' };
  const def = BONUS_SECTIONS.get(section);
  return { way: def.name, reward: ENCOUNTERS.get(def.reward).name.toLowerCase() };
}

/** What the player has asked the party to do, after "Your choice: ". */
function asked(e: Pick<About, 'kind' | 'section'>, choice: string): string {
  const { way, reward } = names(e.section);
  if (e.kind === 'reach') return choice === 'go' ? `the party will go into the ${way}.` : `the party will pass the ${way} by.`;
  if (e.kind === 'cache') return choice === 'go' ? 'go for the guarded cache.' : 'steer around the guarded cache.';
  if (choice === 'strike') return `strike the ${reward}.`;
  if (choice === 'leave') return `leave the ${reward} alone.`;
  return `temper ${choice} at the ${reward}.`;
}

/** What the party did, with the stance having had the say. */
function done(e: About): string {
  const { way, reward } = names(e.section);
  if (e.kind === 'reach') return e.choice === 'go' ? `The party went into the ${way}.` : `The party passed the ${way} by.`;
  if (e.kind === 'cache') return e.choice === 'go' ? 'The party went for the guarded cache.' : 'The party steered around the guarded cache.';
  if (e.kind === 'fork') return 'The party took the usual stairs.';
  return `The party struck the ${reward}.`;
}

/** A reason as a sentence of its own. */
const sentence = (reason: string): string => `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;

export const PROMPTS_LOG_TEXT: LogTextRecord<PromptEvent> = {
  // The prompt over the map says it while it stands.
  promptOpened: { category: 'discovery', quiet: true, text: () => 'The party waits on a choice.' },
  promptAnswered: {
    category: 'discovery',
    text: (e) => `Your choice: ${asked(e, e.choice)}`,
  },
  promptClosed: {
    category: 'discovery',
    // Said elsewhere, or by your own choice: nothing to add.
    quietWhen: (e) => e.reason === undefined,
    text: (e) => (e.reason === undefined ? done(e) : `${done(e)} ${sentence(e.reason)}`),
  },
};
