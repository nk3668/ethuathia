/**
 * The core domain's commands (docs/ARCHITECTURE.md §3.5). Feature domains declare theirs in
 * their own `src/sim/<domain>/` files; `domains.ts` joins every record into `COMMANDS`.
 */
import type { ActionRequest } from './actions';
import { GEAR_ORDER_COMMANDS } from './ai/gearOrder';
import { GIVE_ORDER_COMMANDS } from './ai/giveOrder';
import { STASH_ORDER_COMMANDS } from './ai/stashOrder';
import type { GiveOrderCommand } from './ai/giveOrder';
import type { OrderGearCommand } from './ai/gearOrder';
import { POSSESSION_COMMANDS } from './ai/possession';
import type { PossessionCommand } from './ai/possession';
import { TACTICS_COMMANDS } from './ai/tacticsCommand';
import type { SetTacticsCommand } from './ai/tacticsCommand';
import { parseRequest } from './actions';
import { gateRefusal } from './floors/gates';
import { encounterTarget } from './floors/encounters';
import type { CommandRecord } from './commands';
import type { ActorEntity, EntityId } from './state';

/**
 * Overrides `actor`'s next decision with `action`. Possession sends one of these per key press
 * (ETH-066); a possessed adventurer waits for it, any other resumes the AI after it.
 */
export interface PlayerActionCommand {
  type: 'playerAction';
  actor: EntityId;
  action: ActionRequest;
}

/** The core domain's commands: player actions, possession (`ai/possession.ts`, ETH-066) and `setTactics` (`ai/tacticsCommand.ts`, ETH-162). */
export type CoreCommand = PlayerActionCommand | PossessionCommand | SetTacticsCommand | OrderGearCommand | GiveOrderCommand;

export const CORE_COMMANDS: CommandRecord<CoreCommand> = {
  playerAction: {
    type: 'playerAction',
    apply(state, raw, emit) {
      const entity = typeof raw.actor === 'number' ? state.entities[raw.actor] : undefined;
      if (entity === undefined) return `No entity ${String(raw.actor)}`;
      if (entity.groveKeeper !== undefined) return 'Grove keepers act on their own';
      if (entity.actor === undefined) return `Entity ${entity.id} cannot act`;
      // Parsed into a fresh object, so nothing the caller holds ends up in the state.
      // `order` marks a request that came from a gear order (ETH-215); only `takeGearOrder` sets it, never a player's action.
      if (typeof raw.action === 'object' && raw.action !== null && 'order' in raw.action) return 'An action cannot carry "order": use the orderGear command';
      const request = parseRequest(raw.action);
      if (typeof request === 'string') return request;
      // A sealed gate the guild can't open says so without costing the turn (ETH-303): nothing is queued.
      const refused = gateRefusal(state, entity as ActorEntity, request);
      if (refused !== null) {
        emit(refused);
        return null;
      }
      const keeper = request.id === 'interact' && request.keeper === undefined
        ? encounterTarget(state, entity as ActorEntity, request.pos)
        : undefined;
      entity.actor.queued = request.id === 'interact' && keeper?.groveKeeper !== undefined
        ? { ...request, keeper: keeper.id, pos: { ...keeper.pos } }
        : request;
      return null;
    },
  },
  ...POSSESSION_COMMANDS,
  ...TACTICS_COMMANDS,
  ...GEAR_ORDER_COMMANDS,
  ...GIVE_ORDER_COMMANDS,
  ...STASH_ORDER_COMMANDS,
};
