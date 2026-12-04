/**
 * Command-line parsing for the tactics flags (`--stance`, `--formation`, `--role`, `--range`,
 * `--focus`, `--habit`, ...). Each takes an option id with or without the `tactic.` prefix and
 * names the valid options when given one from another axis.
 */
import { TACTICS, tacticsOn } from '../../src/content';
import type { TacticAxis } from '../../src/content';

/** The article for an axis in an error message ("a stance", "a focus"). */
const NOUN: Record<TacticAxis, string> = {
  stance: 'a stance',
  formation: 'a formation',
  role: 'a role',
  range: 'a range',
  focus: 'a focus',
  habit: 'a habit',
};

/** Reads one option of `axis` named by `flag`: the full id or the part after the dot. Throws a readable `Error` listing the choices. */
export function parseTacticOption(flag: string, axis: TacticAxis, raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const id = raw.includes('.') ? raw : `tactic.${raw}`;
  if (TACTICS.has(id) && TACTICS.get(id).axis === axis) return id;
  throw new Error(`${flag} "${raw}" is not ${NOUN[axis]}. Available: ${tacticsOn(axis).map((t) => t.id).join(', ')}`);
}
