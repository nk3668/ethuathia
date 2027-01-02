import { z } from 'zod';
import { BOSS_TROPHIES, bossTrophyOf } from '../../content/bossTrophies';
import { RUN_OUTCOMES } from '../../sim';
import type { RunResult } from '../../sim';
import type { Codex } from './codex';

export const HONOUR_PLACES = 3;

const monsterSchema = z.string().refine((monster) => bossTrophyOf(monster) !== undefined, 'unknown boss trophy');
const storyDetails = {
  depth: z.number().int().positive(),
  party: z.array(z.string()),
  survivors: z.array(z.string()),
};
const storySchema = z.object({ ...storyDetails, outcome: z.enum(RUN_OUTCOMES) });
const recordSchema = z.object({
  first: storySchema.nullable(),
  /** A pre-count Codex could mark a kill without keeping the total. */
  unknownLegacyKills: z.literal(true).optional(),
});
const placesSchema = z.tuple([monsterSchema.nullable(), monsterSchema.nullable(), monsterSchema.nullable()]);
export const bossTrophyRoomSchema = z.object({
  records: z.record(monsterSchema, recordSchema),
  places: placesSchema,
}).refine(({ records, places }) => {
  const displayed = places.filter((id) => id !== null);
  return new Set(displayed).size === displayed.length && displayed.every((id) => Object.hasOwn(records, id));
}, { message: 'each Place of Honour must display a different owned trophy' });

export type BossTrophyRoom = z.infer<typeof bossTrophyRoomSchema>;

export function newBossTrophyRoom(): BossTrophyRoom {
  return { records: {}, places: [null, null, null] };
}

export function backfillBossTrophyRoom(codex: Pick<Codex, 'entries' | 'kills'>): BossTrophyRoom {
  const room = newBossTrophyRoom();
  for (const monster of Object.keys(BOSS_TROPHIES)) {
    if ((codex.kills[monster] ?? 0) > 0) room.records[monster] = { first: null };
    else if (codex.entries[monster]?.includes('killed')) room.records[monster] = { first: null, unknownLegacyKills: true };
  }
  return room;
}

const runBossStoriesSchema = z.array(z.object({ monster: monsterSchema, ...storyDetails }));

export function settleBossTrophies(
  room: BossTrophyRoom,
  kills: Codex['kills'],
  oldKills: Codex['kills'],
  result: RunResult,
): BossTrophyRoom {
  const rawStories = result.extras['run.bossTrophies'];
  const parsed = runBossStoriesSchema.safeParse(rawStories ?? []);
  if (!parsed.success) throw new RangeError('Malformed RunResult: extras.run.bossTrophies');
  const firstStories = new Map(parsed.data.map(({ monster, ...story }) => [monster, story]));
  // First-time counts enter the Codex in kill order, including kills made before a save was upgraded.
  let next = room;
  for (const [monster, count] of Object.entries(kills)) {
    if (count <= (oldKills[monster] ?? 0) || bossTrophyOf(monster) === undefined || Object.hasOwn(next.records, monster)) continue;
    const story = firstStories.get(monster);
    const first = story === undefined || (oldKills[monster] ?? 0) > 0 ? null : { ...story, outcome: result.outcome };
    const places: BossTrophyRoom['places'] = [...next.places];
    const vacant = places.indexOf(null);
    if (vacant !== -1) places[vacant] = monster;
    next = { records: { ...next.records, [monster]: { first } }, places };
  }
  return next;
}
