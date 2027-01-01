/**
 * The bounty board (CLAUDE.md §2 step 8; ETH-029): the side quests on offer and which the run takes.
 *
 * The board shows `BOARD_SIZE` bounties for the chosen dungeon, at most one kill and one route. It is
 * worked out from the number of finished runs and the dungeon on a stream of its own, so reloading
 * can't reroll it and nothing is saved for it. It never names what the player hasn't met. Taking none
 * is allowed: a remembered pick counts only while it is on offer. Bounties found in the dungeon
 * (ETH-030) never come near it.
 */
import { z } from 'zod';
import { BOUNTIES, bountySubject, bountyType, DUNGEONS, eliteTierOfTemplates, MONSTER_TEMPLATES, OMENS, STRATA } from '../../content';
import type { BountyDef, BountyType, OmenSelection } from '../../content';
import { idSchema } from '../../content/schema';
import { Rng } from '../../core';
import type { RunConfig } from '../../sim';
import type { Profile } from '../profile';
import { capacity } from '../upgrades';
import { isAvailable } from './available';
import { defineRunChoice } from './choice';
import { activeOmens } from './omens';
import type { OmensChoice } from './omens';

export const BOARD_SIZE = 3;

/** Bounties a run may take before any upgrade; the Guild Hall's Second Posting adds one. */
export const BASE_BOUNTY_SLOTS = 1;

/** How many of a kind the board shows at once; a kind not listed has no limit. */
const BOARD_LIMITS: Partial<Record<BountyType, number>> = { kill: 1, route: 1 };

export interface BountiesChoice {
  /** The taken bounty ids, in the order they were picked. */
  readonly bountyIds: readonly string[];
}

export function bountySlots(profile: Profile): number {
  return capacity(profile, 'bountySlots', BASE_BOUNTY_SLOTS);
}

/** True once the Codex holds everything the bounty names: its monster, stratum or way. */
export function metBounty(profile: Profile, def: BountyDef): boolean {
  const met = (id: string, marks: readonly string[]) => (profile.codex.entries[id] ?? []).some((mark) => marks.includes(mark));
  const objective = def.objective;
  if (objective.kind === 'count') {
    if (objective.event === 'goldPickedUp' && !met('item.gold', ['seen'])) return false;
    if (objective.match?.bountyElite === true && !MONSTER_TEMPLATES.all().some((t) => eliteTierOfTemplates([t.id]) > 0 && met(t.id, ['seen']))) return false;
    if (objective.match?.bountyMiniBoss === true) {
      const dungeon = DUNGEONS.get(def.dungeon);
      const strata = (dungeon.strata ?? []).flatMap((ref) => [ref.stratum, ...(ref.alternate === undefined ? [] : [ref.alternate])]);
      if (!strata.some((id) => {
        const monster = STRATA.get(id).miniBoss?.monster;
        return monster !== undefined && met(monster, ['seen', 'killed']);
      })) return false;
    }
  }
  return (['victimDef', 'stratum', 'routeType'] as const).every((field) => {
    const id = bountySubject(def, field);
    return id === undefined || (profile.codex.entries[id]?.length ?? 0) > 0;
  });
}

/** The board for `dungeonId` as the profile stands: the same until another run is finished. */
export function bountyBoard(profile: Profile, dungeonId: string): BountyDef[] {
  const eligible = BOUNTIES.all().filter((def) => def.found === undefined && def.dungeon === dungeonId && isAvailable(profile, def.id) && metBounty(profile, def));
  const board: BountyDef[] = [];
  const count: Partial<Record<BountyType, number>> = {};
  for (const def of Rng.seeded(profile.history.totals.runs, `bounties/${dungeonId}`).shuffle(eligible)) {
    const type = bountyType(def);
    if ((count[type] ?? 0) >= (BOARD_LIMITS[type] ?? BOARD_SIZE)) continue;
    count[type] = (count[type] ?? 0) + 1;
    board.push(def);
    if (board.length === BOARD_SIZE) break;
  }
  return board;
}

/** Why these Omens rule the bounty out, or `null` if it can be taken. */
export function bountyRefusal(def: BountyDef, omens: readonly OmenSelection[]): string | null {
  const rule = def.ruledOutBy;
  if (rule === undefined || !omens.some((o) => o.id === rule.omen && o.rank >= rule.rank)) return null;
  return `Ruled out by ${OMENS.get(rule.omen).name} at this rank.`;
}

/** The bounties a run with these choices takes: picks that are on the board and possible, up to the slots. */
export function chosenBounties(profile: Profile, choice: BountiesChoice, dungeonId: string, omens: OmensChoice): BountyDef[] {
  const active = activeOmens(profile, omens);
  const open = bountyBoard(profile, dungeonId).filter((def) => bountyRefusal(def, active) === null);
  const picked = [...new Set(choice.bountyIds)].flatMap((id) => open.filter((d) => d.id === id));
  return picked.slice(0, bountySlots(profile));
}

/**
 * A Rematch's bounties: the last run's, though the board has moved on. Any that the new config's
 * dungeon or Omens can't have is left out.
 */
export function rematchBounties(profile: Profile, previous: RunConfig, config: RunConfig): string[] {
  return (previous.bounties ?? [])
    .filter((id) => {
      if (!BOUNTIES.has(id)) return false;
      const def = BOUNTIES.get(id);
      return def.found === undefined && def.dungeon === config.dungeonId && bountyRefusal(def, config.omens ?? []) === null;
    })
    .slice(0, bountySlots(profile));
}

/** Problems with a run config's bounties, one line each. */
export function bountyConfigProblems(config: RunConfig, defaultDungeon: string): string[] {
  const ids = config.bounties ?? [];
  const dungeon = config.dungeonId ?? defaultDungeon;
  const problems = ids.flatMap((id) => {
    if (!BOUNTIES.has(id)) return [`unknown bounty "${id}"`];
    if (BOUNTIES.get(id).found !== undefined) return [`bounty "${id}" is found in the dungeon, not taken from the board`];
    return BOUNTIES.get(id).dungeon === dungeon ? [] : [`bounty "${id}" is not offered in dungeon "${dungeon}"`];
  });
  if (new Set(ids).size !== ids.length) problems.push('a bounty is taken twice');
  return problems;
}

export const BOUNTIES_CHOICE = defineRunChoice<BountiesChoice>({
  schema: z.object({ bountyIds: z.array(idSchema('bounty')).max(8) }),
  init: () => ({ bountyIds: [] }),
  // Draws nothing from `ctx.rng`, and leaves a run without bounties as it was. It reads the dungeon and Omens set before it.
  apply({ profile, config }, choice) {
    const dungeon = config.dungeonId;
    if (dungeon === undefined) return;
    const omens = { ranks: Object.fromEntries((config.omens ?? []).map((o) => [o.id, o.rank])) };
    const ids = chosenBounties(profile, choice, dungeon, omens).map((d) => d.id);
    if (ids.length > 0) config.bounties = ids;
  },
});
