/**
 * Floor progress for an extendable step budget (ETH-329). A stair bounce between two floors is not progress: only a new
 * deepest floor going down, or, once the party has turned back, a new shallowest floor on the way out, moves the clock.
 */
export class FloorProgress {
  /** The step of the last progress. The start of the run counts, so the first window is free. */
  lastStep = 0;
  private deepest = 1;
  private shallowest = Infinity;
  private turnedBack = false;

  /** The party turned back for the surface: from now on a new shallowest floor is progress. */
  turnBack(): void {
    this.turnedBack = true;
    this.shallowest = this.deepest;
  }

  /** A party member entered the floor at `depth` on `step`. */
  entered(depth: number, step: number): void {
    if (depth > this.deepest) {
      this.deepest = depth;
      this.lastStep = step;
    }
    if (this.turnedBack && depth < this.shallowest) {
      this.shallowest = depth;
      this.lastStep = step;
    }
  }
}
