/**
 * The harness's per-step view (ETH-352): the same values as the full snapshot it replaces, and a
 * view taken before a step stays as it was.
 */
import { describe, expect, it } from 'vitest';
import { SimSession } from '../../src/sim';
import type { HarnessView, Snapshot } from '../../src/sim';
import { buildHeadlessConfig, headlessParty } from '../../tools/headless';

const fromSnapshot = (snap: Snapshot): HarnessView => ({
  turn: snap.turn,
  deepest: snap.domains.floors.deepest,
  party: snap.party.map((m) => ({
    id: m.id,
    alive: m.alive,
    floor: m.floor,
    pos: m.pos,
    tactics: m.tactics,
    action: m.intent?.action ?? null,
    level: snap.domains.stats.members[m.id]?.level.level ?? 1,
  })),
});

describe('harness view (ETH-352)', () => {
  it('matches the snapshot through a seeded run, and later steps leave an earlier view alone', () => {
    const session = new SimSession(buildHeadlessConfig({ party: headlessParty(4) }, 3), 3);
    const first = session.debugHarnessView();
    const asFirst = structuredClone(first);
    expect(first).toEqual(fromSnapshot(session.snapshot()));
    for (let i = 1; i <= 600; i++) {
      session.step();
      if (i % 25 === 0) expect(session.debugHarnessView()).toEqual(fromSnapshot(session.snapshot()));
    }
    expect(session.turn).toBeGreaterThan(0);
    expect(first).toEqual(asFirst);
  }, 60_000);
});
