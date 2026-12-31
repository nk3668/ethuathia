/**
 * Shared set-up for the Treasure Vault tests (ETH-304): runs the vault's builder on a hand-made draft of
 * any size and entrance, or plays a generated floor that holds a vault.
 */
import { vi } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_UNDERFOLD, DUNGEONS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { createRun, floorIdAt, getEntity, joinSection, moveEntity, perceiveParty, SECTION_BUILDERS, Terrain } from '../../src/sim';
import type { AiActor, BonusSection, Entity, EntityId, Floor, RunConfig, RunState, SectionDraft, SectionSide } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

export const VAULT = 'section.treasure_vault';
export const CHEST = 'encounter.vault_chest';
export const SIZES = [
  { w: 40, h: 18 },
  { w: 47, h: 22 },
  { w: 54, h: 26 },
] as const;
export const SIDES: readonly SectionSide[] = ['right', 'below'];
/** Where along its edge the entrance is: at one corner, in the middle, at the other. */
export const ALONG = ['start', 'middle', 'end'] as const;

/** Generation puts only the vault beside floors, whatever other types the game has. */
export function onlyVault(): void {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => def.id === VAULT));
}

export interface DraftOptions {
  size?: { w: number; h: number };
  side?: SectionSide;
  along?: (typeof ALONG)[number];
  seed?: number;
  depth?: number;
  dungeon?: string;
  claimed?: readonly string[];
  /** The floor the vault is built on: by default the main line's at `depth`. */
  floorId?: string;
  risk?: SectionDraft['risk'];
  legendaries?: boolean;
}

/** A built draft of the vault, beside an imagined 64x32 floor. */
export function buildDraft({ size = SIZES[0], side = 'right', along = 'middle', seed = 1, depth = 4, dungeon = DUNGEON_UNDERFOLD.id, claimed = [], floorId = floorIdAt(depth), risk, legendaries }: DraftOptions = {}): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 3, ...size } : { x: 5, y: 32, ...size };
  const span = (side === 'right' ? size.h : size.w) - 3;
  const offset = 1 + (along === 'start' ? 0 : along === 'middle' ? Math.floor(span / 2) : span);
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const draft: SectionDraft = {
    depth,
    danger: depth,
    dungeon: DUNGEONS.get(dungeon),
    partySize: 4,
    ...(risk === undefined ? {} : { risk }),
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed,
    floorId,
    bossFloors: [6, 12, 18],
    claimed,
    ...(legendaries === undefined ? {} : { legendaries }),
    scale: (size.w * size.h) / (SIZES[0].w * SIZES[0].h),
    nextGroupId: 9,
    rng: Rng.seeded(seed, 'test/build'),
    loot: Rng.seeded(seed, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get('builder.treasure_vault').build(draft);
  return draft;
}

export const chestFeature = (draft: SectionDraft) => draft.features.find((f) => f.feature.kind === 'encounter') as SectionDraft['features'][number];
export const doorFeature = (draft: SectionDraft) => draft.features.find((f) => f.feature.kind === 'door') as SectionDraft['features'][number];
export const sentries = (draft: SectionDraft) => draft.spawns.filter((s) => s.monster?.homeRoom !== undefined);
export const patrol = (draft: SectionDraft) => draft.spawns.filter((s) => s.monster?.patrol !== undefined);
/** The gallery, as the sentries have it for their home. */
export const galleryOf = (draft: SectionDraft) => sentries(draft)[0]?.monster?.homeRoom as { x: number; y: number; w: number; h: number };

// ---------------------------------------------------------------------------------------------
// Generated floors

export const D1 = floorIdAt(1);
export const floorOf = (state: RunState): Floor => state.floors[D1] as Floor;
export const sectionOf = (state: RunState): BonusSection => floorOf(state).section as BonusSection;
export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const chestOf = (state: RunState): Entity => Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'encounter' && e.feature.encounter === CHEST) as Entity;

export function config({ stance = 'tactic.steady', extra = {} }: { stance?: string; extra?: Partial<RunConfig> } = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth: 2, openSections: [VAULT], monsters: false, contracts: [], tactics: { ...base.tactics, stance }, ...extra };
}

/** The first seed from `from` whose first floor holds the vault, on `side` if asked. Needs `onlyVault`. */
export function vaultRun(cfg: RunConfig = config(), side?: SectionSide, from = 1): RunState {
  for (let seed = from; seed < from + 200; seed++) {
    const state = createRun(cfg, seed);
    const section = state.floors[D1]?.section;
    if (section?.type === VAULT && (side === undefined || section.side === side)) return state;
  }
  throw new Error('no seed found with a vault');
}

/** Joins the vault to its floor and puts member `i` beside the chest. */
export function besideChest(state: RunState, i = 0): { actor: AiActor; chest: Entity } {
  joinSection(state, D1);
  const chest = chestOf(state);
  const actor = member(state, i);
  moveEntity(state, actor.id, D1, { x: chest.pos.x - 1, y: chest.pos.y });
  perceiveParty(state);
  return { actor, chest };
}
