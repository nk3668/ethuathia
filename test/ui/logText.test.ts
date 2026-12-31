import { describe, expect, it } from 'vitest';
import { ABILITIES, defineAbility, ITEMS, STATUSES } from '../../src/content';
import { CHRONICLE_TRACKER, discoveriesOf } from '../../src/sim';
import type { SimEvent, SimEventType } from '../../src/sim';
import { COMBAT_LOG_TEXT, COMBAT_MOMENT_TEXT, HIGHLIGHT_OOD_SIGHTED } from '../../src/ui/shell/logText/combat';
import { CORE_LOG_TEXT, ruleLabel } from '../../src/ui/shell/logText/core';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { ITEMS_LOG_TEXT } from '../../src/ui/shell/logText/items';
import { QUESTS_LOG_TEXT } from '../../src/ui/shell/logText/quests';
import { PROMPTS_LOG_TEXT } from '../../src/ui/shell/logText/prompts';
import { RUN_DOMAIN_LOG_TEXT } from '../../src/ui/shell/logText/run';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';
import type { LogTextRecord } from '../../src/ui/shell/logText/types';
import { describe as describeEvent, highlightOf, LOG_TEXT, logLines } from '../../src/ui/shell/text';

const DOMAIN_TEXT = [
  CORE_LOG_TEXT,
  STATS_LOG_TEXT,
  FLOORS_LOG_TEXT,
  COMBAT_LOG_TEXT,
  ITEMS_LOG_TEXT,
  QUESTS_LOG_TEXT,
  RUN_DOMAIN_LOG_TEXT,
  PROMPTS_LOG_TEXT,
];

describe('log text', () => {
  it('joins the domain records without two domains wording the same event type', () => {
    const types = DOMAIN_TEXT.flatMap((r) => Object.keys(r));
    expect(new Set(types).size).toBe(types.length);
    expect(Object.keys(LOG_TEXT).sort()).toEqual([...types].sort());
  });

  it('leaves out only moves, waits, floor arrivals (the stairs line says it), floor respawns (dungeonStirred says it once), kills (the death line says it), recovery ticks and XP grants (the level-up line says it), branch crossings (bookkeeping for bounties) and opened prompts (the prompt over the map says it)', () => {
    const quiet = Object.entries(LOG_TEXT)
      .filter(([, entry]) => entry.quiet === true)
      .map(([type]) => type as SimEventType);
    expect(quiet.sort()).toEqual(['branchCrossed', 'floorEntered', 'floorRespawned', 'killed', 'moved', 'promptOpened', 'recovered', 'statusSighted', 'waited', 'xpGained']);
  });

  it('keeps a blow or status from an unseen trap out of the log and the Codex’s trap entries (ETH-046)', () => {
    const at = { turn: 1, actor: 1, visible: false as const };
    const events: SimEvent[] = [
      { ...at, type: 'damaged', amount: 1, source: 'trap.dart_slit', origin: { kind: 'direct', actor: null }, lethal: true },
      { ...at, type: 'shieldAbsorbed', status: 'status.warded', amount: 1, remaining: 0, source: 'trap.dart_slit' },
      { ...at, type: 'statusApplied', status: 'status.rooted', turns: 3, potency: 1, mode: 'new' },
      { ...at, type: 'statusResisted', status: 'status.burning', chance: 50 },
    ];
    expect(logLines(events.map((event, seq) => ({ seq, event })), () => 'Badger')).toEqual([]);
    for (const event of events) {
      expect(highlightOf(event)).toBeUndefined();
      expect(discoveriesOf(event).filter((d) => d.id.startsWith('trap.'))).toEqual([]);
      expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), event).entries).toEqual([]);
    }
  });

  it('keeps every status put on out of sight out of the log, highlights, chronicle and Codex until it is sighted (ETH-345)', () => {
    for (const { id: status } of STATUSES.all()) {
      const applied: SimEvent = { type: 'statusApplied', turn: 1, actor: 7, status, turns: 3, potency: 1, mode: 'new', visible: false };
      expect(logLines([{ seq: 0, event: applied }], () => 'x'), status).toEqual([]);
      expect(highlightOf(applied), status).toBeUndefined();
      expect(discoveriesOf(applied), status).toEqual([]);
      expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), applied).entries, status).toEqual([]);
      const sighted: SimEvent = { type: 'statusSighted', turn: 1, actor: 7, status };
      expect(logLines([{ seq: 0, event: sighted }], () => 'x'), status).toEqual([]);
      expect(highlightOf(sighted), status).toBeUndefined();
      expect(discoveriesOf(sighted), status).toEqual([{ id: status, mark: 'seen' }]);
      expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), sighted).entries, status).toEqual([]);
    }
  });

  it('keeps every unseen ability cast or trigger out of the log, highlights, chronicle and Codex (ETH-422)', () => {
    const at = { floor: 'd1', pos: { x: 1, y: 1 } };
    for (const { id: ability } of ABILITIES.all()) {
      const used: SimEvent = { type: 'abilityUsed', turn: 1, actor: 7, actorDef: 'monster.gloam_rat', ability, targets: [1], ...at, visible: false };
      const triggered: SimEvent = { type: 'abilityTriggered', turn: 1, actor: 7, actorDef: 'monster.gloam_rat', ability, other: 1, ...at, visible: false };
      for (const event of [used, triggered]) {
        expect(logLines([{ seq: 0, event }], () => 'x'), ability).toEqual([]);
        expect(highlightOf(event), ability).toBeUndefined();
        expect(discoveriesOf(event), ability).toEqual([]);
        expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), event).entries, ability).toEqual([]);
      }
    }
  });

  it('words abilityUsed, abilityTriggered and pushedBack without secrets, highlights or discoveries beyond the ability itself (ETH-037)', () => {
    defineAbility({
      id: 'ability.log_mend', name: 'Log Mend', description: 'Heals.', hint: 'Heals.', tags: [], abilityTags: ['heal'], target: 'ally', range: 3, cooldown: 4, mp: 1,
      effects: [{ effect: { kind: 'heal', amount: 5, to: 'other' } }], useWhen: [[{ kind: 'hpBelow', percent: 60 }]],
    });
    defineAbility({
      id: 'ability.log_bastion', name: 'Log Bastion', description: 'Keeps an ally up.', hint: 'Keeps an ally up.', tags: [], abilityTags: ['buff'], trigger: 'allyWouldFall', radius: 3,
      cooldown: 50, intercept: { leaveAt: 1 }, effects: [{ effect: { kind: 'heal', amount: 1, to: 'other' } }],
    });
    const at = { floor: 'd1', pos: { x: 1, y: 1 } };
    const used = { type: 'abilityUsed' as const, turn: 3, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.log_mend', targets: [2], ...at };
    const nameOf = (id: number) => (id === 1 ? 'Mira' : 'Bram');
    expect(describeEvent(used, nameOf).text).toBe('Mira casts Log Mend on Bram.');
    expect(describeEvent({ ...used, targets: [1, 2, 3] }, nameOf).text).toBe('Mira casts Log Mend on 3 allies.');
    const fired = { type: 'abilityTriggered' as const, turn: 3, actor: 1, actorDef: 'actor.adventurer', ability: 'ability.log_bastion', other: 2, ...at };
    expect(describeEvent(fired, nameOf).text).toBe('Mira’s Log Bastion keeps an ally on their feet.');
    const pushed = { type: 'pushedBack' as const, turn: 3, actor: 5, actorDef: 'monster.gloam_rat', from: { x: 2, y: 1 }, to: { x: 4, y: 1 }, tiles: 2, floor: 'd1', source: 'ability.log_mend' };
    expect(describeEvent(pushed, nameOf).text).toBe('The gloam rat is knocked back 2 tiles.');
    expect(describeEvent({ ...pushed, tiles: 0 }, nameOf).text).toBe('The gloam rat holds its ground.');
    for (const e of [used, fired, pushed]) {
      expect(highlightOf(e)).toBeUndefined();
      expect(discoveriesOf(e).every((d) => d.id === (e as { ability?: string }).ability)).toBe(true);
    }
  });

  it('words a monster running dry without secrets or highlights, and a monster’s cast by its kind (ETH-228)', () => {
    const at = { floor: 'd1', pos: { x: 1, y: 1 } };
    const nameOf = (id: number) => (id === 5 ? 'Grave cantor' : 'Bram');
    const spent = { type: 'monsterSpent' as const, turn: 4, actor: 5, actorDef: 'monster.grave_cantor', ability: 'ability.m_bone_knit', ...at };
    expect(describeEvent(spent, nameOf).text).toBe('The grave cantor’s bone-knit falters: it is spent.');
    expect(highlightOf(spent)).toBeUndefined();
    expect(discoveriesOf(spent)).toEqual([]);
    const cast = { type: 'abilityUsed' as const, turn: 4, actor: 5, actorDef: 'monster.grave_cantor', ability: 'ability.m_bone_knit', targets: [7], targetDef: 'monster.mossling', ...at };
    expect(describeEvent(cast, nameOf).text).toBe('The grave cantor casts Bone-knit on the mossling.');
    expect(discoveriesOf(cast)).toEqual([{ id: 'ability.m_bone_knit', mark: 'used' }]);
  });

  it('makes a missing formatter a compile error', () => {
    // @ts-expect-error: the `ping` event has no wording.
    const missing: LogTextRecord<{ type: 'ping' }> = {};
    expect(missing).toEqual({});
  });

  it('words an item with properties by its event name, and a plain one by its def (ETH-118)', () => {
    const base = { turn: 1, actor: 1, item: 'item.iron_hatchet', slot: 'mainHand' as const, floor: 'floor.1', pos: { x: 0, y: 0 } };
    const named = ITEMS_LOG_TEXT.equipped.text(
      { type: 'equipped', ...base, name: '+1 Iron hatchet', replaced: 'item.oak_cudgel', replacedName: 'Oak cudgel of Mist' },
      () => 'Mira',
    );
    expect(named).toEqual([
      'Mira wields ',
      { ref: 'item.iron_hatchet', label: '+1 Iron hatchet' },
      ', packing away ',
      { ref: 'item.oak_cudgel', label: 'Oak cudgel of Mist' },
      '.',
    ]);
    const plain = ITEMS_LOG_TEXT.unequipped.text({ type: 'unequipped', ...base }, () => 'Mira');
    expect(plain).toEqual(['Mira takes off ', { ref: 'item.iron_hatchet' }, ' (main hand).']);

    // Unidentified pickups/drops render plain text (no Codex mention spoiler) and do not highlight as valuable finds; itemIdentified and itemUncursed format cleanly (ETH-044).
    const unknownPickEvent = {
      type: 'pickedUp' as const,
      turn: 2,
      actor: 1,
      item: 'item.quickstep_tonic',
      name: 'Cloudy red vial',
      identified: false as const,
      qty: 1,
      value: 60,
      floor: 'd1',
      pos: { x: 0, y: 0 },
    };
    expect(ITEMS_LOG_TEXT.pickedUp.text(unknownPickEvent, () => 'Mira')).toEqual(['Mira picks up ', 'Cloudy red vial', '.']);
    expect(ITEMS_LOG_TEXT.pickedUp.highlightWhen?.(unknownPickEvent)).toBe(false);
    expect(ITEMS_LOG_TEXT.pickedUp.highlightWhen?.({ ...unknownPickEvent, identified: undefined })).toBe(true);

    const unknownDrop = ITEMS_LOG_TEXT.dropped.text(
      { type: 'dropped', turn: 2, actor: 1, item: 'item.mending_draught', name: 'Cloudy red vial', identified: false, qty: 1, floor: 'd1', pos: { x: 0, y: 0 } },
      () => 'Mira',
    );
    expect(unknownDrop).toEqual(['Mira drops ', 'Cloudy red vial', '.']);

    const identified = ITEMS_LOG_TEXT.itemIdentified.text(
      { type: 'itemIdentified', turn: 3, actor: 1, item: 'item.iron_hatchet', name: '-1 cursed Iron hatchet', was: 'Iron hatchet', method: 'equip', cursed: true, floor: 'd1', pos: { x: 0, y: 0 } },
      () => 'Mira',
    );
    expect(identified).toEqual(['Mira identifies Iron hatchet as ', { ref: 'item.iron_hatchet', label: '-1 cursed Iron hatchet' }, ' — it is cursed!']);

    // An artifact is named only by its identification event; a cache says nothing about what lies in it (ETH-045).
    const artifactEvent = { type: 'itemIdentified' as const, turn: 3, actor: 1, item: 'item.iron_hatchet', name: 'Emberbrand', was: 'Iron hatchet', method: 'equip' as const, artifact: 'artifact.emberbrand', floor: 'd1', pos: { x: 0, y: 0 } };
    expect(ITEMS_LOG_TEXT.itemIdentified.text(artifactEvent, () => 'Mira')).toContainEqual({ ref: 'artifact.emberbrand', label: 'Emberbrand' });
    const cacheText = JSON.stringify([
      ITEMS_LOG_TEXT.cacheSighted.text({ type: 'cacheSighted', turn: 1, actor: 1, floor: 'd1', pos: { x: 0, y: 0 } }, () => 'Mira'),
      ITEMS_LOG_TEXT.cacheOpened.text({ type: 'cacheOpened', turn: 1, actor: 1, floor: 'd1', pos: { x: 0, y: 0 } }, () => 'Mira'),
    ]);
    expect(cacheText).not.toMatch(/artifact\.|Emberbrand|affix\./);
    const plainEquip = ITEMS_LOG_TEXT.equipped.text({ type: 'equipped', turn: 3, actor: 1, item: 'item.iron_hatchet', name: 'Iron hatchet', slot: 'mainHand', replaced: null, floor: 'd1', pos: { x: 0, y: 0 } } as never, () => 'Mira');
    expect(JSON.stringify(plainEquip)).not.toMatch(/artifact\.|Emberbrand/);

    const salvaged = ITEMS_LOG_TEXT.itemSalvaged.text(
      { type: 'itemSalvaged', turn: 3, actor: 1, item: 'item.iron_cap', qty: 1, value: 20, floor: 'd1', pos: { x: 0, y: 0 } },
      () => 'Mira',
    );
    expect(salvaged).toEqual(['Mira breaks ', { ref: 'item.iron_cap', label: undefined }, ' down into scrap (worth 20).']);

    const crateDesc = describeEvent({ type: 'crateIssued', turn: 0, actor: 1, name: 'Mira' }, () => 'Mira');
    expect(crateDesc.parts.filter((p) => typeof p !== 'string')).toEqual([]);
    expect(crateDesc.text).toContain('sealed');
  });

  it('names templated and named monsters by their event names, with and without an article (ETH-117)', () => {
    const at = { turn: 1, floor: 'd1', pos: { x: 0, y: 0 } };
    const hit = COMBAT_LOG_TEXT.attacked.text(
      {
        type: 'attacked',
        ...at,
        actor: 2,
        actorDef: 'monster.gloam_rat',
        target: 1,
        targetDef: 'actor.adventurer',
        damage: 2,
        hp: 5,
        maxHp: 9,
        names: { 2: { name: 'Venomous gloam rat' } },
      },
      () => 'Mira',
    );
    expect(hit).toEqual(['The ', { ref: 'monster.gloam_rat', label: 'venomous gloam rat' }, ' hits ', 'Mira', ' for 2 (5/9 HP left).']);
    const died = COMBAT_LOG_TEXT.died.text(
      {
        type: 'died',
        ...at,
        actor: 2,
        def: 'monster.gloam_rat',
        name: 'Vell the Unbowed',
        proper: true,
        cause: 'actor.adventurer',
        killer: 1,
        drops: [{ item: 'item.mending_draught', qty: 2 }],
      },
      () => 'Mira',
    );
    expect(died).toEqual([
      { ref: 'monster.gloam_rat', label: 'Vell the Unbowed' },
      ' dies',
      ', dropping ',
      { ref: 'item.mending_draught' },
      ' ×2',
      '.',
    ]);
  });

  it('highlights and warns on out-of-depth monster sightings and formats oodSighted moments (ETH-134)', () => {
    const base = { type: 'monsterSighted' as const, turn: 4, actor: 1, monster: 9, def: 'monster.basalt_giant', floor: 'd4', pos: { x: 2, y: 3 } };
    const normal = describeEvent(base, () => 'Mira');
    expect(normal.text).toBe('Mira spots the basalt giant.');
    expect(highlightOf(base)).toBeUndefined();

    const oodEvent = { ...base, ood: true as const };
    const oodLine = describeEvent(oodEvent, () => 'Mira');
    expect(oodLine.text).toBe('Mira spots the basalt giant — far above its usual depth!');
    expect(highlightOf(oodEvent)).toEqual({ kind: HIGHLIGHT_OOD_SIGHTED, place: { floor: 'd4', pos: { x: 2, y: 3 } } });

    const moment = CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), oodEvent).entries[0];
    expect(moment).toBeDefined();
    if (moment !== undefined) {
      const worded = COMBAT_MOMENT_TEXT.oodSighted?.text(moment, () => 'Mira');
      expect(worded).toEqual(['Mira spotted ', 'the ', { ref: 'monster.basalt_giant', label: 'basalt giant' }, ' far above its usual depth on floor 4.']);
    }
  });

  it('words surged return-trip floorRespawned events distinctly while preserving dungeonStirred and quiet status (ETH-136)', () => {
    const stirredPlain = { type: 'dungeonStirred' as const, turn: 10, floor: 'd2', depth: 2 };
    const stirredSurged = { ...stirredPlain, surged: true as const };
    expect(describeEvent(stirredPlain, () => '').text).toBe('The dungeon stirs.');
    expect(describeEvent(stirredSurged, () => '').text).toBe('The dungeon stirs.');

    const plainOne = { type: 'floorRespawned' as const, turn: 10, floor: 'd2', depth: 2, count: 1, wave: 1 };
    const plainMany = { ...plainOne, count: 3 };
    const surgedOne = { ...plainOne, surged: true as const };
    const surgedMany = { ...plainMany, surged: true as const };

    expect(FLOORS_LOG_TEXT.floorRespawned.quiet).toBe(true);
    expect(describeEvent(plainOne, () => '').text).toBe('1 new creature stirs on floor 2.');
    expect(describeEvent(plainMany, () => '').text).toBe('3 new creatures stir on floor 2.');
    expect(describeEvent(surgedOne, () => '').text).toBe('1 deep creature surges onto floor 2.');
    expect(describeEvent(surgedMany, () => '').text).toBe('3 deep creatures surge onto floor 2.');
  });

  it('words stairsRevealed with the talent that showed them (ETH-201)', () => {
    const e = { type: 'stairsRevealed' as const, turn: 3, actor: 1, floor: 'd2', pos: { x: 7, y: 1 }, source: 'talent.outrider_lay_of_the_land' };
    expect(FLOORS_LOG_TEXT.stairsRevealed.category).toBe('discovery');
    expect(describeEvent(e, () => 'Rid').text).toBe('Rid marks the way down (Lay of the Land).');
  });

  it('words corpseConsumed and potionIneffective without leaking secrets (ETH-179)', () => {
    const at = { turn: 5, floor: 'd1', pos: { x: 2, y: 2 } };
    const consumed = describeEvent(
      { type: 'corpseConsumed', ...at, actor: 1, monsterDef: 'monster.gloam_rat', monsterName: 'Gloam rat', healed: 5, hp: 15, maxHp: 20 },
      () => 'Syl',
    );
    expect(consumed.text).toBe('Syl consumes the gloam rat’s remains, restoring 5 HP.');
    expect(consumed.parts).toEqual(['Syl consumes ', 'the ', { ref: 'monster.gloam_rat', label: 'gloam rat' }, '’s remains, restoring 5 HP.']);

    const consumedProper = describeEvent(
      { type: 'corpseConsumed', ...at, actor: 1, monsterDef: 'monster.gloam_rat', monsterName: 'Grak the Bold', proper: true, healed: 5, hp: 15, maxHp: 20 },
      () => 'Syl',
    );
    expect(consumedProper.text).toBe('Syl consumes Grak the Bold’s remains, restoring 5 HP.');
    expect(consumedProper.parts).toEqual(['Syl consumes ', { ref: 'monster.gloam_rat', label: 'Grak the Bold' }, '’s remains, restoring 5 HP.']);

    const soured = describeEvent(
      { type: 'potionIneffective', ...at, actor: 1, item: 'item.mending_draught' },
      () => 'Syl',
    );
    expect(soured.text).toBe('Syl tastes Mending draught, but it turns sour and has no effect.');
    expect(soured.parts).toEqual(['Syl tastes ', { ref: 'item.mending_draught', label: undefined }, ', but it turns sour and has no effect.']);
  });

  it('mentions the first floor type in runStarted when present and omits it for hand-built floors (ETH-079)', () => {
    type RunStartedEvent = Extract<SimEvent, { type: 'runStarted' }>;
    const party = [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];
    const generated: RunStartedEvent = { type: 'runStarted', turn: 0, party, depth: 10, floorType: 'floor.halls' };
    expect(RUN_DOMAIN_LOG_TEXT.runStarted.text(generated, () => 'Mira')).toEqual([
      'Mira enters the dungeon (',
      { ref: 'floor.halls' },
      ', 10 floors deep).',
    ]);
    expect(describeEvent(generated, () => 'Mira').text).toBe('Mira enters the dungeon (Hewn Halls, 10 floors deep).');

    const handBuilt: RunStartedEvent = { type: 'runStarted', turn: 0, party, depth: 3, floorType: null };
    expect(RUN_DOMAIN_LOG_TEXT.runStarted.text(handBuilt, () => 'Mira')).toBe('Mira enters the dungeon, 3 floors deep.');

    const singleFloor: RunStartedEvent = { type: 'runStarted', turn: 0, party, depth: 1, floorType: null };
    expect(RUN_DOMAIN_LOG_TEXT.runStarted.text(singleFloor, () => 'Mira')).toBe('Mira enters the dungeon, 1 floor deep.');

    const hiddenGenerated: RunStartedEvent = { type: 'runStarted', turn: 0, party, depth: null, floorType: 'floor.halls' };
    expect(describeEvent(hiddenGenerated, () => 'Mira').text).toBe('Mira enters the dungeon (Hewn Halls).');

    const hiddenHandBuilt: RunStartedEvent = { type: 'runStarted', turn: 0, party, depth: null, floorType: null };
    expect(RUN_DOMAIN_LOG_TEXT.runStarted.text(hiddenHandBuilt, () => 'Mira')).toBe('Mira enters the dungeon.');
  });

  it('words goldSettled for plural, singular, zero trophies, and wipe loss (ETH-083)', () => {
    expect(describeEvent({ type: 'goldSettled', turn: 10, gold: 35, trophies: 3, lost: false }, () => '').text).toBe(
      '35 leftover gold converts to 3 Trophies.',
    );
    expect(describeEvent({ type: 'goldSettled', turn: 10, gold: 10, trophies: 1, lost: false }, () => '').text).toBe(
      '10 leftover gold converts to 1 Trophy.',
    );
    expect(describeEvent({ type: 'goldSettled', turn: 10, gold: 7, trophies: 0, lost: false }, () => '').text).toBe(
      '7 leftover gold converts to 0 Trophies.',
    );
    expect(describeEvent({ type: 'goldSettled', turn: 10, gold: 35, trophies: 0, lost: true }, () => '').text).toBe(
      'All 35 leftover gold is lost in the wipe.',
    );
  });

  it('words itemsSettled for a sale and a wipe loss (ETH-171)', () => {
    expect(describeEvent({ type: 'itemsSettled', turn: 10, items: 4, value: 125, trophies: 12, lost: false }, () => '').text).toBe(
      '4 carried items sell for 12 Trophies (value 125).',
    );
    expect(describeEvent({ type: 'itemsSettled', turn: 10, items: 1, value: 10, trophies: 1, lost: false }, () => '').text).toBe(
      '1 carried item sells for 1 Trophy (value 10).',
    );
    expect(describeEvent({ type: 'itemsSettled', turn: 10, items: 3, value: 90, trophies: 0, lost: true }, () => '').text).toBe(
      '3 carried items (worth 90) are lost in the wipe.',
    );
  });

  it('logs ruleFired skip explanations even when the fallback rule did not change, and folds repeats (ETH-094)', () => {
    const rule = { set: 'baseline' as const, index: 6 };
    const events: { seq: number; event: SimEvent }[] = [
      {
        seq: 1,
        event: {
          type: 'ruleFired',
          turn: 10,
          actor: 1,
          rule,
          condition: 'cond.always',
          action: 'act.explore',
          detail: 'Explore: heading for unexplored ground',
        },
      },
      {
        seq: 2,
        event: {
          type: 'ruleFired',
          turn: 11,
          actor: 1,
          rule,
          condition: 'cond.always',
          action: 'act.explore',
          detail: 'Explore: heading for unexplored ground; skipped fountain (brackish water is harmful)',
          skipped: ['skipped fountain (brackish water is harmful)'],
        },
      },
      {
        seq: 3,
        event: {
          type: 'ruleFired',
          turn: 12,
          actor: 1,
          rule,
          condition: 'cond.always',
          action: 'act.explore',
          detail: 'Explore: heading for unexplored ground; skipped fountain (brackish water is harmful)',
          skipped: ['skipped fountain (brackish water is harmful)'],
        },
      },
    ];
    const lines = logLines(events, () => 'Mira');
    expect(lines).toHaveLength(2);
    expect(lines[0]?.text).toBe('Mira: Explore: heading for unexplored ground (baseline)');
    expect(lines[1]?.text).toBe('Mira: Explore: heading for unexplored ground; skipped fountain (brackish water is harmful) (baseline)');
    expect(lines[1]?.repeat).toEqual({ count: 2, lastTurn: 12 });
  });

  it('omits scope wording for flag-only Omens while keeping it for scoped modifiers', () => {
    const flagOnly = describeEvent(
      { type: 'runModifierAdded', turn: 0, key: 'omen.cursed_hoards', source: { id: 'omen.cursed_hoards', label: 'Cursed Hoards (Omen, rank 1)' }, scope: 'all', rewardBonus: 0.1, atStart: true },
      () => 'Mira',
    );
    expect(flagOnly.text).toBe('This run is under Cursed Hoards (Omen, rank 1) (rewards +10%).');

    const scoped = describeEvent(
      { type: 'runModifierAdded', turn: 0, key: 'upgrade.waymark_lanterns', source: { id: 'upgrade.waymark_lanterns', label: 'Waymark Lanterns, returning' }, scope: 'party', atStart: true },
      () => 'Mira',
    );
    expect(scoped.text).toBe('This run is under Waymark Lanterns, returning, affecting the party.');
  });
});

describe('non-spoiling unidentified item sweep (ETH-131)', () => {
  it('never leaks def refs, Codex discoveries, highlights, or chronicle entries for unidentified items', () => {
    const defId = 'item.quickstep_tonic';
    const realName = ITEMS.get(defId).name;
    const alias = 'Cloudy red vial';
    const events: SimEvent[] = [
      { type: 'itemSighted', turn: 1, actor: 1, item: defId, name: alias, identified: false, qty: 1, floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'pickedUp', turn: 2, actor: 1, item: defId, name: alias, identified: false, qty: 1, value: 60, floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'dropped', turn: 3, actor: 1, item: defId, name: alias, identified: false, qty: 1, floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'itemGiven', turn: 3, actor: 1, to: 2, item: defId, name: alias, identified: false, qty: 1, how: 'swap', by: 'ai', why: 'instead of dropping it (carrying 15 of 14)', floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'itemGiven', turn: 3, actor: 1, to: 2, item: defId, name: alias, identified: false, qty: 1, how: 'hand', by: 'order', floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'itemStashed', turn: 3, actor: 1, item: defId, name: alias, identified: false, qty: 1, used: 5, limit: 40, how: 'swap', by: 'ai', why: 'instead of dropping it (carrying 15 of 14)', floor: 'd1', pos: { x: 1, y: 1 } },
      { type: 'itemTaken', turn: 3, actor: 1, item: defId, name: alias, identified: false, qty: 1, how: 'turn', by: 'order', use: 'quaff', floor: 'd1', pos: { x: 1, y: 1 } },
      ...(['deposit', 'withdraw', 'equip', 'queueDeposit', 'queueWithdraw'] as const).map((order): SimEvent => ({ type: 'stashOrdered', turn: 5, actor: 1, order, name: alias })),
      {
        type: 'died',
        turn: 4,
        actor: 2,
        def: 'monster.gloam_rat',
        name: 'Gloam rat',
        cause: 'actor.adventurer',
        killer: 1,
        floor: 'd1',
        pos: { x: 2, y: 1 },
        drops: [{ item: defId, qty: 1, name: alias, identified: false }],
      },
      // The player's orders name an item of unknown type by its appearance and carry no def id (ETH-215, ETH-244).
      ...(['equip', 'unequip', 'use', 'throw', 'keep', 'free', 'release'] as const).map((order): SimEvent => ({ type: 'gearOrdered', turn: 5, actor: 1, order, name: alias })),
    ];

    for (const event of events) {
      const desc = describeEvent(event, () => 'Mira');
      const spoiledMentions = desc.parts.filter((p) => typeof p !== 'string' && 'ref' in p && p.ref === defId);
      expect(spoiledMentions, event.type).toEqual([]);
      expect(desc.text, event.type).not.toContain(realName);
      expect(desc.text, event.type).toContain(alias);
      expect(highlightOf(event), event.type).toBeUndefined();
      expect(discoveriesOf(event).some((d) => d.id === defId), event.type).toBe(false);
      expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), event).entries, event.type).toEqual([]);
    }
  });
});

describe('stun and throwing text (ETH-195)', () => {
  const name = (id: number) => (id === 1 ? 'Mira' : 'the rat');
  it('words a throw, a lost turn and a blocked stun', () => {
    const thrown = { type: 'thrown', turn: 1, actor: 1, actorDef: 'adventurer', target: 2, targetDef: 'monster.gloam_rat', item: 'item.thunderpod', floor: 'd1', pos: { x: 1, y: 1 } } as SimEvent;
    expect(describeEvent(thrown, name).text).toBe('Mira throws Thunderpod at the gloam rat.');
    const lost = { type: 'turnLost', turn: 1, actor: 2, status: 'status.stunned' } as SimEvent;
    expect(describeEvent(lost, name).text).toBe('the rat is Stunned and loses the turn.');
    const blocked = { type: 'statusResisted', turn: 1, actor: 2, status: 'status.stunned', by: 'status.steadied' } as SimEvent;
    expect(describeEvent(blocked, name).text).toBe("the rat can't be Stunned right now: Steadied.");
  });
});

describe('ETH-199 ward, guarded and status rule log text', () => {
  const name = (id: number) => (id === 1 ? 'Bram' : id === 2 ? 'Mira' : 'the rat');

  it('formats shield applications, partial/shattered absorption, guarded blows and status rules', () => {
    expect(
      describeEvent(
        { type: 'statusApplied', turn: 1, actor: 2, status: 'status.warded', turns: 8, potency: 1, mode: 'new', shield: 10 },
        name,
      ).text,
    ).toBe('Mira is Warded (absorbs 10; 8 turns).');

    expect(
      describeEvent(
        { type: 'shieldAbsorbed', turn: 2, actor: 2, status: 'status.warded', amount: 4, remaining: 6, source: 'monster.gloam_rat' },
        name,
      ).text,
    ).toBe('Mira’s Warded absorbs 4 damage (6 left).');

    expect(
      describeEvent(
        { type: 'shieldAbsorbed', turn: 3, actor: 2, status: 'status.warded', amount: 6, remaining: 0, source: 'monster.gloam_rat' },
        name,
      ).text,
    ).toBe('Mira’s Warded absorbs 6 damage and shatters.');

    expect(
      describeEvent(
        {
          type: 'guarded',
          turn: 4,
          actor: 1,
          actorDef: 'actor.adventurer',
          protected: 2,
          protectedDef: 'actor.adventurer',
          attacker: 3,
          attackerDef: 'monster.gloam_rat',
          floor: 'd1',
          pos: { x: 2, y: 1 },
        },
        name,
      ).text,
    ).toBe('Bram steps in to guard Mira from the gloam rat.');

    expect(ruleLabel({ set: 'status', index: 0 })).toBe('status');

    expect(
      describeEvent({ type: 'statusResisted', turn: 5, actor: 1, status: 'status.stunned', chance: 30 }, name).text,
    ).toBe('Bram shrugs off Stunned.');
  });
});

describe('ranged weapon log wording (ETH-208)', () => {
  const nameOf = (id: number) => (id === 1 ? 'Mira' : 'Bram');
  const at = { floor: 'd1', pos: { x: 3, y: 1 } };
  const shot = { type: 'attacked' as const, turn: 4, actor: 1, actorDef: 'actor.adventurer', target: 7, targetDef: 'monster.gloam_rat', damage: 3, hp: 2, maxHp: 5, ranged: true, weapon: 'item.sling', ...at };

  it('words a shot with the weapon as a Codex mention, as a thrown item is', () => {
    const line = describeEvent(shot, nameOf);
    expect(line.text).toBe('Mira shoots the gloam rat with Sling for 3 (2/5 HP left).');
    expect(line.parts).toContainEqual({ ref: 'item.sling', label: 'Sling' });
  });

  it('words a missed shot, and leaves a swung blow and a monster bolt as they were', () => {
    const miss = { type: 'missed' as const, turn: 4, actor: 1, actorDef: 'actor.adventurer', target: 7, targetDef: 'monster.gloam_rat', ranged: true, weapon: 'item.shortbow' };
    const line = describeEvent(miss, nameOf);
    expect(line.text).toBe('Mira shoots at the gloam rat with Shortbow and misses.');
    expect(line.parts).toContainEqual({ ref: 'item.shortbow', label: 'Shortbow' });
    const { weapon, ranged, ...swung } = shot;
    void weapon;
    void ranged;
    expect(describeEvent(swung, nameOf).text).toBe('Mira hits the gloam rat for 3 (2/5 HP left).');
  });

  it('links the pushed monster to its Codex entry', () => {
    const pushed = { type: 'pushedBack' as const, turn: 3, actor: 5, actorDef: 'monster.gloam_rat', from: { x: 2, y: 1 }, to: { x: 4, y: 1 }, tiles: 2, floor: 'd1', source: 'ability.x' };
    expect(describeEvent(pushed, nameOf).parts).toContainEqual({ ref: 'monster.gloam_rat', label: 'gloam rat' });
    expect(describeEvent({ ...pushed, actor: 1, actorDef: 'actor.adventurer' }, nameOf).text).toBe('Mira is knocked back 2 tiles.');
  });
});

describe('ETH-209 ground zone log text and discovery', () => {
  const name = (id: number) => (id === 1 ? 'Mira' : 'Actor');

  it('formats zoneCreated and zoneExpired with feature.ground_zone mentions', () => {
    const created = describeEvent(
      {
        type: 'zoneCreated',
        turn: 1,
        zoneId: 1,
        name: 'Wellspring',
        source: 'ability.test',
        faction: 'party',
        affects: 'allies',
        disposition: 'helpful',
        radius: 1,
        turns: 10,
        floor: 'd1',
        pos: { x: 2, y: 2 },
      },
      name,
    );
    expect(created.text).toBe('Wellspring covers the ground for 10 turns.');
    expect(created.parts).toEqual([
      { ref: 'feature.ground_zone', label: 'Wellspring' },
      ' covers the ground for 10 turns.',
    ]);

    const expired = describeEvent(
      {
        type: 'zoneExpired',
        turn: 11,
        zoneId: 1,
        name: 'Wellspring',
        source: 'ability.test',
        disposition: 'helpful',
        floor: 'd1',
        pos: { x: 2, y: 2 },
      },
      name,
    );
    expect(expired.text).toBe('Wellspring fades away.');
    expect(expired.parts).toEqual([
      { ref: 'feature.ground_zone', label: 'Wellspring' },
      ' fades away.',
    ]);
  });

  it('keeps unseen censer recovery out of discoveries and log lines (ETH-331)', () => {
    const applied: SimEvent = { type: 'statusApplied', turn: 1, actor: 2, status: 'status.hobbled', turns: 3, potency: 1, mode: 'new', selfApplied: true, visible: false };
    const expired: SimEvent = { type: 'statusExpired', turn: 2, actor: 2, status: 'status.hobbled', visible: false };
    expect(logLines([{ seq: 1, event: applied }, { seq: 2, event: expired }], name)).toEqual([]);
    expect(discoveriesOf(applied)).toEqual([]);
    expect(discoveriesOf(expired)).toEqual([]);
    expect(highlightOf(applied)).toBeUndefined();
    expect(highlightOf(expired)).toBeUndefined();
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), applied).entries).toEqual([]);
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), expired).entries).toEqual([]);
    const visible: SimEvent = { type: 'statusApplied', turn: 1, actor: 2, status: 'status.hobbled', turns: 3, potency: 1, mode: 'new', selfApplied: true };
    expect(discoveriesOf(visible)).toEqual([{ id: 'status.hobbled', mark: 'seen' }]);
    expect(describeEvent(visible, name).text).toContain('from its own action');
  });

  it('keeps an unseen pull out of the log, and hides an unseen puller’s identity without a Codex link (ETH-441)', () => {
    const hiddenPull: SimEvent = {
      type: 'pulled',
      turn: 1,
      actor: 7,
      actorDef: 'monster.gloam_rat',
      by: 8,
      from: { x: 6, y: 2 },
      to: { x: 9, y: 2 },
      tiles: 3,
      floor: 'd1',
      source: 'ability.m_meat_hook',
      visible: false,
    };
    expect(logLines([{ seq: 1, event: hiddenPull }], name)).toEqual([]);
    expect(highlightOf(hiddenPull)).toBeUndefined();
    expect(discoveriesOf(hiddenPull)).toEqual([]);
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), hiddenPull).entries).toEqual([]);

    const unseenPuller: SimEvent = {
      type: 'pulled',
      turn: 2,
      actor: 1,
      actorDef: 'actor.adventurer',
      by: 8,
      from: { x: 2, y: 2 },
      to: { x: 5, y: 2 },
      tiles: 3,
      floor: 'd1',
      source: 'ability.m_meat_hook',
    };
    const dragged = describeEvent(unseenPuller, name);
    expect(dragged.text).toBe('Mira is dragged 3 tiles toward something in the dark.');
    expect(dragged.parts.filter((p) => typeof p !== 'string' && 'ref' in p)).toEqual([]);
    expect(highlightOf(unseenPuller)).toBeUndefined();
    expect(discoveriesOf(unseenPuller)).toEqual([]);
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), unseenPuller).entries).toEqual([]);

    const unseenBlocked = describeEvent({ ...unseenPuller, tiles: 0 }, name);
    expect(unseenBlocked.text).toBe('Something in the dark can’t pull Mira.');
    expect(unseenBlocked.text).not.toContain('The hook of');
    expect(unseenBlocked.parts.filter((p) => typeof p !== 'string' && 'ref' in p)).toEqual([]);

    const seenBlocked = describeEvent({ ...unseenPuller, byDef: 'monster.hookhand', tiles: 0 }, name);
    expect(seenBlocked.text).toBe('The hookhand can’t pull Mira.');
    expect(seenBlocked.text).not.toContain('The hook of');
    expect(seenBlocked.parts).toContainEqual({ ref: 'monster.hookhand', label: 'hookhand' });
  });

  it('omits out-of-sight zone events from logLines, highlights, discoveries, and chronicle (§11.6)', () => {
    const hiddenCreated: SimEvent = {
      type: 'zoneCreated',
      turn: 1,
      zoneId: 1,
      name: 'Secret Fire',
      source: 'ability.test',
      faction: 'monster',
      affects: 'foes',
      disposition: 'harmful',
      radius: 1,
      turns: 4,
      floor: 'd1',
      pos: { x: 8, y: 2 },
      visible: false,
    };
    const hiddenExpired: SimEvent = {
      type: 'zoneExpired',
      turn: 5,
      zoneId: 1,
      name: 'Secret Fire',
      source: 'ability.test',
      disposition: 'harmful',
      floor: 'd1',
      pos: { x: 8, y: 2 },
      visible: false,
    };
    expect(logLines([{ seq: 1, event: hiddenCreated }, { seq: 2, event: hiddenExpired }], name)).toEqual([]);
    expect(highlightOf(hiddenCreated)).toBeUndefined();
    expect(highlightOf(hiddenExpired)).toBeUndefined();
    expect(discoveriesOf(hiddenCreated)).toEqual([]);
    expect(discoveriesOf(hiddenExpired)).toEqual([]);
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), hiddenCreated).entries).toEqual([]);
    expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), hiddenExpired).entries).toEqual([]);

    const visibleCreated: SimEvent = {
      type: 'zoneCreated',
      turn: 2,
      zoneId: 2,
      name: 'Wellspring',
      source: 'ability.test',
      faction: 'party',
      affects: 'allies',
      disposition: 'helpful',
      radius: 1,
      turns: 4,
      floor: 'd1',
      pos: { x: 2, y: 1 },
    };
    const visibleExpired: SimEvent = {
      type: 'zoneExpired',
      turn: 6,
      zoneId: 2,
      name: 'Wellspring',
      source: 'ability.test',
      disposition: 'helpful',
      floor: 'd1',
      pos: { x: 2, y: 1 },
    };
    expect(logLines([{ seq: 3, event: visibleCreated }, { seq: 4, event: visibleExpired }], name).map((l) => l.text)).toEqual([
      'Wellspring covers the ground for 4 turns.',
      'Wellspring fades away.',
    ]);
  });
});

describe('a hatch seen from one side (ETH-416)', () => {
  const base = { type: 'hatched', turn: 1, floor: 'd1' } as const;
  const onlyNurse: SimEvent = { ...base, actor: 7, actorDef: 'monster.husk_nurse' };
  const onlyCloud: SimEvent = { ...base, brood: 8, broodDef: 'monster.ashwing_cloud', pos: { x: 2, y: 1 } };

  it('names neither the unseen cloud nor the unseen nurse, and discovers and records nothing', () => {
    expect(describeEvent(onlyNurse, () => 'Mira').text).toBe('The Husk nurse hatches something.');
    expect(describeEvent(onlyCloud, () => 'Mira').text).toBe('An Ashwing cloud hatches.');
    for (const [event, hidden] of [[onlyNurse, 'ashwing'], [onlyCloud, 'husk_nurse']] as const) {
      const line = describeEvent(event, () => 'Mira');
      expect(JSON.stringify(line).toLowerCase()).not.toContain(hidden);
      expect(highlightOf(event)).toBeUndefined();
      expect(discoveriesOf(event)).toEqual([]);
      expect(CHRONICLE_TRACKER.reduce({ entries: [] }, event).entries).toEqual([]);
    }
  });
});

describe('ETH-218 log wording', () => {
  const name = (id: number) => (id === 1 ? 'Mira' : 'Bram');

  it('formats attacked.bonuses, selfWouldFall abilityTriggered, cooldownCut, bonusApplied, and statusRemoved with source', () => {
    const atk = describeEvent(
      {
        type: 'attacked',
        turn: 1,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 7,
        targetDef: 'monster.gloam_rat',
        damage: 5,
        hp: 0,
        maxHp: 5,
        floor: 'd1',
        pos: { x: 2, y: 1 },
        bonuses: [{ source: 'talent.vanguard_thick_hide', stat: 'damage', amount: 2 }],
      },
      name,
    );
    expect(atk.text).toContain('Thick Hide');
    expect(atk.text).toContain('+2 damage');

    const cut = describeEvent(
      {
        type: 'cooldownCut',
        turn: 2,
        actor: 1,
        actorDef: 'actor.adventurer',
        ability: 'ability.shield_bash',
        turns: 3,
        left: 0,
      },
      name,
    );
    expect(cut.text).toBe('Mira’s Shield Bash is ready again after the kill.');

    const pos = describeEvent(
      {
        type: 'bonusApplied',
        turn: 3,
        actor: 1,
        actorDef: 'actor.adventurer',
        ability: 'ability.mend',
        source: 'upgrade.warding_lore',
        stat: 'healing',
        amount: 3,
      },
      name,
    );
    expect(pos.text).toContain('gains +3 healing');

    const neg = describeEvent(
      {
        type: 'bonusApplied',
        turn: 3,
        actor: 1,
        actorDef: 'actor.adventurer',
        ability: 'ability.mend',
        source: 'upgrade.warding_lore',
        stat: 'damage',
        amount: -2,
      },
      name,
    );
    expect(neg.text).toContain('loses 2 damage');

    const rem = describeEvent(
      {
        type: 'statusRemoved',
        turn: 4,
        actor: 2,
        status: 'status.poisoned',
        source: 'ability.mend',
      },
      name,
    );
    expect(rem.text).toContain('Mend');
  });

  it('words a zone-tolerance notice in the AI log, with no highlight and no chronicle moment (ETH-323)', () => {
    const notice = {
      type: 'zoneTolerated',
      turn: 9,
      actor: 1,
      rule: { set: 'baseline', index: 13 },
      zone: 'Censer smoke',
      turns: 40,
      detail: 'Stepped out of Censer smoke 3 times in 24 turns and walked straight back in: it does no damage, so not dodging it any more for up to 40 turns.',
      floor: 'd1',
      pos: { x: 3, y: 1 },
    } as unknown as SimEvent;
    const line = describeEvent(notice, (id: number) => (id === 1 ? 'Mira' : 'Bram'));
    expect(line.text).toBe(`Mira: ${(notice as { detail: string }).detail} (baseline)`);
    expect(line.category).toBe('ai');
    expect(highlightOf(notice)).toBeUndefined();
    expect(CHRONICLE_TRACKER.reduce({ entries: [] }, notice).entries).toEqual([]);
  });

  it('words a recovery rest in the AI log, with no highlight and no chronicle moment (ETH-382)', () => {
    const notice = {
      type: 'recovering',
      turn: 9,
      actor: 1,
      rule: { set: 'baseline', index: 13 },
      turns: 60,
      detail: 'Fled the tarn spitter 3 times without recovering (HP 20%). Resting for up to 60 turns, until HP is back to 75%, before going back.',
      floor: 'd1',
      pos: { x: 3, y: 1 },
    } as unknown as SimEvent;
    const line = describeEvent(notice, (id: number) => (id === 1 ? 'Mira' : 'Bram'));
    expect(line.text).toBe(`Mira: ${(notice as { detail: string }).detail} (baseline)`);
    expect(line.category).toBe('ai');
    expect(highlightOf(notice)).toBeUndefined();
    expect(CHRONICLE_TRACKER.reduce({ entries: [] }, notice).entries).toEqual([]);
  });

  it('words a floor-budget notice in the AI log, with no highlight and no chronicle moment (ETH-322)', () => {
    const notice = {
      type: 'floorBudgetSpent',
      turn: 1600,
      actor: 1,
      rule: { set: 'baseline', index: 6 },
      dir: 'down',
      turns: 1600,
      budget: 1000,
      idle: 150,
      detail: 'Floor turn budget spent: 1600 turns here (budget 1000) and no kill or new ground for 150 turns. Heading for the stairs down with the party; running, chasing and errands are off until the next floor.',
      floor: 'd1',
      pos: { x: 3, y: 1 },
    } as unknown as SimEvent;
    const line = describeEvent(notice, (id: number) => (id === 1 ? 'Mira' : 'Bram'));
    expect(line.text).toBe(`Mira: ${(notice as { detail: string }).detail} (baseline)`);
    expect(line.category).toBe('ai');
    expect(highlightOf(notice)).toBeUndefined();
    expect(CHRONICLE_TRACKER.reduce({ entries: [] }, notice).entries).toEqual([]);
  });

  it('words a zone-hold notice in the AI log, with no highlight and no chronicle moment (ETH-328)', () => {
    const notice = {
      type: 'zoneHoldEnded',
      turn: 9,
      actor: 1,
      rule: { set: 'baseline', index: 43 },
      zone: 'Thornseed patch',
      turns: 12,
      detail: 'Waited 12 times for the Thornseed patch to fade and it is still there: walking through it now.',
      floor: 'd1',
      pos: { x: 3, y: 1 },
    } as unknown as SimEvent;
    const line = describeEvent(notice, (id: number) => (id === 1 ? 'Mira' : 'Bram'));
    expect(line.text).toBe(`Mira: ${(notice as { detail: string }).detail} (baseline)`);
    expect(line.category).toBe('ai');
    expect(highlightOf(notice)).toBeUndefined();
    expect(CHRONICLE_TRACKER.reduce({ entries: [] }, notice).entries).toEqual([]);
  });

  it('words a staircase collapsing without a floor, a place or a stratum, and with no highlight or chronicle entry (ETH-297)', () => {
    const collapsed = { type: 'stairsCollapsed', turn: 5, actor: 1, floor: 'd3', pos: { x: 4, y: 2 } } as const;
    const line = describeEvent(collapsed, () => 'Mira');
    expect(line.text).toBe('The other stairs collapse behind Mira. There is only one way on now.');
    expect(line.category).toBe('discovery');
    expect(line.parts.every((part) => typeof part === 'string' || !('ref' in part))).toBe(true);
    expect(highlightOf(collapsed)).toBeUndefined();
    expect(discoveriesOf(collapsed).map((d) => d.id)).toEqual(['feature.collapsed_stairs']);
    expect(CHRONICLE_TRACKER.reduce({ entries: [] }, collapsed).entries).toEqual([]);
  });
});
