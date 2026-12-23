import { useShallow } from 'zustand/react/shallow';
import { keyHint } from '../input/keymap';
import { runKeyAction } from '../input/useKeymap';
import { Tooltip } from '../kit';
import { floorDepthOf } from '../map/follow';
import { useFollowStore } from '../stores/followStore';
import { useSimStore } from '../stores/simStore';
import { cycleSelection, useUiStore } from '../stores/uiStore';
import styles from './FollowChip.module.css';

/** A party member's slot number in the chip. */
function ChipSlot({ slot }: { slot: number }) {
  return <span className={styles.slot}>{slot}</span>;
}

/**
 * Who the map follows and on which floor (ETH-381), over the map's top-left beside the run status.
 * Clicking it selects and follows the next living adventurer, returning from Whole floor if need
 * be. Hidden, like the run status, while targeting or after a sim error.
 */
export function FollowChip() {
  const targetingActive = useUiStore((s) => s.targeting !== null);
  const selected = useUiStore((s) => s.selected);
  const wholeFloor = useUiStore((s) => s.mapCamera === 'fit');
  const error = useSimStore((s) => s.error);
  const followed = useFollowStore((s) => s.followed);
  const holding = useFollowStore((s) => s.holding);
  const data = useSimStore(
    useShallow((s) => {
      const snap = s.snapshot;
      const at = snap?.party.findIndex((m) => m.id === followed) ?? -1;
      const member = snap?.party[at];
      if (snap === null || member === undefined) return null;
      // The same answer the click gets from the keymap's "next adventurer".
      const nextId = cycleSelection(snap.party, selected ?? followed, 1);
      const nextAt = snap.party.findIndex((m) => m.id === nextId && m.alive);
      return {
        slot: at + 1,
        name: member.name,
        alive: member.alive,
        depth: floorDepthOf(member.floor, snap.floor, snap.domains.floors.deepest),
        nextSlot: nextAt + 1,
        nextName: snap.party[nextAt]?.name ?? null,
      };
    }),
  );

  if (data === null || targetingActive || error !== null) return null;

  const { slot, name, alive, depth, nextSlot, nextName } = data;
  const isSelected = selected === followed;
  const keys = keyHint({ type: 'cycleSelection', step: 1 });

  let why: string;
  if (holding) why = `${name} fell. The map moves on to a living adventurer shortly, once the run has been unpaused for a moment.`;
  else if (!alive) why = isSelected ? `You selected ${name}: the map shows where they fell.` : `${name} fell here.`;
  else if (isSelected) why = `Shown because you selected ${name}.`;
  else why = 'Picked automatically: the map stays with the party, and goes with the first to change floors.';

  let click: string;
  if (nextName === null) click = 'Everyone has fallen, so there is nobody else to follow.';
  else {
    const back = wholeFloor ? ' and go back from Whole floor to following' : '';
    click =
      nextSlot === slot
        ? `Click: select ${name} and keep following them${back}.`
        : `Click: select and follow ${nextSlot} ${nextName}, the next living adventurer${back}.`;
  }

  return (
    <Tooltip
      placement="bottom-start"
      content={
        <>
          <strong>{wholeFloor ? `The floor ${name} is on` : `Following ${name}`}</strong>
          <br />
          {why}
          <br />
          {click}
          {keys.hint && (
            <>
              <br />
              {keys.hint}
            </>
          )}
        </>
      }
    >
      <button
        type="button"
        className={styles.chip}
        data-fallen={!alive || undefined}
        aria-keyshortcuts={keys.keys || undefined}
        onClick={() => {
          runKeyAction({ type: 'cycleSelection', step: 1 });
          useUiStore.getState().setMapCamera('follow');
        }}
      >
        {alive && (wholeFloor ? 'Showing ' : 'Following ')}
        <ChipSlot slot={slot} /> {name}
        {!alive && (holding ? ' fell' : ' fell here')}
        {depth !== null && ` · Floor ${depth}`}
        {holding && ' · moving on'}
      </button>
    </Tooltip>
  );
}
