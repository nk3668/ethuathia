/** ETH-201: the Outrider talent wording in the Codex and Prepare: no fake "+0" stat and every per-rank field shown. */
import { describe, expect, it } from 'vitest';
import { TALENTS } from '../../src/content';
import { STAT_PROVIDERS } from '../../src/sim';
import { grantText } from '../../src/ui/codex/renderers/talent';

describe('Outrider talent text', () => {
  it('words Trailwise by what it does, with no "+0" and a real stat provider behind it', () => {
    const grants = TALENTS.get('talent.outrider_trailwise').grants;
    expect(grants.map(grantText)).toEqual(['+10% speed with no foe in sight']);
    for (const g of grants) {
      expect(grantText(g)).not.toMatch(/\+0\b/);
      if (g.kind === 'provider') expect(STAT_PROVIDERS.map((p) => p.id)).toContain(g.provider);
    }
  });

  it('shows the per-rank cooldown of Dead Aim, rank 3 included', () => {
    const texts = TALENTS.get('talent.outrider_dead_aim').grants.map(grantText);
    expect(texts[0]).toContain('Cooldown [+0 / +0 / −2]');
    expect(texts[0]).toContain('Strike damage +1');
  });
});
