/**
 * Stat weights for weighing gear with a tradeoff (ETH-211). When a worn-or-pack comparison is `mixed`
 * (more armor, less evasion), `act.equip_upgrade` weighs the stats that changed in one common unit,
 * "evasion points", and takes the item if the net is above zero (`src/sim/items/gearValue.ts`).
 *
 * `BASE_GEAR_WEIGHTS` is the table. A Role option may carry a `gearWeights` override (partial, merged
 * over the base) so a tank values armor more and a damage dealer values damage: the role weights below
 * are shared by the class roles that play like a base role. All values are provisional, tuned in ETH-146.
 * Every stat that gear changes has a weight, for one operation (`WEIGHED_STAT_OPS`, ETH-363); the content
 * check in `gearCoverage.ts` fails on gear that changes any other. A Role can override only
 * `ROLE_WEIGHED_STATS`: the rest weigh the same for everyone.
 */
export const ROLE_WEIGHED_STATS = ['armor', 'evasion', 'accuracy', 'damage', 'hp', 'mp'] as const;
export type RoleWeighedStat = (typeof ROLE_WEIGHED_STATS)[number];

export const WEIGHED_STATS = [...ROLE_WEIGHED_STATS, 'carry', 'speed', 'sight', 'statusResist', 'healingReceived'] as const;
export type WeighedStat = (typeof WEIGHED_STATS)[number];

/** The one operation each stat is weighed by: speed gear multiplies, the rest adds. */
export const WEIGHED_STAT_OPS: Readonly<Record<WeighedStat, 'add' | 'mul'>> = {
  armor: 'add',
  evasion: 'add',
  accuracy: 'add',
  damage: 'add',
  hp: 'add',
  mp: 'add',
  carry: 'add',
  speed: 'mul',
  sight: 'add',
  statusResist: 'add',
  healingReceived: 'add',
};

/** Whether a change to `stat` by `op` has a weight. */
export function isWeighedChange(op: string, stat: string): stat is WeighedStat {
  return (WEIGHED_STATS as readonly string[]).includes(stat) && WEIGHED_STAT_OPS[stat as WeighedStat] === op;
}

/** Per-stat weights; a role override names only the stats it changes. */
export type GearWeights = Readonly<Partial<Record<RoleWeighedStat, number>>>;

/** The weights with no role pick, or a role with no override (evasion points per point of the stat, tuned for K=8 armor). */
export const BASE_GEAR_WEIGHTS: Readonly<Record<WeighedStat, number>> = {
  armor: 1.8,
  evasion: 1.2,
  accuracy: 1,
  damage: 1.5,
  hp: 0.3,
  mp: 0.15,
  carry: 0.15,
  // Per 1.0 of the multiplier, so 0.3 per 1%.
  speed: 30,
  sight: 0.5,
  // Status resistance is in percentage points.
  statusResist: 0.05,
  healingReceived: 0.6,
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

/** Why `weights` are not valid, as problem lines: only stats a role may reweigh, each a finite number above zero and at most 20. */
export function gearWeightProblems(weights: GearWeights | undefined): string[] {
  const problems: string[] = [];
  for (const [stat, value] of Object.entries(weights ?? {})) {
    if (!(ROLE_WEIGHED_STATS as readonly string[]).includes(stat)) problems.push(`gearWeights.${stat} is not a stat a role can reweigh`);
    else if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 20) problems.push(`gearWeights.${stat} must be a number above 0 and at most 20`);
  }
  return problems;
}

/** A weighed stat's name in words: lowercase, but HP and MP as the game writes them. */
export function weighedStatLabel(stat: WeighedStat): string {
  if (stat === 'statusResist') return 'status resistance';
  if (stat === 'healingReceived') return 'healing received';
  return stat === 'hp' || stat === 'mp' ? stat.toUpperCase() : stat;
}

/** "armor 4, HP 0.3": a role's override in words, for its tooltip. */
export function gearWeightsText(weights: GearWeights): string {
  return ROLE_WEIGHED_STATS.filter((s) => weights[s] !== undefined).map((s) => `${weighedStatLabel(s)} ${weights[s]}`).join(', ');
}
