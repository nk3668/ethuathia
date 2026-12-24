import { DEFAULT_FORMATION, DEFAULT_STANCE } from '../../content';
import { applyPartyLoadout } from '../../meta';
import type { PartyLoadoutSlot } from '../../meta';
import { defaultPicks } from '../../sim';
import { Button } from '../kit';
import { PartyLoadoutBar } from './PartyLoadoutBar';
import { PartyPicks } from './PartyPicks';
import { tacticsFields, useTactics } from './useTactics';
import type { BuildLinks } from './useTactics';
import styles from './tactics.module.css';

/**
 * The party's half of the tactics controls (ETH-196, CLAUDE.md §5.2, docs/VISUAL-DESIGN.md §5.1):
 * the loadout, stance and formation. A change is sent as `setTactics` and shows on the next
 * decision. The pickers show what the snapshot says, never a guess.
 */
export function PartyTactics({ links }: { links: BuildLinks }) {
  const { profile, runActive, slots, hits, send, members, isLocked, saveTalents, setAdventurer } = useTactics();
  const [linkedBuilds, setLinkedBuilds] = links;
  const lead = members.find((m) => m.tactics !== null)?.tactics ?? null;
  const setParty = (patch: { stance?: string; formation?: string }) => send({ type: 'setTactics', ...patch });

  return (
    <>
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
    </>
  );
}

/** Puts every living adventurer back on their class default build; the stance and formation stay. */
export function ResetTactics({ links }: { links: BuildLinks }) {
  const { send, members } = useTactics();
  const [, setLinkedBuilds] = links;
  return (
    <div className={styles.actions}>
      <Button
        onClick={() => {
          for (const m of members) if (m.alive && m.tactics !== null) send({ type: 'setTactics', actor: m.id, ...tacticsFields(defaultPicks(m.classId)) });
          setLinkedBuilds(new Map());
        }}
      >
        Reset to class defaults
      </Button>
    </div>
  );
}
