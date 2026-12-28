/** Log wording for the quests domain's events (`src/sim/quests/`). One entry per event type. */
import { BOUNTY_GIVER_PLEAS, CONTRACTS, ITEMS, STRATA } from '../../../content';
import type { GatherObjective } from '../../../content';
import { formatNumber } from '../../../core';
import { FRAGMENTS } from '../../../sim';
import type { DepthBonus, KnownReward, QuestsEvent, RewardAmounts } from '../../../sim';
import { goodsNoun } from '../goodsText';
import { currencyName } from '../runSummaryText';
import { defineHighlight, mention } from './types';
import { onFloor } from './types';
import type { LogPart, LogTextRecord, MomentTextRecord } from './types';

/** A contract is complete. */
export const HIGHLIGHT_CONTRACT_COMPLETE = defineHighlight({
  id: 'contractComplete',
  label: 'A contract is complete',
  description: 'The party completes one of the contracts it took on, such as picking up the relic.',
});

/** Keep every unit of a Guild-adjusted quest quote visible (e.g. 1.32k). */
export function questAmount(amount: number): string {
  return amount >= 1000 && amount < 1_000_000 ? `${amount / 1000}k` : formatNumber(amount);
}

/** "100 Renown", "100 Renown and 20 Trophies". */
export function rewardText(reward: RewardAmounts): string {
  const parts = Object.entries(reward).map(([key, amount]) => `${questAmount(amount)} ${currencyName(key)}`);
  if (parts.length === 0) return 'nothing';
  return parts.length === 1 ? (parts[0] as string) : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) as string}`;
}

/**
 * A contract's reward as far as the player may know it, for every surface that shows one: the
 * amounts, plus the depth rule while the total is secret ("100 Renown, plus 140 for each floor the
 * dungeon has past 12"). `amounts` words the known part.
 */
export function contractRewardText(reward: RewardAmounts, depthBonus?: DepthBonus, amounts: (reward: RewardAmounts) => string = rewardText): string {
  if (depthBonus === undefined) return amounts(reward);
  // The depth rule adds Renown, so the relic's Chart Fragments (ETH-300) are said after it.
  const { [FRAGMENTS]: fragments, ...rest } = reward;
  const text = `${amounts(rest)}, plus ${formatNumber(depthBonus.perFloor)} for each floor the dungeon has past ${depthBonus.past}`;
  return fragments === undefined ? text : `${text}, and ${amounts({ [FRAGMENTS]: fragments })}`;
}

/** "the stairs to the Chandlery have collapsed", for a slay contract (ETH-026). */
function lostWay(contract: string): string {
  const stratum = CONTRACTS.has(contract) ? CONTRACTS.get(contract).foe?.stratum : undefined;
  const name = stratum !== undefined && STRATA.has(stratum) ? STRATA.get(stratum).name.replace(/^The /, 'the ') : 'its foe';
  return `the stairs to ${name} have collapsed`;
}

/** The `gather` objective of a contract (ETH-027), or `undefined` for any other. */
function gatherOf(contract: string): GatherObjective | undefined {
  const objective = CONTRACTS.has(contract) ? CONTRACTS.get(contract).objective : undefined;
  return objective?.kind === 'gather' ? objective : undefined;
}

function contractList(contracts: readonly ({ contract: string } & KnownReward)[]): LogPart[] {
  const out: LogPart[] = [];
  contracts.forEach((c, i) => {
    if (i > 0) out.push(i === contracts.length - 1 ? ' and ' : ', ');
    out.push(mention(c.contract), ` (${contractRewardText(c.reward, c.depthBonus)})`);
  });
  return out;
}

export const QUESTS_LOG_TEXT: LogTextRecord<QuestsEvent> = {
  bountiesTaken: {
    category: 'system',
    text: (e) => [
      e.bounties.length === 1 ? 'Bounty: ' : 'Bounties: ',
      ...e.bounties.flatMap((b, i): LogPart[] => [i === 0 ? '' : ' and ', mention(b.bounty), ` (${rewardText(b.reward)} before Omens)`]),
      '.',
    ],
  },
  bountyFound: {
    category: 'discovery',
    text: (e) => [`${BOUNTY_GIVER_PLEAS[e.encounter] ?? ''} Bounty: `.trimStart(), mention(e.bounty), ` (${rewardText(e.reward)} before Omens).`],
  },
  bountyProgress: {
    category: 'discovery',
    text: (e) => [mention(e.bounty), `: ${e.current} of ${e.target}.`],
  },
  bountyCompleted: {
    category: 'loot',
    text: (e, nameOf) => [
      'Bounty done: ',
      mention(e.bounty),
      e.actor === null ? '' : ` (${nameOf(e.actor)})`,
      `. ${rewardText(e.reward)} before Omens, at risk until the party is out.`,
    ],
  },
  // Names neither the side nor the way: the party may not have read the signs.
  branchCrossed: { category: 'discovery', quiet: true, text: () => 'The party reaches the floor where the two ways meet again.' },
  contractsTaken: {
    category: 'system',
    text: (e) => [e.contracts.length === 1 ? 'Contract: ' : 'Contracts: ', ...contractList(e.contracts), '.'],
  },
  contractProgress: {
    category: 'discovery',
    text: (e) => [mention(e.contract), `: ${e.current} of ${e.target}.`],
  },
  contractCompleted: {
    category: 'loot',
    highlight: HIGHLIGHT_CONTRACT_COMPLETE,
    text: (e, nameOf) => [
      'Contract complete: ',
      mention(e.contract),
      e.actor === null ? '' : ` (${nameOf(e.actor)})`,
      `. ${rewardText(e.reward)} at risk until the party is out.`,
    ],
  },
  contractLost: {
    category: 'combat',
    text: (e) => [mention(e.contract), ` is no longer complete: ${gatherOf(e.contract) === undefined ? 'its bearer has fallen' : 'the party carries too few'}.`],
  },
  contractFoeGivenUp: {
    category: 'combat',
    text: (e) => [
      'The party gives up the hunt on this floor (',
      mention(e.contract),
      { post: '): nobody was at the post.', unreachable: '): there is no way to reach it.', budget: '): it has spent too long here.' }[e.reason],
    ],
  },
  contractImpossible: {
    category: 'combat',
    text: (e) => {
      const objective = CONTRACTS.has(e.contract) ? CONTRACTS.get(e.contract).objective : undefined;
      const why: LogPart[] =
        objective?.kind === 'recover'
          ? ['the ', mention(objective.item), ' has been left behind']
          : [objective?.kind === 'gather' ? `too few ${goodsNoun(objective.item)} are left to find` : lostWay(e.contract)];
      return [mention(e.contract), ' can’t be completed this run: ', ...why, '.'];
    },
  },
  contractGoodsDropped: {
    category: 'combat',
    text: (e, nameOf) => {
      const from = `${nameOf(e.actor)}’s pack.`;
      // The relic and the building quests' items are one of a kind, so they go by name (ETH-431).
      if (!ITEMS.has(e.item) || !(ITEMS.get(e.item).tags ?? []).includes('goods')) return ['The ', mention(e.item), ` falls from ${from}`];
      return [e.qty === 1 ? `A ${goodsNoun(e.item, 1)} falls from ` : `${e.qty} ${goodsNoun(e.item)} fall from `, from];
    },
  },
};

/** How the quests domain's chronicle moments read (ETH-120). */
export const QUESTS_MOMENT_TEXT: MomentTextRecord = {
  contractComplete: {
    kind: HIGHLIGHT_CONTRACT_COMPLETE,
    category: 'loot',
    text: (m, nameOf) => [
      'Contract complete: ',
      mention(m.ids[0] ?? ''),
      m.actors[0] === undefined ? '' : ` (${nameOf(m.actors[0])})`,
      `${onFloor(m.depth)}.`,
    ],
  },
};
