/**
 * The contracts panel (CLAUDE.md §2, step 7; ETH-024, ETH-384): the contracts as checkboxes,
 * one per contract slot. Victory needs every chosen one complete and the party back out. A run
 * always takes at least one, so the last one can't be cleared. Building and tier quests carry
 * an unlock badge naming the building (or building tier) they open.
 */
import { BUILDINGS, CONTRACTS, DUNGEONS, EXTRA_FLOOR_HELP, opensBuilding, opensTier, STRATA, tierBand } from '../../../content';
import type { ContractDef } from '../../../content';
import { buildingQuestRefusal, capacity, chosenContracts, chosenDungeon, contractRoom, contractSlots, inDungeon, isAvailable, questOffer, withOptIns } from '../../../meta';
import { applyRewardMultiplier, contractDepthBonus, FRAGMENTS, relicFragments } from '../../../sim';
import { Explain } from '../../codex/Explain';
import { Tooltip } from '../../kit';
import { contractGoalText } from '../../shell/goodsText';
import { contractRewardText } from '../../shell/logText/quests';
import { roman } from '../../town/nodeText';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

function contractPay(base: Readonly<Record<string, number>>, bonus: number): Record<string, number> {
  if (bonus <= 0) return { ...base };
  return Object.fromEntries(Object.entries(base).map(([k, n]) => [k, applyRewardMultiplier(n, 1 + bonus / 100)]));
}

/** The relic's Chart Fragments (ETH-300), which the Guild's bonus does not reach. */
function withFragments(reward: Record<string, number>, fragments: number): Record<string, number> {
  return fragments === 0 ? reward : { ...reward, [FRAGMENTS]: (reward[FRAGMENTS] ?? 0) + fragments };
}

/** "Opens Smithy" or "Opens Guild Hall Tier II" for a building/tier quest; null otherwise. */
function questUnlockLabel(c: ContractDef): string | null {
  const bId = opensBuilding(c);
  if (bId === undefined || !BUILDINGS.has(bId)) return null;
  const building = BUILDINGS.get(bId);
  const fromTier = opensTier(c);
  return fromTier === undefined ? `Opens ${building.name}` : `Opens ${building.name} Tier ${roman(tierBand(building, fromTier))}`;
}

export function ContractsPanel({ profile, choices, update }: PreparePanelProps) {
  const slots = contractSlots(profile);
  const dungeonId = chosenDungeon(profile, choices.dungeon).id;
  const chosenDefs = chosenContracts(profile, choices.contracts, dungeonId);
  const chosen = chosenDefs.map((d) => d.id);
  const bonus = capacity(withOptIns(profile, choices.optIns), 'contractRewardBonus', 0);
  const full = chosen.length >= slots;
  // ETH-342: say so when this dungeon can't fill every slot, and name an open one that fills more.
  const room = contractRoom(profile, dungeonId);
  const best = contractRoom(profile);
  const fuller = best.usable > room.usable ? DUNGEONS.get(best.dungeonIds[0] as string).name : null;
  const toggle = (id: string, on: boolean) => {
    if (on) {
      // With one slot, picking another contract swaps it in.
      const kept = slots === 1 ? [] : chosen;
      update('contracts', { contractIds: [...kept, id] });
    } else if (chosen.length > 1) {
      update('contracts', { contractIds: chosen.filter((c) => c !== id) });
    }
  };
  return (
    <fieldset className={styles.choices}>
      <legend className={styles.label}>
        Contracts · {chosen.length} of {slots} {slots === 1 ? 'slot' : 'slots'}
      </legend>
      {CONTRACTS.all().map((c) => {
        const offer = questOffer(profile, c);
        // A building quest whose building is open is done and gone from the list (ETH-093).
        if (offer.state === 'done' || offer.state === 'hidden') return null;
        // A contract tied to a dungeon (ETH-210) stays off the list until that dungeon is open.
        if (c.dungeon !== undefined && !isAvailable(profile, c.dungeon)) return null;
        const elsewhere = !inDungeon(c, dungeonId);
        const home = c.dungeon !== undefined && DUNGEONS.has(c.dungeon) ? DUNGEONS.get(c.dungeon).name : '';
        const open = isAvailable(profile, c.id) && offer.state === 'offered' && !elsewhere;
        const on = chosen.includes(c.id);
        // With one slot a pick swaps the old one out, so only a second slot can clash.
        const refusal = on || slots === 1 || !open ? null : buildingQuestRefusal(chosenDefs, c);
        const locked = !open || refusal !== null || (on && chosen.length === 1) || (!on && full && slots > 1);
        const unlockLabel = questUnlockLabel(c);
        const goal = contractGoalText(c);
        return (
          <label key={c.id} className={styles.choice} data-disabled={open ? undefined : 'true'}>
            <input type="checkbox" name="prepare-contracts" value={c.id} checked={on} disabled={locked} onChange={(e) => toggle(c.id, e.currentTarget.checked)} />
            <span className={styles.choiceText}>
              <span className={styles.choiceName}>
                {!open && <span aria-hidden="true">🔒 </span>}
                <Explain id={c.id} />
                {unlockLabel !== null && (
                  <span className={open ? styles.questBadge : styles.questBadgeMuted}>
                    <span aria-hidden="true">🔓 </span>
                    {unlockLabel}
                  </span>
                )}
              </span>
              <span className={styles.note}>
                {c.foe !== undefined && `In ${STRATA.get(c.foe.stratum).name.replace(/^The /, 'the ')} · `}
                {goal !== null && `${goal} · `}
                Pays {contractRewardText(withFragments(contractPay(c.reward, bonus), relicFragments(c.id, dungeonId)), contractDepthBonus(c.id, DUNGEONS.get(dungeonId).depth.max, 1 + bonus / 100))}
                {bonus > 0 && ` (+${bonus}% Guild)`}
                {offer.state === 'locked' ? ` · not offered yet: ${offer.need}` : !open && !elsewhere && ' · locked: unlocked by an upgrade'}
                {elsewhere && ` · only offered in ${home}: pick it in the Dungeon section`}
                {refusal !== null && ` · ${refusal}`}
              </span>
            </span>
          </label>
        );
      })}
      {room.usable < slots && (
        <span className={styles.note}>
          {room.usable} of your {slots} slots can be filled in {DUNGEONS.get(dungeonId).name}: each contract once, and only one building
          quest per run.{fuller !== null && ` ${fuller} can fill ${best.usable}.`}
        </span>
      )}
      <span className={styles.note}>Victory needs every contract complete, then the walk back out.</span>
      <label className={styles.extraFloorChoice}>
        <Tooltip content={EXTRA_FLOOR_HELP}><span>Maximum extra floors</span></Tooltip>
        <input
          type="number"
          min={0}
          step={1}
          value={choices.extraFloors}
          aria-describedby="extra-floor-setting-description"
          onChange={({ currentTarget }) => {
            const value = currentTarget.value === '' ? 0 : currentTarget.valueAsNumber;
            if (Number.isSafeInteger(value) && value >= 0) update('extraFloors', value);
          }}
        />
        <span className={styles.note} id="extra-floor-setting-description">0 goes straight home. Each extra descent asks you first.</span>
      </label>
    </fieldset>
  );
}
