/**
 * One-click building / tier quest shortcut inside Town (ETH-384): lets the player add an offered
 * unlock quest straight into their next run's contracts (and jump to Embark) without hunting.
 */
import { opensBuilding } from '../../content';
import type { ContractDef } from '../../content';
import { chosenContracts, chosenDungeon, contractSlots, questOffer } from '../../meta';
import { Button } from '../kit';
import type { PrepareHubTab } from '../prepare/types';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';
import styles from './TownPanel.module.css';

export interface QuestActionProps {
  readonly quest: ContractDef;
  onOpenTab?(tab: PrepareHubTab): void;
}

export function QuestAction({ quest, onOpenTab }: QuestActionProps) {
  const profile = useProfileStore((s) => s.profile);
  const updateRunChoices = useProfileStore((s) => s.updateRunChoices);
  const runActive = useRunActive();

  const offer = questOffer(profile, quest);
  if (offer.state !== 'offered') return null;

  const currentDungeon = chosenDungeon(profile, profile.prepare.choices.dungeon);
  const targetDungeonId = quest.dungeon ?? currentDungeon.id;
  const chosenInTarget = chosenContracts(profile, profile.prepare.choices.contracts, targetDungeonId);
  const alreadySelected = chosenInTarget.some((c) => c.id === quest.id) && currentDungeon.id === targetDungeonId;

  if (alreadySelected) {
    return (
      <span className={styles.questActionRow}>
        <span className={styles.questSelected}>✓ Selected for next run</span>
        {onOpenTab !== undefined && (
          <Button variant="ghost" onClick={() => onOpenTab('embark')}>
            View Embark →
          </Button>
        )}
      </span>
    );
  }

  const takeQuest = () => {
    const slots = contractSlots(profile);
    const keep = chosenInTarget
      .filter((c) => opensBuilding(c) === undefined)
      .slice(0, Math.max(0, slots - 1))
      .map((c) => c.id);
    const nextIds = [...keep, quest.id];
    updateRunChoices({
      ...(quest.dungeon !== undefined ? { dungeon: { dungeonId: quest.dungeon } } : {}),
      contracts: { contractIds: nextIds },
    });
  };

  return (
    <Button
      variant="secondary"
      disabledReason={runActive ? 'Contracts can only be changed between runs.' : undefined}
      onClick={takeQuest}
    >
      Take quest
    </Button>
  );
}
