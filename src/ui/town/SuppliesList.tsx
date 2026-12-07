import { ITEMS, TOWN_SUPPLIES } from '../../content';
import { canBuySupply, currenciesFromRewards, formatCurrencies, supplyStock } from '../../meta';
import { Explain } from '../codex/Explain';
import { Button, Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import styles from './SuppliesList.module.css';

/**
 * The Guild Hall's town supplies pantry (ETH-173): reagents and expedition consumables bought
 * between runs and stored up to each item's cap.
 */
export function SuppliesList() {
  const profile = useProfileStore((s) => s.profile);
  const buy = useProfileStore((s) => s.buySupply);

  return (
    <section className={styles.section} aria-label="Guild Supplies">
      <h3 className={styles.heading}>
        <Tooltip content="Stockpile reagents for upcoming delves on the Prepare screen. Unused packets return to the pantry on victory or retreat, and are lost on a wipe.">
          <span tabIndex={0}>Supplies</span>
        </Tooltip>
      </h3>
      <ul className={styles.rows}>
        {TOWN_SUPPLIES.map((def) => {
          const item = ITEMS.get(def.item);
          const stock = supplyStock(profile, def.item);
          const check = canBuySupply(profile, def.item);
          const price = formatCurrencies(currenciesFromRewards(def.cost));
          return (
            <li key={def.item} className={styles.row} data-testid={`town-supply-${def.item}`}>
              <div className={styles.info}>
                <div className={styles.titleRow}>
                  <span className={styles.name}>
                    <Explain id={item.id} reveal />
                  </span>
                  <span className={styles.stock} data-testid={`town-supply-stock-${def.item}`}>
                    In pantry: {stock} / {def.maxStock}
                  </span>
                </div>
                <p className={styles.note}>{def.description}</p>
              </div>
              <Button
                className={styles.buy}
                variant="secondary"
                disabledReason={check.ok ? undefined : check.reason}
                onClick={() => buy(def.item)}
              >
                Buy 1 ({price})
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
