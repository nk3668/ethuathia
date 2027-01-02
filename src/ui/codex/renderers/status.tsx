/** Codex view of timed statuses (buffs and debuffs, ETH-057). */
import { DEFAULT_MAX_STACKS, describeConditional, MONSTERS, removalText, STATUSES, statusGroup, statusResistMode } from '../../../content';
import type { Bundle, Effect, StatusDef, StatusResistMode } from '../../../content';
import { isStatId, STAT_INFO } from '../../../sim';
import { defineCodexRenderer } from '../types';

const STACKING_TEXT: Readonly<Record<StatusDef['stacking'], string>> = {
  refresh: 'Refreshes: the longer duration and the stronger dose win',
  extend: 'Extends: more turns are added',
  stack: 'Stacks: each dose runs on its own',
};

const RESIST_TEXT: Readonly<Record<StatusResistMode, { value: string; hint: string }>> = {
  shorten: {
    value: 'Duration shortened by Status resistance (at least 1 turn)',
    hint: 'Status resistance cuts a share of the duration when applied, always leaving at least 1 turn.',
  },
  avoid: {
    value: 'Chance to shrug off whole (Status resistance)',
    hint: 'Rolls against the target’s Status resistance when applied; on a resist, the status does not land.',
  },
};

function statLabel(stat: string): string {
  return isStatId(stat) ? STAT_INFO[stat].label : stat;
}

/** Who else a Ward reaches (ETH-351), for the end of its line. */
export function alliesText(tiles: number | undefined): string {
  return tiles === undefined ? '' : ` to its holder and allies within ${tiles} ${tiles === 1 ? 'tile' : 'tiles'}`;
}

/** One effect in words: "heals 8 HP", "applies Queasy for 20 turns". Also used by the draught renderer. */
export function effectText(effect: Effect): string {
  switch (effect.kind) {
    case 'heal':
      return `heals ${effect.amount} HP`;
    case 'damage':
      return `deals ${effect.amount} damage`;
    case 'applyStatus':
      return `applies ${STATUSES.has(effect.status) ? STATUSES.get(effect.status).name : effect.status} for ${effect.turns} turns`;
    case 'identify':
      return effect.scope === 'all' ? 'identifies all carried items' : 'identifies an item';
    case 'uncurse':
      return `uncurses ${effect.scope === 'all' ? 'worn and carried items' : 'worn gear'} except bargains marked Keep for the run`;
    case 'pushBack':
      return `knocks back ${effect.tiles} tiles`;
    case 'pull':
      return `drags up to ${effect.tiles} tiles closer`;
    case 'hatch': {
      const name = MONSTERS.has(effect.monster) ? MONSTERS.get(effect.monster).name : effect.monster;
      return `brings out ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} beside the user (${effect.limit} at most; it pays nothing)`;
    }
    case 'ward':
      return `grants Warded (${effect.amount} shield for ${effect.turns} turns)${alliesText(effect.alliesWithin)}`;
    case 'removeStatus':
      return removalText(effect);
    case 'revealStairs':
      return 'shows where the stairs down are';
    case 'arc':
      return `deals ${effect.amount} damage to one other foe beside the target`;
    case 'revive': {
      const pct = Math.round(effect.hpShare * 100);
      const tail =
        effect.status !== undefined && effect.turns !== undefined
          ? ` (leaves ${STATUSES.has(effect.status) ? STATUSES.get(effect.status).name : effect.status} for ${effect.turns} turns)`
          : '';
      return `revives at ${pct}% HP${tail}`;
    }
    case 'restoreMp':
      return `recovers ${effect.amount} MP`;
    case 'cutCooldowns':
      return `takes ${effect.turns} turns off every other running ability cooldown`;
    case 'createZone': {
      const who = effect.affects === 'both' ? 'everyone' : effect.affects;
      const body = effect.effects.map(effectText).join(', ');
      return `creates ${effect.name} (radius ${effect.radius}, ${effect.turns} ${effect.turns === 1 ? 'turn' : 'turns'}, ${who}: ${body})`;
    }
  }
}

/** A stat change in words: "Speed ×1.5", "Sight −3". Also used by the template renderer. */
export function changeText(stat: string, op: 'add' | 'mul', value: number): string {
  return op === 'add' ? `${statLabel(stat)} ${value >= 0 ? '+' : '−'}${Math.abs(value)}` : `${statLabel(stat)} ×${value}`;
}

const TRIGGER_WORDS: Readonly<Record<string, string>> = {
  'trigger.turn_start': 'each turn',
  'trigger.turn_end': 'at turn end',
  'trigger.hit': 'on a hit',
  'trigger.struck': 'when struck',
  'trigger.kill': 'on a kill',
  'trigger.first_blow': 'at its first blow given or taken',
  'trigger.below_half': 'the first time it drops below half HP',
  'trigger.floor_entered': 'on arriving on a floor',
};

/** A bundle in words: "Speed ×1.5", "Sight −3", "each turn: heals 1 HP". Also used by the template renderer. */
export function bundleText(bundle: Bundle): string {
  const parts = (bundle.modifiers ?? []).map((m) => changeText(m.stat, m.op, m.value));
  for (const t of bundle.triggers ?? []) {
    const unless = t.unlessStatus === undefined ? '' : ` unless ${t.unlessStatus.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' or ')}`;
    const mates = t.whileGroupAlive?.map((id) => (MONSTERS.has(id) ? MONSTERS.get(id).name : id)).join(' or ');
    const alive = mates === undefined ? '' : ` while ${/^[aeiou]/i.test(mates) ? 'an' : 'a'} ${mates} of its group lives`;
    const hurt = t.belowHpPct === undefined ? '' : ` while below ${t.belowHpPct}% HP`;
    const against = t.otherStatus === undefined ? '' : ` against a ${t.otherStatus.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' or ')} foe`;
    parts.push(`${TRIGGER_WORDS[t.on] ?? t.on}: ${t.effects.map((e) => `${effectText(e)}${e.to === 'other' ? ' to the other' : ''}`).join(', ')}${against}${unless}${alive}${hurt}`);
  }
  parts.push(...(bundle.conditional ?? []).map(describeConditional));
  return parts.length > 0 ? parts.join('; ') : 'No effect';
}

/** The statuses that can't land while `def` is active (the other end of `blockedBy`). */
function blockedByThis(def: StatusDef): StatusDef[] {
  return STATUSES.all().filter((s) => (s.blockedBy ?? []).includes(def.id));
}

/** What a status does, in parts: lost turns, what it keeps from landing, then its stat changes and triggers. */
function effectSummary(def: StatusDef): string {
  const parts: string[] = [];
  if (def.disables === true) parts.push('Loses its turns');
  else if (def.disables === 'abilities') parts.push('Cannot use abilities or monster powers');
  if (def.immobilizes === true) parts.push('Cannot move');
  if (def.shield === true) parts.push('Absorbs incoming damage until broken');
  if (def.untilSpent === true) parts.push('Lasts until spent or the run ends, on every floor');
  if (def.guards === true) parts.push('Redirects blows to an adjacent guard');
  if (def.behavior === 'taunt') parts.push('Forces focus on the taunter (creatures only)');
  else if (def.behavior === 'fear') parts.push('Forces fleeing from the source (creatures and adventurers)');
  const blocks = blockedByThis(def);
  if (blocks.length > 0) parts.push(`Blocks ${blocks.map((s) => s.name).join(', ')}`);
  if (def.clearOnFloorChange === true) parts.push('Clears on leaving the floor');
  const bundle = bundleText(def.bundle);
  if (bundle !== 'No effect' || parts.length === 0) parts.push(bundle);
  return parts.join('; ');
}

export default defineCodexRenderer({
  registry: STATUSES,
  label: 'Statuses',
  order: 45,
  hint: 'Have an adventurer gain it to learn about it.',
  group: (def) => (def.harmful ? 'Harmful' : 'Helpful'),
  fields: (def) => [
    {
      label: 'Effect',
      value: effectSummary(def),
      hint: 'What it does while it lasts, at normal strength. A status that costs its holder turns still counts down.',
      key: true,
    },
    {
      label: 'Stacking',
      value: def.untilSpent === true ? 'Never renewed' : def.stacking === 'stack' ? `${STACKING_TEXT.stack} (up to ${def.maxStacks ?? DEFAULT_MAX_STACKS})` : STACKING_TEXT[def.stacking],
      hint: `What happens when it lands again while active.${def.group !== undefined ? ` Shares its slot with others of group ${statusGroup(def)}.` : ''}`,
    },
    { label: 'Kind', value: def.harmful ? 'Harmful' : 'Helpful', hint: 'Harmful statuses are debuffs.', key: true },
    ...(def.harmful ? [{ label: 'Resistance', ...RESIST_TEXT[statusResistMode(def)] }] : []),
    ...(def.then === undefined
      ? []
      : [
          {
            label: 'Afterwards',
            value: `${STATUSES.has(def.then.status) ? STATUSES.get(def.then.status).name : def.then.status} for ${def.then.turns} turns`,
            hint: 'What follows when it runs out by itself.',
          },
        ]),
    ...((def.blockedBy ?? []).length === 0
      ? []
      : [
          {
            label: 'Blocked by',
            value: (def.blockedBy ?? []).map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(', '),
            hint: 'It cannot land while any of these is active.',
          },
        ]),
  ],
});
