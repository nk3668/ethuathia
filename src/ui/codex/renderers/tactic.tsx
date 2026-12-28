/**
 * Codex view of tactic options (ETH-162). Hidden from the Codex tab for now: the tactics panel
 * (ETH-196) lists them with their tooltips and the Library (ETH-163) decides how a locked one is
 * discovered. `Explain` still reads these entries, so every option has its text wherever it shows.
 */
import { anyForks, BONUS_SECTIONS, bonusText, classOnlyNames, curseRuleText, DUNGEONS, favoredNames, gearWeightsText, routeRuleText, sectionRuleText, TACTICS, talentsGranting } from '../../../content';
import type { TacticAxis, TacticDef } from '../../../content';
import { defineCodexRenderer } from '../types';

const AXIS_LABEL: Readonly<Record<TacticAxis, string>> = {
  stance: 'Stance',
  formation: 'Formation',
  role: 'Role',
  range: 'Range',
  focus: 'Focus',
  habit: 'Habit',
};

export default defineCodexRenderer({
  registry: TACTICS,
  label: 'Tactics',
  order: 66,
  hidden: true,
  group: (def) => AXIS_LABEL[(def as { axis: TacticAxis }).axis],
  fields: (def) => {
    const tactic = def as TacticDef;
    const only = classOnlyNames(tactic);
    const talents = talentsGranting(tactic.id).map((t) => t.name);
    const good = (tactic.favors ?? []).map((f) => `${favoredNames({ ...tactic, favors: [f] }).join(' and ')} (${bonusText(tactic, f.classes[0] as string)})`);
    const takenBy = [...(only.length === 0 ? [] : [`${only.join(' or ')} only`]), ...(talents.length === 0 ? [] : [`needs the ${talents.join(' or ')} talent`])].join(', ');
    return [
      { label: 'Kind', value: AXIS_LABEL[tactic.axis], hint: 'Which choice this option is on: a party stance or formation, or one adventurer’s role, range, focus or habit.', key: true },
      // Said only once there is a section to go into, so nothing about them shows early (ETH-376).
      ...(tactic.axis !== 'stance' || BONUS_SECTIONS.all().length === 0 ? [] : [{ label: 'Reaches', value: sectionRuleText(tactic.id), hint: 'What the party does at an open gate. The party lead’s stance decides.', key: true }]),
      ...(tactic.axis !== 'stance' || !anyForks(DUNGEONS.all())
        ? []
        : [{ label: 'Forks', value: routeRuleText(tactic.id), hint: 'Which way the party goes where the dungeon forks, unless your order at the fork, a slay contract whose foe is down one way, a route preference on Prepare, or a bounty that asks for one way says otherwise. The party lead’s stance decides.', key: true }]),
      ...(tactic.axis !== 'stance' ? [] : [{ label: 'Cursed bargains', value: curseRuleText(tactic.id), hint: 'What the party does with an unanswered cursed modifier bargain found in the dungeon. The party lead’s stance decides.', key: true }]),
      ...(takenBy === '' ? [] : [{ label: 'Taken by', value: takenBy, hint: 'A class-only option can only be picked by an adventurer of that class; a talent-gated one by an adventurer who holds that talent.', key: true }]),
      ...(tactic.gearWeights === undefined ? [] : [{ label: 'Gear weights', value: gearWeightsText(tactic.gearWeights), hint: 'How this role weighs a tradeoff when it picks gear (evasion points per point of the stat); stats not listed keep the usual weight.', key: true }]),
      ...(good.length === 0 ? [] : [{ label: 'Good fit for', value: good.join('; '), hint: 'Anyone may take it, but an adventurer of this class gets the small bonus while it is picked.', key: true }]),
    ];
  },
});
