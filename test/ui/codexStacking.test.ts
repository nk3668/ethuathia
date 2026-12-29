/**
 * Stacking-context guard for map overlays under the Codex / ModalWindow backdrop (ETH-390).
 * Keeps non-portaled map strips, pills, popovers, and HUD layers contained inside MapArea and
 * strictly beneath ModalWindow while still drawing over the map canvas.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readCss = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

function blockBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match?.[1]) throw new Error(`Missing CSS block for ${selector}`);
  return match[1];
}

function zIndexOf(block: string, label: string): number {
  const match = /z-index:\s*(-?\d+)\s*;/.exec(block);
  if (!match?.[1]) throw new Error(`Missing z-index in ${label}`);
  return Number(match[1]);
}

describe('Codex / map overlay stacking (ETH-390)', () => {
  const modalZ = zIndexOf(blockBody(readCss('src/ui/kit/ModalWindow.module.css'), '.backdrop'), 'ModalWindow .backdrop');

  it('isolates MapArea into its own stacking context', () => {
    const mapBlock = blockBody(readCss('src/ui/shell/MapArea.module.css'), '.map');
    expect(mapBlock).toMatch(/isolation:\s*isolate\s*;/);
  });

  it.each([
    ['src/ui/shell/MapArea.module.css', '.topStack'],
    ['src/ui/shell/FoesZonesStrip.module.css', '.strip'],
    ['src/ui/shell/PossessedStrip.module.css', '.strip'],
    ['src/ui/shell/PromptStrip.module.css', '.strip'],
    ['src/ui/map/MapCanvas.module.css', '.legendPopover'],
    ['src/ui/shell/TargetingHud.module.css', '.banner'],
    ['src/ui/shell/TargetingHud.module.css', '.palette'],
    ['src/ui/shell/TargetingHud.module.css', '.notice'],
    ['src/ui/shell/SimErrorBanner.module.css', '.banner'],
  ])('keeps %s %s over the map and below ModalWindow', (file, selector) => {
    const z = zIndexOf(blockBody(readCss(file), selector), `${file} ${selector}`);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(modalZ);
  });
});
