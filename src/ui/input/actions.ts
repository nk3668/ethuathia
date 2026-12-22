/**
 * Shared possessed action triggers and target confirmation (ETH-206), called by both keyboard
 * shortcuts (`useKeymap.ts`) and UI buttons (`PartyAbilities.tsx`, `PartyPack.tsx`,
 * `PossessedStrip.tsx`, `TargetingHud.tsx`).
 */
import type { Pos } from '../../core';
import { ABILITIES, THROW_RANGE } from '../../content';
import type { Command, Snapshot } from '../../sim';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { evaluateCursor } from './targetEval';
import { actorSightSet, fallenBodiesIn, initialCursor } from './targetSight';
import { abilityBlocker, activeAbilities, isThrowOrder, shootInfo, throwableEntries } from './targeting';
import type { TargetMode, TargetingSource, TargetingState } from './targeting';

export interface HotkeyRef {
  code: string;
  shift?: boolean;
}

function possessedMemberView(snap: Snapshot | null) {
  return snap?.party.find((m) => m.possessed && m.alive) ?? null;
}

/** Orders a living, non-possessed adventurer to throw the pack item at `packIndex` (ETH-246): `target` is an enemy picked on the map; left out, the nearest one in sight (held until there is one). */
export function sendThrowOrder(actor: number, packIndex: number, target?: number): void {
  useSimStore.getState().send({ type: 'orderGear', actor, order: 'throw', index: packIndex, ...(target === undefined ? {} : { target }) } as unknown as Command);
}

/** Opens the map picker for a throw order to `memberId` (not possessed): a click on an enemy sends the order (ETH-246). */
export function triggerThrowOrder(memberId: number, packIndex: number): void {
  const snap = useSimStore.getState().snapshot;
  const ui = useUiStore.getState();
  const member = snap?.party.find((m) => m.id === memberId && m.alive && !m.possessed);
  if (snap === null || member === undefined) return;
  const chosen = throwableEntries(snap, member.id).find((e) => e.index === packIndex);
  if (chosen === undefined) {
    ui.setActionNotice('That item cannot be thrown');
    return;
  }
  openTargeting(snap, member.id, { kind: 'throw', packIndex: chosen.index, itemDef: chosen.item.def, itemName: chosen.item.name, order: { who: member.name } }, 'enemy', THROW_RANGE, 0);
}

function openTargeting(
  snap: Snapshot,
  memberId: number,
  source: TargetingSource,
  mode: TargetMode,
  range: number,
  radius: number,
  hotkey?: HotkeyRef,
): void {
  const member = snap.party.find((m) => m.id === memberId);
  if (member === undefined) return;
  const base: Omit<TargetingState, 'cursor'> = {
    actor: memberId,
    floor: member.floor,
    source,
    mode,
    range,
    radius,
    ...(hotkey === undefined ? {} : { hotkey }),
  };
  const cursor = snap.floor.id === member.floor ? initialCursor(snap, base) : member.pos;
  useUiStore.getState().startTargeting({ ...base, cursor });
}

/** Triggers casting or targeting for `abilityId` on the currently possessed adventurer. */
export function triggerAbility(abilityId: string, slot?: number, hotkey?: HotkeyRef): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  const snap = sim.snapshot;
  const member = possessedMemberView(snap);
  if (snap === null || member === null) return;

  const view = member.abilities.find((a) => a.id === abilityId);
  if (view === undefined || !ABILITIES.has(abilityId)) {
    ui.setActionNotice('That ability is not available');
    return;
  }
  const blocker = abilityBlocker(view);
  if (blocker !== null) {
    ui.setActionNotice(blocker);
    return;
  }

  const def = ABILITIES.get(abilityId);
  const target = def.target ?? 'self';
  if (target === 'self') {
    ui.cancelTargeting();
    ui.closePalette();
    ui.setActionNotice(null);
    sim.send({ type: 'playerAction', actor: member.id, action: { id: 'cast', ability: abilityId } });
    return;
  }

  const source: TargetingSource = { kind: 'cast', abilityId, ...(slot === undefined ? {} : { slot }) };
  if (target === 'alliesAround' || target === 'enemiesAround') {
    openTargeting(snap, member.id, source, 'areaSelf', 0, view.radius, hotkey);
    return;
  }

  if (target === 'fallenAlly' && fallenBodiesIn(snap, member, view.range, actorSightSet(snap, member.id)).length === 0) {
    ui.setActionNotice(`No fallen ally within ${view.range} ${view.range === 1 ? 'tile' : 'tiles'} to call back`);
    return;
  }

  openTargeting(snap, member.id, source, target, view.range, view.radius, hotkey);
}

/** Triggers the active ability at 0-based slot `slot` on the possessed adventurer (`Shift+1`..`Shift+9`). */
export function triggerCastSlot(slot: number, hotkey?: HotkeyRef): void {
  const snap = useSimStore.getState().snapshot;
  const member = possessedMemberView(snap);
  if (snap === null || member === null) return;
  const active = activeAbilities(member);
  const view = active[slot];
  if (view === undefined) {
    useUiStore.getState().setActionNotice(`No ability in slot ${slot + 1}`);
    return;
  }
  triggerAbility(view.id, slot, hotkey);
}

/** Opens the ability palette (`M`) for the currently possessed adventurer. */
export function triggerAbilityPalette(): void {
  const snap = useSimStore.getState().snapshot;
  const ui = useUiStore.getState();
  const member = possessedMemberView(snap);
  if (snap === null || member === null) return;
  if (activeAbilities(member).length === 0) {
    ui.setActionNotice(`${member.name} has no active abilities`);
    return;
  }
  ui.openPalette({ kind: 'abilities', actor: member.id, selectedIndex: 0 });
}

/**
 * Uses the encounter in reach with the possessed adventurer (`F`, ETH-116): one with several
 * choices opens the choice picker, anything else is used at once.
 */
export function triggerInteract(): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  const member = possessedMemberView(sim.snapshot);
  if (member === null) return;
  if (sim.snapshot?.domains.floors.interact?.[member.id] !== undefined) {
    ui.openPalette({ kind: 'interact', actor: member.id, selectedIndex: 0 });
    return;
  }
  sim.send({ type: 'playerAction', actor: member.id, action: { id: 'interact' } });
}

/** Takes choice `index` of the picker for the possessed adventurer; one it can't take says why instead. */
export function triggerChoice(index: number): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  const member = possessedMemberView(sim.snapshot);
  if (member === null) return;
  const view = sim.snapshot?.domains.floors.interact?.[member.id];
  const choice = view?.choices[index];
  if (view === undefined || choice === undefined) return;
  ui.closePalette();
  if (choice.blocker !== undefined) {
    ui.setActionNotice(choice.blocker);
    return;
  }
  ui.setActionNotice(null);
  sim.send({ type: 'playerAction', actor: member.id, action: { id: 'interact', choice: choice.id, pos: { ...view.pos } } });
}

/** Opens the ranged `shoot` target picker (`R`) for the currently possessed adventurer. */
export function triggerShoot(hotkey?: HotkeyRef): void {
  const snap = useSimStore.getState().snapshot;
  const ui = useUiStore.getState();
  const member = possessedMemberView(snap);
  if (snap === null || member === null) return;
  const info = shootInfo(snap, member);
  if (!info.ok) {
    ui.setActionNotice(info.reason);
    return;
  }
  openTargeting(
    snap,
    member.id,
    { kind: 'shoot', weaponDef: info.weaponDef, weaponName: info.weaponName },
    'enemy',
    info.range,
    0,
    hotkey,
  );
}

/** Opens the `throw` target picker (or flask chooser when carrying 2+ stacks) for the possessed adventurer (`T`). */
export function triggerThrow(packIndex?: number, hotkey?: HotkeyRef): void {
  const snap = useSimStore.getState().snapshot;
  const ui = useUiStore.getState();
  const member = possessedMemberView(snap);
  if (snap === null || member === null) return;
  const entries = throwableEntries(snap, member.id);

  if (packIndex !== undefined) {
    const chosen = entries.find((e) => e.index === packIndex);
    if (chosen === undefined) {
      ui.setActionNotice('That item cannot be thrown');
      return;
    }
    openTargeting(
      snap,
      member.id,
      { kind: 'throw', packIndex: chosen.index, itemDef: chosen.item.def, itemName: chosen.item.name },
      'enemy',
      THROW_RANGE,
      0,
      hotkey,
    );
    return;
  }

  if (entries.length === 0) {
    ui.setActionNotice('No thrown flasks in pack');
    return;
  }
  if (entries.length === 1) {
    const only = entries[0];
    if (only === undefined) return;
    openTargeting(
      snap,
      member.id,
      { kind: 'throw', packIndex: only.index, itemDef: only.item.def, itemName: only.item.name },
      'enemy',
      THROW_RANGE,
      0,
      hotkey,
    );
    return;
  }
  ui.openPalette({ kind: 'throw', actor: member.id, selectedIndex: 0 });
}

/** Confirms the current preview. A map click can move the cursor for an aimed action. */
export function confirmTargeting(overrideCursor?: Pos): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  const snap = sim.snapshot;
  const targeting = ui.targeting;
  if (snap === null || targeting === null || snap.floor.id !== targeting.floor) return;

  const aimedCursor = targeting.mode === 'areaSelf' ? undefined : overrideCursor;
  if (aimedCursor !== undefined) ui.moveTargetCursor(aimedCursor);
  const result = evaluateCursor(snap, targeting, aimedCursor ?? targeting.cursor);
  if (!result.valid || result.request === undefined) {
    ui.setActionNotice(result.reason ?? 'Invalid target');
    return;
  }
  if (isThrowOrder(targeting.source) && result.request.id === 'throw') {
    sendThrowOrder(targeting.actor, targeting.source.packIndex, (result.request as { target: number }).target);
  } else {
    sim.send({ type: 'playerAction', actor: targeting.actor, action: result.request });
  }
  ui.cancelTargeting();
  ui.setActionNotice(null);
}
