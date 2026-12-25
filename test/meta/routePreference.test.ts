/**
 * The route choice on Prepare (ETH-298): when it is offered, what it puts in a run, and that auto-restart,
 * Rematch and an older save keep or default it.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, ROUTE_TYPES } from '../../src/content';
import { buildRunConfig, defaultRunChoices, newProfile, routeSettingFor, startRun } from '../../src/meta';
import type { Profile, RunChoices } from '../../src/meta';
import { prepareSlice } from '../../src/meta/slices/prepare';

const FORKED = { ...DUNGEON_OLD_DELVE, strata: (DUNGEON_OLD_DELVE.strata ?? []).map((s, i) => (i === 1 ? { ...s, alternate: 'stratum.chandlery' } : s)) };

const found = (...ids: string[]): Profile => {
  const profile = newProfile();
  return { ...profile, codex: { ...profile.codex, entries: { ...profile.codex.entries, ...Object.fromEntries(ids.map((id) => [id, ['seen']])) } } } as Profile;
};
const preferring = (preference: RunChoices['route']['preference']): RunChoices => ({ ...defaultRunChoices(), route: { preference } });

describe('when the route setting is offered', () => {
  it('waits for a sign to be read, and lists only the types found', () => {
    expect(routeSettingFor(newProfile(), FORKED)).toBeNull();
    const some = routeSettingFor(found('route.quiet', 'route.laden'), FORKED);
    expect(some?.types.map((t) => t.id)).toEqual(['route.quiet', 'route.laden']);
    expect(some?.missing).toBe(true);
    expect(routeSettingFor(found(...ROUTE_TYPES.all().map((t) => t.id)), FORKED)?.missing).toBe(false);
  });

  it('is left out for a dungeon with no fork', () => {
    expect(routeSettingFor(found('route.quiet'), DUNGEON_UNDERFOLD)).toBeNull();
  });
});

describe('the preference in a run', () => {
  it('is left out by default, and goes in as picked without changing anything else', () => {
    const plain = buildRunConfig(newProfile(), defaultRunChoices(), 5);
    expect(plain).not.toHaveProperty('routePreference');
    for (const preference of ['usual', 'alternate', 'route.laden'] as const) {
      expect(buildRunConfig(newProfile(), preferring(preference), 5)).toEqual({ ...plain, routePreference: preference });
    }
  });

  it('is kept by the next run and by a rematch, which read the saved choices', () => {
    const choices = preferring('route.quiet');
    const first = startRun(newProfile(), choices, 7);
    expect(first.config.routePreference).toBe('route.quiet');
    expect(startRun(first.profile, choices, 7, first.config).config.routePreference).toBe('route.quiet');
    expect(startRun(first.profile, choices, 8).config.routePreference).toBe('route.quiet');
  });

  it('survives a save, and an older or unknown value starts at following the stance', () => {
    const load = (route: unknown) => {
      const { route: _drop, ...rest } = defaultRunChoices();
      void _drop;
      return (prepareSlice.schema.parse({ choices: route === undefined ? rest : { ...rest, route } }) as { choices: RunChoices }).choices.route;
    };
    expect(load({ preference: 'route.wakeful' })).toEqual({ preference: 'route.wakeful' });
    for (const bad of [undefined, { preference: 'route.gone' }, { preference: 3 }, 'alternate']) expect(load(bad)).toEqual({ preference: 'stance' });
  });
});
