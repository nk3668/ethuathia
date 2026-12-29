// @vitest-environment jsdom
/**
 * The route choice on screen (ETH-298): "Route at a fork" on Prepare, and a fork's two strata named
 * together on Prepare and in the Codex once both are discovered.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi, onTestFinished } from 'vitest';
import { ROUTE_TYPES, STRATA, TACTICS } from '../../src/content';
import { buildRunConfig, decodeSave, defaultRunChoices, encodeSave, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import stratumRenderer from '../../src/ui/codex/renderers/stratum';
import tacticRenderer from '../../src/ui/codex/renderers/tactic';
import { DungeonPanel } from '../../src/ui/prepare/components/DungeonPanel';
import { withoutForks } from '../withoutForks';

afterEach(cleanup);

const GALLERIES = 'stratum.middle_workings';
const CHANDLERY = 'stratum.chandlery';

const found = (...ids: string[]): Profile => {
  const profile = newProfile();
  return { ...profile, codex: { ...profile.codex, entries: Object.fromEntries(ids.map((id) => [id, ['seen']])) } } as Profile;
};

function panel(profile: Profile, choices = defaultRunChoices()) {
  const update = vi.fn();
  const none = () => undefined;
  render(<DungeonPanel profile={profile} choices={choices} update={update} linkedBuilds={new Map()} setLinkedBuilds={none} unlinkBuildSlot={none} />);
  return { update, text: () => document.body.textContent ?? '' };
}

describe('Route at a fork on Prepare', () => {
  it('is not there before the party has read a sign', () => {
    const { text } = panel(newProfile());
    expect(text()).not.toContain('Route at a fork');
    expect(screen.queryByRole('radio', { name: /Follow the stance/ })).toBeNull();
  });

  it('starts at Follow the stance, favors only the types found, and says some are missing', async () => {
    const user = userEvent.setup();
    const { update, text } = panel(found('route.quiet', 'route.laden'));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Follow the stance/ }).checked).toBe(true);
    expect(screen.getByRole('radio', { name: /The usual stratum.*Prefer the usual way/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /The other stratum.*Prefer the way/ })).toBeTruthy();
    await user.hover(screen.getByText('Route at a fork'));
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('A slay contract takes priority');
    expect(tip.textContent).toContain('Your direct order overrides both');
    expect(screen.getByRole('radio', { name: /Favor the Laden Way/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Favor the Blooded Way/ })).toBeNull();
    expect(text()).toContain('Risk: A quarter fewer items on the floor. Reward: A quarter fewer monsters.');
    expect(text()).toContain('Some kinds of route are still unknown.');
    expect(text()).not.toMatch(/floors long|at floor \d/);
    await user.click(screen.getByRole('radio', { name: /Favor the Laden Way/ }));
    expect(update).toHaveBeenCalledWith('route', { preference: 'route.laden' });
  });

  it('shows the same stance fallback as the run for an imported, undiscovered route preference', () => {
    const choices = { ...defaultRunChoices(), route: { preference: 'route.laden' as const } };
    const save = encodeSave({ ...found('route.quiet', 'route.provisioned'), prepare: { choices } }, 5);
    const decoded = decodeSave(save);
    if (!decoded.ok) throw new Error(decoded.error);
    const { profile } = decoded;
    panel(profile, profile.prepare.choices);
    expect(profile.prepare.choices.route.preference).toBe('route.laden');
    expect(buildRunConfig(profile, profile.prepare.choices, 5)).not.toHaveProperty('routePreference');
    expect(screen.queryByRole('radio', { name: /Favor the Laden Way/ })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Follow the stance/ }).checked).toBe(true);
  });

  it('drops the faint line once every type is found', () => {
    const { text } = panel(found(...ROUTE_TYPES.all().map((t) => t.id)));
    expect(text()).not.toContain('still unknown');
  });

  it('is left out for a dungeon with no fork', () => {
    // Both live dungeons fork (ETH-416), so the forks come out for this one.
    onTestFinished(withoutForks());
    const profile = { ...found('route.quiet'), milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } } as Profile;
    const { text } = panel(profile, { ...defaultRunChoices(), dungeon: { dungeonId: 'dungeon.underfold' } });
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Underfold/ }).checked).toBe(true);
    expect(text()).not.toContain('Route at a fork');
  });
});

describe('a fork’s two strata', () => {
  const otherWay = (id: string, profile: Profile) => stratumRenderer.fields?.(STRATA.get(id), profile).filter((f) => f.label === 'Other way').map((f) => f.value);

  it('are named together only once both are discovered', () => {
    for (const profile of [newProfile(), found(GALLERIES), found(CHANDLERY)]) {
      expect(panel(profile).text()).not.toContain('At a fork:');
      cleanup();
      expect(otherWay(GALLERIES, profile)).toEqual([]);
      expect(otherWay(CHANDLERY, profile)).toEqual([]);
    }
    const both = found(GALLERIES, CHANDLERY);
    expect(panel(both).text()).toMatch(/At a fork: .*Lampless Galleries or .*Chandlery/);
    expect(otherWay(GALLERIES, both)).toEqual(['The Chandlery']);
    expect(otherWay(CHANDLERY, both)).toEqual(['The Lampless Galleries']);
    expect(otherWay('stratum.upper_workings', both)).toEqual([]);
  });
});

describe('a stance in the Codex', () => {
  it('states what it takes at a fork', () => {
    const forks = (id: string) => tacticRenderer.fields?.(TACTICS.get(id)).find((f) => f.label === 'Forks')?.value;
    expect(forks('tactic.plunder')).toBe('Takes the Laden Way, else the Wakeful Way, else the usual stratum.');
    expect(forks('tactic.fall_back')).toBe('Never goes down at a fork.');
    expect(forks('tactic.stick_together')).toBeUndefined();
  });
});
