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

/** The weights with no role pick, or a role with no override (evasion points per point of the stat). */
export const BASE_GEAR_WEIGHTS: Readonly<Record<WeighedStat, number>> = {
  armor: 3,
  evasion: 1,
  accuracy: 1,
  damage: 1.5,
  hp: 0.2,
  mp: 0.1,
};

/** Tank: soaks the blows, so armor and HP count for more. */
export const TANK_GEAR_WEIGHTS: GearWeights = { armor: 4, hp: 0.3 };
/** Damage: wants to hit and hit hard. */
export const DAMAGE_GEAR_WEIGHTS: GearWeights = { damage: 2, accuracy: 1.5 };
/** Healer: wants a bigger pool of mana and HP to stay up. */
export const HEALER_GEAR_WEIGHTS: GearWeights = { mp: 0.3, hp: 0.3 };
/** Controller: needs its throws and casts to land, and the mana for them. */
export const CONTROLLER_GEAR_WEIGHTS: GearWeights = { accuracy: 1.5, mp: 0.2 };
/** Scout: stays out of reach, so evasion counts for more. */
export const SCOUT_GEAR_WEIGHTS: GearWeights = { evasion: 2 };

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
