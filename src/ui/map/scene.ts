/**
 * The scene: what each tile of the shown floor looks like this frame, worked out from a
 * snapshot with no canvas involved. Each tile is one integer code (its glyph, fog state and
 * overlays), so two frames can be compared tile by tile to redraw only what changed.
 */
import type { Pos } from '../../core';
import { BONUS_SECTIONS, chartNeeded, ENCOUNTERS, FEATURE_CORPSE, FEATURE_GROUND_ZONE, FAMILIES, ROUTE_TYPES, routeRewardText, routeRiskText, STATUSES, TERRAIN_DEEP_WATER, TERRAIN_FIRE_VENT, TERRAIN_SPORE_BED } from '../../content';
import { TERRAIN_IDS } from '../../sim';
import type { BranchSign, EntityId, Snapshot, StairsSign, StatusView } from '../../sim';
import { contentName } from '../shell/text';
import { actorGlyphId, encounterState, featureGlyphId } from './glyphs';
import { gatherFor } from '../shell/goodsText';
import { statusLeft } from '../shell/statusLeft';

/** How much the party knows of a tile (§4.2). `Mapped` is known only from a map, never seen (ETH-307). */
export const Fog = { Unknown: 0, Remembered: 1, Visible: 2, Mapped: 3 } as const;
export type Fog = (typeof Fog)[keyof typeof Fog];

/** Overlays drawn over a tile's glyph (§4.3), as bit flags. */
export const Overlay = { None: 0, Hover: 1, Selected: 2, Focus: 4, Possessed: 8, HitFlash: 16, Ordered: 32 } as const;

/** Ground-zone disposition flags per tile on `Scene.zones` (`ETH-209`). */
export const ZoneMark = { None: 0, Helpful: 1, Harmful: 2, Foes: 4 } as const;

/** Targeting overlay bitflags per tile on `Scene.targetMask` (`ETH-206`). */
export const TargetMark = {
  None: 0,
  InRange: 1,
  ValidTarget: 2,
  AreaHelpful: 4,
  AreaHarmful: 8,
  AreaMixed: 16,
  Affected: 32,
  CursorValid: 64,
  CursorInvalid: 128,
  AffectedSleeper: 256,
} as const;

export interface SceneTargeting {
  readonly inRange: readonly Pos[];
  readonly validTargets: readonly Pos[];
  readonly areaTiles: readonly Pos[];
  readonly areaTone: 'helpful' | 'harmful' | 'mixed';
  readonly affected: readonly (Pos & { asleep?: true })[];
  readonly cursor: Pos;
  readonly cursorValid: boolean;
}

const FOG_BITS = 2;
const OVERLAY_BITS = 6;
const GLYPH_SHIFT = FOG_BITS + OVERLAY_BITS;

/** Packs a tile's look into one integer. Glyph 0 means nothing is drawn. */
export function encodeCell(glyph: number, fog: Fog, overlay: number): number {
  return (glyph << GLYPH_SHIFT) | (overlay << FOG_BITS) | fog;
}

export function cellGlyph(code: number): number {
  return code >>> GLYPH_SHIFT;
}

export function cellFog(code: number): Fog {
  return (code & 0b11) as Fog;
}

export function cellOverlay(code: number): number {
  return (code >>> FOG_BITS) & ((1 << OVERLAY_BITS) - 1);
}

/**
 * Glyph ids interned as small integers, so scene codes stay numbers. Index 0 is reserved for
 * "nothing". One table lives as long as its renderer, so codes compare across frames.
 */
export class GlyphTable {
  private readonly ids: string[] = [''];
  private readonly index = new Map<string, number>();

  intern(id: string): number {
    let i = this.index.get(id);
    if (i === undefined) {
      i = this.ids.length;
      this.ids.push(id);
      this.index.set(id, i);
    }
    return i;
  }

  /** The glyph id behind an index, or `''` for 0 or an index never handed out. */
  id(index: number): string {
    return this.ids[index] ?? '';
  }
}

export interface Scene {
  floor: string;
  width: number;
  height: number;
  /** One code per tile, row by row (`y * width + x`). */
  codes: Int32Array;
  /** Ground-zone bit flags per tile (`ZoneMark`), omitted when no zones are visible. */
  zones?: Uint8Array;
  /** Targeting overlay bit flags per tile (`TargetMark`), omitted when not targeting. */
  targetMask?: Uint16Array;
}

export interface SceneOptions {
  /** The selected adventurer; its tile gets the selection ring (unless possessed). */
  selected: EntityId | null;
  /** The tile under the pointer or the keyboard cursor; it gets the hover outline. */
  hover: Pos | null;
  /** A tile the map was asked to show (a clicked highlight); it gets the focus ring. */
  focus?: Pos | null;
  /** Tiles on the shown floor currently flashing from a hit (ETH-019). */
  flashes?: readonly Pos[];
  /** Active possessed targeting overlay (ETH-206). */
  targeting?: SceneTargeting | null;
}

/** 1-based party slot of each party member, by entity id. */
export function partySlots(snap: Snapshot): Map<EntityId, number> {
  return new Map(snap.party.map((m, i) => [m.id, i + 1]));
}

/**
 * Each tile's look: terrain, then a feature on top of it, then items, then an actor on top of that. Actors
 * are only in the snapshot on tiles in view, so monsters are never remembered. Party members
 * are drawn over anything else on their tile, and dead ones are not drawn.
 */
export function buildScene(snap: Snapshot, options: SceneOptions, glyphs: GlyphTable): Scene {
  const { width, height, terrain, visible } = snap.floor;
  const size = width * height;
  const glyph = new Int32Array(size);

  const { mapped } = snap.floor;
  for (let i = 0; i < size; i++) {
    const t = (terrain[i] as number) || (mapped?.[i] ?? 0);
    if (t !== 0) glyph[i] = glyphs.intern(TERRAIN_IDS[t - 1] ?? `terrain.${t - 1}`);
  }
  for (const f of snap.floor.features) {
    glyph[f.pos.y * width + f.pos.x] = glyphs.intern(featureGlyphId(f));
  }
  for (const c of snap.domains.combat.corpses ?? []) {
    glyph[c.pos.y * width + c.pos.x] = glyphs.intern(FEATURE_CORPSE.id);
  }
  // Items lie over features and corpses; the last listed on a tile is on top.
  for (const item of snap.domains.items.floor) glyph[item.pos.y * width + item.pos.x] = glyphs.intern(item.def);
  // A closed cache stays in view over what lies on it (ETH-045).
  for (const f of snap.floor.features) {
    if (f.feature.kind === 'cache' && !f.feature.open) glyph[f.pos.y * width + f.pos.x] = glyphs.intern(featureGlyphId(f));
  }

  const slots = partySlots(snap);
  const alive = new Set(snap.party.filter((m) => m.alive).map((m) => m.id));
  const companions = new Map(snap.domains.combat.companions?.map((c) => [c.id, c]));
  // Others first, so a party member wins a shared tile.
  const actors = [...snap.floor.actors].sort((a, b) => Number(slots.has(a.id)) - Number(slots.has(b.id)));
  for (const a of actors) {
    const slot = slots.get(a.id) ?? null;
    if (slot !== null && !alive.has(a.id)) continue;
    const companion = companions.get(a.id);
    const leaderSlot = companion?.leader == null ? undefined : slots.get(companion.leader);
    const badge = companion === undefined ? undefined : leaderSlot === undefined ? '+' : String(leaderSlot);
    glyph[a.pos.y * width + a.pos.x] = glyphs.intern(actorGlyphId(a, slot, badge));
  }

  const overlay = new Uint8Array(size);
  const inside = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
  const mark = (pos: Pos, flag: number) => {
    const i = pos.y * width + pos.x;
    overlay[i] = (overlay[i] as number) | flag;
  };
  for (const f of snap.floor.features) if (f.ordered === true) mark(f.pos, Overlay.Ordered);
  const possessed = snap.party.find((m) => m.alive && m.possessed && m.floor === snap.floor.id);
  if (possessed && inside(possessed.pos)) mark(possessed.pos, Overlay.Possessed);
  const selected = options.selected === null ? undefined : snap.floor.actors.find((a) => a.id === options.selected);
  if (selected && alive.has(selected.id) && !(possessed && selected.pos.x === possessed.pos.x && selected.pos.y === possessed.pos.y)) {
    mark(selected.pos, Overlay.Selected);
  }
  const { hover, focus, flashes } = options;
  if (hover && inside(hover)) mark(hover, Overlay.Hover);
  if (focus && inside(focus)) mark(focus, Overlay.Focus);
  if (flashes) for (const pos of flashes) if (inside(pos)) mark(pos, Overlay.HitFlash);

  let zones: Uint8Array | undefined;
  const visibleZones = snap.domains.combat.zones;
  if (visibleZones !== undefined && visibleZones.length > 0) {
    zones = new Uint8Array(size);
    for (const z of visibleZones) {
      const flag = z.disposition === 'helpful' ? ZoneMark.Helpful : z.disposition === 'harmful' ? ZoneMark.Harmful : ZoneMark.Foes;
      for (const t of z.tiles) {
        if (!inside(t)) continue;
        const i = t.y * width + t.x;
        if (terrain[i] !== 0 && visible[i] === 1) zones[i] = (zones[i] as number) | flag;
      }
    }
  }

  let targetMask: Uint16Array | undefined;
  const targeting = options.targeting;
  if (targeting !== undefined && targeting !== null) {
    const mask = new Uint16Array(size);
    const setFlag = (p: Pos, flag: number) => {
      if (!inside(p)) return;
      const i = p.y * width + p.x;
      mask[i] = (mask[i] as number) | flag;
    };
    for (const p of targeting.inRange) setFlag(p, TargetMark.InRange);
    for (const p of targeting.validTargets) setFlag(p, TargetMark.ValidTarget);
    const areaFlag =
      targeting.areaTone === 'helpful'
        ? TargetMark.AreaHelpful
        : targeting.areaTone === 'mixed'
          ? TargetMark.AreaMixed
          : TargetMark.AreaHarmful;
    for (const p of targeting.areaTiles) setFlag(p, areaFlag);
    for (const p of targeting.affected) {
      setFlag(p, p.asleep === true ? TargetMark.Affected | TargetMark.AffectedSleeper : TargetMark.Affected);
    }
    setFlag(targeting.cursor, targeting.cursorValid ? TargetMark.CursorValid : TargetMark.CursorInvalid);
    targetMask = mask;
  }

  const codes = new Int32Array(size);
  // A trap the Tripwire Ledger marked (ETH-046) shows on a tile nobody has seen, drawn as something known from a map.
  const marked = new Set(snap.floor.features.flatMap((f) => (f.marked === true ? [f.pos.y * width + f.pos.x] : [])));
  for (let i = 0; i < size; i++) {
    const fog: Fog =
      terrain[i] === 0 ? ((mapped?.[i] ?? 0) === 0 && !marked.has(i) ? Fog.Unknown : Fog.Mapped) : visible[i] === 1 ? Fog.Visible : Fog.Remembered;
    codes[i] = encodeCell(fog === Fog.Unknown ? 0 : (glyph[i] as number), fog, overlay[i] as number);
  }
  return {
    floor: snap.floor.id,
    width,
    height,
    codes,
    ...(zones === undefined ? {} : { zones }),
    ...(targetMask === undefined ? {} : { targetMask }),
  };
}

/**
 * The tiles whose code differs between two scenes of the same floor, or `null` when everything
 * must be drawn: there is no previous scene, or it was of another floor or size.
 */
export function changedTiles(prev: Scene | null, next: Scene): number[] | null {
  if (!prev || prev.floor !== next.floor || prev.width !== next.width || prev.height !== next.height) return null;
  const changed: number[] = [];
  const a = prev.codes;
  const b = next.codes;
  const za = prev.zones;
  const zb = next.zones;
  const ta = prev.targetMask;
  const tb = next.targetMask;
  for (let i = 0; i < b.length; i++) {
    if (a[i] !== b[i] || (za?.[i] ?? 0) !== (zb?.[i] ?? 0) || (ta?.[i] ?? 0) !== (tb?.[i] ?? 0)) changed.push(i);
  }
  return changed;
}

/** The terrain whose rules the tooltip explains (ETH-065): plain floor and wall are left out. */
const RULED_GROUND: ReadonlySet<string> = new Set([TERRAIN_DEEP_WATER.id, TERRAIN_FIRE_VENT.id, TERRAIN_SPORE_BED.id]);

/** What the tile's own line adds after the terrain's name, by terrain id. */
const GROUND_NOTES: Readonly<Record<string, string>> = {
  [TERRAIN_FIRE_VENT.id]: 'burns whoever enters it or starts a turn on it',
  [TERRAIN_SPORE_BED.id]: 'slow to step onto, and stepping on from firm ground makes a walker Drowsy (not Fungi or Mossfolk)',
};

/** What the hover tooltip says about one tile (§4.3). */
export interface TileInfo {
  pos: Pos;
  fog: 'unknown' | 'mapped' | 'remembered' | 'visible';
  /** What is there, top to bottom: actors, then items, then the feature, then the terrain. */
  things: string[];
}

/**
 * The content id the hover tooltip explains for a tile (ETH-065): the topmost thing on it that is
 * not a party member, an actor before an item before a feature. `null` on an empty, unknown or off-floor tile;
 * terrain is left out, since every tile has some,
 * except deep water, fire vents and spore beds, whose tooltips explain their rules.
 */
export function tileSubject(snap: Snapshot, pos: Pos): string | null {
  const { width, height, terrain, mapped } = snap.floor;
  if (pos.x < 0 || pos.y < 0 || pos.x >= width || pos.y >= height) return null;
  const code = (terrain[pos.y * width + pos.x] as number) || (mapped?.[pos.y * width + pos.x] ?? 0);
  if (code === 0) return snap.floor.features.find((f) => f.marked === true && f.pos.x === pos.x && f.pos.y === pos.y)?.def ?? null;
  const party = new Set(snap.party.map((m) => m.id));
  const actor = snap.floor.actors.find((a) => a.pos.x === pos.x && a.pos.y === pos.y && !party.has(a.id));
  if (actor) return actor.def;
  const items = snap.domains.items.floor.filter((i) => i.pos.x === pos.x && i.pos.y === pos.y);
  if (items.length > 0) {
    const top = items[items.length - 1] as (typeof items)[number];
    return top.typeUnknown === true ? null : top.def;
  }
  if ((snap.domains.combat.corpses ?? []).some((c) => c.pos.x === pos.x && c.pos.y === pos.y)) {
    return FEATURE_CORPSE.id;
  }
  const feature = snap.floor.features.find((f) => f.pos.x === pos.x && f.pos.y === pos.y);
  if (feature) return feature.def;
  if ((snap.domains.combat.zones ?? []).some((z) => z.tiles.some((t) => t.x === pos.x && t.y === pos.y))) {
    return FEATURE_GROUND_ZONE.id;
  }
  // Plain floor and wall are left out, since every tile has some; the other ground has rules worth explaining.
  const ground = TERRAIN_IDS[code - 1];
  if (ground !== undefined && RULED_GROUND.has(ground)) return ground;
  return null;
}

function formatActorStatuses(statuses: readonly StatusView[]): string {
  const grouped = new Map<string, { status: string; name: string; count: number; maxRemaining: number; potency: number; shield?: number }>();
  for (const s of statuses) {
    const name = STATUSES.has(s.status) ? STATUSES.get(s.status).name : contentName(s.status);
    const prev = grouped.get(s.status);
    if (prev === undefined) {
      grouped.set(s.status, {
        status: s.status,
        name,
        count: 1,
        maxRemaining: s.remaining,
        potency: s.potency,
        ...(s.shield === undefined ? {} : { shield: s.shield }),
      });
    } else {
      prev.count++;
      prev.maxRemaining = Math.max(prev.maxRemaining, s.remaining);
      prev.potency = Math.max(prev.potency, s.potency);
      if (s.shield !== undefined) prev.shield = Math.max(prev.shield ?? 0, s.shield);
    }
  }
  return [...grouped.values()]
    .map((g) => {
      if (g.shield !== undefined) return `${g.name} ${g.shield} (${statusLeft(g.status, g.maxRemaining)})`;
      if (g.count > 1) return `${g.name} ×${g.count} (${g.maxRemaining})`;
      if (g.potency !== 1) return `${g.name} ×${Math.round(g.potency * 100) / 100} (${g.maxRemaining})`;
      return `${g.name} (${g.maxRemaining})`;
    })
    .join(', ');
}

/** "Root curtain (sealed): the way to the Test Hall. It needs …", and how to open it once the guild has its chart (ETH-303). */
function gateText(snap: Snapshot, featureId: string, part: { section: string; open: boolean }): string {
  const way = BONUS_SECTIONS.has(part.section) ? `: the way to the ${BONUS_SECTIONS.get(part.section).name}` : '';
  const head = `${contentName(featureId)} (${part.open ? 'open' : 'sealed'})${way}`;
  if (part.open) return head;
  if (snap.domains.floors.openSections?.includes(part.section) !== true) return `${head}. ${chartNeeded(part.section)}`;
  return `${head}. The guild has its chart: the party opens it by itself when its stance goes in. A controlled adventurer opens it by walking into it or pressing F beside it.`;
}

/** What Field Gazetteer adds to a sign (ETH-417): who lives on the branch and who guards its end. Nothing without it. */
export function inhabitantLines({ lives, guard }: BranchSign): string[] {
  return [
    ...(lives === undefined ? [] : [`Lives here: ${lives.map((key) => FAMILIES.get(`family.${key}`).plural).join(', ')}`]),
    ...(guard === undefined ? [] : [`Guards the end: ${contentName(guard)}`]),
  ];
}

/** A fork staircase's sign, line by line (ETH-413), or that nobody has read it yet. */
export function signLines(stairs: string, sign: StairsSign | null): string[] {
  if (sign === null) return [`${stairs} (sign not read yet)`];
  const type = ROUTE_TYPES.get(sign.routeType);
  const lines = [`${stairs}: ${contentName(sign.stratum)}`, type.name, `Risk: ${routeRiskText(type)}`, `Reward: ${routeRewardText(type)}`, ...inhabitantLines(sign)];
  // ETH-026: a slay contract whose foe is down the other way.
  if (sign.fails !== undefined) lines.push(`Going down here fails your contract: ${sign.fails.map(contentName).join(' and ')}.`);
  if (sign.other !== undefined) {
    lines.push(`Going down here collapses the stairs to ${contentName(sign.other.stratum)} (${contentName(sign.other.routeType)}).`);
  }
  return lines;
}

/** A trap's line in the tooltip (ETH-046): whether it can still go off, and what the party does about it. */
function trapText(def: string, feature: Snapshot['floor']['features'][number]['feature']): string {
  if (feature.kind === 'trap' && feature.spent) return `${contentName(def)} (spent): it can’t go off again`;
  return `${contentName(def)} (armed): the party walks round it, and disarms it if it blocks the way`;
}

/** Names what the party knows to be on a tile, or `null` if it is off the floor. */
export function describeTile(snap: Snapshot, pos: Pos): TileInfo | null {
  const { width, height, terrain, visible } = snap.floor;
  if (pos.x < 0 || pos.y < 0 || pos.x >= width || pos.y >= height) return null;
  const i = pos.y * width + pos.x;
  const seen = (terrain[i] as number) !== 0;
  const t = (terrain[i] as number) || (snap.floor.mapped?.[i] ?? 0);
  if (t === 0) {
    const mark = snap.floor.features.find((f) => f.marked === true && f.pos.x === pos.x && f.pos.y === pos.y);
    return mark === undefined ? { pos, fog: 'unknown', things: ['Unexplored'] } : { pos, fog: 'mapped', things: [trapText(mark.def, mark.feature), 'Unexplored'] };
  }

  const things: string[] = [];
  const members = new Map(snap.party.map((m, slot) => [m.id, { member: m, slot: slot + 1 }]));
  for (const a of snap.floor.actors) {
    if (a.pos.x !== pos.x || a.pos.y !== pos.y) continue;
    const party = members.get(a.id);
    if (party) {
      if (party.member.alive) {
        things.push(`${party.member.name} (party ${party.slot})`);
        if (a.statuses !== undefined && a.statuses.length > 0) things.push(`Statuses: ${formatActorStatuses(a.statuses)}`);
      }
    } else if (a.faction === 'party' && snap.domains.combat.companions?.some((c) => c.id === a.id)) {
      things.push(`${a.name} (companion), ${a.hp}/${a.maxHp} HP`);
      if (a.statuses !== undefined && a.statuses.length > 0) things.push(`Statuses: ${formatActorStatuses(a.statuses)}`);
    } else if (a.groveKeeper === true) {
      things.push(`${a.name} (friendly), ${a.hp}/${a.maxHp} HP`);
      if (a.statuses !== undefined && a.statuses.length > 0) things.push(`Statuses: ${formatActorStatuses(a.statuses)}`);
    } else {
      things.push(contentName(a.def));
      if (a.rank === 'boss') things.push('Boss: the major fight of its stratum (bold crimson letter, four corner brackets)');
      else if (a.prize === true) things.push('Champion: an elite with no gear, whose death pays the Trial Hall’s prize (underlined letter)');
      else if (a.rank === 'elite') {
        things.push(a.hunter || a.hatched ? 'Elite (underlined letter)' : 'Elite: carries a better loot table (underlined letter)');
      }
      if (a.hatched === true) things.push('Hatched: its death pays no XP, Trophies or loot');
      if (a.hunter === true) things.push('Hunter: it tracks the party, and its death pays no XP, Trophies or loot');
      if (a.dormant === true) things.push('Dormant (drawn as z): wakes only when hurt or when the bell rings');
      else if (a.asleep === true) things.push('Asleep (drawn as z)');
      if (a.statuses !== undefined && a.statuses.length > 0) things.push(`Statuses: ${formatActorStatuses(a.statuses)}`);
    }
  }
  const items = snap.domains.items.floor.filter((it) => it.pos.x === pos.x && it.pos.y === pos.y);
  for (const it of [...items].reverse()) {
    const label = it.name ?? contentName(it.def);
    const gather = gatherFor(snap.domains.quests.contracts, it.def);
    const wanted = gather === undefined ? '' : ` (${gather.def.name}, ${gather.view.current}/${gather.view.target})`;
    things.push(`${it.qty === 1 ? label : `${label} ×${it.qty}`}${wanted}`);
  }
  for (const c of snap.domains.combat.corpses ?? []) {
    if (c.pos.x !== pos.x || c.pos.y !== pos.y) continue;
    things.push(`${c.name} corpse (heals ${c.heal} HP, ${c.turnsLeft} ${c.turnsLeft === 1 ? 'turn' : 'turns'} left)`);
  }
  for (const z of snap.domains.combat.zones ?? []) {
    if (!z.tiles.some((pt) => pt.x === pos.x && pt.y === pos.y)) continue;
    things.push(`${z.name} (${z.turnsLeft} ${z.turnsLeft === 1 ? 'turn' : 'turns'} left — ${z.summary})`);
  }
  const feature = snap.floor.features.find((f) => f.pos.x === pos.x && f.pos.y === pos.y);
  if (feature) {
    const f = feature.feature;
    const state =
      f.kind === 'door'
        ? f.open ? 'open' : 'closed'
        : f.kind === 'encounter'
          ? encounterState(f)
          : f.kind === 'cache'
            ? f.open ? 'open' : null
            : null;
    if (f.kind === 'trap') things.push(trapText(feature.def, f));
    else if (f.kind === 'gate') things.push(gateText(snap, feature.def, f));
    else if (f.kind === 'curtain') things.push(`${contentName(feature.def)}: it blocks sight, and nothing hostile will pass under it`);
    else if (f.kind === 'cache' && !f.open) things.push(`${contentName(feature.def)}: something valuable is stashed here, and something is guarding it`);
    else if (feature.locked === true && f.kind === 'encounter') things.push(`${contentName(feature.def)} (${ENCOUNTERS.get(f.encounter).lock?.note})`);
    else if (feature.sign !== undefined) {
      things.push(...signLines(contentName(feature.def), feature.sign));
      if (feature.ordered === true) things.push('Your order: the party will take these stairs');
    }
    else things.push(state === null ? contentName(feature.def) : `${contentName(feature.def)} (${state})`);
  }
  const ground = TERRAIN_IDS[t - 1] ?? 'terrain.unknown';
  const note = GROUND_NOTES[ground];
  things.push(note === undefined ? contentName(ground) : `${contentName(ground)}: ${note}`);
  return { pos, fog: !seen ? 'mapped' : visible[i] === 1 ? 'visible' : 'remembered', things };
}
