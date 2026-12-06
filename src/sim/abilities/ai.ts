/**
 * The baseline's use of abilities (ETH-037): `act.cast_ability`, the one rule that lets an
 * adventurer with no tactics use what its class gave it. It weighs every ability that qualifies
 * (`candidatesOf`) and takes the best (`chooseBest`: heal, buff, control, debuff, damage, then
 * power). While the adventurer is running (`fleeingNow`) only `heal` and `escape` abilities count:
 * a heal comes before the flight, an attack does not.
 *
 * It says nothing (`null`) for an adventurer with no abilities, so classes without them play as
 * they always did.
 */
import { nameOf } from '../ai/navigate';
import { defineRuleAction, noParams } from '../ai/types';
import type { Resolved, RuleActionDef } from '../ai/types';
import { fleeingNow } from '../combat/rules';
import { candidateText, candidatesOf, chooseBest } from './candidates';

export const ACT_CAST_ABILITY = defineRuleAction({
  id: 'act.cast_ability',
  name: 'Cast',
  description:
    'Use the best class ability that fits right now: one that is off cooldown, paid for, in reach and whose own condition holds. ' +
    'Heals come first, then buffs, controls, debuffs and attacks. While running away only heals and escapes are used. ' +
    'With no ability that fits, the next rule decides.',
  // Casting in place is the point: stuck detection must not drop it.
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || actor.adventurer?.abilities === undefined) return null;
    let candidates = candidatesOf(ctx);
    if (fleeingNow(state, actor)) candidates = candidates.filter((c) => c.def.abilityTags.some((t) => t === 'heal' || t === 'escape'));
    const best = chooseBest(ctx, candidates, true);
    if (best === null) return null;
    const { def, primary, pos } = best;
    const goal = pos !== undefined ? { x: pos.x, y: pos.y } : primary !== undefined && primary.id !== actor.id ? { x: primary.pos.x, y: primary.pos.y } : undefined;
    return {
      request: {
        id: 'cast',
        ability: def.id,
        ...(primary === undefined ? {} : { target: primary.id }),
        ...(pos === undefined ? {} : { pos: { x: pos.x, y: pos.y } }),
      },
      detail: `${candidateText(best)}${
        pos !== undefined
          ? `, at (${pos.x}, ${pos.y})`
          : primary === undefined || primary.id === actor.id
            ? ''
            : `, on ${nameOf(primary)}`
      }`,
      ...(goal === undefined ? {} : { goal }),
    };
  },
  describe: () => 'use the best class ability that fits right now',
});

/** The ability rule actions, registered with the combat domain. */
export const ABILITY_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_CAST_ABILITY];
