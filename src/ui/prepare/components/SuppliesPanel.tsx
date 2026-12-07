import { ITEMS, TOWN_SUPPLIES } from '../../../content';
import { effectivePackCount, partyNeedsReagent, supplyStock } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Button, Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

/**
 * The Supplies panel on Prepare (ETH-173): lets the player choose how many reagents from the
 * Guild Hall pantry to pack into the next run (0 to `min(stock, maxPack)`).
 */
export function SuppliesPanel({ profile, choices, update }: PreparePanelProps) {
  const slots = choices.party.slots;
  const setPack = (itemId: string, qty: number) => {
    update('supplies', { pack: { ...choices.supplies.pack, [itemId]: qty } });
  };

  return (
    <div className={styles.choices}>
      <p className={styles.note}>Reagents packed from the Guild Hall pantry. Unused packets return on victory or retreat.</p>
      {TOWN_SUPPLIES.map((def) => {
        const item = ITEMS.get(def.item);
        const stock = supplyStock(profile, def.item);
        const limit = Math.min(stock, def.maxPack);
        const count = effectivePackCount(profile, choices.supplies, slots, def.item);
        const autoDefault = !Object.hasOwn(choices.supplies.pack, def.item) && count > 0 && partyNeedsReagent(slots, def.item);
        return (
          <div key={def.item} className={styles.omen} data-on={count > 0} data-testid={`prepare-supply-${def.item}`}>
            <div className={styles.rankRow} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className={styles.choiceName}>
                <Explain id={item.id} reveal />
              </span>
              <span className={styles.note}>
                Pantry: {stock} / {def.maxStock}
              </span>
            </div>
            <div className={styles.rankRow} style={{ alignItems: 'center' }}>
              <Tooltip content="Pack one fewer for the run.">
                <Button
                  variant="secondary"
                  aria-label={`Pack fewer ${item.name}`}
                  disabledReason={count <= 0 ? 'Packing 0.' : undefined}
                  onClick={() => setPack(def.item, Math.max(0, count - 1))}
                >
                  −
                </Button>
              </Tooltip>
              <span data-testid={`prepare-supply-count-${def.item}`}>
                Packing: <strong>{count}</strong>
                {autoDefault ? ' (auto)' : ''}
              </span>
              <Tooltip content="Pack one more from the Guild Hall pantry.">
                <Button
                  variant="secondary"
                  aria-label={`Pack more ${item.name}`}
                  disabledReason={
                    stock <= 0
                      ? 'None in the Guild Hall pantry.'
                      : count >= limit
                        ? `At limit (${limit}).`
                        : undefined
                  }
                  onClick={() => setPack(def.item, Math.min(limit, count + 1))}
                >
                  +
                </Button>
              </Tooltip>
            </div>
            <span className={styles.note}>{def.description}</span>
          </div>
        );
      })}
    </div>
  );
}
