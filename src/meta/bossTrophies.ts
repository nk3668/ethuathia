import { RUN_GATE_INFO } from '../content';
import { bossTrophyId, bossTrophyOf } from '../content/bossTrophies';
import type { RunModifierConfig } from '../sim';
import type { Profile } from './profile';
import { HONOUR_PLACES } from './slices/bossTrophies';

export function setHonourPlace(profile: Profile, place: number, monster: string | null): Profile {
  const room = profile.codex.trophyRoom;
  if (!Number.isInteger(place) || place < 0 || place >= HONOUR_PLACES || room.places[place] === monster) return profile;
  if (monster !== null && !Object.hasOwn(room.records, monster)) return profile;
  const places: typeof room.places = [...room.places];
  const previousPlace = places.indexOf(monster);
  if (monster !== null && previousPlace !== -1) places[previousPlace] = places[place] ?? null;
  places[place] = monster;
  return { ...profile, codex: { ...profile.codex, trophyRoom: { ...room, places } } };
}

export function trophyRunModifiers(profile: Profile): RunModifierConfig[] {
  const { records, places } = profile.codex.trophyRoom;
  return places.flatMap((monster): RunModifierConfig[] => {
    if (monster === null || !Object.hasOwn(records, monster)) return [];
    const trophy = bossTrophyOf(monster);
    if (trophy === undefined) return [];
    const id = bossTrophyId(monster);
    return [{
      key: id,
      source: { id, label: trophy.when === undefined ? trophy.name : `${trophy.name}, ${RUN_GATE_INFO[trophy.when].name}` },
      scope: 'party',
      bundle: id,
      ...(trophy.when === undefined ? {} : { when: trophy.when }),
    }];
  });
}
