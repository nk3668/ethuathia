import { EQUIP_SLOT_INFO, EQUIP_SLOTS, gearSlots, isTwoHanded, ITEM_CATEGORY_INFO, ITEMS, THROW_RANGE, weaponRange } from '../../content';
import type { ActionRequest, Command, EntityId, InventoryView, ItemView, WornView } from '../../sim';
import { Explain } from '../codex/Explain';
import { sendThrowOrder, triggerShoot, triggerThrow, triggerThrowOrder } from '../input/actions';
import { enemyInThrowSight } from '../input/targetSight';
import { keyHint } from '../input/keymap';
import { runKeyAction } from '../input/useKeymap';
import { Button, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { GiveControls, QueuedGives } from './GiveControls';
import { StashPackButtons, StashSection } from './StashControls';
import styles from './PartyColumn.module.css';
import { comparePip, qualitySymbol, wasted, withQualityNote } from './packHints';

/** True if the item def `def` can be worn (ETH-043). */
function wearable(def: string): boolean {
  return ITEMS.has(def) && gearSlots(ITEMS.get(def)).length > 0;
}

/** Sends `action` as the possessed adventurer's next move (ETH-066). */
function act(action: ActionRequest): void {
  runKeyAction({ type: 'act', action });
}

/** Sends a gear order for `actor` (ETH-215): carried out as their next action, without possessing them. */
function orderGear(actor: EntityId, fields: Record<string, unknown>): void {
  useSimStore.getState().send({ type: 'orderGear', actor, ...fields } as unknown as Command);
}

/** "Keep for the run" and "Let the AI decide" for an item the player placed (ETH-215); `where` names the worn slot or the pack index. */
function ChosenControls({ id, chosen, name, where }: { id: EntityId; chosen: 'keep' | 'free'; name: string; where: { slot: string } | { index: number } }) {
  const keep = chosen === 'keep';
  return (
    <span className={styles.packActions}>
      <span className={styles.packSlot}>(your pick)</span>
      <Tooltip
        content={
          keep
            ? `On: the AI never changes your choice about ${name} for the rest of the run. Off: the AI may change it once something strictly better turns up.`
            : `Off: the AI may change your choice about ${name} once something strictly better turns up. On: it never does, for the rest of the run.`
        }
      >
        <label className={styles.packKeep}>
          <input type="checkbox" checked={keep} onChange={() => orderGear(id, { order: 'keep', keep: !keep, ...where })} />
          Keep for the run
        </label>
      </Tooltip>
      <PackAction
        label="Let the AI decide"
        hint={`Forget your choice about ${name}: the AI treats it like any other gear again.`}
        onClick={() => orderGear(id, { order: 'release', ...where })}
      />
    </span>
  );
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

/** The ETH-208 Range-pick and ETH-035 training notes, and the fight warning, for an order's tooltip (ETH-215). */
function orderNotes(item: ItemView, enemyNear: boolean): string {
  const parts = [item.pickNote, item.training, enemyNear ? 'An enemy is in sight: this spends a turn in a fight.' : undefined].filter((p): p is string => p !== undefined && p !== '');
  return parts.length === 0 ? '' : ` ${parts.join(' ')}`;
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
  order?: { id: EntityId; who: string; item: ItemView; enemyNear: boolean },
): { hint: string; disabledReason?: string; onClick(): void } {
  const base =
    order === undefined
      ? `Put on ${name}; whatever was worn there goes into the pack. Spends the turn.`
      : `Order ${order.who} to put on ${name} on their next turn; whatever was worn there goes into the pack, and the AI keeps your choice. Spends their turn.${orderNotes(order.item, order.enemyNear)}`;
  const onClick = () => (order === undefined ? act({ id: 'equip', index }) : orderGear(order.id, { order: 'equip', index }));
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
 * The shown member's worn equipment (ETH-043, ETH-384): always visible on the expanded card so
 * equipped gear and derived quality tiers are scannable at a glance. Selection reveals the
 * Take off / Shoot / pin controls without duplicating worn items inside `Pack`.
 */
export function EquippedGear({
  id,
  selected,
  possessed,
  showAllSlots = false,
  onSelect,
}: {
  id: EntityId;
  selected: boolean;
  possessed: boolean;
  showAllSlots?: boolean;
  onSelect?: () => void;
}) {
  const enemyNear = useSimStore((s) => s.snapshot?.floor.actors.some((a) => a.faction !== 'party' && a.hp > 0 && a.asleep !== true) ?? false);
  const who = useSimStore((s) => s.snapshot?.party.find((m) => m.id === id)?.name ?? 'them');
  const key = useSimStore((s) => {
    const pack = s.snapshot?.domains.items.members[id];
    return pack === undefined ? '' : JSON.stringify({ equipped: pack.equipped, itemCount: pack.items.length });
  });
  const rangeBonus = useSimStore((s) => s.snapshot?.domains.stats.members[id]?.stats.range?.value ?? 0);
  if (key === '') return null;
  const { equipped, itemCount } = JSON.parse(key) as { equipped: WornView[]; itemCount: number };
  const bySlot = new Map(equipped.map((w) => [w.slot, w]));
  const twoHander = equipped.find((w) => w.slot === 'mainHand' && ITEMS.has(w.def) && isTwoHanded(ITEMS.get(w.def)) && !equipped.some((o) => o.slot === 'offHand'));
  const emptySlots = EQUIP_SLOTS.filter((slot) => !bySlot.has(slot) && !(slot === 'offHand' && twoHander !== undefined));
  const shootKey = keyHint({ type: 'startShoot' });

  const renderWornRow = (worn: WornView) => {
    const baseRanged = worn.slot === 'mainHand' && ITEMS.has(worn.def) ? weaponRange(ITEMS.get(worn.def)) : undefined;
    const effectiveRange = baseRanged === undefined ? undefined : Math.max(1, baseRanged + rangeBonus);
    const mark = qualitySymbol(worn.quality);
    return (
      <li key={worn.slot} className={styles.gearRow} data-quality={worn.quality}>
        <span className={styles.gearMain}>
          <span className={styles.packSlot}>{EQUIP_SLOT_INFO[worn.slot].label}: </span>
          <span className={styles.qualityItem} data-quality={worn.quality}>
            {mark !== '' && (
              <span className={styles.qualityMark} aria-hidden="true">
                {mark}{' '}
              </span>
            )}
            <Explain
              id={worn.def}
              name={worn.name}
              note={withQualityNote(worn.quality, itemNote(worn.stateNote, worn.scaling, worn.locked, worn.training))}
            />
          </span>
          {handsTag(worn.def) !== '' && <span className={styles.packSlot}>{handsTag(worn.def)}</span>}
          {worn.locked !== undefined && <span className={styles.packSlot}> (slot locked: cursed)</span>}
        </span>
        {selected && (
          <span className={styles.packActions}>
            {worn.chosen !== undefined && <ChosenControls id={id} chosen={worn.chosen} name={worn.name} where={{ slot: worn.slot }} />}
            {possessed && effectiveRange !== undefined && (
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
              hint={
                possessed
                  ? `Take off ${worn.name} and put it in the pack. Spends the turn.`
                  : `Order ${who} to take off ${worn.name} on their next turn; the AI will not put it back on unless you let it. Spends their turn.${enemyNear ? ' An enemy is in sight: this spends a turn in a fight.' : ''}`
              }
              onClick={() => (possessed ? act({ id: 'unequip', slot: worn.slot }) : orderGear(id, { order: 'unequip', slot: worn.slot }))}
            />
          </span>
        )}
      </li>
    );
  };

  return (
    <section className={styles.pack} aria-label="Equipped gear">
      <p className={styles.packHeader}>
        <span>Equipped · {equipped.length}/{EQUIP_SLOTS.length}</span>
        {!selected && onSelect !== undefined && (
          <button type="button" className={styles.detailsHint} onClick={onSelect}>
            Pack ({itemCount}) ▸
          </button>
        )}
      </p>
      {showAllSlots ? (
        <ul className={styles.gearList} aria-label="Worn">
          {EQUIP_SLOTS.map((slot) => {
            const worn = bySlot.get(slot);
            if (worn !== undefined) return renderWornRow(worn);
            if (slot === 'offHand' && twoHander !== undefined) {
              return (
                <li key={slot} className={styles.gearRow} data-occupied="true">
                  <span className={styles.gearMain}>
                    <span className={styles.packSlot}>{EQUIP_SLOT_INFO[slot].label}: </span>
                    <span className={styles.packSlot}>taken by the {twoHander.name} (two-handed)</span>
                  </span>
                </li>
              );
            }
            return (
              <li key={slot} className={styles.gearRow} data-empty="true">
                <Tooltip content={EQUIP_SLOT_INFO[slot].description}>
                  <span className={styles.gearEmptyMain} tabIndex={0}>
                    <span className={styles.emptyMark} aria-hidden="true">○</span>
                    <span className={styles.packSlot}>{EQUIP_SLOT_INFO[slot].label}: </span>
                    <span className={styles.emptyLabel}>Empty</span>
                  </span>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          {equipped.length === 0 ? (
            <p className={styles.packEmpty}>Nothing equipped.</p>
          ) : (
            <ul className={styles.gearList} aria-label="Worn">
              {equipped.map(renderWornRow)}
              {twoHander !== undefined && (
                <li className={styles.gearRow} data-occupied="true">
                  <span className={styles.gearMain}>
                    <span className={styles.packSlot}>{EQUIP_SLOT_INFO.offHand.label}: </span>
                    <span className={styles.packSlot}>taken by the {twoHander.name} (two-handed)</span>
                  </span>
                </li>
              )}
            </ul>
          )}
          {emptySlots.length > 0 && (
            <p className={styles.emptySlotsNote}>
              Empty slots: {emptySlots.map((s) => EQUIP_SLOT_INFO[s].label).join(', ')}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The selected member's pack (ETH-061): weight carried against the Carry stat, the party's gold,
 * then one line per stack with an `Explain` tooltip. Worn gear lives directly above in
 * `EquippedGear` so it is never duplicated. Gear gets Equip for every member: possessed (ETH-066),
 * it spends the turn; otherwise it sends a gear order the adventurer carries out next (ETH-215).
 */
export function Pack({ id, possessed }: { id: EntityId; possessed: boolean }) {
  const enemyNear = useSimStore((s) => s.snapshot?.floor.actors.some((a) => a.faction !== 'party' && a.hp > 0 && a.asleep !== true) ?? false);
  const who = useSimStore((s) => s.snapshot?.party.find((m) => m.id === id)?.name ?? 'them');
  const key = useSimStore((s) => {
    const items = s.snapshot?.domains.items;
    const pack = items?.members[id];
    return pack === undefined ? '' : JSON.stringify({ gold: items?.gold ?? 0, ...pack });
  });
  const full = useSimStore((s) => {
    const m = s.snapshot?.party.find((p) => p.id === id);
    return m !== undefined && m.hp >= m.maxHp;
  });
  const sees = useSimStore((s) => s.snapshot !== null && enemyInThrowSight(s.snapshot, id));
  if (key === '') return null;
  const pack = JSON.parse(key) as InventoryView & { gold: number };
  const over = pack.weight > pack.carry;
  const twoHander = pack.equipped.find((w) => w.slot === 'mainHand' && ITEMS.has(w.def) && isTwoHanded(ITEMS.get(w.def)) && !pack.equipped.some((o) => o.slot === 'offHand'));
  const throwKey = keyHint({ type: 'startThrow' });
  return (
    <section className={styles.pack} aria-label="Pack">
      <p className={styles.packHeader}>
        <Tooltip content="Weight carried, and the Carry stat. Over it, what is worth least for its weight gets dropped.">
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
      {pack.order !== undefined && (
        <p className={styles.packRow}>
          <span>Ordered: {pack.order}</span>
          <PackAction label="Cancel" hint={`Cancel the order to ${pack.order}.`} onClick={() => orderGear(id, { order: 'cancel' })} />
        </p>
      )}
      {pack.share !== undefined && <QueuedGives id={id} share={pack.share} />}
      {pack.items.length === 0 ? (
        <p className={styles.packEmpty}>Nothing carried.</p>
      ) : (
        <ul className={`${styles.packList} ${styles.packScroll}`}>
          {pack.items.map((item, i) => {
            const categoryLabel = ITEMS.has(item.def) ? ITEM_CATEGORY_INFO[ITEMS.get(item.def).category].label : 'Item';
            const mark = qualitySymbol(item.quality);
            const pip = comparePip(item.compare);
            return (
              <li key={`${item.def}-${i}`} className={`${styles.packRow} ${styles.packItemRow}`}>
                <span className={styles.qualityItem} data-quality={item.quality}>
                  {mark !== '' && (
                    <span className={styles.qualityMark} aria-hidden="true">
                      {mark}{' '}
                    </span>
                  )}
                  <Explain
                    id={item.def}
                    name={item.name}
                    note={withQualityNote(item.quality, itemNote(item.stateNote, item.scaling, undefined, item.training), item.compareNote)}
                    unidentified={item.typeUnknown === true ? { name: item.name, category: categoryLabel } : undefined}
                  />
                  {pip !== '' && (
                    <span className={styles.comparePip} data-compare={item.compare} aria-hidden="true">
                      {' '}{pip}
                    </span>
                  )}
                  {item.qty > 1 && <span className={styles.packQty}> ×{item.qty}</span>}
                  {handsTag(item.def) !== '' && <span className={styles.packSlot}>{handsTag(item.def)}</span>}
                </span>
                {item.chosen !== undefined && <ChosenControls id={id} chosen={item.chosen} name={item.name} where={{ index: i }} />}
                {wearable(item.def) && (
                  <PackAction label="Equip" {...equipAction(item.def, item.name, i, pack, twoHander, possessed ? undefined : { id, who, item, enemyNear })} />
                )}
                {pack.share !== undefined && item.handable === true && <GiveControls id={id} index={i} item={item} share={pack.share} possessed={possessed} />}
                {pack.stash !== undefined && <StashPackButtons id={id} index={i} item={item} who={who} possessed={possessed} />}
                {item.usable && (
                  <PackAction
                    label="Use"
                    disabledReason={item.unusableReason}
                    hint={
                      possessed
                        ? `Use one ${item.name}. Spends the turn.`
                        : `Order ${who} to use one ${item.name} on their next turn. Spends their turn.${orderNotes({ ...item, pickNote: undefined, training: undefined }, enemyNear)}${wasted(item, who, full)}`
                    }
                    onClick={() => (possessed ? act({ id: 'use', index: i }) : orderGear(id, { order: 'use', index: i }))}
                  />
                )}
                {possessed && item.throwable === true && (
                  <PackAction
                    label="Throw"
                    hint={`Aim and throw one ${item.name} at an enemy up to ${THROW_RANGE} tiles away (${throwKey.hint || 'Key: T'}). Spends the turn.`}
                    onClick={() => triggerThrow(i)}
                  />
                )}
                {!possessed && item.throwable === true && (
                  <>
                    <PackAction
                      label="Throw"
                      hint={`Order ${who} to throw one ${item.name} at an enemy up to ${THROW_RANGE} tiles away on their next turn. Spends the turn. Click an enemy on the map to pick it.`}
                      onClick={() => triggerThrowOrder(id, i)}
                    />
                    <PackAction
                      label="Throw at nearest"
                      hint={`Order ${who} to throw one ${item.name} at the nearest enemy they can see (up to ${THROW_RANGE} tiles) on their next turn. Spends the turn.${sees ? '' : ' Holds until an enemy is in sight.'}`}
                      onClick={() => sendThrowOrder(id, i)}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {pack.stash !== undefined && <StashSection id={id} stash={pack.stash} who={who} possessed={possessed} full={full} />}
    </section>
  );
}

