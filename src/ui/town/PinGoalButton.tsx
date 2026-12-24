/**
 * The pin control in the Town's upgrade details (ETH-227): makes an upgrade the goal line's goal,
 * or goes back to the automatic pick. It spends nothing, so it works during a run too.
 */
import { canBeGoal } from '../../meta';
import { Button, Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';

export function PinGoalButton({ nodeId }: { readonly nodeId: string }) {
  const offered = useProfileStore((s) => canBeGoal(s.profile, nodeId));
  const pinned = useProfileStore((s) => s.profile.goal.pinned === nodeId);
  const pin = useProfileStore((s) => s.pinGoal);
  if (!offered) return null;
  return (
    <Tooltip
      content={
        pinned
          ? 'This is your goal in the top bar and the run summary. Click to unpin and let the game pick the closest upgrade.'
          : 'Show this upgrade as your goal in the top bar and the run summary. Buying it unpins it.'
      }
    >
      <Button variant="ghost" aria-pressed={pinned} onClick={() => pin(pinned ? null : nodeId)}>
        <span aria-hidden="true">⚑ </span>
        {pinned ? 'Pinned as goal' : 'Pin as goal'}
      </Button>
    </Tooltip>
  );
}
