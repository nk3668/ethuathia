/**
 * Stat weights for weighing gear with a tradeoff (ETH-211). When a worn-or-pack comparison is `mixed`
 * (more armor, less evasion), `act.equip_upgrade` weighs the stats that changed in one common unit,
 * "evasion points", and takes the item if the net is above zero (`src/sim/items/gearValue.ts`).
 *
 * `BASE_GEAR_WEIGHTS` is the table. A Role option may carry a `gearWeights` override (partial, merged
 * over the base) so a tank values armor more and a damage dealer values damage: the role weights below
 * are shared by the class roles that play like a base role. All values are provisional, tuned in ETH-146.
 * A stat with no weight (speed, sight, statusResist, ...) is never weighed: gear that changes one
 * of them stays held back for the player to decide.
 */
export const WEIGHED_STATS = ['armor', 'evasion', 'accuracy', 'damage', 'hp', 'mp'] as const;
export type WeighedStat = (typeof WEIGHED_STATS)[number];

/** Per-stat weights; a role override names only the stats it changes. */
export type GearWeights = Readonly<Partial<Record<WeighedStat, number>>>;

/** The weights with no role pick, or a role with no override (evasion points per point of the stat, tuned for K=8 armor). */
export const BASE_GEAR_WEIGHTS: Readonly<Record<WeighedStat, number>> = {
  armor: 1.8,
  evasion: 1.2,
  accuracy: 1,
  damage: 1.5,
  hp: 0.3,
  mp: 0.15,
};

/** Tank: soaks physical blows, so armor and HP lead while evasion matters less. */
export const TANK_GEAR_WEIGHTS: GearWeights = { armor: 2.6, hp: 0.45, evasion: 0.8 };
/** Damage: wants to hit hard and reliably, accepting lighter armor. */
export const DAMAGE_GEAR_WEIGHTS: GearWeights = { armor: 1.4, damage: 2.2, accuracy: 1.5 };
/** Healer: stays back, valuing mana, HP, and evasion over heavy armor. */
export const HEALER_GEAR_WEIGHTS: GearWeights = { armor: 0.6, evasion: 1.5, hp: 0.35, mp: 0.45 };
/** Controller: lands debuffs/controls from range, preferring accuracy, MP, and evasion over armor. */
export const CONTROLLER_GEAR_WEIGHTS: GearWeights = { armor: 0.8, accuracy: 1.6, mp: 0.35, evasion: 1.4 };
/** Scout: avoids being hit at all, strongly preferring evasion and accuracy over armor. */
export const SCOUT_GEAR_WEIGHTS: GearWeights = { armor: 0.8, evasion: 2.2, accuracy: 1.2 };
/** Caster damage (Pyrecaster): prioritizes damage, accuracy, MP, HP, and evasion over heavy armor. */
export const CASTER_DAMAGE_GEAR_WEIGHTS: GearWeights = { armor: 0.8, evasion: 1.4, damage: 2.0, accuracy: 1.5, mp: 0.35, hp: 0.35 };

/** Why `weights` are not valid, as problem lines: only known stats, each a finite number above zero and at most 20. */
export function gearWeightProblems(weights: GearWeights | undefined): string[] {
  const problems: string[] = [];
  for (const [stat, value] of Object.entries(weights ?? {})) {
    if (!(WEIGHED_STATS as readonly string[]).includes(stat)) problems.push(`gearWeights.${stat} is not a weighed stat`);
    else if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 20) problems.push(`gearWeights.${stat} must be a number above 0 and at most 20`);
  }
  return problems;
}

/** A weighed stat's name in words: lowercase, but HP and MP as the game writes them. */
export function weighedStatLabel(stat: WeighedStat): string {
  return stat === 'hp' || stat === 'mp' ? stat.toUpperCase() : stat;
}

/** "armor 4, HP 0.3": a role's override in words, for its tooltip. */
export function gearWeightsText(weights: GearWeights): string {
  return WEIGHED_STATS.filter((s) => weights[s] !== undefined).map((s) => `${weighedStatLabel(s)} ${weights[s]}`).join(', ');
}
