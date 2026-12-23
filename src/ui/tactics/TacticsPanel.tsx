import { useMemo, useState } from 'react';
import { CLASSES, DEFAULT_FORMATION, DEFAULT_STANCE, MAX_HABITS } from '../../content';
import type { AdventurerPicks } from '../../content';
import { applyAdventurerBuild, applyPartyLoadout, isTacticAvailable, ownsTalentTrees } from '../../meta';
import type { AdventurerBuildId, PartyLoadoutSlot } from '../../meta';
import { defaultPicks } from '../../sim';
import type { EntityId, TacticPicks } from '../../sim';
import type { IntentView } from './intentText';
import { Button } from '../kit';
import { SlotBadge } from '../shell/SlotBadge';
import { contentName } from '../shell/text';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive, useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { BuildBar } from './BuildBar';
import { intentView } from './intentText';
import { PartyLoadoutBar } from './PartyLoadoutBar';
import { PartyPicks } from './PartyPicks';
import { PicksEditor } from './PicksEditor';
import styles from './tactics.module.css';

interface MemberRow {
  id: EntityId;
  name: string;
  classId: string;
  alive: boolean;
  tactics: TacticPicks | null;
  talents: Record<string, number>;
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
        talents: m.talents,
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
  const runActive = useRunActive();
  const hasRun = useSimStore((s) => s.snapshot !== null);
  const slots = useSimStore((s) => s.snapshot?.habitSlots ?? MAX_HABITS);
  const hits = useSimStore((s) => s.optionHits);
  const send = useSimStore((s) => s.send);
  const members = useMembers();
  const [linkedBuilds, setLinkedBuilds] = useState<ReadonlyMap<EntityId, AdventurerBuildId>>(() => new Map());
  const isLocked = (id: string) => !isTacticAvailable(profile, id);
  const saveTalents = ownsTalentTrees(profile);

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
  const unlinkActor = (actor: EntityId) => {
    setLinkedBuilds((prev) => {
      if (!prev.has(actor)) return prev;
      const next = new Map(prev);
      next.delete(actor);
      return next;
    });
  };
  const resetAll = () => {
    for (const m of members) if (m.alive && m.tactics !== null) send({ type: 'setTactics', actor: m.id, ...tacticsFields(defaultPicks(m.classId)) });
    setLinkedBuilds(new Map());
  };

  return (
    <div className={styles.root} data-testid="tactics-panel">
      <p className={styles.note}>A change shows on each adventurer&rsquo;s next decision. Nothing here switches by itself.</p>
      <PartyLoadoutBar
        profile={profile}
        disabled={!runActive}
        disabledReason={runActive ? null : 'The run has ended; apply loadouts between runs or while a run is going.'}
        slotNames={members.map((m) => m.name)}
        onApply={(loadout) => {
          const applied = applyPartyLoadout(profile, loadout, {
            slotCount: members.length,
            habitSlots: slots,
            activeSlots: members.map((m) => m.alive && m.tactics !== null),
            slotClasses: members.map((m) => m.classId),
            slotTalents: members.map((m) => m.talents),
            allowTalents: false,
          });
          if (applied.stance !== undefined || applied.formation !== undefined) {
            setParty({
              ...(applied.stance === undefined ? {} : { stance: applied.stance }),
              ...(applied.formation === undefined ? {} : { formation: applied.formation }),
            });
          }
          members.forEach((m, i) => {
            const slotRes = applied.slots[i];
            if (slotRes?.applied === true) setAdventurer(m.id, slotRes.picks);
          });
          setLinkedBuilds((prev) => {
            const next = new Map(prev);
            members.forEach((m, i) => {
              const slotRes = applied.slots[i];
              if (slotRes?.applied !== true) return;
              if (slotRes.buildId !== undefined) next.set(m.id, slotRes.buildId);
              else next.delete(m.id);
            });
            return next;
          });
          return { skipped: applied.skipped };
        }}
        captureCurrent={() => ({
          stance: lead?.stance ?? DEFAULT_STANCE,
          formation: lead?.formation ?? DEFAULT_FORMATION,
          slots: members.map((m): PartyLoadoutSlot => {
            const linked = linkedBuilds.get(m.id);
            if (linked !== undefined && Object.hasOwn(profile.loadouts.builds, linked)) {
              return { kind: 'ref', buildId: linked };
            }
            const current = m.tactics ?? defaultPicks(m.classId);
            return {
              kind: 'inline',
              build: {
                role: current.role,
                range: current.range,
                focus: current.focus,
                habits: [...current.habits],
                ...(!saveTalents && Object.keys(m.talents).length === 0 ? {} : { talents: m.talents }),
                classId: m.classId,
              },
            };
          }),
        })}
      />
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
      {members.map((m, i) => {
        const picks = m.tactics;
        const className = CLASSES.has(m.classId) ? CLASSES.get(m.classId).name : contentName(m.classId);
        const buildDisabledReason = !runActive
          ? 'The run has ended.'
          : !m.alive
            ? 'Fallen adventurers cannot change tactics.'
            : null;
        return (
          <section key={m.id} className={styles.group} data-dead={!m.alive || undefined} aria-label={`${m.name} tactics`}>
            <h3 className={styles.heading}>
              <SlotBadge slot={i + 1} /> {m.name} · {className}
              {!m.alive && ' (fallen)'}
            </h3>
            {picks === null ? (
              <p className={styles.note}>No tactics to pick.</p>
            ) : (
              <>
                <BuildBar
                  profile={profile}
                  slotLabel={m.name}
                  linkedBuildId={linkedBuilds.get(m.id)}
                  disabled={!runActive || !m.alive}
                  disabledReason={buildDisabledReason}
                  onApply={(build) => {
                    const applied = applyAdventurerBuild(profile, build, { habitSlots: slots, classId: m.classId, talents: m.talents, allowTalents: false });
                    setAdventurer(m.id, applied.picks);
                    setLinkedBuilds((prev) => new Map(prev).set(m.id, build.id));
                    return { skipped: applied.skipped };
                  }}
                  captureCurrent={() => ({
                    role: picks.role,
                    range: picks.range,
                    focus: picks.focus,
                    habits: [...picks.habits],
                    ...(!saveTalents && Object.keys(m.talents).length === 0 ? {} : { talents: m.talents }),
                    classId: m.classId,
                  })}
                  onSaved={(rec) => setLinkedBuilds((prev) => new Map(prev).set(m.id, rec.id))}
                  onDeleted={(id) =>
                    setLinkedBuilds((prev) => {
                      const next = new Map(prev);
                      for (const [k, v] of next) {
                        if (v === id) next.delete(k);
                      }
                      return next;
                    })
                  }
                />
                <PicksEditor
                  name={`tactics-${m.id}`}
                  who={{ classId: m.classId, talents: m.talents }}
                  picks={picks}
                  slots={slots}
                  isLocked={isLocked}
                  hits={hits}
                  disabled={!m.alive}
                  onChange={(patch) => {
                    setAdventurer(m.id, patch);
                    unlinkActor(m.id);
                  }}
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
