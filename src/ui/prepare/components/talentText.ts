/**
 * Display labels and one-line effect summaries shared between `TalentsPanel` and `TalentTreeView`.
 */
import { ABILITIES } from '../../../content';
import type { TalentDef, TalentNodeKind } from '../../../content';
import { grantText } from '../../codex/renderers/talent';

export const KIND_LABEL: Readonly<Record<TalentNodeKind, string>> = {
  ability: 'Ability',
  upgrade: 'Upgrade',
  passive: 'Passive',
  capstone: 'Capstone',
};

/** One-line effect summary shown directly on a talent node (decorative; full text in tooltip & inspector). */
export function shortTalentEffect(node: TalentDef): string | null {
  const statGrant = node.grants.find((g) => g.kind !== 'ability');
  if (statGrant !== undefined) return grantText(statGrant);
  const abilityGrant = node.grants.find((g) => g.kind === 'ability');
  if (abilityGrant !== undefined) {
    const name = ABILITIES.has(abilityGrant.ability) ? ABILITIES.get(abilityGrant.ability).name : abilityGrant.ability;
    return `Grants ${name}`;
  }
  return null;
}
