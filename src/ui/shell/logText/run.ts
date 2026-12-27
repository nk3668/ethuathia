/** Log wording for the run domain's events (`src/sim/run/`). One entry per event type. */
import { formatNumber } from '../../../core';
import { isStampId, ITEMS, lootMagicText, MONSTERS, STAMPS, START_PERK_INFO, STATUSES } from '../../../content';
import { deathLine } from '../../../sim';
import type { ChronicleEntry, RunDomainEvent } from '../../../sim';
import { currencyName } from '../runSummaryText';
import { defineHighlight, mention } from './types';
import { onFloor } from './types';
import type { LogPart, LogTextRecord, MomentTextRecord, NameOf } from './types';

/** An adventurer falls (HP reaches 0). */
export const HIGHLIGHT_FELL = defineHighlight({
  id: 'adventurerFell',
  label: 'An adventurer falls',
  description: 'A party member’s HP reaches 0. Their run is over; the rest of the party carries on.',
});

/** A fallen adventurer is revived during the run (ETH-173). */
export const HIGHLIGHT_REVIVED = defineHighlight({
  id: 'adventurerRevived',
  label: 'An adventurer is revived',
  description: 'A fallen party member is called back to their feet during the run.',
});

/** A Trial Hall's champion fell (ETH-308). */
export const HIGHLIGHT_PRIZE_WON = defineHighlight({
  id: 'prizeWon',
  label: 'A champion is beaten',
  description: 'The party killed the champion its challenge called, and won the Trial Hall’s prize.',
});

/**
 * A wipe cost part of the run's earnings (ETH-120). A chronicle moment only: it is not a log
 * highlight (the run is over, so there is nothing to pause), so it is not in the Options list.
 */
export const MOMENT_EARNINGS_LOST = defineHighlight({
  id: 'earningsLost',
  label: 'A wipe costs earnings',
  description: 'The whole party fell, and the wipe took its share of the run’s earnings.',
});

const OUTCOME_TEXT = { victory: 'Victory!', retreat: 'The party is out: a retreat.', wipe: 'The party is lost.' } as const;

/** ", with the Smithy's +15%" when the Smithy's trade bonus applied (ETH-159). */
function tradeBonusNote(bonus: number | undefined): string {
  return bonus === undefined || bonus <= 0 ? '' : `, with the Smithy’s +${bonus}%`;
}

function pluralItemName(lower: string): string {
  const ofIdx = lower.indexOf(' of ');
  if (ofIdx > 0) {
    const head = lower.slice(0, ofIdx);
    return `${head.endsWith('s') ? head : `${head}s`}${lower.slice(ofIdx)}`;
  }
  return lower.endsWith('s') ? lower : `${lower}s`;
}

function supplyListParts(counts: Readonly<Record<string, number>>): LogPart[] {
  const entries = Object.entries(counts).filter(([, qty]) => qty > 0);
  const parts: LogPart[] = [];
  entries.forEach(([itemId, qty], i) => {
    if (i > 0) parts.push(i === entries.length - 1 ? ' and ' : ', ');
    const known = ITEMS.has(itemId);
    const label = known ? ITEMS.get(itemId).name.toLowerCase() : itemId;
    parts.push(`${formatNumber(qty)} `, known ? mention(itemId, label) : label);
  });
  return parts;
}

function list(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? 'Nobody') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) as string}`;
}

/**
 * "Mira is slain by a slate hound on floor 4." (ETH-075), worded by the sim's `deathLine`, with
 * the killer's monster or status (and a status's inflicter) as Codex mentions.
 */
function fellText(e: Extract<RunDomainEvent, { type: 'fell' }>): LogPart[] {
  const sentence = `${deathLine(e.name, e.killer, e.depth, 'present')}.`;
  const k = e.killer;
  const refs: [string, string][] = [];
  // A proper name ("Vell the Unbowed", ETH-117) keeps its capitals in the sentence.
  if (k !== null && k.kind !== 'adventurer') refs.push([k.def, k.proper === true ? k.name : k.name.toLowerCase()]);
  if (k?.source?.kind === 'monster') refs.push([k.source.def, k.source.proper === true ? k.source.name : k.source.name.toLowerCase()]);
  const parts: LogPart[] = [];
  let rest = sentence.slice(e.name.length);
  for (const [ref, label] of refs) {
    const at = rest.indexOf(label);
    if (at < 0) continue;
    parts.push(rest.slice(0, at), mention(ref, label));
    rest = rest.slice(at + label.length);
  }
  return [e.name, ...parts, rest].filter((p) => p !== '');
}

export const RUN_DOMAIN_LOG_TEXT: LogTextRecord<RunDomainEvent> = {
  runStarted: {
    category: 'system',
    text: (e) => {
      const lead = `${list(e.party.map((m) => m.name))} ${e.party.length === 1 ? 'enters' : 'enter'} the dungeon`;
      if (e.depth === null) {
        return e.floorType === null ? `${lead}.` : [`${lead} (`, mention(e.floorType), ').'];
      }
      const floors = `${e.depth} ${e.depth === 1 ? 'floor' : 'floors'} deep`;
      return e.floorType === null ? `${lead}, ${floors}.` : [`${lead} (`, mention(e.floorType), `, ${floors}).`];
    },
  },
  // "Mira shoulders an oak cudgel and a round shield." Each item links to its Codex entry.
  kitIssued: {
    category: 'system',
    text: (e) => {
      const parts: LogPart[] = [`${e.name} shoulders `];
      e.items.forEach((id, i) => {
        const known = ITEMS.has(id);
        const name = known ? ITEMS.get(id).name.toLowerCase() : 'item';
        const qty = e.counts?.[id] ?? 1;
        if (i > 0) parts.push(i === e.items.length - 1 ? ' and ' : ', ');
        if (qty > 1) {
          const plural = known ? pluralItemName(name) : 'items';
          parts.push(`${qty} `, known ? mention(id, plural) : plural);
          return;
        }
        // A piece a Smithy upgrade made +1 (ETH-159) says so: "a +1 oak cudgel".
        const plus = e.enchanted?.includes(id) === true;
        // A Forge Stamp (ETH-188) says so: "a keen iron hatchet", "a round shield of warding".
        const rawStamp = e.stamped?.find((s) => s.item === id)?.stamp;
        const stamp = isStampId(rawStamp) ? rawStamp : undefined;
        const hasPrefixStamp = stamp === 'keen' || stamp === 'nimble';
        const first = hasPrefixStamp ? stamp : name;
        parts.push(`${plus ? 'a +1' : /^[aeiou]/.test(first) ? 'an' : 'a'} `);
        if (hasPrefixStamp) parts.push(mention(STAMPS[stamp].enchantment, stamp), ' ');
        parts.push(known ? mention(id, name) : name);
        if (stamp === 'warding') parts.push(' of ', mention(STAMPS.warding.enchantment, 'warding'));
      });
      parts.push('.');
      return parts;
    },
  },
  // "Mira carries the Quartermaster's crate." It never names the contents (ETH-187).
  crateIssued: {
    category: 'system',
    text: (e) => `${e.name} carries the Quartermaster’s crate: sealed, and not to be opened until it is identified.`,
  },
  // "The party sets out knowing all potions, rings and amulets on sight." (ETH-159)
  startKnown: {
    category: 'discovery',
    text: (e) => `The party sets out knowing all ${e.categories.map((c) => START_PERK_INFO[c].plural).join(', ')} on sight.`,
  },
  // "Prospector’s Eye: +5 points to the chance floor gear is enchanted, …" (ETH-190)
  prospecting: {
    category: 'discovery',
    text: (e) => [mention('upgrade.prospectors_eye', 'Prospector’s Eye'), `: ${lootMagicText(e.ranks)}.`],
  },
  turnedBack: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) =>
      e.actor === null ? 'Retreat ordered: the party turns back for the surface.' : `${nameOf(e.actor)} leads the party back toward the surface.`,
  },
  fell: {
    category: 'combat',
    highlight: HIGHLIGHT_FELL,
    // "Mira is slain by a slate hound on floor 4." The killer's kind links to its Codex entry.
    text: (e) => fellText(e),
  },
  revived: {
    category: 'combat',
    highlight: HIGHLIGHT_REVIVED,
    text: (e, nameOf) => [nameOf(e.by), ' calls ', e.name, ' back with ', mention(e.source), ` (${e.hp}/${e.maxHp} HP).`],
  },
  prizeWon: {
    category: 'loot',
    highlight: HIGHLIGHT_PRIZE_WON,
    text: (e) => [
      mention(e.def),
      ` is beaten: each survivor on the floor earns ${formatNumber(e.xp)} XP, and every class in the party gains ${formatNumber(e.mastery)} Mastery XP at run end (both before bonuses).`,
    ],
  },
  extraFloorEntered: {
    category: 'discovery',
    text: (e) => `Extra floor ${e.ordinal} reached (floor ${e.depth}). Its earnings get +${e.rate} percentage points.`,
  },
  fragmentsAwarded: {
    category: 'loot',
    text: (e) => [e.source.startsWith('monster.') ? mention(e.source, e.name) : e.name, `: +${formatNumber(e.amount)} Chart Fragments.`],
  },
  lostChartFound: {
    category: 'loot',
    text: (e) => [mention(e.monsterDef), ' carried ', mention(e.chart, e.name), '. The Cartographer will want it.'],
  },
  earningsLost: {
    category: 'system',
    text: (e) =>
      `The wipe costs ${Math.round(e.share * 100)}% of this run’s earnings: ${list(
        Object.entries(e.lost).map(([key, n]) => `${formatNumber(n)} ${currencyName(key)}`),
      )} lost. The rest is banked.`,
  },
  goldSettled: {
    category: 'system',
    text: (e) =>
      e.lost
        ? `All ${formatNumber(e.gold)} leftover gold is lost in the wipe.`
        : `${formatNumber(e.gold)} leftover gold converts to ${formatNumber(e.trophies)} ${e.trophies === 1 ? 'Trophy' : 'Trophies'}${tradeBonusNote(e.bonus)}.`,
  },
  itemsSettled: {
    category: 'system',
    text: (e) => {
      const things = `${formatNumber(e.items)} carried ${e.items === 1 ? 'item' : 'items'}`;
      return e.lost
        ? `${things} (worth ${formatNumber(e.value)}) ${e.items === 1 ? 'is' : 'are'} lost in the wipe.`
        : `${things} ${e.items === 1 ? 'sells' : 'sell'} for ${formatNumber(e.trophies)} ${e.trophies === 1 ? 'Trophy' : 'Trophies'} (value ${formatNumber(e.value)}${tradeBonusNote(e.bonus)}).`;
    },
  },
  // "The party stash (6 items) was sold at half price for 14 Trophies." (ETH-245)
  stashSettled: {
    category: 'system',
    text: (e) => `The party stash (${formatNumber(e.items)} ${e.items === 1 ? 'item' : 'items'}) was sold at half price for ${formatNumber(e.trophies)} ${e.trophies === 1 ? 'Trophy' : 'Trophies'}.`,
  },
  suppliesSettled: {
    category: 'system',
    text: (e) => {
      const clauses: LogPart[][] = [];
      const addClause = (counts: Readonly<Record<string, number>>, suffix: string) => {
        const items = supplyListParts(counts);
        if (items.length > 0) clauses.push([...items, suffix]);
      };
      addClause(e.returned, ' returned to the pantry');
      addClause(e.banked, ' banked to the pantry');
      addClause(e.sold, ' overflow sold for Trophies');
      addClause(e.lost, e.wipe ? ' lost in the wipe' : ' lost with the fallen');
      if (clauses.length === 0) return 'No supplies settled.';
      const parts: LogPart[] = ['Supplies: '];
      clauses.forEach((clause, i) => {
        if (i > 0) parts.push(', ');
        parts.push(...clause);
      });
      parts.push('.');
      return parts;
    },
  },
  runEnded: {
    category: 'system',
    text: (e) => `${OUTCOME_TEXT[e.outcome]} ${e.cause}`,
  },
};

/** What struck a fallen adventurer down, from their chronicle entry: "slain by a slate hound". */
function fellBy(m: ChronicleEntry, nameOf: NameOf): LogPart[] {
  const def = m.ids[0];
  if (def === undefined) return [];
  if (MONSTERS.has(def)) {
    const kind = MONSTERS.get(def);
    // A proper name, a unique's included (ETH-288), takes no article.
    if (m.shown?.proper === true || kind.unique === true) return [', slain by ', mention(def, m.shown?.name ?? kind.name)];
    const name = (m.shown?.name ?? kind.name).toLowerCase();
    return [`, slain by ${/^[aeiou]/.test(name) ? 'an' : 'a'} `, mention(def, name)];
  }
  if (STATUSES.has(def)) return [', worn down while ', mention(def, STATUSES.get(def).name.toLowerCase())];
  const killer = m.actors[1];
  return killer === undefined ? [] : [`, slain by ${nameOf(killer)}`];
}

/** How the run domain's chronicle moments read (ETH-120). */
export const RUN_DOMAIN_MOMENT_TEXT: MomentTextRecord = {
  adventurerFell: {
    kind: HIGHLIGHT_FELL,
    category: 'combat',
    // "Mira fell on floor 4, slain by a slate hound."
    text: (m, nameOf) => [`${nameOf(m.actors[0] ?? 0)} fell${onFloor(m.depth)}`, ...fellBy(m, nameOf), '.'],
  },
  adventurerRevived: {
    kind: HIGHLIGHT_REVIVED,
    category: 'combat',
    text: (m, nameOf) => `${nameOf(m.actors[0] ?? 0)} was called back from death${onFloor(m.depth)}.`,
  },
  prizeWon: {
    kind: HIGHLIGHT_PRIZE_WON,
    category: 'combat',
    // "The party beat the trial champion on floor 8."
    text: (m) => ['The party beat ', mention(m.ids[0] ?? '', MONSTERS.has(m.ids[0] ?? '') ? `the ${MONSTERS.get(m.ids[0] ?? '').name.toLowerCase()}` : 'a champion'), `${onFloor(m.depth)}.`],
  },
  earningsLost: {
    kind: MOMENT_EARNINGS_LOST,
    category: 'system',
    text: (m) => `The wipe cost ${m.amount ?? 0}% of the run’s earnings.`,
  },
};
