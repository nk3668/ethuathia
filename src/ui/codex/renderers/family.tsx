/**
 * Codex view of monster families (ETH-042): what the family is and which of its monsters the
 * player has met. Unmet members are not named, so the list never gives away a monster before it
 * is seen. The entry itself is found when the first monster of the family is sighted.
 */
import { FAMILIES, MONSTERS } from '../../../content';
import type { FamilyDef } from '../../../content';
import { defineCodexRenderer } from '../types';
import { FamilyMembers } from '../FamilyMembers';

export default defineCodexRenderer<FamilyDef>({
  registry: FAMILIES,
  label: 'Monster families',
  order: 31,
  hint: 'Meet a monster of this family.',
  // A family is found when any of its monsters is: this also covers saves from before families existed.
  derivedMarks: (def, discovered) => (MONSTERS.all().some((m) => m.family === def.id && (discovered[m.id]?.length ?? 0) > 0) ? ['seen'] : []),
  fields: (def) => [
    { label: 'Members met', value: <FamilyMembers family={def.id} />, hint: 'The monsters of this family you have seen so far.', key: true },
  ],
});
