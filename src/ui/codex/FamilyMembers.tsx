import { MONSTERS, unreachedContent } from '../../content';
import { useDiscovered } from './useDiscovered';

/** The members of `family` met so far, by name, and how many are still unmet. */
export function FamilyMembers({ family }: { family: string }) {
  const discovered = useDiscovered();
  const unreached = unreachedContent();
  // An unmet member that no dungeon can show yet isn't counted (ETH-414).
  const members = MONSTERS.all().filter((m) => m.family === family && ((discovered[m.id]?.length ?? 0) > 0 || !unreached.has(m.id)));
  const met = members.filter((m) => (discovered[m.id]?.length ?? 0) > 0);
  const unmet = members.length - met.length;
  const names = met.map((m) => m.name).join(', ');
  if (met.length === 0) return <>None met yet</>;
  return <>{unmet === 0 ? names : `${names}, and ${unmet} not yet met`}</>;
}
