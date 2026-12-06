/**
 * A small helper for the Lorekeeper's talent nodes (ETH-203), so the three tree files read as the
 * design page does: one line of data per node. It only fills the common fields.
 */
import { defineTalent } from './talents';
import type { TalentDef, TalentGrant, TalentNodeKind, TalentTreeDef } from './talents';

export interface NodeSpec {
  /** Short name used in the id: `talent.lorekeeper_<key>`. */
  readonly key: string;
  readonly name: string;
  readonly kind: TalentNodeKind;
  readonly row: number;
  readonly column: number;
  readonly description: string;
  readonly grants: readonly TalentGrant[];
  readonly maxRank?: number;
  /** One of the two nodes of the row-3 pick-one. */
  readonly pick?: true;
  /** Keys of nodes in the same tree that must be held first. */
  readonly requires?: readonly string[];
  readonly tags?: readonly string[];
  readonly locked?: string;
}

/** Defines one Lorekeeper talent node in `tree`. */
export function lorekeeperNode(tree: TalentTreeDef, spec: NodeSpec): TalentDef {
  return defineTalent({
    id: `talent.lorekeeper_${spec.key}`,
    name: spec.name,
    kind: spec.kind,
    description: spec.description,
    hint: `A Lorekeeper talent in the ${tree.name} tree.`,
    tags: [...(spec.tags ?? [])],
    tree: tree.id,
    row: spec.row,
    column: spec.column,
    ...(spec.maxRank === undefined ? {} : { maxRank: spec.maxRank }),
    ...(spec.pick === true ? { exclusiveGroup: `${tree.id}.row3` } : {}),
    ...(spec.requires === undefined ? {} : { requires: spec.requires.map((k) => `talent.lorekeeper_${k}`) }),
    ...(spec.locked === undefined ? {} : { locked: spec.locked }),
    grants: spec.grants,
  });
}
