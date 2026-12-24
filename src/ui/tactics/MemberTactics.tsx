import { applyAdventurerBuild } from '../../meta';
import type { EntityId } from '../../sim';
import { BuildBar } from './BuildBar';
import { PicksEditor } from './PicksEditor';
import { useTactics } from './useTactics';
import type { BuildLinks } from './useTactics';
import styles from './tactics.module.css';

/**
 * One adventurer's half of the tactics controls (ETH-196): their saved builds, role, range, focus
 * and habits, and what they are doing now.
 */
export function MemberTactics({ id, links }: { id: EntityId; links: BuildLinks }) {
  const { profile, runActive, slots, hits, members, isLocked, saveTalents, setAdventurer } = useTactics();
  const [linkedBuilds, setLinkedBuilds] = links;
  const m = members.find((member) => member.id === id);
  if (m === undefined) return null;
  const picks = m.tactics;
  const buildDisabledReason = !runActive ? 'The run has ended.' : !m.alive ? 'Fallen adventurers cannot change tactics.' : null;
  const unlink = () => {
    setLinkedBuilds((prev) => {
      if (!prev.has(m.id)) return prev;
      const next = new Map(prev);
      next.delete(m.id);
      return next;
    });
  };

  return (
    <section className={styles.group} data-dead={!m.alive || undefined} aria-label={`${m.name} tactics`}>
      {picks === null ? (
        <p className={styles.note}>No tactics to pick.</p>
      ) : (
        <>
          <p className={styles.note}>A change shows on their next decision. Nothing here switches by itself.</p>
          <BuildBar
            key={m.id}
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
            onDeleted={(deleted) =>
              setLinkedBuilds((prev) => {
                const next = new Map(prev);
                for (const [k, v] of next) {
                  if (v === deleted) next.delete(k);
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
              unlink();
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
}
