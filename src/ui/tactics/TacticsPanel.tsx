import { useMemo } from 'react';
import { CLASSES, DEFAULT_FORMATION, DEFAULT_STANCE, MAX_HABITS } from '../../content';
import type { AdventurerPicks } from '../../content';
import { isTacticAvailable } from '../../meta';
import { defaultPicks } from '../../sim';
import type { EntityId, TacticPicks } from '../../sim';
import type { IntentView } from './intentText';
import { Button } from '../kit';
import { contentName } from '../shell/text';
import { useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { intentView } from './intentText';
import { PartyPicks } from './PartyPicks';
import { PicksEditor } from './PicksEditor';
import styles from './tactics.module.css';

interface MemberRow {
  id: EntityId;
  name: string;
  classId: string;
  alive: boolean;
  tactics: TacticPicks | null;
  intent: IntentView | null;
}

/**
 * The members as the panel needs them. The selector returns one string, so the panel only
 * re-renders when a pick or an intent changes, not on every step.
 */
function useMembers(): MemberRow[] {
  const key = useSimStore((s) =>
    JSON.stringify(
      (s.snapshot?.party ?? []).map((m): MemberRow => ({
        id: m.id,
        name: m.name,
        classId: m.classId,
        alive: m.alive,
        tactics: m.tactics,
        intent: m.intent === null ? null : intentView(m.intent),
      })),
    ),
  );
  return useMemo(() => JSON.parse(key) as MemberRow[], [key]);
}

/** The adventurer-scope `setTactics` fields of `picks` (never the party stance or formation), with a mutable copy of the habits. */
function tacticsFields(picks: Partial<AdventurerPicks>) {
  const { role, range, focus, habits } = picks;
  return {
    ...(role === undefined ? {} : { role }),
    ...(range === undefined ? {} : { range }),
    ...(focus === undefined ? {} : { focus }),
    ...(habits === undefined ? {} : { habits: [...habits] }),
  };
}

/**
 * The Tactics tab (ETH-196, CLAUDE.md §5.2, docs/VISUAL-DESIGN.md §5.1): the party's stance and
 * formation, then one block per adventurer with role, range, focus and habits. A change is sent
 * as `setTactics` and shows on that adventurer's next decision; nothing here switches tactics by
 * itself. The pickers show what the snapshot says, never a guess.
 */
export function TacticsPanel() {
  const profile = useProfileStore((s) => s.profile);
  const screen = useRunStore((s) => s.screen);
  const hasRun = useSimStore((s) => s.snapshot !== null);
  const slots = useSimStore((s) => s.snapshot?.habitSlots ?? MAX_HABITS);
  const hits = useSimStore((s) => s.optionHits);
  const send = useSimStore((s) => s.send);
  const members = useMembers();
  const isLocked = (id: string) => !isTacticAvailable(profile, id);

  if (screen === 'prepare' || !hasRun || members.length === 0) {
    return (
      <p className={styles.note}>
        Tactics are picked here once a run is going, and swapped freely during it. Set the first picks for the next run on the Prepare
        screen, under Loadout &amp; tactics.
      </p>
    );
  }

  const lead = members.find((m) => m.tactics !== null)?.tactics ?? null;
  const setParty = (patch: { stance?: string; formation?: string }) => send({ type: 'setTactics', ...patch });
  const setAdventurer = (actor: EntityId, patch: Partial<AdventurerPicks>) =>
    send({ type: 'setTactics', actor, ...tacticsFields(patch) });
  const resetAll = () => {
    for (const m of members) if (m.alive && m.tactics !== null) send({ type: 'setTactics', actor: m.id, ...tacticsFields(defaultPicks(m.classId)) });
  };

  return (
    <div className={styles.root} data-testid="tactics-panel">
      <p className={styles.note}>A change shows on each adventurer&rsquo;s next decision. Nothing here switches by itself.</p>
      {lead !== null && (
        <section className={styles.group} aria-label="Party tactics">
          <h3 className={styles.heading}>Party</h3>
          <PartyPicks
            name="tactics-party"
            stance={lead.stance ?? DEFAULT_STANCE}
            formation={lead.formation ?? DEFAULT_FORMATION}
            isLocked={isLocked}
            hits={hits}
            onChange={setParty}
          />
        </section>
      )}
      {members.map((m) => {
        const picks = m.tactics;
        const className = CLASSES.has(m.classId) ? CLASSES.get(m.classId).name : contentName(m.classId);
        return (
          <section key={m.id} className={styles.group} data-dead={!m.alive || undefined} aria-label={`${m.name} tactics`}>
            <h3 className={styles.heading}>
              {m.name} · {className}
              {!m.alive && ' (fallen)'}
            </h3>
            {picks === null ? (
              <p className={styles.note}>No tactics to pick.</p>
            ) : (
              <>
                <PicksEditor
                  name={`tactics-${m.id}`}
                  picks={picks}
                  slots={slots}
                  isLocked={isLocked}
                  hits={hits}
                  disabled={!m.alive}
                  onChange={(patch) => setAdventurer(m.id, patch)}
                />
                {m.alive && (
                  <p className={styles.now}>
                    now: <strong>{m.intent === null ? 'getting ready' : m.intent.text}</strong>
                    {m.intent !== null && ` · ${m.intent.via}`}
                  </p>
                )}
              </>
            )}
          </section>
        );
      })}
      <div className={styles.actions}>
        <Button onClick={resetAll}>Reset to class defaults</Button>
      </div>
    </div>
  );
}
