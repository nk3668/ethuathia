/**
 * Helper for the Mistcaller's talent nodes (ETH-204), mirroring `lorekeeperNodes.ts` so the three
 * tree files stay concise and readable.
 */
import { defineTalent } from './talents';
import type { TalentDef, TalentGrant, TalentNodeKind, TalentTreeDef } from './talents';

export interface MistcallerNodeSpec {
  /** Short name used in the id: `talent.mistcaller_<key>`. */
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

/** Defines one Mistcaller talent node in `tree`. */
export function mistcallerNode(tree: TalentTreeDef, spec: MistcallerNodeSpec): TalentDef {
  return defineTalent({
    id: `talent.mistcaller_${spec.key}`,
    name: spec.name,
    kind: spec.kind,
    description: spec.description,
    hint: `A Mistcaller talent in the ${tree.name} tree.`,
    tags: [...(spec.tags ?? [])],
    tree: tree.id,
    row: spec.row,
    column: spec.column,
    ...(spec.maxRank === undefined ? {} : { maxRank: spec.maxRank }),
    ...(spec.pick === true ? { exclusiveGroup: `${tree.id}.row3` } : {}),
    ...(spec.requires === undefined ? {} : { requires: spec.requires.map((k) => `talent.mistcaller_${k}`) }),
    grants: spec.grants,
  });
}
