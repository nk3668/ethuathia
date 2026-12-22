/**
 * How many contracts one run could hold right now, whatever the slots (ETH-342): the Guild Hall
 * sells more slots than the contract pool can always fill, so the Town and Prepare screens say so.
 * Derived from the Prepare rules (`availableContracts`, `buildingQuestRefusal`), so a bigger pool
 * changes the answer with nothing to edit here.
 */
import { CONTRACTS, isBuildingQuest } from '../../content';
import type { ContractDef } from '../../content';
import type { Profile } from '../profile';
import { availableDungeons, isAvailable } from './available';
import { buildingQuestRefusal, questOffer } from './buildingQuests';
import { availableContracts, contractSlots, inDungeon } from './contracts';

export interface ContractRoom {
  /** The contract slots the profile owns. */
  readonly slots: number;
  /** The most contracts one run could take on if it had slots enough. */
  readonly fillable: number;
  /** The slots a run can put to use: `min(slots, fillable)`. */
  readonly usable: number;
  /** No building quest is offered now, but one that isn't offered yet could fill a slot later. */
  readonly laterQuest: boolean;
  /** The dungeons (all open) a run could take `fillable` contracts into. */
  readonly dungeonIds: readonly string[];
}

/** The contracts one run could hold together in `dungeonId`, ignoring slots. */
function together(profile: Profile, dungeonId: string): ContractDef[] {
  const picked: ContractDef[] = [];
  for (const def of availableContracts(profile, dungeonId)) {
    if (buildingQuestRefusal(picked, def) === null) picked.push(def);
  }
  return picked;
}

/**
 * The contract room in `dungeonId`, or, without one (the Town), the best over the dungeons the
 * player has open. A dungeon that isn't open yet is never counted.
 */
export function contractRoom(profile: Profile, dungeonId?: string): ContractRoom {
  const ids = dungeonId === undefined ? availableDungeons(profile).map((d) => d.id) : [dungeonId];
  const held = ids.map((id) => ({ id, contracts: together(profile, id) }));
  const fillable = Math.max(0, ...held.map((h) => h.contracts.length));
  const hasQuest = held.some((h) => h.contracts.some(isBuildingQuest));
  const later = CONTRACTS.all().some((def) => {
    if (!isBuildingQuest(def) || !isAvailable(profile, def.id) || !inDungeon(def, dungeonId)) return false;
    const { state } = questOffer(profile, def);
    return state === 'locked' || state === 'hidden';
  });
  const slots = contractSlots(profile);
  return {
    slots,
    fillable,
    usable: Math.min(slots, fillable),
    laterQuest: !hasQuest && later,
    dungeonIds: held.filter((h) => h.contracts.length === fillable).map((h) => h.id),
  };
}
