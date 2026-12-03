/**
 * The Prepare screen's tactics panel (ETH-196, CLAUDE.md §2 step 3 and §5.2): the party's stance
 * and formation, and for each slot that names a class its role, range, focus and habits, with
 * "Reset to class defaults". The pickers are the ones the Tactics tab uses in a run; here a
 * change is stored with the choices instead of being sent to the sim.
 */
import { DEFAULT_FORMATION, DEFAULT_STANCE } from '../../../content';
import type { AdventurerPicks } from '../../../content';
import { availableClasses, habitSlotsOf, isTacticAvailable, MAX_PARTY_SIZE, partySize, RANDOM_PICK, withoutTactics } from '../../../meta';
import type { PartyChoice, RecruitPick } from '../../../meta';
import { defaultPicks } from '../../../sim';
import { Button } from '../../kit';
import { NO_HITS } from '../../stores/optionHits';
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

export function TacticsPanel({ profile, choices, update }: PreparePanelProps) {
  const party = choices.party;
  const size = partySize(profile);
  const slots = habitSlotsOf(profile);
  const classes = availableClasses(profile);
  const isLocked = (id: string) => !isTacticAvailable(profile, id);

  const setSlot = (i: number, pick: RecruitPick) => {
    const next = Array.from({ length: Math.max(party.slots.length, i + 1) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
    next[i] = pick;
    update('party', { ...party, slots: next });
  };
  const resetAll = () => update('party', { ...party, slots: party.slots.map(withoutTactics) });
  const anyOwn = party.slots.some((p) => p.tactics !== undefined);

  return (
    <div className={tactics.root}>
      <p className={tactics.note}>
        The party&rsquo;s stance and formation, and each adventurer&rsquo;s own picks. Left alone, everyone plays their class&rsquo;s default
        build. Tactics can be swapped during the run too, in the Tactics tab.
      </p>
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
      {Array.from({ length: Math.min(size, MAX_PARTY_SIZE) }, (_, i) => {
        const pick = party.slots[i] ?? RANDOM_PICK;
        const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
        return (
          <section key={i} className={tactics.group} aria-label={`Slot ${i + 1} tactics`}>
            <h3 className={tactics.heading}>
              {i + 1} · {cls === undefined ? 'Random recruit' : cls.name}
            </h3>
            {cls === undefined ? (
              <p className={tactics.note}>Pick a class in the Party panel to set tactics. A random recruit plays their class&rsquo;s default build.</p>
            ) : (
              <PicksEditor
                name={`prepare-slot-${i}`}
                picks={slotPicks(cls.id, pick)}
                slots={slots}
                isLocked={isLocked}
                hits={NO_HITS}
                onChange={(patch) => setSlot(i, { ...pick, tactics: { ...pick.tactics, ...patch } })}
              />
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

/** The picks a slot of class `classId` plays: its own over the class's default build. */
function slotPicks(classId: string, pick: RecruitPick): AdventurerPicks {
  const base = defaultPicks(classId);
  return {
    role: pick.tactics?.role ?? base.role,
    range: pick.tactics?.range ?? base.range,
    focus: pick.tactics?.focus ?? base.focus,
    habits: pick.tactics?.habits ?? base.habits,
  };
}
