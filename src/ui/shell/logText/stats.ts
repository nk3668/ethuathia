/** Log wording for the stats domain's events (`src/sim/stats/`). One entry per event type. */
import { ATTRIBUTE_IDS, attributeDef, findDef, OMENS, STATUSES } from '../../../content';
import type { AttributeId } from '../../../content';
import { rewardBonusText, scopeWords } from '../../../sim';
import type { StatsEvent } from '../../../sim';
import { who } from './combat';
import { defineHighlight } from './types';
import { onFloor } from './types';
import type { LogTextRecord, MomentTextRecord } from './types';

/** An adventurer gains a level (ETH-034). */
export const HIGHLIGHT_LEVEL_UP = defineHighlight({
  id: 'leveledUp',
  label: 'An adventurer levels up',
  description: 'A party member earns enough XP for a new level, and their class’s attributes grow.',
});

/** `: Brawn +1, Grit +2` for the attributes a level raised, in display order; nothing if none. */
function gainsText(gains: Partial<Record<AttributeId, number>>): string {
  const parts = ATTRIBUTE_IDS.flatMap((a) => {
    const n = gains[a] ?? 0;
    return n === 0 ? [] : [`${attributeDef(a).name} +${n}`];
  });
  return parts.length === 0 ? '' : `: ${parts.join(', ')}`;
}

/** ` (rewards +20%, XP +10%, contract pay +10%)` for a run modifier's bonuses; nothing if it has none. */
function bonusesText(e: { rewardBonus?: number; xpBonus?: number; contractBonus?: number }): string {
  const parts: string[] = [];
  if (e.rewardBonus !== undefined && e.rewardBonus !== 0) parts.push(`rewards ${rewardBonusText(e.rewardBonus)}`);
  if (e.xpBonus !== undefined && e.xpBonus !== 0) parts.push(`XP ${rewardBonusText(e.xpBonus)}`);
  if (e.contractBonus !== undefined && e.contractBonus !== 0) parts.push(`contract pay ${rewardBonusText(e.contractBonus)}`);
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

/** A content id's display name, or the id itself. */
function nameOfDef(id: string): string {
  return findDef(id)?.name ?? id;
}

/** ` (×1.5)` for a potency other than 1, else nothing. */
function potencyText(potency: number): string {
  return potency === 1 ? '' : ` ×${Math.round(potency * 100) / 100}`;
}

function turnsText(turns: number): string {
  return `${turns} turn${turns === 1 ? '' : 's'}`;
}

/** How each way of applying reads after the status name. */
const APPLIED_TAIL = {
  new: '',
  refreshed: ' again, refreshed',
  extended: ' for longer',
  stacked: ' again, stacking',
} as const;

export const STATS_LOG_TEXT: LogTextRecord<StatsEvent> = {
  statusApplied: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => {
      const line = e.mode === 'new' && STATUSES.has(e.status) ? STATUSES.get(e.status).newLine : undefined;
      if (line !== undefined) {
        const [before = '', after = ''] = line.split('{name}');
        return [before, ...who(e.actor, e.actorDef ?? '', nameOf, before === '', e.names), after];
      }
      return [
        ...who(e.actor, e.actorDef ?? '', nameOf, true, e.names),
        ` is ${nameOfDef(e.status)}${potencyText(e.potency)}${APPLIED_TAIL[e.mode]} (` +
          `${e.selfApplied === true ? 'from its own action, ' : ''}${e.shield === undefined ? '' : `absorbs ${e.shield}; `}${STATUSES.has(e.status) && STATUSES.get(e.status).untilSpent === true ? 'until spent' : turnsText(e.turns)}` +
          `${e.resisted === undefined ? '' : `; shrugged off ${turnsText(e.resisted)}`}).`,
      ];
    },
  },
  // Only the Codex reads it (ETH-345).
  statusSighted: { category: 'combat', quiet: true, text: (e, nameOf) => `${nameOf(e.actor)} is ${nameOfDef(e.status)}.` },
  shieldAbsorbed: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef ?? '', nameOf, true, e.names),
      e.remaining === 0
        ? `’s ${nameOfDef(e.status)} absorbs ${e.amount} damage and shatters.`
        : `’s ${nameOfDef(e.status)} absorbs ${e.amount} damage (${e.remaining} left).`,
    ],
  },
  statusExpired: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...who(e.actor, e.actorDef ?? '', nameOf, true, e.names), ` is no longer ${nameOfDef(e.status)}.`],
  },
  statusResisted: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef ?? '', nameOf, true, e.names),
      e.by === undefined
        ? ` shrugs off ${nameOfDef(e.status)}.`
        : ` can't be ${nameOfDef(e.status)} right now: ${nameOfDef(e.by)}.`,
    ],
  },
  turnLost: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...who(e.actor, e.actorDef ?? '', nameOf, true, e.names), ` is ${nameOfDef(e.status)} and loses the turn.`],
  },
  statusRemoved: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [
      ...who(e.actor, e.actorDef ?? '', nameOf, true, e.names),
      ` is cured of ${nameOfDef(e.status)}${e.source === undefined ? '' : ` (${nameOfDef(e.source)})`}.`,
    ],
  },
  regrowthHeld: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...who(e.actor, e.actorDef ?? '', nameOf, true, e.names), ` does not mend: ${nameOfDef(e.status)} stops its regrowth.`],
  },
  healed: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => {
      const c = e.collected;
      if (c === undefined) return [...who(e.actor, e.actorDef ?? '', nameOf, true, e.names), ` heals ${e.amount} HP (${nameOfDef(e.source)}).`];
      return [...who(e.actor, c.actorDef, nameOf, true, c.names), ' takes what is owed from ', ...who(c.from, c.fromDef, nameOf, false, c.names), '.'];
    },
  },
  damaged: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...who(e.actor, e.actorDef ?? '', nameOf, true, e.names), ` loses ${e.amount} HP (${nameOfDef(e.source)}).`],
  },
  // Every kill and new floor earns XP: too frequent for the log, so only level-ups show.
  xpGained: {
    category: 'combat',
    quiet: true,
    text: (e, nameOf) =>
      `${nameOf(e.actor)} earns ${e.amount} XP (${e.reason === 'depth' ? 'a new depth' : e.reason === 'trial' ? 'the challenge won' : nameOfDef(e.source)}).`,
  },
  leveledUp: {
    category: 'combat',
    highlight: HIGHLIGHT_LEVEL_UP,
    text: (e) => `${e.name} reaches level ${e.level}${gainsText(e.gains)}.`,
  },
  // Run-wide modifiers (ETH-115): an Omen, a blessing, a curse or a dungeon event takes hold or ends.
  runModifierAdded: {
    category: 'system',
    text: (e) => {
      const lead = `${e.atStart === true ? 'This run is under' : e.replaced === true ? 'Renewed:' : 'Now in force:'} ${e.source.label}`;
      const omen = OMENS.has(e.source.id) ? OMENS.get(e.source.id) : undefined;
      const flagOnlyOmen = omen !== undefined && omen.ranks.every((r) => r.bundle === undefined);
      const scope = flagOnlyOmen ? '' : `, affecting ${scopeWords(e.scope)}`;
      return `${lead}${scope}${bonusesText(e)}.`;
    },
  },
  runModifierRemoved: {
    category: 'system',
    text: (e) => `${e.source.label} ${e.reason === 'expired' ? 'has run its course' : 'no longer holds'}.`,
  },
  eclipseShifted: {
    category: 'system',
    text: (e) =>
      e.phase === 'eclipse'
        ? 'The snuffed lantern gutters—deep eclipse closes in.'
        : 'The snuffed lantern flares back to life.',
  },
};

/** How the stats domain's chronicle moments read (ETH-120). */
export const STATS_MOMENT_TEXT: MomentTextRecord = {
  leveledUp: {
    kind: HIGHLIGHT_LEVEL_UP,
    category: 'combat',
    text: (m, nameOf) => `${nameOf(m.actors[0] ?? 0)} reached level ${m.amount ?? '?'}${onFloor(m.depth)}.`,
  },
};
