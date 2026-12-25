// @vitest-environment jsdom
/** The Pale Orchard in the Codex (ETH-416): hidden until met, and a hatch nobody saw discovers nothing. */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ABILITIES, killTiersFor, MONSTERS } from '../../src/content';
import { discoveriesOf } from '../../src/sim/run/codex';
import type { SimEvent } from '../../src/sim';
import { CodexModal } from '../../src/ui/codex/CodexPanel';
import abilityRenderer from '../../src/ui/codex/renderers/ability';
import monsterRenderer from '../../src/ui/codex/renderers/monster';
import { resetProfileStore } from '../../src/ui/stores/profileStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

function reset() {
  cleanup();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  resetProfileStore();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null });
}

beforeEach(reset);
afterEach(reset);

describe('the Pale Orchard in the Codex', () => {
  it('lists the Duskwings as unknown until the party meets them', () => {
    useUiStore.setState({ openWindow: 'codex' });
    render(<CodexModal />);
    for (const id of ['monster.ashwing_cloud', 'monster.husk_nurse', 'monster.orchard_queen', 'family.duskwings']) {
      const row = document.querySelector(`[data-entry="${id}"]`);
      expect(row, id).not.toBeNull();
      expect(row?.textContent).toContain('???');
    }
  });

  it('discovers nothing from a hatch, whichever side of it was seen', () => {
    const base = { type: 'hatched', floor: 'd1', turn: 1 } as const;
    const events: SimEvent[] = [
      { ...base, actor: 5, actorDef: 'monster.husk_nurse' },
      { ...base, brood: 6, broodDef: 'monster.ashwing_cloud', pos: { x: 1, y: 1 } },
    ];
    for (const e of events) expect(discoveriesOf(e)).toEqual([]);
  });

  it('says what the nurse, the Queen’s veil and a hatched cloud do', () => {
    const field = (id: string, label: string) => monsterRenderer.fields?.(MONSTERS.get(id)).find((f) => f.label === label);
    expect(field('monster.husk_nurse', 'Behavior')?.value).toContain('Hatches help in a fight');
    const traits = field('monster.orchard_queen', 'Traits');
    expect(traits?.value).toContain('Veiled');
    expect(traits?.value).toContain('while an Ashwing cloud of its group lives');
    expect(traits?.minKills).toBe(killTiersFor(MONSTERS.get('monster.orchard_queen')).stats);
    expect(MONSTERS.get('monster.ashwing_cloud').description).toContain('pays no XP, Trophies or loot');
    const effects = abilityRenderer.fields?.(ABILITIES.get('ability.m_hatch')).find((f) => f.label === 'Effects');
    expect(effects?.value).toContain('brings out an Ashwing cloud beside the user (2 at most; it pays nothing)');
  });
});
