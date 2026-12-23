/**
 * Tier-band grouping, connected-path highlighting, and per-building progress helpers for the
 * Option 3 Town Upgrade Tree (ETH-384). Pure functions only.
 */
import { buildingNodes, maxRank, tierBand, tierGateId } from '../../content';
import type { BuildingDef, UpgradeNodeDef } from '../../content';
import { canPurchase, closedGates, latestUnlocks, rankOf } from '../../meta';
import type { ClosedGate, Profile } from '../../meta';
import type { NodeTreeHighlight } from '../kit';

export interface CompactChainNode {
  readonly node: UpgradeNodeDef;
  readonly row: number;
  readonly column: number;
  readonly crossBandReqs: readonly string[];
}

export interface TierBandGroup {
  readonly band: number;
  readonly fromRow: number;
  readonly gate: ClosedGate | null;
  readonly fresh: boolean;
  readonly standalone: readonly UpgradeNodeDef[];
  readonly chains: readonly CompactChainNode[];
  readonly ownedCount: number;
  readonly totalCount: number;
}

/**
 * Splits a building's nodes into its actual Building Tiers (I, II, III…), separating independent
 * standalone upgrades from connected dependency chains within each band.
 */
export function buildTierBands(building: BuildingDef, nodes: readonly UpgradeNodeDef[], profile: Profile): TierBandGroup[] {
  const gates = closedGates(profile, building.id);
  const freshIds = new Set(latestUnlocks(profile).map((u) => u.id));
  const byBand = new Map<number, UpgradeNodeDef[]>();
  for (const node of nodes) {
    const band = tierBand(building, node.tier);
    const list = byBand.get(band) ?? [];
    list.push(node);
    byBand.set(band, list);
  }

  const out: TierBandGroup[] = [];
  for (const [band, bandNodes] of [...byBand.entries()].sort(([a], [b]) => a - b)) {
    const fromRow = Math.min(...bandNodes.map((n) => n.tier));
    const gateDef = (building.tierGates ?? []).find((g) => tierBand(building, g.fromTier) === band);
    const gate = gateDef === undefined ? null : (gates.find((g) => g.fromTier === gateDef.fromTier) ?? null);
    const fresh = gateDef !== undefined && freshIds.has(tierGateId(building.id, gateDef.fromTier));

    const bandIds = new Set(bandNodes.map((n) => n.id));
    const sameBandParents = new Set(bandNodes.flatMap((n) => n.requires.filter((req) => bandIds.has(req))));

    const standalone: UpgradeNodeDef[] = [];
    const chainDefs: UpgradeNodeDef[] = [];
    for (const node of bandNodes) {
      const hasChain = node.requires.length > 0 || sameBandParents.has(node.id);
      if (hasChain) chainDefs.push(node);
      else standalone.push(node);
    }

    standalone.sort((a, b) => a.tier - b.tier || a.column - b.column);

    const distinctRows = [...new Set(chainDefs.map((n) => n.tier))].sort((a, b) => a - b);
    const distinctCols = [...new Set(chainDefs.map((n) => n.column))].sort((a, b) => a - b);
    const rowIndex = new Map(distinctRows.map((r, idx) => [r, idx + 1]));
    const colIndex = new Map(distinctCols.map((c, idx) => [c, idx]));

    const chains: CompactChainNode[] = [...chainDefs]
      .sort((a, b) => a.tier - b.tier || a.column - b.column)
      .map((node) => ({
        node,
        row: rowIndex.get(node.tier) ?? 1,
        column: colIndex.get(node.column) ?? 0,
        crossBandReqs: node.requires.filter((req) => !bandIds.has(req)),
      }));

    const ownedCount = bandNodes.filter((n) => rankOf(profile, n.id) >= 1).length;
    out.push({
      band,
      fromRow,
      gate,
      fresh,
      standalone,
      chains,
      ownedCount,
      totalCount: bandNodes.length,
    });
  }
  return out;
}

/**
 * Finds the full prerequisite chain (upstream) and dependents (downstream) for `activeId`.
 * Returns `null` when nothing is active or when the node has no connected edges (so hovering
 * a standalone perk never dims the tree).
 */
export function connectedPath(nodes: readonly UpgradeNodeDef[], activeId: string | null): NodeTreeHighlight | null {
  if (activeId === null) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const start = byId.get(activeId);
  if (start === undefined) return null;

  const activeNodes = new Set<string>([activeId]);
  const activeEdges = new Set<string>();

  // Walk upstream prerequisites.
  const upStack = [activeId];
  while (upStack.length > 0) {
    const id = upStack.pop() as string;
    const node = byId.get(id);
    if (node === undefined) continue;
    for (const reqId of node.requires) {
      if (!byId.has(reqId)) continue;
      activeEdges.add(`${reqId}>${id}`);
      if (!activeNodes.has(reqId)) {
        activeNodes.add(reqId);
        upStack.push(reqId);
      }
    }
  }

  // Walk downstream dependents.
  const downStack = [activeId];
  while (downStack.length > 0) {
    const id = downStack.pop() as string;
    for (const node of nodes) {
      if (!node.requires.includes(id)) continue;
      activeEdges.add(`${id}>${node.id}`);
      if (!activeNodes.has(node.id)) {
        activeNodes.add(node.id);
        downStack.push(node.id);
      }
    }
  }

  if (activeEdges.size === 0) return null;
  return { nodes: activeNodes, edges: activeEdges };
}

export interface BuildingProgress {
  readonly owned: number;
  readonly total: number;
  readonly affordable: number;
}

/** Counts bought nodes (maxed or partly ranked), total nodes, and currently affordable nodes in a building. */
export function buildingProgress(profile: Profile, buildingId: string): BuildingProgress {
  const nodes = buildingNodes(buildingId);
  let owned = 0;
  let affordable = 0;
  for (const node of nodes) {
    const rank = rankOf(profile, node.id);
    if (rank >= maxRank(node) || rank > 0) owned += 1;
    if (canPurchase(profile, node.id).ok) affordable += 1;
  }
  return { owned, total: nodes.length, affordable };
}

/** Where a node sits in its track: `depth` is its column, `row` and `span` the grid rows its subtree covers. */
export interface TreePlace {
  readonly depth: number;
  readonly row: number;
  readonly span: number;
}

export interface HorizontalTrack {
  readonly key: string;
  readonly columns: readonly (readonly CompactChainNode[])[];
  readonly places: ReadonlyMap<string, TreePlace>;
}

const byPosition = (a: CompactChainNode, b: CompactChainNode): number => a.node.tier - b.node.tier || a.node.column - b.node.column;

/**
 * Lays a tier band's chain nodes out as trees read left to right (ETH-384). Each leaf takes a row of
 * its own and a parent spans its children's rows, so subtrees never share a row and connectors never
 * cross. It assumes one parent per node within a tier band (`townTrees.test.ts` holds the content to
 * that): a node with several would hang under the first it lists, and its other connectors could cross.
 */
export function layoutTree(chains: readonly CompactChainNode[]): ReadonlyMap<string, TreePlace> {
  const byId = new Map(chains.map((c) => [c.node.id, c]));
  const children = new Map<string, CompactChainNode[]>();
  const roots: CompactChainNode[] = [];
  for (const c of [...chains].sort(byPosition)) {
    const parent = c.node.requires.find((id) => byId.has(id));
    if (parent === undefined) roots.push(c);
    else children.set(parent, [...(children.get(parent) ?? []), c]);
  }

  const places = new Map<string, TreePlace>();
  /** Places `entry` and its subtree from grid row `row`, and returns how many rows it took. */
  const place = (entry: CompactChainNode, depth: number, row: number): number => {
    let used = 0;
    for (const child of children.get(entry.node.id) ?? []) used += place(child, depth + 1, row + used);
    const span = Math.max(1, used);
    places.set(entry.node.id, { depth, row, span });
    return span;
  };
  let row = 0;
  for (const root of roots) row += place(root, 0, row);
  return places;
}

/** A tier band's chain nodes by tree depth (`0..maxDepth`), each column from top to bottom. */
export function buildHorizontalColumns(chains: readonly CompactChainNode[]): CompactChainNode[][] {
  return columnsOf(chains, layoutTree(chains));
}

function columnsOf(chains: readonly CompactChainNode[], places: ReadonlyMap<string, TreePlace>): CompactChainNode[][] {
  const columns: CompactChainNode[][] = [];
  const at = (c: CompactChainNode): TreePlace => places.get(c.node.id) as TreePlace;
  for (const c of [...chains].sort((a, b) => at(a).depth - at(b).depth || at(a).row - at(b).row)) {
    (columns[at(c).depth] ??= []).push(c);
  }
  return columns;
}

/**
 * Partitions a tier band's chain nodes into connected components (joining intra-band `requires`
 * edges) so independent mini-trees render on their own clean horizontal tracks (ETH-384).
 */
export function buildHorizontalTracks(chains: readonly CompactChainNode[]): HorizontalTrack[] {
  if (chains.length === 0) return [];

  const byId = new Map(chains.map((c) => [c.node.id, c]));
  const adj = new Map<string, Set<string>>();
  for (const c of chains) adj.set(c.node.id, new Set());
  const link = (a: string, b: string) => {
    if (a === b) return;
    adj.get(a)?.add(b);
    adj.get(b)?.add(a);
  };

  for (const c of chains) {
    for (const reqId of c.node.requires) {
      if (byId.has(reqId)) link(c.node.id, reqId);
    }
  }

  const visited = new Set<string>();
  const components: CompactChainNode[][] = [];
  for (const start of chains) {
    if (visited.has(start.node.id)) continue;
    const queue = [start.node.id];
    visited.add(start.node.id);
    const comp: CompactChainNode[] = [];
    while (queue.length > 0) {
      const id = queue.shift() as string;
      const entry = byId.get(id);
      if (entry !== undefined) comp.push(entry);
      for (const next of adj.get(id) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    components.push(comp);
  }

  const compSortKey = (comp: readonly CompactChainNode[]) => ({
    minTier: Math.min(...comp.map((c) => c.node.tier)),
    minCol: Math.min(...comp.map((c) => c.node.column)),
  });
  components.sort((a, b) => {
    const ka = compSortKey(a);
    const kb = compSortKey(b);
    return ka.minTier - kb.minTier || ka.minCol - kb.minCol;
  });

  return components.map((comp) => {
    const places = layoutTree(comp);
    return { key: comp.map((c) => c.node.id).sort().join('|'), columns: columnsOf(comp, places), places };
  });
}
