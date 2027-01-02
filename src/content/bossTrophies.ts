import type { Bundle } from './bundles';
import type { RunGate } from './upgrades';

interface BossTrophy {
  readonly name: string;
  readonly inscription: string;
  readonly stat: string;
  readonly amount: number;
  readonly when?: RunGate;
}

export const BOSS_TROPHIES: Readonly<Record<string, BossTrophy>> = {
  'monster.ethan': { name: 'The Unfinished Apology', inscription: 'The first line begins with a name. The second was never written.', stat: 'evasion', amount: 1, when: 'fleeing' },
  'monster.gran_hollowmoss': { name: 'Mossbound Bell', inscription: 'Ring once for supper. Ring twice if there is someone missing.', stat: 'hp', amount: 1 },
  'monster.foreman_dunmarrow': { name: "Foreman's Seal", inscription: 'The last impression reads SHIFT COMPLETE.', stat: 'accuracy', amount: 1 },
  'monster.vigil_keeper': { name: 'The Last Watch', inscription: 'A watch tally with room for one more dawn.', stat: 'statusResist', amount: 2 },
  'monster.old_ironbole': { name: 'Heartwood Ring', inscription: 'Even at its centre, the wood remembers the rain.', stat: 'hp', amount: 1 },
  'monster.tidemarshal': { name: 'The Drowned Compass', inscription: 'The needle points home when the case fills with water.', stat: 'speed', amount: 2, when: 'returning' },
  'monster.reliquarian': { name: 'The Vacant Reliquary', inscription: 'A thousand inventory numbers and one unlabelled space.', stat: 'identify', amount: 2 },
  'monster.elder_brightcap': { name: 'Sporeglass Lantern', inscription: 'Leave it dark a while. The green comes back on its own.', stat: 'trapSpot', amount: 2 },
  'monster.sump_matron': { name: 'The Sump Cradle', inscription: 'Its wicker still bears the mark of a long, patient rocking.', stat: 'statusResist', amount: 2 },
  'monster.unsworn_castellan': { name: 'The Unturned Key', inscription: 'Under the rust, a promise to open the gate at first light.', stat: 'forceDoor', amount: 2 },
  'monster.kilnmaster_orsolt': { name: 'A Kilnworker’s Thumbprint', inscription: 'The clay cooled with the maker’s hand still in it.', stat: 'hp', amount: 1 },
  'monster.captain_morrowless': { name: 'The Unstruck Colours', inscription: 'The last order was to leave the colours flying.', stat: 'accuracy', amount: 1, when: 'returning' },
  'monster.nan_tallowmere': { name: 'The Mended Wick', inscription: 'Three twists to keep the flame. One loose end to light it.', stat: 'mp', amount: 1 },
  'monster.brother_halite': { name: 'Salt-Stiffened Habit', inscription: 'The cuffs are white where he knelt beside the tide.', stat: 'statusResist', amount: 2 },
  'monster.last_chandler': { name: 'The Closing Taper', inscription: 'The smallest candle was always saved for locking up.', stat: 'trapSpot', amount: 2 },
  'monster.orchard_queen': { name: 'The Silk Graft', inscription: 'A branch dressed in silk where the new growth had started.', stat: 'evasion', amount: 1 },
  'monster.provisioner': { name: 'The Spare Hook', inscription: 'Every hook had a label. This one just reads FOR LATER.', stat: 'carry', amount: 1 },
};

export function bossTrophyOf(monster: string): BossTrophy | undefined {
  return Object.hasOwn(BOSS_TROPHIES, monster) ? BOSS_TROPHIES[monster] : undefined;
}

const TROPHY_PREFIX = 'boss_trophy.';

export function bossTrophyId(monster: string): string {
  return `${TROPHY_PREFIX}${monster}`;
}

export function bossTrophyBundle(id: string): Bundle | undefined {
  if (!id.startsWith(TROPHY_PREFIX)) return undefined;
  const trophy = bossTrophyOf(id.slice(TROPHY_PREFIX.length));
  return trophy === undefined ? undefined : { modifiers: [{ stat: trophy.stat, op: 'add', value: trophy.amount }] };
}
