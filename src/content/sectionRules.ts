/**
 * What each party stance does at the gate of an open bonus section (ETH-376), and after its reward is used (ETH-383). The pick that counts
 * is the party lead's; the sim reads it in `sim/floors/sectionVerdict.ts`.
 */
import { TACTICS } from './tactics';

/** Cautious goes in at this percent of the party's combined HP or more; a healing section only while someone is below it. */
export const SECTION_HEALTHY_PERCENT = 70;

/** `healthy`: by the party's HP, the other way round for a section that heals. */
export type SectionEntry = 'always' | 'healthy' | 'never';

const ENTRY: Readonly<Record<string, SectionEntry>> = { 'tactic.cautious': 'healthy', 'tactic.delve': 'never', 'tactic.fall_back': 'never' };

/** How `stance` treats an open section. Any stance not listed (Steady, Plunder, Reckless) always goes in. */
export function sectionEntryOf(stance: string): SectionEntry {
  return ENTRY[stance] ?? 'always';
}

/** Once the section's reward is used (ETH-383): explore the rest of it, or leave. */
export type SectionAfter = 'explore' | 'leave';

const AFTER: Readonly<Record<string, SectionAfter>> = { 'tactic.cautious': 'leave', 'tactic.reckless': 'leave' };

/** What `stance` does once the reward is used. Any stance not listed (Steady, Plunder) explores the rest. */
export function sectionAfterOf(stance: string): SectionAfter {
  return AFTER[stance] ?? 'explore';
}

/** The stance's section rule for its Codex text. */
export function sectionRuleText(stance: string): string {
  const entry = sectionEntryOf(stance);
  if (entry === 'never') return 'Never goes into an open Reach.';
  const after =
    sectionAfterOf(stance) === 'leave'
      ? ' Once the reward inside is claimed, it leaves the rest unexplored.'
      : ' Once the reward inside is claimed, it explores the rest.';
  if (entry === 'always') return `Always goes into an open Reach once the stairs down are known.${after}`;
  return (
    `Goes into an open Reach at ${SECTION_HEALTHY_PERCENT}% of the party’s combined HP or more. ` +
    `A Reach that heals is the other way round: only while someone is below ${SECTION_HEALTHY_PERCENT}% HP.${after}`
  );
}

/** The stance's name, for a reason in the trace. */
export function sectionStanceName(stance: string): string {
  return TACTICS.has(stance) ? TACTICS.get(stance).name : 'Steady';
}
