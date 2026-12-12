import styles from './PartyColumn.module.css';

export function StairsQuantity({ label, max, qty, onChange }: { label: string; max: number; qty: number; onChange(qty: number): void }) {
  if (max <= 1) return null;
  return (
    <label className={styles.packSlot}>
      Qty at stairs{' '}
      <select aria-label={label} value={qty} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: max }, (_, i) => (
          <option key={i + 1} value={i + 1}>{i + 1}</option>
        ))}
      </select>
    </label>
  );
}
