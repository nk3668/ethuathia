import { PROMPT_KIND_IDS } from '../../sim';
import type { PromptKind } from '../../sim';
import { CONTROL_GROUPS } from '../input/keymap';
import { useProfileStore } from '../stores/profileStore';
import { PROMPT_WAIT, useUiStore } from '../stores/uiStore';
import styles from './OptionsPanel.module.css';
import { HIGHLIGHT_KINDS } from './text';

const PROMPT_KINDS: Record<PromptKind, { label: string; description: string }> = {
  fork: { label: 'Route forks', description: 'Which staircase to take, once the party has read both signs.' },
  reach: { label: 'Entering a Reach', description: 'Whether to go through the gate of a Reach your guild has the chart for.' },
  reward: { label: 'A Reach’s reward', description: 'What to temper at an anvil, and whether to strike a challenge stone.' },
  cache: { label: 'Guarded caches', description: 'Whether to go for a cache or steer around its room.' },
  curse: { label: 'Cursed bargains', description: 'Whether to accept a cursed modifier found in the dungeon for a higher reward multiplier.' },
};

function waitText(seconds: number): string {
  if (seconds === PROMPT_WAIT.untilAnswered) return 'Until I decide';
  if (seconds === 0) return 'No pause';
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
}

/** The decision prompt choices (ETH-226): how long a prompt pauses the run, and which kinds ask. */
function PromptOptions() {
  const wait = useUiStore((s) => s.promptWait);
  const setWait = useUiStore((s) => s.setPromptWait);
  const byTactics = useUiStore((s) => s.promptsByTactics);
  const setAsked = useUiStore((s) => s.setPromptAsked);
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Decision prompts</legend>
      <p className={styles.hint}>
        At a few moments the game asks you to choose, with what your tactics would do marked. Unanswered, your tactics
        decide. At Max speed a prompt never pauses the run.
      </p>
      <label className={styles.controlGroup}>
        <span>
          Wait for your answer: <strong>{waitText(wait)}</strong>
        </span>
        <input
          type="range"
          min={0}
          max={PROMPT_WAIT.untilAnswered}
          step={1}
          value={wait}
          aria-label="Wait for your answer"
          aria-valuetext={waitText(wait)}
          onChange={(e) => setWait(Number(e.currentTarget.value))}
        />
        <span className={styles.description}>How long the run pauses when a prompt appears. No pause still shows the prompt.</span>
      </label>
      {PROMPT_KIND_IDS.map((kind) => (
        <div key={kind} role="radiogroup" aria-label={PROMPT_KINDS[kind].label} className={styles.controlGroup}>
          <span>
            {PROMPT_KINDS[kind].label}
            <span className={styles.description}>{PROMPT_KINDS[kind].description}</span>
          </span>
          {[true, false].map((ask) => (
            <label key={String(ask)} className={styles.choice}>
              <input type="radio" name={`prompt-${kind}`} checked={byTactics.includes(kind) !== ask} onChange={() => setAsked(kind, ask)} />
              <span>{ask ? 'Ask me' : 'Let tactics decide'}</span>
            </label>
          ))}
        </div>
      ))}
    </fieldset>
  );
}

/**
 * The Options tab: the auto-restart setting (ETH-062, kept in the profile's `settings` slice and
 * mirrored on the run summary), then the auto-pause choices (ETH-047): one checkbox per highlight
 * kind, all off by default, then the decision prompts (ETH-226). The auto-pause kinds come from the log-text entries that tag events as
 * highlights, so a new kind shows up here with no edit to this file.
 */
export function OptionsPanel() {
  const autoPause = useUiStore((s) => s.autoPause);
  const setAutoPause = useUiStore((s) => s.setAutoPause);
  const autoPauseEnabled = useUiStore((s) => s.autoPauseEnabled);
  const setAutoPauseEnabled = useUiStore((s) => s.setAutoPauseEnabled);
  const mapVfx = useUiStore((s) => s.mapVfx);
  const setMapVfx = useUiStore((s) => s.setMapVfx);
  const autoRestart = useProfileStore((s) => s.profile.settings.autoRestart);
  const updateSettings = useProfileStore((s) => s.updateSettings);
  return (
    <div className={styles.options}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Runs</legend>
        <label className={styles.choice}>
          <input type="checkbox" checked={autoRestart} onChange={(e) => updateSettings({ autoRestart: e.currentTarget.checked })} />
          <span>
            Auto-restart
            <span className={styles.description}>
              When a run ends, start the next one with the same party after a short countdown. Off: the game waits on
              the run summary until you start the next run. Saved with your profile.
            </span>
          </span>
        </label>
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Map &amp; Display</legend>
        <label className={styles.choice}>
          <input type="checkbox" checked={mapVfx} onChange={(e) => setMapVfx(e.currentTarget.checked)} />
          <span>
            Combat callouts on map
            <span className={styles.description}>
              Show floating damage/heal numbers, ranged rays, and AoE pulses over the dungeon map. Automatically suppressed at Max speed and when reduced motion is enabled.
            </span>
          </span>
        </label>
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Auto-pause</legend>
        <label className={styles.choice}>
          <input type="checkbox" checked={autoPauseEnabled} onChange={(e) => setAutoPauseEnabled(e.currentTarget.checked)} />
          <span>
            Auto-pause
            <span className={styles.description}>
              Master switch. Off: the run never pauses by itself, and the kinds below are kept for when you turn it back
              on. A display preference, so nothing is written to the run log.
            </span>
          </span>
        </label>
        <p className={styles.hint}>Pause the run and show the spot on the map when one of these happens.</p>
        {!autoPauseEnabled && (
          <p className={styles.hint} role="status">
            Auto-pause is off: the kinds below are kept but inactive.
          </p>
        )}
        {HIGHLIGHT_KINDS.length === 0 ? (
          <p className={styles.hint}>Nothing to pause on yet.</p>
        ) : (
          HIGHLIGHT_KINDS.map((kind) => (
            <label
              key={kind.id}
              className={styles.choice}
              title={kind.description}
              style={autoPauseEnabled ? undefined : { opacity: 0.5 }}
            >
              <input
                type="checkbox"
                checked={autoPause.includes(kind.id)}
                onChange={(e) => setAutoPause(kind.id, e.currentTarget.checked)}
              />
              <span>
                {kind.label}
                <span className={styles.description}>{kind.description}</span>
              </span>
            </label>
          ))
        )}
      </fieldset>
      <PromptOptions />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Controls</legend>
        <p className={styles.hint}>Keyboard shortcuts during a run (also shown with ?).</p>
        {CONTROL_GROUPS.map((group) => (
          <div key={group.title} className={styles.controlGroup}>
            <h4 className={styles.controlGroupTitle}>{group.title}</h4>
            <dl className={styles.controlsList}>
              {group.entries.map((entry) => (
                <div key={entry.keys} className={styles.controlRow}>
                  <dt>
                    <kbd className={styles.kbd}>{entry.keys}</kbd>
                  </dt>
                  <dd className={styles.controlLabel}>{entry.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </fieldset>
    </div>
  );
}
