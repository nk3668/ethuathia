/** Log wording for the prompts domain's events (`src/sim/prompts/`, ETH-226). One entry per event type. */
import { BONUS_SECTIONS, ENCOUNTERS } from '../../../content';
import type { PromptEvent, PromptKind } from '../../../sim';
import type { LogTextRecord } from './types';

type About = Extract<PromptEvent, { type: 'promptClosed' }>;

/** The Reach's name, and its reward's in lower case. */
function names(section: string | undefined): { way: string; reward: string } {
  if (section === undefined || !BONUS_SECTIONS.has(section)) return { way: 'Reach', reward: 'reward' };
  const def = BONUS_SECTIONS.get(section);
  return { way: def.name, reward: ENCOUNTERS.get(def.reward).name.toLowerCase() };
}

interface KindWords {
  /** What the player has asked the party to do, after "Your choice: ". */
  asked(choice: string, way: string, reward: string, encounter?: string): string;
  /** What the party did, with the stance having had the say. */
  done(choice: string | undefined, way: string, reward: string, encounter?: string): string;
}

/** By kind, so that a new one doesn't compile without its words. */
const WORDS: Readonly<Record<PromptKind, KindWords>> = {
  fork: {
    // A fork's order logs itself (`routeOrdered`).
    asked: () => 'the party will take those stairs.',
    done: () => 'The party took the usual stairs.',
  },
  reach: {
    asked: (choice, way) => (choice === 'go' ? `the party will go into the ${way}.` : `the party will pass the ${way} by.`),
    done: (choice, way) => (choice === 'go' ? `The party went into the ${way}.` : `The party passed the ${way} by.`),
  },
  reward: {
    asked: (choice, _way, reward) => {
      if (choice === 'strike') return `strike the ${reward}.`;
      return choice === 'leave' ? `leave the ${reward} alone.` : `temper ${choice} at the ${reward}.`;
    },
    // Only a stone is credited here: the anvil logs what was tempered and why.
    done: (_choice, _way, reward) => `The party struck the ${reward}.`,
  },
  cache: {
    asked: (choice) => (choice === 'go' ? 'go for the guarded cache.' : 'steer around the guarded cache.'),
    // "Unopened" holds even where its room was the only way on.
    done: (choice) => (choice === 'go' ? 'The party went for the guarded cache.' : 'The party left the guarded cache unopened.'),
  },
  curse: {
    asked: (choice, _way, _reward, encounter) => {
      const name = encounter !== undefined && ENCOUNTERS.has(encounter) ? ENCOUNTERS.get(encounter).name.toLowerCase() : 'cursed bargain';
      return choice === 'accept' ? `accept the ${name}.` : `leave the ${name} alone.`;
    },
    done: (choice, _way, _reward, encounter) => {
      const name = encounter !== undefined && ENCOUNTERS.has(encounter) ? ENCOUNTERS.get(encounter).name.toLowerCase() : 'cursed bargain';
      return choice === 'accept' ? `The party accepted the ${name}.` : `The party left the ${name} alone.`;
    },
  },
};

function asked(e: Pick<About, 'kind' | 'section' | 'encounter'>, choice: string): string {
  const { way, reward } = names(e.section);
  return WORDS[e.kind].asked(choice, way, reward, e.encounter);
}

function done(e: About): string {
  const { way, reward } = names(e.section);
  return WORDS[e.kind].done(e.choice, way, reward, e.encounter);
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
