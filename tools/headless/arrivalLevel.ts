/**
 * The party's living mean level at a point inside a step (ETH-344). A step runs several actors, so
 * neither the view before it nor the one after it shows the party as it was when a floor was entered.
 */
import type { EntityId, HarnessView, SimEvent } from '../../src/sim';

/** The mean of the members' levels, `1` for an empty party. */
export function meanMemberLevel(levels: readonly number[]): number {
  return levels.length === 0 ? 1 : levels.reduce((a, b) => a + b, 0) / levels.length;
}

/**
 * Each party member's level and whether they are alive, seeded from the view before a step (so
 * nothing drifts from step to step) and moved on by that step's events in order. Nothing changes
 * who is in the party during a run, so ids outside the view are ignored.
 *
 * A death shows as `killed` (someone struck the blow) or a lethal `damaged` (a status tick) as it
 * happens, and as `fell` after the acting actor's turn. A death with neither of the first two would
 * only be seen at `fell`: that matters only if it came before a `floorEntered` in the same turn,
 * which the stairs action, damaging nobody before it emits the entry, does not do.
 */
export class PartyLevels {
  private readonly members: Map<EntityId, { level: number; alive: boolean }>;

  constructor(view: HarnessView) {
    this.members = new Map(view.party.map((m) => [m.id, { level: m.level, alive: m.alive }]));
  }

  record(e: SimEvent): void {
    if (e.type === 'leveledUp') this.set(e.actor, { level: e.level });
    else if (e.type === 'fell' || (e.type === 'damaged' && e.lethal === true)) this.set(e.actor, { alive: false });
    else if (e.type === 'killed') this.set(e.victim, { alive: false });
    else if (e.type === 'revived') this.set(e.actor, { alive: true });
  }

  /** The mean level of the members alive now (the fallen are left out), `1` if none is. */
  livingMean(): number {
    return meanMemberLevel([...this.members.values()].filter((m) => m.alive).map((m) => m.level));
  }

  private set(id: EntityId, change: { level?: number; alive?: boolean }): void {
    const member = this.members.get(id);
    if (member !== undefined) Object.assign(member, change);
  }
}
