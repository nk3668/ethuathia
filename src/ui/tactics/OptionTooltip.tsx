import { ABILITY_TAG_INFO, gearWeightsText, PARAM_AXES } from '../../content';
import type { TacticDef, TacticWielder } from '../../content';
import type { OptionHits } from '../stores/optionHits';
import { AXIS_LABEL, fallbackText, fitLine, firesRows, lockText, optionTags, unlockSource } from './optionInfo';

export interface OptionTooltipProps {
  def: TacticDef;
  hits: OptionHits;
  locked?: boolean;
  /** Why the option can't be picked right now (an exclusive habit), if so. */
  blocked?: string | null;
  /** Who is picking, so the class line says whether they can take it and what a good fit gives them (ETH-038). */
  who?: TacticWielder;
}

/**
 * An option's tooltip (ETH-196, docs/VISUAL-DESIGN.md §5.1): what it does, the ability tags it
 * uses, how often it decided something this run, and what it falls back to when the adventurer
 * has nothing of a tag. Shared by the Tactics tab and the Prepare screen.
 */
export function OptionTooltip({ def, hits, locked = false, blocked = null, who }: OptionTooltipProps) {
  const fit = fitLine(def, who);
  const tags = optionTags(def);
  const fallback = fallbackText(def);
  const count = hits[def.id] ?? 0;
  return (
    <>
      <strong>{def.name}</strong> <span>({AXIS_LABEL[def.axis]})</span>
      <br />
      {def.description}
      <br />
      {tags.length === 0 ? (
        'Uses no ability tags.'
      ) : (
        <>Uses: {tags.map((t) => `${ABILITY_TAG_INFO[t].label} (${t})`).join(', ')}.</>
      )}
      {fallback !== null && (
        <>
          <br />
          {fallback}
        </>
      )}
      {fit !== null && (
        <>
          <br />
          {fit}
        </>
      )}
      {def.gearWeights !== undefined && (
        <>
          <br />
          Weighs gear: {gearWeightsText(def.gearWeights)} (evasion points per point, other stats as usual).
        </>
      )}
      <br />
      {firesRows(def)
        ? `This run: decided ${count} ${count === 1 ? 'time' : 'times'}.`
        : PARAM_AXES.includes(def.axis)
          ? 'Shapes every decision rather than firing as a rule, so it has no count.'
          : def.gearWeights !== undefined
            ? 'Shapes which gear it puts on rather than firing as a rule, so it has no count.'
            : 'This run: it changes nothing by itself.'}
      {locked && (
        <>
          <br />
          {lockText(def.id)}
          {unlockSource(def.id) === undefined ? '' : ' Buy it in Town.'}
        </>
      )}
      {blocked !== null && (
        <>
          <br />
          {blocked}
        </>
      )}
    </>
  );
}
