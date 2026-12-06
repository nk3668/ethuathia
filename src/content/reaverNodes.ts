/**
 * A small helper for the Reaver's talent nodes (ETH-202), so the three tree files read as the design
 * page does: one line of data per node. It only fills the common fields.
 */
import { defineTalent } from './talents';
import type { TalentDef, TalentGrant, TalentNodeKind, TalentTreeDef } from './talents';

export interface ReaverNodeSpec {
  /** Short name used in the id: `talent.reaver_<key>`. */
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
}

/** Defines one Reaver talent node in `tree`. */
export function reaverNode(tree: TalentTreeDef, spec: ReaverNodeSpec): TalentDef {
  return defineTalent({
    id: `talent.reaver_${spec.key}`,
    name: spec.name,
    kind: spec.kind,
    description: spec.description,
    hint: `A Reaver talent in the ${tree.name} tree.`,
    tags: [...(spec.tags ?? [])],
    tree: tree.id,
    row: spec.row,
    column: spec.column,
    ...(spec.maxRank === undefined ? {} : { maxRank: spec.maxRank }),
    ...(spec.pick === true ? { exclusiveGroup: `${tree.id}.row3` } : {}),
    ...(spec.requires === undefined ? {} : { requires: spec.requires.map((k) => `talent.reaver_${k}`) }),
    grants: spec.grants,
  });
}
