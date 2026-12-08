/**
 * Codex view of monster families (ETH-042): what the family is and which of its monsters the
 * player has met. Unmet members are not named, so the list never gives away a monster before it
 * is seen. The entry itself is found when the first monster of the family is sighted.
 */
import { FAMILIES } from '../../../content';
import type { FamilyDef } from '../../../content';
import { defineCodexRenderer } from '../types';
import { FamilyMembers } from '../FamilyMembers';

export default defineCodexRenderer<FamilyDef>({
  registry: FAMILIES,
  label: 'Monster families',
  order: 31,
  hint: 'Meet a monster of this family.',
  fields: (def) => [
    { label: 'Members met', value: <FamilyMembers family={def.id} />, hint: 'The monsters of this family you have seen so far.', key: true },
  ],
});
