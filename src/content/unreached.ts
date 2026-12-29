/**
 * Content no live run can meet yet (ETH-414): what is found only in a stratum that no dungeon
 * names. The Codex leaves it out until it is named, or until it is discovered all the same (a test
 * override can run an unnamed stratum). Naming the stratum in a dungeon brings its entries in.
 *
 * It covers the monsters of such a stratum, then the families, abilities and statuses that only
 * those monsters have. Hand-placed monsters that aren't a stratum's (a section's, a summon) are
 * never left out.
 */
import { CLASSES } from './classes';
import { contractFoes } from './contracts';
import { DUNGEONS } from './dungeons';
import type { DungeonDef, DungeonEcology } from './dungeons';
import { ecologyAdmits } from './families';
import { MONSTER_TEMPLATES } from './monsterTemplates';
import { MONSTERS } from './monsters';
import type { MonsterDef } from './monsters';
import { CONTENT_KINDS } from './registries';
import { STRATA } from './strata';
import type { StratumDef } from './strata';

/** Where monsters can come from: strata's mini-boss slots, and the ecologies floors spawn under. */
interface Sources {
  readonly posted: ReadonlySet<string>;
  readonly ecologies: readonly (DungeonEcology | undefined)[];
}

/** The monsters `strata` post: their mini-bosses and guards, and the slay contracts' foes there (ETH-026). */
function postedBy(strata: readonly StratumDef[]): Set<string> {
  const foes = contractFoes().filter((f) => strata.some((s) => s.id === f.stratum));
  return new Set([
    ...strata.flatMap((s) => (s.miniBoss === undefined ? [] : [s.miniBoss.monster, ...s.miniBoss.guards.map((g) => g.monster)])),
    ...foes.flatMap((f) => [f.monster, ...f.guards.map((g) => g.monster)]),
  ]);
}

function namedStrata(dungeon: DungeonDef): string[] {
  return (dungeon.strata ?? []).flatMap((r) => (r.alternate === undefined ? [r.stratum] : [r.stratum, r.alternate]));
}

/** What the dungeons of `dungeons` can put in front of a party. */
function liveSources(dungeons: readonly DungeonDef[]): Sources {
  const ecologies = dungeons.flatMap((d) => {
    const bands = namedStrata(d).map((id) => (STRATA.has(id) ? (STRATA.get(id).ecology ?? d.ecology) : d.ecology));
    const surge = d.encounters?.surge?.surgeEcology;
    return [...(bands.length === 0 ? [d.ecology] : bands), ...(surge === undefined ? [] : [surge])];
  });
  const named = dungeons.flatMap(namedStrata).filter((id) => STRATA.has(id));
  return { posted: postedBy(named.map((id) => STRATA.get(id))), ecologies };
}

/** True if `monster` comes up through `sources`. */
function comesFrom(monster: MonsterDef, sources: Sources): boolean {
  return sources.posted.has(monster.id) || (monster.handPlaced !== true && sources.ecologies.some((e) => ecologyAdmits(monster, e)));
}

/** The statuses named by any def whose id `keep` accepts. */
function statusesNamedBy(keep: (id: string) => boolean): Set<string> {
  return new Set(
    CONTENT_KINDS.flatMap((kind) =>
      kind.registry.all().filter((def) => keep(def.id)).flatMap((def) => (kind.refs?.(def) ?? []).filter((r) => r.kind === 'status').map((r) => r.id)),
    ),
  );
}

function find(dungeons: readonly DungeonDef[]): ReadonlySet<string> {
  const named = new Set(dungeons.flatMap(namedStrata));
  const unnamed = STRATA.all().filter((s) => !named.has(s.id));
  if (unnamed.length === 0) return new Set();
  const live = liveSources(dungeons);
  // A stratum with no ecology of its own would take the dungeon's, which is not known until one names it.
  const waiting: Sources = { posted: postedBy(unnamed), ecologies: unnamed.flatMap((s) => (s.ecology === undefined ? [] : [s.ecology])) };
  const monsters = MONSTERS.all().filter(
    (m) => comesFrom(m, waiting) && !comesFrom(m, live) && m.section === undefined && m.rare === undefined,
  );
  const out = new Set(monsters.map((m) => m.id));

  for (const family of new Set(monsters.map((m) => m.family))) {
    if (MONSTERS.all().every((m) => m.family !== family || out.has(m.id))) out.add(family);
  }
  const reached = MONSTERS.all().filter((m) => !out.has(m.id));
  const elsewhere = new Set([
    ...reached.flatMap((m) => m.abilities ?? []),
    ...MONSTER_TEMPLATES.all().flatMap((t) => t.abilities ?? []),
    ...CLASSES.all().flatMap((c) => c.abilities ?? []),
  ]);
  for (const ability of monsters.flatMap((m) => m.abilities ?? [])) if (!elsewhere.has(ability)) out.add(ability);

  const here = statusesNamedBy((id) => out.has(id));
  const there = statusesNamedBy((id) => !out.has(id));
  for (const status of here) if (!there.has(status)) out.add(status);
  return out;
}

let cache: { key: string; ids: ReadonlySet<string> } | undefined;

/** The ids of the content no dungeon of `dungeons` can show a party yet. Worked out once. */
export function unreachedContent(dungeons: readonly DungeonDef[] = DUNGEONS.all()): ReadonlySet<string> {
  const key = `${dungeons.map((d) => `${d.id}:${namedStrata(d).join(',')}`).join(';')}|${STRATA.size}|${MONSTERS.size}`;
  if (cache?.key !== key) cache = { key, ids: find(dungeons) };
  return cache.ids;
}

/** Floor type ids reachable through any dungeon in `dungeons` or its named strata (ETH-339). */
export function reachableFloorTypes(dungeons: readonly DungeonDef[] = DUNGEONS.all()): ReadonlySet<string> {
  const out = new Set<string>();
  for (const dungeon of dungeons) {
    if (dungeon.strata === undefined || dungeon.strata.length === 0) {
      out.add(dungeon.floorType);
      continue;
    }
    for (const id of namedStrata(dungeon)) {
      const floorType = STRATA.has(id) ? (STRATA.get(id).floorType ?? dungeon.floorType) : dungeon.floorType;
      out.add(floorType);
    }
  }
  return out;
}
