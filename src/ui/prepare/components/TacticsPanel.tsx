/**
 * The Prepare screen's tactics panel (ETH-196, CLAUDE.md §2 step 3 and §5.2): the party's stance
 * and formation, and for each slot that names a class its role, range, focus and habits, with
 * "Reset to class defaults". The pickers are the ones the Tactics tab uses in a run; here a
 * change is stored with the choices instead of being sent to the sim.
 */
import { DEFAULT_FORMATION, DEFAULT_STANCE, NEUTRAL_PICKS } from '../../../content';
import type { AdventurerPicks, TacticWielder } from '../../../content';
import {
  applyAdventurerBuild,
  applyPartyLoadout,
  availableClasses,
  effectiveSlotTalents,
  habitSlotsOf,
  isTacticAvailable,
  MAX_PARTY_SIZE,
  mergeAppliedSlotPicks,
  ownsTalentTrees,
  partySize,
  playablePicks,
  RANDOM_PICK,
  withoutTactics,
} from '../../../meta';
import type { AdventurerBuildId, PartyChoice, PartyLoadoutSlot, RecruitPick, TalentRanks } from '../../../meta';
import { defaultPicks } from '../../../sim';
import { Button } from '../../kit';
import { NO_HITS } from '../../stores/optionHits';
import { BuildBar } from '../../tactics/BuildBar';
import { PartyLoadoutBar } from '../../tactics/PartyLoadoutBar';
import { PartyPicks } from '../../tactics/PartyPicks';
import { PicksEditor } from '../../tactics/PicksEditor';
import tactics from '../../tactics/tactics.module.css';
import type { PreparePanelProps } from '../types';

/** `party` with the party-wide `patch` applied; a pick equal to the default is left out, so the saved choice stays small. */
function withPartyPicks(party: PartyChoice, patch: { stance?: string; formation?: string }): PartyChoice {
  const { stance: oldStance, formation: oldFormation, ...rest } = party;
  const stance = patch.stance ?? oldStance;
  const formation = patch.formation ?? oldFormation;
  return {
    ...rest,
    ...(stance === undefined || stance === DEFAULT_STANCE ? {} : { stance }),
    ...(formation === undefined || formation === DEFAULT_FORMATION ? {} : { formation }),
  };
}

export function TacticsPanel({ profile, choices, update, linkedBuilds, setLinkedBuilds, unlinkBuildSlot, activeSlot, singleSlot }: PreparePanelProps) {
  const party = choices.party;
  const size = partySize(profile);
  const slotCount = Math.min(size, MAX_PARTY_SIZE);
  const slots = habitSlotsOf(profile);
  const classes = availableClasses(profile);
  const saveTalents = ownsTalentTrees(profile);
  const isLocked = (id: string) => !isTacticAvailable(profile, id);

  const slotClasses = Array.from({ length: slotCount }, (_, i) => {
    const pick = party.slots[i] ?? RANDOM_PICK;
    return pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
  });

  const linkedBuildFor = (i: number, classId: string | undefined): AdventurerBuildId | undefined => {
    const entry = linkedBuilds.get(i);
    if (entry === undefined || classId === undefined || entry.classId !== classId) return undefined;
    return Object.hasOwn(profile.loadouts.builds, entry.buildId) ? entry.buildId : undefined;
  };

  const unlinkBuild = (id: AdventurerBuildId) => {
    setLinkedBuilds((prev) => {
      return new Map([...prev].filter(([, link]) => link.buildId !== id));
    });
  };

  /** Slot `i`'s class and talents, for class-only and talent-gated options (ETH-038); `undefined` for a random recruit. */
  const wielder = (i: number, talents: TalentRanks | undefined): TacticWielder | undefined => {
    const cls = slotClasses[i];
    return cls === undefined ? undefined : { classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, talents) };
  };

  const setSlot = (i: number, pick: RecruitPick) => {
    const next = Array.from({ length: Math.max(party.slots.length, i + 1) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
    next[i] = pick;
    update('party', { ...party, slots: next });
  };
  const resetAll = () => {
    update('party', { ...party, slots: party.slots.map(withoutTactics) });
    setLinkedBuilds((prev) => new Map([...prev].filter(([slot]) => party.slots[slot]?.tactics === undefined)));
  };
  const anyOwn = party.slots.some((p) => p.tactics !== undefined);

  const shownSlotIndices =
    singleSlot === true
      ? [Math.min(Math.max(0, activeSlot ?? 0), Math.max(0, slotCount - 1))]
      : Array.from({ length: slotCount }, (_, i) => i);

  return (
    <div className={tactics.root}>
      <p className={tactics.note}>
        The party&rsquo;s stance and formation, and each adventurer&rsquo;s own picks. Left alone, everyone plays their class&rsquo;s default
        tactics. Tactics can be swapped during the run too, in the Tactics tab.
      </p>
      <PartyLoadoutBar
        profile={profile}
        slotNames={slotClasses.map((cls, i) => (cls === undefined ? `Slot ${i + 1}` : `Slot ${i + 1} (${cls.name})`))}
        onApply={(loadout) => {
          const activeSlots = slotClasses.map((cls) => cls !== undefined);
          const applied = applyPartyLoadout(profile, loadout, {
            slotCount,
            habitSlots: slots,
            activeSlots,
            slotClasses: slotClasses.map((cls) => cls?.id),
            slotTalents: slotClasses.map((cls, i) => (cls === undefined ? undefined : effectiveSlotTalents(profile, cls.id, party.slots[i]?.talents))),
          });
          const next = Array.from({ length: Math.max(party.slots.length, applied.slots.length) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
          for (let i = 0; i < applied.slots.length; i++) {
            const slotRes = applied.slots[i];
            if (slotRes?.applied !== true) continue;
            const existing = next[i] ?? RANDOM_PICK;
            next[i] = {
              ...existing,
              tactics: mergeAppliedSlotPicks(profile, existing.tactics, slotRes.picks, wielder(i, slotRes.talents ?? existing.talents)),
              ...(slotRes.talents === undefined ? {} : { talents: slotRes.talents }),
            };
          }
          update(
            'party',
            withPartyPicks(
              { ...party, slots: next },
              {
                ...(applied.stance === undefined ? {} : { stance: applied.stance }),
                ...(applied.formation === undefined ? {} : { formation: applied.formation }),
              },
            ),
          );
          setLinkedBuilds((prev) => {
            const links = new Map(prev);
            for (let i = 0; i < applied.slots.length; i++) {
              const slotRes = applied.slots[i];
              const cls = slotClasses[i];
              if (slotRes?.applied !== true || cls === undefined) continue;
              if (slotRes.buildId !== undefined) links.set(i, { buildId: slotRes.buildId, classId: cls.id });
              else links.delete(i);
            }
            return links;
          });
          const anyRandom = applied.slots.some((_, i) => !activeSlots[i]);
          return {
            skipped: applied.skipped,
            ...(anyRandom ? { note: 'Random slots keep their class default.' } : {}),
          };
        }}
        captureCurrent={() => ({
          stance: party.stance ?? DEFAULT_STANCE,
          formation: party.formation ?? DEFAULT_FORMATION,
          slots: Array.from({ length: slotCount }, (_, i): PartyLoadoutSlot => {
            const pick = party.slots[i] ?? RANDOM_PICK;
            const cls = slotClasses[i];
            const linked = linkedBuildFor(i, cls?.id);
            if (linked !== undefined) return { kind: 'ref', buildId: linked };
            const current = cls === undefined ? NEUTRAL_PICKS : slotPicks(profile, cls.id, pick);
            return {
              kind: 'inline',
              build: {
                role: current.role,
                range: current.range,
                focus: current.focus,
                habits: [...current.habits],
                ...(cls === undefined ? {} : { classId: cls.id }),
                ...(cls === undefined || !saveTalents ? {} : { talents: effectiveSlotTalents(profile, cls.id, pick.talents) }),
              },
            };
          }),
        })}
      />
      <section className={tactics.group} aria-label="Party tactics">
        <h3 className={tactics.heading}>Party</h3>
        <PartyPicks
          name="prepare-party"
          stance={party.stance ?? DEFAULT_STANCE}
          formation={party.formation ?? DEFAULT_FORMATION}
          isLocked={isLocked}
          hits={NO_HITS}
          onChange={(patch) => update('party', withPartyPicks(party, patch))}
        />
      </section>
      {shownSlotIndices.map((i) => {
        const cls = slotClasses[i];
        const pick = party.slots[i] ?? RANDOM_PICK;
        return (
          <section key={i} className={tactics.group} aria-label={`Slot ${i + 1} tactics`}>
            <h3 className={tactics.heading}>
              {i + 1} · {cls === undefined ? 'Random recruit' : cls.name}
            </h3>
            {cls === undefined ? (
              <p className={tactics.note}>Pick a class in the Party panel to set tactics. A random recruit plays their class&rsquo;s default tactics.</p>
            ) : (
              <>
                <BuildBar
                  key={cls.id}
                  profile={profile}
                  slotLabel={`Slot ${i + 1}`}
                  linkedBuildId={linkedBuildFor(i, cls.id)}
                  updateBuild={{ classId: cls.id, onChanged: unlinkBuild }}
                  onApply={(build) => {
                    const applied = applyAdventurerBuild(profile, build, { habitSlots: slots, classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, pick.talents) });
                    setSlot(i, {
                      ...pick,
                      tactics: mergeAppliedSlotPicks(profile, pick.tactics, applied.picks, wielder(i, applied.talents ?? pick.talents)),
                      ...(applied.talents === undefined ? {} : { talents: applied.talents }),
                    });
                    setLinkedBuilds((prev) => new Map(prev).set(i, { buildId: build.id, classId: cls.id }));
                    return { skipped: applied.skipped };
                  }}
                  captureCurrent={() => ({
                    ...slotPicks(profile, cls.id, pick),
                    ...(saveTalents ? { talents: effectiveSlotTalents(profile, cls.id, pick.talents) } : {}),
                    classId: cls.id,
                  })}
                  onSaved={(rec) => setLinkedBuilds((prev) => new Map(prev).set(i, { buildId: rec.id, classId: cls.id }))}
                  onDeleted={unlinkBuild}
                />
                <PicksEditor
                  name={`prepare-slot-${i}`}
                  picks={slotPicks(profile, cls.id, pick)}
                  slots={slots}
                  who={{ classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, pick.talents) }}
                  isLocked={isLocked}
                  hits={NO_HITS}
                  onChange={(patch) => {
                    setSlot(i, { ...pick, tactics: { ...pick.tactics, ...patch } });
                    unlinkBuildSlot(i);
                  }}
                />
              </>
            )}
          </section>
        );
      })}
      <div className={tactics.actions}>
        <Button onClick={resetAll} disabledReason={anyOwn ? null : 'Every adventurer already plays their class default.'}>
          Reset to class defaults
        </Button>
      </div>
    </div>
  );
}

/** The picks a slot of class `classId` plays: its own playable picks over the class's default build. */
function slotPicks(profile: PreparePanelProps['profile'], classId: string, pick: RecruitPick): AdventurerPicks {
  const base = defaultPicks(classId);
  const owned = playablePicks(profile, pick.tactics, { classId, talents: effectiveSlotTalents(profile, classId, pick.talents) });
  return {
    role: owned?.role ?? base.role,
    range: owned?.range ?? base.range,
    focus: owned?.focus ?? base.focus,
    habits: owned?.habits ?? base.habits,
  };
}
