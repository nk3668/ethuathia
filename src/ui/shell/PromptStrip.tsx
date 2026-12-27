import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ROUTE_TYPES } from '../../content';
import type { ForkRoute, ForkView, PromptView } from '../../sim';
import { choose, withAskedAnswer } from '../input/prompts';
import { chooseRoute, withAskedRoutes } from '../input/routeOrder';
import { Button, Tooltip } from '../kit';
import { signLines } from '../map/scene';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './PromptStrip.module.css';
import { contentName } from './text';

const ROUTES: readonly ForkRoute[] = ['usual', 'alternate'];

const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

function forkTooltip([usual, alternate]: ForkView['branches'], route: string): ReactNode {
  const [sign, other] = route === 'alternate' ? [alternate, usual] : [usual, alternate];
  return signLines('Stairs down', { ...sign, other }).map((line) => <div key={line}>{line}</div>);
}

interface ChoiceProps {
  pressed: boolean;
  tooltip: ReactNode;
  onChoose: () => void;
  /** A prompt's choice is a bordered button; the plain fork buttons stay quiet. */
  bordered?: boolean;
  children: ReactNode;
}

function Choice({ pressed, tooltip, onChoose, bordered = false, children }: ChoiceProps) {
  return (
    <Tooltip content={tooltip}>
      <Button
        variant={bordered ? 'secondary' : 'ghost'}
        className={bordered ? styles.choice : styles.action}
        pressed={pressed}
        // As on the map, a double-click or a held key must not choose and take it back.
        onClick={(e) => {
          if (e.detail <= 1) onChoose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.repeat) e.preventDefault();
        }}
      >
        {pressed && <span aria-hidden="true">✓ </span>}
        {children}
      </Button>
    </Tooltip>
  );
}

/** The seconds left until `until`, redrawn as they pass. Keyed on `until`, so a new wait starts its own clock. */
function SecondsLeft({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return <>{Math.max(0, Math.ceil((until - now) / 1000))}</>;
}

/** What is left of the wait, counted down in words: nothing moves. */
function Countdown({ id }: { id: string }) {
  const hold = useSimStore((s) => (s.promptHold?.ids.includes(id) === true ? s.promptHold : null));
  if (hold === null) return null;
  if (hold.until === null) return <p className={styles.note}>Paused until you decide.</p>;
  return (
    <p className={styles.note}>
      Paused. Goes on in <SecondsLeft key={hold.until} until={hold.until} /> s.
    </p>
  );
}

/** One asked prompt: its two choices, the one the party's tactics would take marked, and why. */
function Prompt({ prompt }: { prompt: PromptView }) {
  const stance = prompt.choices.find((c) => c.id === prompt.stance.choice);
  const extraFloor = prompt.kind === 'extraFloor';
  const panel = useRef<HTMLDivElement>(null);
  const lastHeld = useSimStore((s) => s.promptHold?.ids.at(-1) === prompt.id);
  useLayoutEffect(() => {
    const node = panel.current;
    const stack = node?.parentElement;
    if (!lastHeld || node === null || stack == null || stack.contains(document.activeElement)) return;
    const panelRect = node.getBoundingClientRect();
    const stackRect = stack.getBoundingClientRect();
    if (panelRect.top < stackRect.top) stack.scrollTop += panelRect.top - stackRect.top;
    else if (panelRect.bottom > stackRect.bottom) stack.scrollTop += panelRect.bottom - stackRect.bottom;
  }, [lastHeld]);

  return (
    <div ref={panel} role="region" aria-label={prompt.title} className={`${styles.strip} ${styles.prompt}`}>
      <span className={styles.title} aria-hidden="true">
        {prompt.title}
      </span>
      {prompt.choices.map((c) => (
        <Choice
          key={c.id}
          bordered
          pressed={prompt.answer === c.id}
          tooltip={prompt.forkBranches === undefined ? c.hint : forkTooltip(prompt.forkBranches, c.id)}
          onChoose={() => choose(prompt, c.id)}
        >
          {c.label}
          {c.id === prompt.stance.choice && <span className={styles.tag}>{extraFloor ? '(default)' : '(tactics)'}</span>}
        </Choice>
      ))}
      <p className={styles.note}>
        {extraFloor ? prompt.description : <>{prompt.answer === null ? 'Unanswered, your tactics decide' : 'Your tactics would choose'}: {stance?.label}. {sentence(prompt.stance.reason)}.</>}
      </p>
      <Countdown id={prompt.id} />
    </div>
  );
}

/**
 * One button for each staircase of the shown floor's fork (ETH-418), while an order can be given there and
 * no prompt is asking: the keyboard way to give one while the arrows move a possessed adventurer.
 */
function ForkButtons({ fork }: { fork: ForkView }) {
  return (
    <div role="region" aria-label="Route at the fork" className={styles.strip}>
      <span className={styles.title} aria-hidden="true">
        Route at the fork
      </span>
      {ROUTES.map((route) => {
        const sign = fork.branches[route === 'usual' ? 0 : 1];
        return (
          <Choice key={route} pressed={fork.order === route} tooltip={forkTooltip(fork.branches, route)} onChoose={() => chooseRoute(route)}>
            {contentName(sign.stratum)} · {ROUTE_TYPES.get(sign.routeType).name}
            {sign.fails !== undefined && ' · fails your contract'}
          </Choice>
        );
      })}
    </div>
  );
}

/** What a screen reader hears when a prompt comes up: once for each, never the countdown. */
function announcement(prompt: PromptView, paused: boolean): string {
  const choices = prompt.choices.map((c) => c.label).join(' or ');
  const stance = prompt.choices.find((c) => c.id === prompt.stance.choice)?.label;
  const fallback = prompt.kind === 'extraFloor' ? `${prompt.description} ${prompt.stance.reason}.` : `Your tactics choose ${stance}.`;
  return `A decision: ${prompt.title}. ${choices}. ${fallback}${paused ? ' The run is paused.' : ''}`;
}

/** The announcement of the prompts that have come up since the last one, kept while they are on screen. */
function useAnnouncement(prompts: readonly PromptView[]): string {
  const ids = prompts.map((p) => p.id).join(' ');
  const [heard, setHeard] = useState({ ids: '', said: '' });
  if (heard.ids !== ids) {
    const before = new Set(heard.ids.split(' '));
    const paused = useSimStore.getState().promptHold !== null;
    const fresh = prompts.filter((p) => !before.has(p.id)).map((p) => announcement(p, paused));
    setHeard({ ids, said: ids === '' ? '' : fresh.length > 0 ? fresh.join(' ') : heard.said });
  }
  return heard.said;
}

/**
 * The decision prompts over the map (ETH-226), and the route buttons of a fork nobody is asking about
 * (ETH-418). A kind set to “Let tactics decide” shows no prompt.
 */
export function PromptStrip() {
  // Strings, so zustand's equality check skips the render while the content is unchanged.
  const promptKey = useSimStore((s) => JSON.stringify((s.snapshot?.domains.prompts?.open ?? []).map((p) => withAskedAnswer(p, s.askedAnswers))));
  const forkKey = useSimStore((s) => JSON.stringify((s.snapshot && withAskedRoutes(s.snapshot, s.askedAnswers).floor.fork) ?? null));
  const floorId = useSimStore((s) => s.snapshot?.floor.id);
  const byTactics = useUiStore((s) => s.promptsByTactics);
  const prompts = (JSON.parse(promptKey) as PromptView[]).filter((p) => p.kind === 'extraFloor' || !byTactics.includes(p.kind));
  const fork = JSON.parse(forkKey) as ForkView | null;
  const said = useAnnouncement(prompts);

  return (
    <>
      {/* Always present, so the first prompt is announced. */}
      <div className="sr-only" aria-live="polite">
        {said}
      </div>
      {prompts.map((prompt) => (
        <Prompt key={prompt.id} prompt={prompt} />
      ))}
      {fork !== null && !prompts.some((p) => p.id === `fork:${floorId}`) && <ForkButtons fork={fork} />}
    </>
  );
}
