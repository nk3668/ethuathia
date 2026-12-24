// The right panel shows the party's tactics and one adventurer's at a time (ETH-395). These tests
// check the controls themselves, so they mount every part of them at once.
import { MemberTactics } from '../../src/ui/tactics/MemberTactics';
import { PartyTactics, ResetTactics } from '../../src/ui/tactics/PartyTactics';
import { useBuildLinks, useMembers } from '../../src/ui/tactics/useTactics';

export function AllTactics() {
  const links = useBuildLinks();
  const members = useMembers();
  return (
    <div data-testid="tactics-panel">
      <PartyTactics links={links} />
      {members.map((m) => (
        <MemberTactics key={m.id} id={m.id} links={links} />
      ))}
      <ResetTactics links={links} />
    </div>
  );
}
