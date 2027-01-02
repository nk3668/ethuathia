/**
 * Map glyphs (docs/VISUAL-DESIGN.md §4.1): which character and color each thing on the map is
 * drawn with.
 *
 * A glyph id names one look: a content id such as `terrain.wall`, a content id with a state
 * (`feature.door.open`), or `party.N` for the adventurer in party slot N. Terrain and features
 * take their look from their content definitions (`findGlyph`); party members from their slot.
 */
import { ENCOUNTERS, findGlyph } from '../../content';
import type { ActorView, FeatureView } from '../../sim';
import { partyColor } from '../partyColors';

export interface GlyphStyle {
  /** The character drawn, one code point. */
  ch: string;
  /** `#rrggbb`, in full view. Remembered tiles are drawn dimmed (see `rememberedColor`). */
  color: string;
  /** Drawn in the bold weight, e.g. stairs. */
  bold?: boolean;
  /** Rank mark (ETH-254): `boss` gets four corner brackets, `elite` a short underline. */
  rank?: 'boss' | 'elite';
  /** A small label at the cell's corner, e.g. a party member's slot number. */
  badge?: string;
}

/** A boss's glyph color (docs/VISUAL-DESIGN.md §4.6): bold, with four corner brackets. */
export const BOSS_COLOR = '#ff626e';

/** Monsters until their definitions carry a glyph and color (M1). */
export const MONSTER_COLOR = '#e3706b';

/** Anything without a look of its own. */
export const UNKNOWN_GLYPH: GlyphStyle = { ch: '?', color: '#e3e8ee' };

/** The glyph id of the adventurer in party slot `slot` (1-based). */
export function partyGlyphId(slot: number): string {
  return `party.${slot}`;
}

/** The state name an encounter is drawn and described in: a fountain is `flowing` or `dry`. */
export function encounterState(part: { encounter: string; usesLeft: number | null }): string {
  const states = (ENCOUNTERS.has(part.encounter) ? ENCOUNTERS.get(part.encounter).states : undefined) ?? { ready: 'ready', spent: 'spent' };
  return part.usesLeft === 0 ? states.spent : states.ready;
}

/** The glyph id a remembered or visible feature is drawn with: its def id and its state. */
export function featureGlyphId(feature: FeatureView): string {
  const f = feature.feature;
  if (f.kind === 'door') return `${feature.def}.${f.open ? 'open' : 'closed'}`;
  if (f.kind === 'encounter') return `${feature.def}.${encounterState(f)}`;
  if (f.kind === 'cache') return `${feature.def}.${f.open ? 'open' : 'guarded'}`;
  if (f.kind === 'gate') return `${feature.def}.${f.open ? 'open' : 'sealed'}`;
  if (f.kind === 'trap') return `${feature.def}.${f.spent ? 'spent' : 'armed'}`;
  return feature.def;
}

/**
 * The glyph id an actor is drawn with. `partySlot` is its 1-based slot when it is a party
 * member, otherwise `null`.
 */
export function actorGlyphId(actor: ActorView, partySlot: number | null, companionBadge?: string): string {
  if (partySlot !== null) return partyGlyphId(partySlot);
  // A templated monster (ETH-117) is drawn in its template's tint: `monster.gloam_rat@#a6e22e`.
  const base = actor.tint === undefined ? actor.def : `${actor.def}${TINT_MARK}${actor.tint}`;
  if (companionBadge !== undefined) return `${base}:companion.${companionBadge}`;
  // A boss or an elite carries its rank mark (ETH-254); a sleeper keeps it and is drawn as a `z` (ETH-097).
  const ranked = actor.rank === undefined ? base : `${base}:${actor.rank}`;
  return actor.asleep === true ? `${ranked}${ASLEEP_MARK}` : ranked;
}

/** Ends the glyph id of a sleeping monster (`monster.gloam_rat:asleep`). */
const ASLEEP_MARK = ':asleep';

/** Separates a glyph id from a tint color (`monster.gloam_rat@#a6e22e`). */
const TINT_MARK = '@';

/** How a glyph id is drawn. Never fails: ids with no look of their own get a fallback. */
export function glyphStyle(id: string): GlyphStyle {
  const companion = /:companion\.([+\d]+)$/.exec(id);
  if (companion !== null) return { ...glyphStyle(id.slice(0, companion.index)), badge: companion[1] };
  if (id.endsWith(ASLEEP_MARK)) return { ...glyphStyle(id.slice(0, -ASLEEP_MARK.length)), ch: 'z' };
  for (const rank of ['boss', 'elite'] as const) {
    if (!id.endsWith(`:${rank}`)) continue;
    const base = glyphStyle(id.slice(0, -(rank.length + 1)));
    // The boss keeps its letter in the reserved crimson, bold; an elite keeps its own color.
    return rank === 'boss' ? { ...base, color: BOSS_COLOR, bold: true, rank } : { ...base, rank };
  }
  const at = id.indexOf(TINT_MARK);
  if (at > 0) {
    const tint = id.slice(at + 1);
    const base = glyphStyle(id.slice(0, at));
    return /^#[0-9a-f]{6}$/.test(tint) ? { ...base, color: tint } : base;
  }
  const glyph = findGlyph(id);
  if (glyph) return glyph.bold ? { ch: glyph.ch, color: glyph.color, bold: true } : { ch: glyph.ch, color: glyph.color };
  const party = /^party\.(\d+)$/.exec(id);
  if (party) {
    const slot = Number(party[1]);
    return { ch: '@', color: partyColor(Math.max(slot, 1)), badge: String(slot) };
  }
  if (id.startsWith('monster.')) {
    // A placeholder letter from the monster's name until it has a family glyph.
    const name = id.slice(id.lastIndexOf('.') + 1);
    return { ch: name.charAt(0) || 'm', color: MONSTER_COLOR };
  }
  return UNKNOWN_GLYPH;
}
