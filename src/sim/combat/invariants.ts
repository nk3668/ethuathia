/**
 * Combat domain invariants (docs/ARCHITECTURE.md §11.1): checks that dead monsters leave the run,
 * monster parts match monster defs, overlays/stats are valid, and groups/patrols/corpses/zones
 * stay consistent.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { MONSTERS } from '../../content';
import { registerInvariant } from '../invariants';
import { statValue } from '../stats/getStat';
import { STAT_IDS } from '../stats/statIds';
import { corpseInvariantProblems } from './corpses';
import { actorName } from './death';
import { isCompanion } from './companionParts';
import { groupInvariantProblems, patrolInvariantProblems } from './groupAi';
import { sleepInvariantProblems } from './sleep';
import { overlayProblems } from './overlay';
import { zoneInvariantProblems } from './zones';

/**
 * Dead monsters are gone: no actor outside the party stays in the run at 0 HP between steps.
 * (Fallen party members stay, at 0 HP, for the run domain.)
 */
registerInvariant('combat.noDead', (state) =>
  Object.values(state.entities)
    .filter((e) => e.actor !== undefined && e.actor.hp <= 0 && !state.party.includes(e.id))
    .map((e) => `actor ${e.id} (${actorName(e)}) is at ${e.actor?.hp} HP but still in the run`),
);

/** Monsters are monster-faction actors of a known def with a monster part, and only they have one. */
registerInvariant('combat.monsters', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    if (isCompanion(e)) continue;
    const isMonster = MONSTERS.has(e.def);
    if (isMonster && (e.actor?.faction !== 'monster' || e.monster === undefined || e.ai === undefined || e.stats === undefined)) {
      problems.push(`monster ${e.id} (${e.def}) is missing its actor, monster, ai or stats part`);
    }
    if (!isMonster && e.monster !== undefined) problems.push(`entity ${e.id} (${e.def}) has a monster part but is not a monster`);
  }
  return problems;
});

/**
 * Overlays are well formed (ETH-117): at most `MAX_TEMPLATES` known templates that fit the def,
 * known stats with finite changes, known bundles, a sane threat and loot tier, valid carried
 * items, and every stat of the monster finite.
 */
registerInvariant('combat.overlay', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const overlay = e.monster?.overlay;
    if (overlay === undefined) continue;
    for (const p of overlayProblems(overlay, e.def)) problems.push(`monster ${e.id} (${e.def}) ${p}`);
    for (const stat of STAT_IDS) {
      const value = statValue(state, e, stat);
      if (!Number.isFinite(value)) problems.push(`monster ${e.id} (${e.def}) has ${stat} ${value}`);
    }
  }
  return problems;
});

registerInvariant('combat.companions', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    if (!isCompanion(e)) continue;
    const { leader, expires } = e.companion;
    if (state.party.includes(e.id) || e.actor?.faction !== 'party' || e.ai === undefined || e.stats === undefined) {
      problems.push(`companion ${e.id} is missing allied actor parts or is a party member`);
    }
    if (leader !== null && !state.party.includes(leader)) problems.push(`companion ${e.id} has non-member leader ${leader}`);
    if (expires !== undefined && (!Number.isInteger(expires) || expires <= 0)) problems.push(`companion ${e.id} has invalid expiry`);
  }
  return problems;
});

registerInvariant('combat.groups', groupInvariantProblems);
registerInvariant('combat.sleep', sleepInvariantProblems);
registerInvariant('combat.patrols', patrolInvariantProblems);
registerInvariant('combat.corpses', corpseInvariantProblems);
registerInvariant('combat.zones', zoneInvariantProblems);

/** A unique stands at most once per run (ETH-041): no two live entities share a unique def. */
registerInvariant('combat.uniques', (state) => {
  const seen = new Map<string, number>();
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    if (isCompanion(e) || !MONSTERS.has(e.def) || MONSTERS.get(e.def).unique !== true) continue;
    const first = seen.get(e.def);
    if (first === undefined) seen.set(e.def, e.id);
    else problems.push(`unique ${e.def} stands twice (entities ${first} and ${e.id})`);
  }
  return problems;
});
