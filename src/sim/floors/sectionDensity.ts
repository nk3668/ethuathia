/** Population tuning for optional Reaches, independent of the floor's monster budget. */
export const REACH_DENSITY = {
  guards: 1.25,
  patrols: 1.5,
} as const;

export function reachPopulation(base: number, areaScale: number, kind: keyof typeof REACH_DENSITY): number {
  return Math.round(base * areaScale * REACH_DENSITY[kind]);
}
