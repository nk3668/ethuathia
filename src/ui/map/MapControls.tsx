import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { keyHint } from '../input/keymap';
import { Button, Tooltip } from '../kit';
import { useUiStore } from '../stores/uiStore';
import type { CameraMode } from './camera';
import { glyphStyle, MONSTER_COLOR, UNKNOWN_GLYPH } from './glyphs';
import styles from './MapCanvas.module.css';

const MODES: readonly { mode: CameraMode; label: string; hint: string }[] = [
  { mode: 'follow', label: 'Follow', hint: 'Keep the followed adventurer in view (the label at the top of the map says who)' },
  { mode: 'fit', label: 'Whole floor', hint: 'Fit the whole floor in the map area' },
];

interface LegendEntry {
  readonly ch: string;
  readonly color: string;
  readonly bold?: boolean;
  readonly label: string;
}

function legendEntries(): readonly LegendEntry[] {
  const fountain = glyphStyle('feature.fountain.flowing');
  const fountainGlyph = fountain === UNKNOWN_GLYPH ? { ch: '≈', color: '#5cc2c7' } : fountain;
  const party = glyphStyle('party.1');
  const down = glyphStyle('feature.stairs_down');
  const up = glyphStyle('feature.stairs_up');
  const door = glyphStyle('feature.door.closed');
  // Every trap looks the same, armed or spent (ETH-046).
  const armed = glyphStyle('trap.dart_slit.armed');
  const spent = glyphStyle('trap.dart_slit.spent');
  return [
    { ch: party.ch, color: party.color, bold: true, label: 'Your party' },
    { ch: down.ch, color: down.color, bold: down.bold, label: 'Stairs down' },
    { ch: up.ch, color: up.color, bold: up.bold, label: 'Stairs up / exit' },
    { ch: door.ch, color: door.color, label: 'Door' },
    { ch: fountainGlyph.ch, color: fountainGlyph.color, label: 'Fountain / shrine' },
    { ch: armed.ch, color: armed.color, bold: armed.bold, label: 'Armed trap' },
    { ch: spent.ch, color: spent.color, bold: spent.bold, label: 'Spent trap' },
    { ch: '$', color: '#f2c14e', bold: true, label: 'Gold' },
    { ch: '!', color: '#e3706b', label: 'Flask / potion' },
    { ch: '?', color: '#d9c58a', label: 'Scroll' },
    { ch: 'a–z', color: MONSTER_COLOR, label: 'Monsters' },
  ];
}

/** The camera toggle, map legend popover, and keyboard-help trigger at the map's corner (docs/VISUAL-DESIGN.md §4.4). */
export function MapControls() {
  const current = useUiStore((s) => s.mapCamera);
  const setMapCamera = useUiStore((s) => s.setMapCamera);
  const setHelpOpen = useUiStore((s) => s.setHelpOpen);
  const [legendOpen, setLegendOpen] = useState(false);
  const helpKey = keyHint({ type: 'toggleHelp' });

  useEffect(() => {
    if (!legendOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setLegendOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legendOpen]);

  return (
    <div role="group" aria-label="Map camera" className={styles.controls}>
      {legendOpen && (
        <div role="region" aria-label="Map legend" className={styles.legendPopover}>
          <ul className={styles.legendList}>
            {legendEntries().map((entry) => (
              <li key={entry.label} className={styles.legendItem}>
                <span
                  aria-hidden="true"
                  className={styles.legendGlyph}
                  data-bold={entry.bold || undefined}
                  style={{ '--swatch': entry.color } as CSSProperties}
                >
                  {entry.ch}
                </span>
                <span>{entry.label}</span>
              </li>
            ))}
          </ul>
          <p className={styles.legendNote}>Hover any tile on the map to inspect it.</p>
        </div>
      )}
      {MODES.map(({ mode, label, hint }) => (
        <Tooltip key={mode} content={hint}>
          <Button pressed={current === mode} onClick={() => setMapCamera(mode)}>
            {label}
          </Button>
        </Tooltip>
      ))}
      <Tooltip suppressed={legendOpen} content="Show or hide a key of common map symbols.">
        <Button variant="ghost" pressed={legendOpen} aria-expanded={legendOpen} onClick={() => setLegendOpen((v) => !v)}>
          Legend
        </Button>
      </Tooltip>
      <Tooltip
        content={
          <>
            <strong>Keyboard shortcuts</strong>
            <br />
            View all run, possession, and targeting controls.
            {helpKey.hint !== '' && (
              <>
                <br />
                {helpKey.hint}
              </>
            )}
          </>
        }
      >
        <Button
          variant="ghost"
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts={helpKey.keys || undefined}
          onClick={() => setHelpOpen(true)}
        >
          ?
        </Button>
      </Tooltip>
    </div>
  );
}
