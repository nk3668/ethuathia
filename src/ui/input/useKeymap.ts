import { useEffect } from 'react';
import type { Pos } from '../../core';
import type { EntityId, Snapshot } from '../../sim';
import { useFollowStore } from '../stores/followStore';
import { isRunActive, useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { cycleSelection, useUiStore } from '../stores/uiStore';
import {
  confirmTargeting,
  triggerAbility,
  triggerAbilityPalette,
  triggerCastSlot,
  triggerChoice,
  triggerInteract,
  triggerShoot,
  triggerThrow,
} from './actions';
import { bindingFor, KEYMAP, takesText } from './keymap';
import type { KeyAction, KeyBinding } from './keymap';
import { cycleTarget } from './targetSight';
import { activeAbilities, isThrowOrder, throwableEntries } from './targeting';

const HELP_KEY = '?';

/** What the keys still do with a menu window over the run: the pace, and the keyboard help. */
const OVER_WINDOW: ReadonlySet<KeyAction['type']> = new Set(['togglePause', 'setSpeed', 'toggleHelp']);

/** The keys that change the run's speed; they act only during a run. */
const PACE_KEYS: ReadonlySet<KeyAction['type']> = new Set(['togglePause', 'setSpeed']);

/** The living adventurer the player possesses (ETH-066), or `null`. */
export function possessedId(snapshot: Snapshot | null): EntityId | null {
  return snapshot?.party.find((m) => m.possessed && m.alive)?.id ?? null;
}

/**
 * Possesses the selected adventurer (or, with none, the one the map follows, else the first
 * living one, which is then selected), or releases the one possessed (ETH-066). Possessing selects the adventurer, so the map follows it.
 */
export function togglePossession(): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  const snapshot = sim.snapshot;
  if (snapshot === null) return;
  const possessed = possessedId(snapshot);
  const selected = snapshot.party.find((m) => m.id === ui.selected && m.alive);
  const releasing = possessed !== null && (selected === undefined || selected.id === possessed);
  const followedId = useFollowStore.getState().followed;
  const living = snapshot.party.filter((m) => m.alive);
  const fallback = living.find((m) => m.id === followedId) ?? living[0];
  const actor = releasing ? possessed : (selected ?? fallback)?.id;
  if (actor === undefined) return;
  const { targeting } = ui;
  if (targeting !== null && (!isThrowOrder(targeting.source) || targeting.actor === actor)) {
    ui.cancelTargeting();
  }
  ui.closePalette();
  ui.setActionNotice(null);
  if (!releasing) ui.select(actor);
  sim.send({ type: releasing ? 'release' : 'possess', actor });
}

/**
 * Carries out a keymap action. The speed actions go to the sim through `simStore`; cycling the
 * selection changes `uiStore` only; possession and the possessed adventurer's actions are sent to
 * the sim as commands.
 */
export function runKeyAction(action: KeyAction, hotkey?: { code: string; shift?: boolean }): void {
  const sim = useSimStore.getState();
  const ui = useUiStore.getState();
  switch (action.type) {
    case 'togglePause':
      sim.togglePause();
      break;
    case 'stepOnce':
      sim.stepOnce();
      break;
    case 'toggleSidePanel':
      ui.setSidePanelCollapsed(!ui.sidePanelCollapsed);
      break;
    case 'toggleLog':
      ui.setLogCollapsed(!ui.logCollapsed);
      break;
    case 'setSpeed':
      sim.setSpeed(action.speed);
      break;
    case 'cycleSelection': {
      // The map's follow camera and the party cards both move with `selected`. With nobody
      // selected, next and previous count from the adventurer the map follows (ETH-381).
      ui.select(cycleSelection(sim.snapshot?.party ?? [], ui.selected ?? useFollowStore.getState().followed, action.step));
      break;
    }
    case 'togglePossession':
      togglePossession();
      break;
    case 'castSlot':
      triggerCastSlot(action.slot, hotkey);
      break;
    case 'openAbilityPalette':
      triggerAbilityPalette();
      break;
    case 'startShoot':
      triggerShoot(hotkey);
      break;
    case 'startThrow':
      triggerThrow(undefined, hotkey);
      break;
    case 'toggleHelp':
      ui.setHelpOpen(!ui.helpOpen);
      break;
    case 'act': {
      // Using an encounter may need a choice first (ETH-116).
      if (action.action.id === 'interact' && action.action.choice === undefined) {
        ui.setActionNotice(null);
        triggerInteract();
        break;
      }
      const actor = possessedId(sim.snapshot);
      if (actor !== null) {
        ui.setActionNotice(null);
        sim.send({ type: 'playerAction', actor, action: action.action });
      }
      break;
    }
  }
}

const CURSOR_STEPS: Readonly<Record<string, Pos>> = {
  KeyW: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 },
  KeyS: { x: 0, y: 1 },
  KeyD: { x: 1, y: 0 },
  KeyQ: { x: -1, y: -1 },
  KeyE: { x: 1, y: -1 },
  KeyZ: { x: -1, y: 1 },
  KeyC: { x: 1, y: 1 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  Numpad8: { x: 0, y: -1 },
  Numpad9: { x: 1, y: -1 },
  Numpad6: { x: 1, y: 0 },
  Numpad3: { x: 1, y: 1 },
  Numpad2: { x: 0, y: 1 },
  Numpad1: { x: -1, y: 1 },
  Numpad4: { x: -1, y: 0 },
  Numpad7: { x: -1, y: -1 },
};

/**
 * The palette entry a key picks: the letters a to i by the character typed (the palette labels its
 * rows with those letters, so on AZERTY the key marked A picks A), the digits 1 to 9 by their
 * place on the number row, like the rest of the keymap.
 */
function palettePickIndex(event: KeyboardEvent): number {
  if (event.key.length === 1) {
    const letter = 'abcdefghi'.indexOf(event.key.toLowerCase());
    if (letter !== -1) return letter;
  }
  if (event.code.startsWith('Digit')) {
    const n = Number(event.code.slice(5));
    if (n >= 1 && n <= 9) return n - 1;
  }
  return -1;
}

/** The 0-based ability slot a Shift+digit press names, or 
ull. */
function castSlotOf(event: KeyboardEvent): number | null {
  if (!event.shiftKey || !event.code.startsWith('Digit')) return null;
  const n = Number(event.code.slice(5));
  return n >= 1 && n <= 9 ? n - 1 : null;
}

function handlePaletteKey(event: KeyboardEvent): boolean {
  const ui = useUiStore.getState();
  const snap = useSimStore.getState().snapshot;
  const palette = ui.palette;
  if (palette === null || snap === null) return false;
  const member = snap.party.find((m) => m.id === palette.actor && m.possessed && m.alive);
  if (member === undefined) {
    ui.closePalette();
    return false;
  }

  const count =
    palette.kind === 'abilities'
      ? activeAbilities(member).length
      : palette.kind === 'throw'
        ? throwableEntries(snap, member.id).length
        : (snap.domains.floors.interact?.[member.id]?.choices.length ?? 0);

  const activate = (index: number) => {
    if (palette.kind === 'abilities') {
      const ab = activeAbilities(member)[index];
      if (ab !== undefined) {
        ui.closePalette();
        triggerAbility(ab.id, index);
      }
    } else if (palette.kind === 'interact') {
      triggerChoice(index);
    } else {
      const entry = throwableEntries(snap, member.id)[index];
      if (entry !== undefined) {
        ui.closePalette();
        triggerThrow(entry.index);
      }
    }
  };

  if (
    event.code === 'Escape' ||
    (!event.shiftKey &&
      ((palette.kind === 'abilities' && event.code === 'KeyM') ||
        (palette.kind === 'throw' && event.code === 'KeyT') ||
        (palette.kind === 'interact' && event.code === 'KeyF')))
  ) {
    event.preventDefault();
    ui.closePalette();
    return true;
  }
  if (event.code === 'ArrowUp' || event.code === 'KeyW') {
    event.preventDefault();
    if (count > 0) ui.openPalette({ ...palette, selectedIndex: (palette.selectedIndex - 1 + count) % count });
    return true;
  }
  if (event.code === 'ArrowDown' || event.code === 'KeyS') {
    event.preventDefault();
    if (count > 0) ui.openPalette({ ...palette, selectedIndex: (palette.selectedIndex + 1) % count });
    return true;
  }
  if (event.code === 'Enter') {
    event.preventDefault();
    activate(palette.selectedIndex);
    return true;
  }
  if (!event.shiftKey) {
    const picked = palettePickIndex(event);
    if (picked >= 0 && picked < count) {
      event.preventDefault();
      activate(picked);
      return true;
    }
  }
  return false;
}

function handleTargetingKey(event: KeyboardEvent): { handled: boolean; repeat?: boolean } {
  const ui = useUiStore.getState();
  const snap = useSimStore.getState().snapshot;
  const targeting = ui.targeting;
  if (targeting === null || snap === null) return { handled: false };

  if (event.code === 'Escape') {
    event.preventDefault();
    if (!event.repeat) ui.cancelTargeting();
    return { handled: true };
  }

  if (
    targeting.hotkey !== undefined &&
    event.code === targeting.hotkey.code &&
    Boolean(event.shiftKey) === Boolean(targeting.hotkey.shift)
  ) {
    event.preventDefault();
    if (!event.repeat) confirmTargeting();
    return { handled: true };
  }

  if (event.code === 'Enter') {
    event.preventDefault();
    if (!event.repeat) confirmTargeting();
    return { handled: true };
  }

  if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
    event.preventDefault();
    if (!event.repeat) ui.moveTargetCursor(cycleTarget(snap, targeting, event.code === 'BracketRight' ? 1 : -1));
    return { handled: true };
  }

  const step = CURSOR_STEPS[event.code];
  if (step !== undefined) {
    event.preventDefault();
    if (targeting.mode !== 'areaSelf' && targeting.floor === snap.floor.id) {
      const next: Pos = {
        x: Math.min(Math.max(targeting.cursor.x + step.x, 0), snap.floor.width - 1),
        y: Math.min(Math.max(targeting.cursor.y + step.y, 0), snap.floor.height - 1),
      };
      ui.moveTargetCursor(next);
    }
    return { handled: true, repeat: true };
  }

  if (event.code === 'KeyP' && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) togglePossession();
    return { handled: true };
  }
  if (event.key === HELP_KEY) {
    event.preventDefault();
    if (!event.repeat) ui.setHelpOpen(true);
    return { handled: true };
  }
  // Another ability's key switches the picker to that ability (the opening key again confirms, above).
  const slot = castSlotOf(event);
  if (slot !== null) {
    event.preventDefault();
    if (event.repeat || isThrowOrder(targeting.source)) {
      return { handled: true };
    }
    const member = snap.party.find((m) => m.id === targeting.actor && m.possessed && m.alive);
    if (member !== undefined && activeAbilities(member)[slot] === undefined) {
      ui.setActionNotice(`No ability in slot ${slot + 1}`);
    } else {
      ui.cancelTargeting();
      triggerCastSlot(slot, { code: event.code, shift: true });
    }
    return { handled: true };
  }

  // Swallow possessed-movement / action keys while targeting so no turn is wasted by mistake.
  return { handled: false };
}

/**
 * Listens for the keymap's keys on the window while the calling component is mounted. Handlers
 * on focused elements run first, so a key the map, the tabs or the log handle (and mark with
 * `preventDefault`) never reaches the keymap.
 *
 * Precedence (ETH-206): help modal > menu window > ability/flask palette > active targeting > normal keymap.
 * While `blocked` (a dialog that must be answered first) no key does anything (ETH-309).
 */
export function useKeymap(keymap: readonly KeyBinding[] = KEYMAP, blocked = false): void {
  useEffect(() => {
    const taken = new Set<string>();
    const onKeyDown = (event: KeyboardEvent) => {
      if (blocked || event.defaultPrevented || event.isComposing) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (takesText(event.target)) return;

      const ui = useUiStore.getState();

      if (ui.helpOpen) {
        if (event.code === 'Escape' || event.key === HELP_KEY) {
          event.preventDefault();
          taken.add(event.code);
          if (!event.repeat) ui.setHelpOpen(false);
        }
        return;
      }

      // A menu window covers the run: nothing but the pace and the help reaches it (ETH-395).
      const covered = ui.openWindow !== null;
      if (covered && event.code === 'Escape') {
        event.preventDefault();
        taken.add(event.code);
        if (!event.repeat) ui.setOpenWindow(null);
        return;
      }

      if (!covered && ui.palette !== null) {
        if (handlePaletteKey(event)) {
          taken.add(event.code);
          return;
        }
        // Like targeting, the palette lets Space through, so the run can still be paused.
        if (event.code !== 'Space') return;
      }

      if (!covered && ui.targeting !== null) {
        const res = handleTargetingKey(event);
        if (res.handled) {
          taken.add(event.code);
          return;
        }
        // While targeting, allow Space to pause/resume but block other single-key actions.
        if (event.code !== 'Space') return;
      }

      const possessed = possessedId(useSimStore.getState().snapshot) !== null;
      const binding = bindingFor(event, keymap, possessed);
      if (!binding || (covered && !OVER_WINDOW.has(binding.action.type))) return;
      // With no run going (camp, or after a run), the pace keys are not ours (ETH-397): the speed
      // stays put, and Space is left to press the focused button as usual.
      if (PACE_KEYS.has(binding.action.type) && !isRunActive(useRunStore.getState())) return;
      event.preventDefault();
      taken.add(event.code);
      if (!event.repeat || binding.repeat === true) {
        runKeyAction(binding.action, { code: event.code, shift: event.shiftKey });
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (taken.delete(event.code)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [keymap, blocked]);

  // Targeting depends on the actor's floor, life and possession. Orders require an AI-controlled actor.
  useEffect(() => {
    return useSimStore.subscribe((s) => {
      const snap = s.snapshot;
      const ui = useUiStore.getState();
      if (snap === null) {
        if (ui.targeting !== null) ui.cancelTargeting();
        if (ui.palette !== null) ui.closePalette();
        if (ui.actionNotice !== null) ui.setActionNotice(null);
        return;
      }
      const pId = possessedId(snap);
      const runEnded = snap.domains.run.end !== null;
      const targeting = ui.targeting;
      if (targeting !== null) {
        const member = snap.party.find((m) => m.id === targeting.actor);
        const possessionChanged = isThrowOrder(targeting.source) ? pId === targeting.actor : pId !== targeting.actor;
        if (runEnded || possessionChanged || member === undefined || !member.alive || member.floor !== targeting.floor) {
          ui.cancelTargeting();
        }
      }
      const nothingToChoose = ui.palette?.kind === 'interact' && snap.domains.floors.interact?.[ui.palette.actor] === undefined;
      if (ui.palette !== null && (runEnded || pId !== ui.palette.actor || nothingToChoose)) {
        ui.closePalette();
      }
      if (ui.actionNotice !== null && (runEnded || pId === null)) {
        ui.setActionNotice(null);
      }
    });
  }, []);
}
