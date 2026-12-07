import { ABILITIES, ITEMS, TOWN_SUPPLIES } from '../../../content';
import { effectivePackCount, partyNeedsReagent, plannedPartyMembers, supplyStock } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Button, Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

/**
 * The Supplies panel on Prepare (ETH-173): lets the player choose how many reagents from the
 * Guild Hall pantry to pack into the next run (0 to `min(stock, maxPack)`).
 */
export function SuppliesPanel({ profile, choices, update }: PreparePanelProps) {
  const party = plannedPartyMembers(profile, choices.party.slots);
  const setPack = (itemId: string, qty: number) => {
    update('supplies', { pack: { ...choices.supplies.pack, [itemId]: qty } });
  };

  return (
    <div className={styles.choices}>
      <p className={styles.note}>
        Reagents packed from the Guild Hall pantry. Unused packets return on victory or retreat; supplies carried by fallen adventurers or lost in a wipe do not return, and dungeon-found overflow sells for Trophies.
      </p>
      {TOWN_SUPPLIES.map((def) => {
        const item = ITEMS.get(def.item);
        const stock = supplyStock(profile, def.item);
        const limit = Math.min(stock, def.maxPack);
        const needs = partyNeedsReagent(party, def.item);
        const users = ABILITIES.all().filter((a) => a.reagent === def.item).map((a) => a.name);
        const count = effectivePackCount(profile, choices.supplies, party, def.item);
        const autoDefault = !Object.hasOwn(choices.supplies.pack, def.item) && count > 0 && needs;
        const minusDisabledReason = count <= 0 ? 'Packing 0.' : undefined;
        const plusDisabledReason = !needs
          ? `No party member knows ${users.length > 0 ? users.join(' or ') : 'an ability that uses it'}.`
          : stock <= 0
            ? 'None in the Guild Hall pantry.'
            : count >= limit
              ? `At limit (${limit}).`
              : undefined;
        const minusButton = (
          <Button
            variant="secondary"
            aria-label={`Pack fewer ${item.name}`}
            disabledReason={minusDisabledReason}
            onClick={() => setPack(def.item, Math.max(0, count - 1))}
          >
            −
          </Button>
        );
        const plusButton = (
          <Button
            variant="secondary"
            aria-label={`Pack more ${item.name}`}
            disabledReason={plusDisabledReason}
            onClick={() => setPack(def.item, Math.min(limit, count + 1))}
          >
            +
          </Button>
        );
        return (
          <div key={def.item} className={styles.supplyCard} data-on={count > 0} data-testid={`prepare-supply-${def.item}`}>
            <div className={styles.supplyHeader}>
              <span className={styles.choiceName}>
                <Explain id={item.id} reveal />
              </span>
              <Tooltip content="Packets stored in the Guild Hall pantry. Packed packets are deducted on descend; unused ones return on victory or retreat.">
                <span className={styles.note} tabIndex={0}>
                  Pantry: {stock} / {def.maxStock}
                </span>
              </Tooltip>
            </div>
            <div className={styles.supplyControls}>
              {minusDisabledReason === undefined ? (
                <Tooltip content="Pack one fewer for the run.">{minusButton}</Tooltip>
              ) : (
                minusButton
              )}
              <span data-testid={`prepare-supply-count-${def.item}`}>
                Packing: <strong>{count}</strong>
                {autoDefault ? ' (auto)' : ''}
              </span>
              {plusDisabledReason === undefined ? (
                <Tooltip content="Pack one more from the Guild Hall pantry.">{plusButton}</Tooltip>
              ) : (
                plusButton
              )}
            </div>
            <span className={styles.note}>{def.description}</span>
          </div>
        );
      })}
    </div>
  );
}
