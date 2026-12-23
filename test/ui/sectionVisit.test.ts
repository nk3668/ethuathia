/** Bonus section visits in the UI (ETH-376): log lines, and the stances' section rule appearing only once a section type exists. */
import { describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, TACTICS, tacticsOn } from '../../src/content';
import type { SimEvent } from '../../src/sim';
import { codexEntry } from '../../src/ui/codex/registry';
import { describe as describeEvent, partsText } from '../../src/ui/shell/text';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';

const nameOf = () => 'Mira';
const line = (e: SimEvent) => partsText(describeEvent(e, nameOf).parts ?? []) || describeEvent(e, nameOf).text;
const event = (rest: Record<string, unknown>) => ({ turn: 1, actor: 1, floor: 'd1', pos: { x: 1, y: 1 }, section: TEST_SECTION_ID, ...rest }) as unknown as SimEvent;

const rules = () =>
  tacticsOn('stance').map((t) => [t.id, codexEntry(t.id)?.renderer.fields?.(TACTICS.get(t.id)).find((f) => f.label === 'Reaches')?.value]);

describe('bonus section visits', () => {
  it('say nothing about sections while there is no section type', () => {
    const none = vi.spyOn(BONUS_SECTIONS, 'all').mockReturnValue([]);
    try {
      expect(rules().map(([, value]) => value)).toEqual(rules().map(() => undefined));
    } finally {
      none.mockRestore();
    }
  });

  it('give each stance its section rule once there is one', () => {
    registerTestSection();
    const by = Object.fromEntries(rules()) as Record<string, string>;
    expect(by['tactic.steady']).toMatch(/^Always goes into/);
    expect(by['tactic.steady']).toMatch(/it explores the rest\.$/);
    expect(by['tactic.plunder']).toBe(by['tactic.steady']);
    expect(by['tactic.reckless']).toMatch(/^Always goes into.* it leaves the rest unexplored\.$/);
    expect(by['tactic.cautious']).toMatch(/it leaves the rest unexplored\.$/);
    expect(by['tactic.cautious']).toMatch(/at 70% of the party’s combined HP or more/);
    expect(by['tactic.delve']).toMatch(/^Never goes into/);
    expect(by['tactic.fall_back']).toBe(by['tactic.delve']);
  });

  it('log the party leaving after the reward, and why', () => {
    registerTestSection();
    expect(line(event({ type: 'sectionLeft', reason: 'Cautious leaves once the reward is claimed' }))).toBe('The party leaves the Test Hall (Cautious leaves once the reward is claimed).');
  });

  it('log the party going in and giving a section up', () => {
    expect(line(event({ type: 'sectionEntered' }))).toBe('The party goes into the Test Hall.');
    expect(line(event({ type: 'sectionGivenUp', reason: 'fled' }))).toBe('Mira flees the Test Hall. The party won’t go back this run.');
    expect(line(event({ type: 'sectionGivenUp', reason: 'stuck' }))).toBe('The party is getting nowhere and gives up on the Test Hall.');
  });
});
