/**
 * Cursed modifiers found in the dungeon (ETH-105): the Black well (mid-run Omen escalation) and
 * six creative rare / ultra-rare relics that add a lasting run modifier in exchange for a higher
 * reward multiplier. Pure data: the sim placement and execution live in `src/sim/floors/cursedEncounters.ts`
 * and `src/sim/stats/cursedEffects.ts`, and the decision prompt in `src/sim/prompts/kinds.ts`.
 *
 * Bespoke curse bundles stay out of the `BUNDLES` registry so no separate "Bundles" tab appears in
 * the Codex; `validateContent` checks every bundle against the sim's stat/status/trigger tables via
 * `cursedModifierProblems`.
 */
import { bundleRefs, bundleSchema } from './bundles';
import type { Bundle } from './bundles';
import { defineEncounter } from './encounters';
import type { EncounterDef } from './encounters';
import { defineFeature } from './features';
import type { RefTarget } from './kind';
import type { Glyph } from './schema';
import { SECTION_HEALTHY_PERCENT } from './sectionRules';
import { TACTICS } from './tactics';
import type { RunGate } from './upgrades';

/** One independent chance to place a cursed modifier encounter on one floor in `from..to`. */
export interface CursedWindow {
  readonly from: number;
  readonly to: number;
  readonly chance: number;
}

/** Each dungeon's placement windows. Never floor 1 or the bottom floor (`configDepthRange.min - 1`). */
export const CURSED_ENCOUNTER_WINDOWS: Readonly<Record<string, readonly CursedWindow[]>> = {
  'dungeon.old_delve': [{ from: 2, to: 6, chance: 0.45 }],
  'dungeon.underfold': [
    { from: 2, to: 8, chance: 0.45 },
    { from: 9, to: 16, chance: 0.45 },
  ],
};

/**
 * Rarity weights (sum = 200): 55% Black well (110), 36% Rare (18 each × 4), 9% Ultra-Rare (9 each × 2).
 */
export const BLACK_WELL_WEIGHT = 110;
export const BLACK_WELL_RANK_DELTA = 2;

/** Gilded Yoke parameters (ETH-105): extra gold found vs. Speed penalty per gold carried. */
export const GILDED_YOKE_GOLD_BONUS_PERCENT = 50;
export const GILDED_YOKE_GOLD_PER_SPEED = 30;
export const GILDED_YOKE_MAX_PENALTY = 25;

/** Flickering Dark parameters (ETH-105): deterministic 24-turn rhythm (12 bright, 12 eclipse). */
export const FLICKERING_DARK_CYCLE = 24;
export const FLICKERING_DARK_ECLIPSE_START = 12;
export const FLICKERING_DARK_PARTY_SIGHT = -4;
export const FLICKERING_DARK_MONSTER_ACCURACY = 3;
export const FLICKERING_DARK_MONSTER_DAMAGE = 2;

/** Death's Wake parameters (ETH-105): kin rage + adjacent ash backlash when a monster dies. */
export const DEATHS_WAKE_RADIUS = 3;
export const DEATHS_WAKE_HASTE_TURNS = 3;
export const DEATHS_WAKE_EMBOLDEN_TURNS = 4;
export const DEATHS_WAKE_HP_PERCENT = 15;
export const DEATHS_WAKE_MIN_DAMAGE = 2;
export const DEATHS_WAKE_MAX_DAMAGE = 10;

/** Blood-Roused Dark parameters (ETH-105): one-time enrage when a monster falls below half HP. */
export const BLOOD_ROUSED_STATUS_TURNS = 4;
export const BLOOD_ROUSED_WARD_AMOUNT = 6;
export const BLOOD_ROUSED_WARD_TURNS = 5;

/** Rarity labels for bespoke cursed modifiers. */
export type CursedRarity = 'rare' | 'ultra-rare';

/** One bespoke rare or ultra-rare curse (everything except the Black well, which escalates an Omen). */
export interface CursedModifierDef {
  readonly id: string;
  readonly name: string;
  readonly rarity: CursedRarity;
  readonly weight: number;
  readonly reward: number;
  readonly scope: 'party' | 'monsters' | 'all';
  readonly feature: string;
  readonly encounter: string;
  /** Plain one-sentence summary of the curse's effect, used in prompts, tooltips, Codex and `describeRunModifier`. */
  readonly summary: string;
  readonly bundle?: Bundle;
  readonly flags?: readonly string[];
  readonly when?: RunGate;
}

// ---------------------------------------------------------------------------------------------
// Features (unique Latin Extended-A uppercase ready / lowercase spent pairs)

const WELL_READY: Glyph = { ch: 'Ŵ', color: '#a774f0', bold: true };
const MIRROR_READY: Glyph = { ch: 'Ğ', color: '#9fd8ff', bold: true };
const ARCH_READY: Glyph = { ch: 'Đ', color: '#e07850', bold: true };
const CENSER_READY: Glyph = { ch: 'Ż', color: '#d46eb3', bold: true };
const SCALES_READY: Glyph = { ch: 'Š', color: '#f2c14e', bold: true };
const LANTERN_READY: Glyph = { ch: 'Ň', color: '#ff9f43', bold: true };
const HANDBELL_READY: Glyph = { ch: 'Ř', color: '#e05a5a', bold: true };

export const FEATURE_BLACK_WELL = defineFeature({
  id: 'feature.black_well',
  name: 'Black well',
  description:
    'A low stone shaft brimming with still, pitch-dark water. Drinking from it awakens a higher rank of one ' +
    'Omen for the rest of the run, raising both the dungeon’s peril and the reward multiplier.',
  hint: 'A basin darker than the stone around it, waiting for someone thirsty for higher stakes.',
  tags: ['cursed_modifier'],
  glyph: WELL_READY,
  states: { ready: WELL_READY, spent: { ch: 'ŵ', color: '#5e4c78' } },
});

export const FEATURE_CRACKED_MIRROR = defineFeature({
  id: 'feature.cracked_mirror',
  name: 'Cracked mirror',
  description:
    'A tall glass split from corner to corner, showing everyone sharper and more fragile than they are. ' +
    'Gazing into it accepts the Glass Pact for the rest of the run.',
  hint: 'Silvered glass that makes a blade gleam brighter and bones look thin.',
  tags: ['cursed_modifier'],
  glyph: MIRROR_READY,
  states: { ready: MIRROR_READY, spent: { ch: 'ğ', color: '#5d7180' } },
});

export const FEATURE_LATCHING_ARCH = defineFeature({
  id: 'feature.latching_arch',
  name: 'Latching arch',
  description:
    'An iron-banded doorway hinged to swing inward with a heavy click. Stepping beneath it accepts the ' +
    'One-Way Door: quiet while descending, fierce once the party turns for home.',
  hint: 'A lintel scored with marks pointing only down.',
  tags: ['cursed_modifier'],
  glyph: ARCH_READY,
  states: { ready: ARCH_READY, spent: { ch: 'đ', color: '#755245' } },
});

export const FEATURE_MOURNING_CENSER = defineFeature({
  id: 'feature.mourning_censer',
  name: 'Mourning censer',
  description:
    'A swung brass bowl choked with pale funeral ash. Tipping it invokes Death’s Wake: every slain monster ' +
    'stirs its nearby kin into fury and lashes those standing beside it.',
  hint: 'Cold ash that remembers every cry it heard.',
  tags: ['cursed_modifier'],
  glyph: CENSER_READY,
  states: { ready: CENSER_READY, spent: { ch: 'ż', color: '#6e4d63' } },
});

export const FEATURE_GILDED_SCALES = defineFeature({
  id: 'feature.gilded_scales',
  name: 'Gilded scales',
  description:
    'A merchant’s balance cast in heavy gold, swaying though no wind stirs. Tipping it binds the Gilded Yoke: ' +
    'gold piles up faster, and every coin weighs on the party’s stride.',
  hint: 'Bright brass arms bent slightly under an invisible purse.',
  tags: ['cursed_modifier'],
  glyph: SCALES_READY,
  states: { ready: SCALES_READY, spent: { ch: 'š', color: '#7a693e' } },
});

export const FEATURE_SNUFFED_LANTERN = defineFeature({
  id: 'feature.snuffed_lantern',
  name: 'Snuffed lantern',
  description:
    'A hooded watch-lantern whose wick still glows a dull ember. Lighting it brings the Flickering Dark: ' +
    'twelve turns of ordinary light, then twelve turns of deep eclipse, cycling for the rest of the run.',
  hint: 'A lamp that promises a rhythm of sight and sudden shadow.',
  tags: ['cursed_modifier'],
  glyph: LANTERN_READY,
  states: { ready: LANTERN_READY, spent: { ch: 'ň', color: '#75573c' } },
});

export const FEATURE_RUSTED_HANDBELL = defineFeature({
  id: 'feature.rusted_handbell',
  name: 'Rusted handbell',
  description:
    'A cracked iron bell lying on a velvet scrap, dark with old stains. Ringing it awakens the Blood-Roused Dark: ' +
    'wounded monsters surge with fresh haste, armor and a ward when driven below half health.',
  hint: 'Iron meant to warn the living when blood first hits the stone.',
  tags: ['cursed_modifier'],
  glyph: HANDBELL_READY,
  states: { ready: HANDBELL_READY, spent: { ch: 'ř', color: '#704444' } },
});

// ---------------------------------------------------------------------------------------------
// Encounters

function cursedEncounter(def: Omit<EncounterDef, 'reach' | 'uses' | 'ai' | 'tags'>): EncounterDef {
  return defineEncounter({
    ...def,
    reach: 'adjacent',
    uses: 1,
    ai: { desire: 0 },
    tags: ['cursed_modifier'],
  });
}

export const ENCOUNTER_BLACK_WELL = cursedEncounter({
  id: 'encounter.black_well',
  name: FEATURE_BLACK_WELL.name,
  description:
    `Drink from the black well to raise one Omen by ${BLACK_WELL_RANK_DELTA} ranks (or to its maximum) for the rest of the run, ` +
    'raising the reward multiplier with it.',
  feature: FEATURE_BLACK_WELL.id,
  outcome: { kind: 'cursedModifier' },
  verb: { base: 'drink from', present: 'drinks from', gerund: 'drinking from' },
  spent: { reason: 'is drained dry', log: 'is drained dry' },
});

export const ENCOUNTER_CRACKED_MIRROR = cursedEncounter({
  id: 'encounter.cracked_mirror',
  name: FEATURE_CRACKED_MIRROR.name,
  description: 'Gaze into the cracked mirror to take on the Glass Pact for the rest of the run: everyone has −30% Max HP and +50% Damage. Rewards +35%.',
  feature: FEATURE_CRACKED_MIRROR.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.glass_pact' },
  verb: { base: 'gaze into', present: 'gazes into', gerund: 'gazing into' },
  spent: { reason: 'has gone blind and gray', log: 'goes blind and gray' },
});

export const ENCOUNTER_LATCHING_ARCH = cursedEncounter({
  id: 'encounter.latching_arch',
  name: FEATURE_LATCHING_ARCH.name,
  description:
    'Step beneath the latching arch to take on the One-Way Door for the rest of the run: silent while descending, ' +
    'but once the party turns back, every monster gains +25% Max HP, +20 Speed and +2 Damage. Rewards +35%.',
  feature: FEATURE_LATCHING_ARCH.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.one_way_door' },
  verb: { base: 'step beneath', present: 'steps beneath', gerund: 'stepping beneath' },
  spent: { reason: 'stands latched shut', log: 'latches behind them' },
});

export const ENCOUNTER_MOURNING_CENSER = cursedEncounter({
  id: 'encounter.mourning_censer',
  name: FEATURE_MOURNING_CENSER.name,
  description:
    `Tip the mourning censer to invoke Death’s Wake for the rest of the run: slain monsters make kin within ${DEATHS_WAKE_RADIUS} tiles ` +
    `Hasted (${DEATHS_WAKE_HASTE_TURNS}t) and Emboldened (${DEATHS_WAKE_EMBOLDEN_TURNS}t), and lash adjacent adventurers for ` +
    `${DEATHS_WAKE_HP_PERCENT}% of the foe’s Max HP (${DEATHS_WAKE_MIN_DAMAGE}–${DEATHS_WAKE_MAX_DAMAGE} dmg). Rewards +30%.`,
  feature: FEATURE_MOURNING_CENSER.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.deaths_wake' },
  verb: { base: 'tip', present: 'tips', gerund: 'tipping' },
  spent: { reason: 'lies empty of ash', log: 'spills its last ash' },
});

export const ENCOUNTER_GILDED_SCALES = cursedEncounter({
  id: 'encounter.gilded_scales',
  name: FEATURE_GILDED_SCALES.name,
  description:
    `Tip the gilded scales to bind the Gilded Yoke for the rest of the run: gold finds yield +${GILDED_YOKE_GOLD_BONUS_PERCENT}% more gold, ` +
    `and every ${GILDED_YOKE_GOLD_PER_SPEED} gold carried slows each adventurer by −1 Speed (up to −${GILDED_YOKE_MAX_PENALTY}). Rewards +30%.`,
  feature: FEATURE_GILDED_SCALES.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.gilded_yoke' },
  verb: { base: 'tip', present: 'tips', gerund: 'tipping' },
  spent: { reason: 'hangs still and dull', log: 'stops swaying' },
});

export const ENCOUNTER_SNUFFED_LANTERN = cursedEncounter({
  id: 'encounter.snuffed_lantern',
  name: FEATURE_SNUFFED_LANTERN.name,
  description:
    `Light the snuffed lantern to invoke the Flickering Dark for the rest of the run: ${FLICKERING_DARK_ECLIPSE_START} turns of normal light, ` +
    `then ${FLICKERING_DARK_CYCLE - FLICKERING_DARK_ECLIPSE_START} turns of Eclipse (party ${FLICKERING_DARK_PARTY_SIGHT} Sight; ` +
    `monsters +${FLICKERING_DARK_MONSTER_ACCURACY} Accuracy, +${FLICKERING_DARK_MONSTER_DAMAGE} Damage). Rewards +40%.`,
  feature: FEATURE_SNUFFED_LANTERN.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.flickering_dark' },
  verb: { base: 'light', present: 'lights', gerund: 'lighting' },
  spent: { reason: 'has burnt down to cold soot', log: 'burns down to soot' },
});

export const ENCOUNTER_RUSTED_HANDBELL = cursedEncounter({
  id: 'encounter.rusted_handbell',
  name: FEATURE_RUSTED_HANDBELL.name,
  description:
    'Ring the rusted handbell to awaken the Blood-Roused Dark for the rest of the run: every monster falling below 50% HP ' +
    `triggers a one-time enrage — Hasted (${BLOOD_ROUSED_STATUS_TURNS}t), Fortified (${BLOOD_ROUSED_STATUS_TURNS}t) and ` +
    `Warded (${BLOOD_ROUSED_WARD_AMOUNT}, ${BLOOD_ROUSED_WARD_TURNS}t). Rewards +40%.`,
  feature: FEATURE_RUSTED_HANDBELL.id,
  outcome: { kind: 'cursedModifier', curse: 'curse.blood_roused_dark' },
  verb: { base: 'ring', present: 'rings', gerund: 'ringing' },
  spent: { reason: 'hangs cracked and silent', log: 'cracks silent' },
});

// ---------------------------------------------------------------------------------------------
// Bespoke rare & ultra-rare modifiers

export const CURSED_MODIFIER_LIST: readonly CursedModifierDef[] = [
  {
    id: 'curse.glass_pact',
    name: 'Glass Pact',
    rarity: 'rare',
    weight: 18,
    reward: 0.35,
    scope: 'all',
    feature: FEATURE_CRACKED_MIRROR.id,
    encounter: ENCOUNTER_CRACKED_MIRROR.id,
    summary: 'Everyone (party and monsters) has −30% Max HP and +50% Damage.',
    bundle: {
      modifiers: [
        { stat: 'hp', op: 'mul', value: 0.7 },
        { stat: 'damage', op: 'mul', value: 1.5 },
      ],
    },
  },
  {
    id: 'curse.one_way_door',
    name: 'One-Way Door',
    rarity: 'rare',
    weight: 18,
    reward: 0.35,
    scope: 'monsters',
    when: 'returning',
    feature: FEATURE_LATCHING_ARCH.id,
    encounter: ENCOUNTER_LATCHING_ARCH.id,
    summary: 'Silent while descending. Once the party turns back, every monster gains +25% Max HP, +20 Speed and +2 Damage.',
    bundle: {
      modifiers: [
        { stat: 'hp', op: 'mul', value: 1.25 },
        { stat: 'speed', op: 'add', value: 20 },
        { stat: 'damage', op: 'add', value: 2 },
      ],
    },
  },
  {
    id: 'curse.deaths_wake',
    name: 'Death’s Wake',
    rarity: 'rare',
    weight: 18,
    reward: 0.3,
    scope: 'all',
    feature: FEATURE_MOURNING_CENSER.id,
    encounter: ENCOUNTER_MOURNING_CENSER.id,
    summary:
      `Slain monsters make kin within ${DEATHS_WAKE_RADIUS} tiles Hasted (${DEATHS_WAKE_HASTE_TURNS}t) and Emboldened (${DEATHS_WAKE_EMBOLDEN_TURNS}t), ` +
      `and lash adjacent adventurers for ${DEATHS_WAKE_HP_PERCENT}% of Max HP (${DEATHS_WAKE_MIN_DAMAGE}–${DEATHS_WAKE_MAX_DAMAGE} dmg).`,
    flags: ['curse.deaths_wake'],
  },
  {
    id: 'curse.gilded_yoke',
    name: 'Gilded Yoke',
    rarity: 'rare',
    weight: 18,
    reward: 0.3,
    scope: 'party',
    feature: FEATURE_GILDED_SCALES.id,
    encounter: ENCOUNTER_GILDED_SCALES.id,
    summary:
      `Gold finds yield +${GILDED_YOKE_GOLD_BONUS_PERCENT}% more gold, and every ${GILDED_YOKE_GOLD_PER_SPEED} gold carried slows ` +
      `every adventurer by −1 Speed (up to −${GILDED_YOKE_MAX_PENALTY}).`,
    flags: ['curse.gilded_yoke'],
  },
  {
    id: 'curse.flickering_dark',
    name: 'Flickering Dark',
    rarity: 'ultra-rare',
    weight: 9,
    reward: 0.4,
    scope: 'all',
    feature: FEATURE_SNUFFED_LANTERN.id,
    encounter: ENCOUNTER_SNUFFED_LANTERN.id,
    summary:
      `Cycles ${FLICKERING_DARK_ECLIPSE_START} turns bright / ${FLICKERING_DARK_CYCLE - FLICKERING_DARK_ECLIPSE_START} turns Eclipse: ` +
      `during Eclipse, party ${FLICKERING_DARK_PARTY_SIGHT} Sight and monsters +${FLICKERING_DARK_MONSTER_ACCURACY} Accuracy, +${FLICKERING_DARK_MONSTER_DAMAGE} Damage.`,
    flags: ['curse.flickering_dark'],
  },
  {
    id: 'curse.blood_roused_dark',
    name: 'Blood-Roused Dark',
    rarity: 'ultra-rare',
    weight: 9,
    reward: 0.4,
    scope: 'monsters',
    feature: FEATURE_RUSTED_HANDBELL.id,
    encounter: ENCOUNTER_RUSTED_HANDBELL.id,
    summary:
      `Every monster falling below 50% HP triggers a one-time enrage: Hasted (${BLOOD_ROUSED_STATUS_TURNS}t), ` +
      `Fortified (${BLOOD_ROUSED_STATUS_TURNS}t) and Warded (${BLOOD_ROUSED_WARD_AMOUNT}, ${BLOOD_ROUSED_WARD_TURNS}t).`,
    bundle: {
      triggers: [
        {
          on: 'trigger.below_half',
          effects: [
            { kind: 'applyStatus', status: 'status.hasted', turns: BLOOD_ROUSED_STATUS_TURNS },
            { kind: 'applyStatus', status: 'status.fortified', turns: BLOOD_ROUSED_STATUS_TURNS },
            { kind: 'ward', amount: BLOOD_ROUSED_WARD_AMOUNT, turns: BLOOD_ROUSED_WARD_TURNS },
          ],
        },
      ],
    },
  },
];

const BY_ID = new Map(CURSED_MODIFIER_LIST.map((c) => [c.id, c]));
const BY_ENCOUNTER = new Map(CURSED_MODIFIER_LIST.map((c) => [c.encounter, c]));
const BY_FEATURE = new Map(CURSED_MODIFIER_LIST.map((c) => [c.feature, c]));

/** All cursed modifier encounter ids (the Black well first, then the six rare/ultra-rare relics). */
export const CURSED_MODIFIER_ENCOUNTER_IDS: readonly string[] = [
  ENCOUNTER_BLACK_WELL.id,
  ...CURSED_MODIFIER_LIST.map((c) => c.encounter),
];

export function cursedModifierById(id: string): CursedModifierDef | undefined {
  return BY_ID.get(id);
}

export function cursedModifierByEncounter(encounterId: string): CursedModifierDef | undefined {
  return BY_ENCOUNTER.get(encounterId);
}

export function cursedModifierByFeature(featureId: string): CursedModifierDef | undefined {
  return BY_FEATURE.get(featureId);
}

export function cursedModifierBundle(id: string): Bundle | undefined {
  return BY_ID.get(id)?.bundle;
}

/** Validates bespoke curse bundles and their stat/status/trigger references. */
export function cursedModifierProblems(targets: readonly RefTarget[] = []): string[] {
  const problems: string[] = [];
  const byKind = new Map(targets.map((t) => [t.kind, t]));
  for (const curse of CURSED_MODIFIER_LIST) {
    if (curse.bundle === undefined && curse.flags === undefined) {
      problems.push(`cursed modifier "${curse.id}": must have a bundle or flags`);
    }
    if (curse.bundle !== undefined) {
      const parsed = bundleSchema.safeParse(curse.bundle);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) problems.push(`cursed modifier "${curse.id}": ${issue.path.join('.')}: ${issue.message}`);
      }
      for (const ref of bundleRefs('bundle', curse.bundle)) {
        const target = byKind.get(ref.kind);
        if (target !== undefined && !target.has(ref.id)) {
          problems.push(`cursed modifier "${curse.id}": ${ref.path}: unknown ${ref.kind} "${ref.id}"`);
        }
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Stance rules for unanswered cursed bargains (Q3 Option A)

/** `always`: Reckless; `healthy`: Plunder (at >= `SECTION_HEALTHY_PERCENT`% party HP); `never`: Steady, Cautious, Delve, Fall back. */
export type CurseEntry = 'always' | 'healthy' | 'never';

const CURSE_ENTRY: Readonly<Record<string, CurseEntry>> = {
  'tactic.reckless': 'always',
  'tactic.plunder': 'healthy',
};

export function curseEntryOf(stance: string): CurseEntry {
  return CURSE_ENTRY[stance] ?? 'never';
}

export function curseRuleText(stance: string): string {
  const entry = curseEntryOf(stance);
  if (entry === 'always') return 'Always accepts cursed bargains left unanswered.';
  if (entry === 'healthy') return `Accepts unanswered cursed bargains at ${SECTION_HEALTHY_PERCENT}% of the party’s combined HP or more.`;
  return 'Leaves unanswered cursed bargains alone.';
}

export function curseStanceName(stance: string): string {
  return TACTICS.has(stance) ? TACTICS.get(stance).name : 'Steady';
}
