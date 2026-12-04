import { tacticsOn } from '../../content';
import type { OptionHits } from '../stores/optionHits';
import { TacticSelect } from './TacticSelect';
import styles from './tactics.module.css';

export interface PartyPicksProps {
  stance: string;
  formation: string;
  isLocked(id: string): boolean;
  onChange(patch: { stance?: string; formation?: string }): void;
  hits: OptionHits;
  disabled?: boolean;
  name: string;
}

/** The party's two picks, stance and formation (ETH-196): one pair for every adventurer. */
export function PartyPicks({ stance, formation, isLocked, onChange, hits, disabled, name }: PartyPicksProps) {
  const shared = { isLocked, hits, disabled };
  return (
    <div className={styles.row}>
      <TacticSelect {...shared} label="Stance" name={`${name}-stance`} value={stance} options={tacticsOn('stance')} onChange={(id) => onChange({ stance: id })} />
      <TacticSelect {...shared} label="Formation" name={`${name}-formation`} value={formation} options={tacticsOn('formation')} onChange={(id) => onChange({ formation: id })} />
    </div>
  );
}
