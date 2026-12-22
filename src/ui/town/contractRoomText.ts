/**
 * The "Right now" fact on a node that sells a contract slot (ETH-342): whether a run could use the
 * slot today. It explains only; buying stays allowed.
 */
import { DUNGEONS } from '../../content';
import type { UpgradeNodeDef } from '../../content';
import { availableDungeons, contractRoom, owns } from '../../meta';
import type { Profile } from '../../meta';

const LIMIT = 'Each contract can be taken once, and only one building quest per run.';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** The sentences for `node`, or `null` for a node that grants no contract slot. */
export function contractRoomText(node: UpgradeNodeDef, profile: Profile): string | null {
  if (!node.grants.some((g) => g.kind === 'capacity' && g.key === 'contractSlots')) return null;
  const { slots, fillable, laterQuest, dungeonIds } = contractRoom(profile);
  const have = `A run could take ${count(fillable, 'contract')} at most right now, and you have ${count(slots, 'slot')}`;
  if (owns(profile, node.id)) {
    const empty = slots - fillable;
    if (empty <= 0) return `${have}, so every slot can be used. ${LIMIT}`;
    const rest = `${have}, so ${empty} ${empty === 1 ? 'stays' : 'stay'} empty`;
    if (!laterQuest) return `${rest} for now. ${LIMIT}`;
    return empty === 1
      ? `${rest} until a building quest is offered. ${LIMIT}`
      : `${rest} for now. A building quest would fill one once it is offered. ${LIMIT}`;
  }
  if (fillable > slots) {
    // Name a dungeon only when some open one can't use the new slot.
    const only = availableDungeons(profile).length > dungeonIds.length && dungeonIds[0] !== undefined;
    const where = only ? ` in ${DUNGEONS.get(dungeonIds[0] as string).name}` : '';
    return `${have}, so this one would be used at once${where}. ${LIMIT}`;
  }
  if (laterQuest && fillable === slots) return `${have}. This one would stay empty until a building quest is offered. ${LIMIT}`;
  return `${have}, so this one would stay empty for now. ${LIMIT}`;
}
