import { EQUIP_SLOT_INFO, gearSlots, isTwoHanded, ITEM_CATEGORY_INFO, ITEMS, THROW_RANGE, weaponRange } from '../../content';
import type { ActionRequest, EntityId, InventoryView, WornView } from '../../sim';
import { Explain } from '../codex/Explain';
import { triggerShoot, triggerThrow } from '../input/actions';
import { keyHint } from '../input/keymap';
import { runKeyAction } from '../input/useKeymap';
import { Button, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import styles from './PartyColumn.module.css';

/** True if the item def `def` can be worn (ETH-043). */
function wearable(def: string): boolean {
  return ITEMS.has(def) && gearSlots(ITEMS.get(def)).length > 0;
}

/** Sends `action` as the possessed adventurer's next move (ETH-066). */
function act(action: ActionRequest): void {
  runKeyAction({ type: 'act', action });
}

/** Joins an item's state note (ETH-044) and weapon scaling note (ETH-082) for `Explain`. */
function itemNote(stateNote?: string, scaling?: string, locked?: string, training?: string): string | undefined {
  // Scaling changes are exact (+1.4); the damage total they feed is rounded in combat (ETH-181).
  const scalingNote = scaling === undefined ? undefined : `${scaling} (the total is rounded to a whole number in combat).`;
  const parts = [stateNote, scalingNote, training, locked].filter((s): s is string => s !== undefined && s !== '');
  return parts.length === 0 ? undefined : parts.join(' ');
}

/** A small pack button for a possessed adventurer's item actions, with a tooltip saying what it does (or why it is disabled). */
function PackAction({
  label,
  hint,
  disabledReason,
  onClick,
}: {
  label: string;
  hint: string;
  disabledReason?: string;
  onClick(): void;
}) {
  if (disabledReason !== undefined) {
    return (
      <Button variant="ghost" className={styles.packAction} disabledReason={disabledReason} onClick={onClick}>
        {label}
      </Button>
    );
  }
  return (
    <Tooltip content={hint}>
      <Button variant="ghost" className={styles.packAction} onClick={onClick}>
        {label}
      </Button>
    </Tooltip>
  );
}

/** "(ranged, 6 tiles, two-handed)" for a ranged or two-handed weapon, in words so it never relies on color (ETH-208); empty otherwise. */
function handsTag(def: string): string {
  if (!ITEMS.has(def)) return '';
  const item = ITEMS.get(def);
  const range = weaponRange(item);
  const parts = [...(range === undefined ? [] : ['ranged', `${range} tiles`]), ...(isTwoHanded(item) ? ['two-handed'] : [])];
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
}

/**
 * What an Equip button says and does for the pack item `def` at `index` (ETH-208): a two-hander
 * replaces a worn shield (or is refused over a cursed one), and a shield is refused while a
 * two-hander is worn. The sim refuses these too; saying so here keeps the button honest.
 */
function equipAction(
  def: string,
  name: string,
  index: number,
  pack: InventoryView,
  twoHander: WornView | undefined,
): { hint: string; disabledReason?: string; onClick(): void } {
  const base = `Put on ${name}; whatever was worn there goes into the pack. Spends the turn.`;
  const onClick = () => act({ id: 'equip', index });
  const item = ITEMS.get(def);
  const shield = pack.equipped.find((w) => w.slot === 'offHand');
  if (isTwoHanded(item) && shield !== undefined) {
    if (shield.cursed === true) return { hint: base, disabledReason: `The ${name} takes both hands: the cursed ${shield.name} cannot be taken off.`, onClick };
    return { hint: `${base} Replaces your shield: the ${name} takes both hands, so the ${shield.name} goes into the pack.`, onClick };
  }
  if (gearSlots(item).includes('offHand') && twoHander !== undefined) {
    return { hint: base, disabledReason: `The ${twoHander.name} takes both hands: take it off first.`, onClick };
  }
  return { hint: base, onClick };
}

/**
 * The selected member's pack (ETH-061): weight carried against the Carry stat, the party's gold,
 * then one line per stack with an `Explain` tooltip. The selector returns one string, so the list
 * only re-renders when the pack or the gold changes. While the member is possessed (ETH-066),
 * gear gets Equip and Take off buttons and usable items a Use button, each spending its turn.
 */
export function Pack({ id, possessed }: { id: EntityId; possessed: boolean }) {
  const key = useSimStore((s) => {
    const items = s.snapshot?.domains.items;
    const pack = items?.members[id];
    return pack === undefined ? '' : JSON.stringify({ gold: items?.gold ?? 0, ...pack });
  });
  const rangeBonus = useSimStore((s) => s.snapshot?.domains.stats.members[id]?.stats.range?.value ?? 0);
  if (key === '') return null;
  const pack = JSON.parse(key) as InventoryView & { gold: number };
  const over = pack.weight > pack.carry;
  const twoHander = pack.equipped.find((w) => w.slot === 'mainHand' && ITEMS.has(w.def) && isTwoHanded(ITEMS.get(w.def)) && !pack.equipped.some((o) => o.slot === 'offHand'));
  const shootKey = keyHint({ type: 'startShoot' });
  const throwKey = keyHint({ type: 'startThrow' });
  return (
    <section className={styles.pack} aria-label="Pack">
      <p className={styles.packHeader}>
        <Tooltip content="Weight carried, and the Carry stat. Over it, the least valuable things get dropped.">
          <span tabIndex={0} data-over={over || undefined}>
            Pack {pack.weight}/{pack.carry}
            {over && ' (overloaded)'}
          </span>
        </Tooltip>
        <Tooltip content="The party's gold this run, for merchants.">
          <span tabIndex={0}>
            <span aria-hidden="true">$ </span>
            {pack.gold} gold
          </span>
        </Tooltip>
      </p>
      {pack.equipped.length > 0 && (
        <ul className={styles.packList} aria-label="Worn">
          {pack.equipped.map((worn) => {
            const baseRanged = worn.slot === 'mainHand' && ITEMS.has(worn.def) ? weaponRange(ITEMS.get(worn.def)) : undefined;
            const effectiveRange = baseRanged === undefined ? undefined : Math.max(1, baseRanged + rangeBonus);
            return (
              <li key={worn.slot} className={styles.packRow}>
                <span>
                  <span className={styles.packSlot}>{EQUIP_SLOT_INFO[worn.slot].label}: </span>
                  <Explain id={worn.def} name={worn.name} note={itemNote(worn.stateNote, worn.scaling, worn.locked, worn.training)} />
                  {handsTag(worn.def) !== '' && <span className={styles.packSlot}>{handsTag(worn.def)}</span>}
                  {worn.locked !== undefined && <span className={styles.packSlot}> (slot locked: cursed)</span>}
                </span>
                {possessed && (
                  <span className={styles.packActions}>
                    {effectiveRange !== undefined && (
                      <PackAction
                        label="Shoot"
                        hint={`Aim and shoot ${worn.name} at an enemy in sight (${effectiveRange} tiles${shootKey.hint === '' ? '' : `, ${shootKey.hint}`}). Spends the turn.`}
                        onClick={() => triggerShoot()}
                      />
                    )}
                    <PackAction
                      label={worn.cursed === true ? 'Cursed' : 'Take off'}
                      disabledReason={
                        worn.cursed === true
                          ? (worn.locked ?? `${worn.name} is cursed and cannot be removed until uncursed.`)
                          : undefined
                      }
                      hint={`Take off ${worn.name} and put it in the pack. Spends the turn.`}
                      onClick={() => act({ id: 'unequip', slot: worn.slot })}
                    />
                  </span>
                )}
              </li>
            );
          })}
          {twoHander !== undefined && (
            <li className={styles.packRow}>
              <span>
                <span className={styles.packSlot}>{EQUIP_SLOT_INFO.offHand.label}: </span>
                <span className={styles.packSlot}>taken by the {twoHander.name} (two-handed)</span>
              </span>
            </li>
          )}
        </ul>
      )}
      {pack.items.length === 0 ? (
        <p className={styles.packEmpty}>Nothing carried.</p>
      ) : (
        <ul className={styles.packList}>
          {pack.items.map((item, i) => {
            const categoryLabel = ITEMS.has(item.def) ? ITEM_CATEGORY_INFO[ITEMS.get(item.def).category].label : 'Item';
            return (
              <li key={`${item.def}-${i}`} className={styles.packRow}>
                <span>
                  <Explain
                    id={item.def}
                    name={item.name}
                    note={itemNote(item.stateNote, item.scaling, undefined, item.training)}
                    unidentified={item.typeUnknown === true ? { name: item.name, category: categoryLabel } : undefined}
                  />
                  {item.qty > 1 && <span className={styles.packQty}> ×{item.qty}</span>}
                  {handsTag(item.def) !== '' && <span className={styles.packSlot}>{handsTag(item.def)}</span>}
                </span>
                {possessed && wearable(item.def) && (
                  <PackAction label="Equip" {...equipAction(item.def, item.name, i, pack, twoHander)} />
                )}
                {possessed && item.usable && (
                  <PackAction
                    label="Use"
                    disabledReason={item.unusableReason}
                    hint={`Use one ${item.name}. Spends the turn.`}
                    onClick={() => act({ id: 'use', index: i })}
                  />
                )}
                {possessed && item.throwable === true && (
                  <PackAction
                    label="Throw"
                    hint={`Aim and throw one ${item.name} at an enemy up to ${THROW_RANGE} tiles away (${throwKey.hint || 'Key: T'}). Spends the turn.`}
                    onClick={() => triggerThrow(i)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

