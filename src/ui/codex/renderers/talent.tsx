/** Codex view of class talents (ETH-088): tree, kind, row gate, prerequisites and grants per rank. */
import { ABILITIES, CLASSES, STATUSES, TACTICS, TALENT_TREES, TALENTS, talentMaxRank, talentRowGate } from '../../../content';
import type { AbilityModGrant, AmountEffectKind, StatusModGrant, TalentDef, TalentGrant, TalentNodeKind } from '../../../content';
import { defineCodexRenderer } from '../types';
import { bundleText, changeText, effectText } from './status';

const KIND_LABEL: Readonly<Record<TalentNodeKind, string>> = {
  ability: 'Ability',
  upgrade: 'Upgrade',
  passive: 'Passive',
  capstone: 'Capstone',
};

const AMOUNT_LABEL: Readonly<Record<AmountEffectKind, string>> = {
  heal: 'Heal',
  damage: 'Damage',
  ward: 'Ward',
  restoreMp: 'MP restored',
};

function signed(n: number, suffix = ''): string {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n)}${suffix}`;
}

function abilityModText(grant: AbilityModGrant): string {
  const targets = grant.abilities.map((id) => (ABILITIES.has(id) ? ABILITIES.get(id).name : id)).join(', ');
  const parts: string[] = [];
  if (grant.rangeAdd !== undefined) parts.push(`Range ${signed(grant.rangeAdd)}`);
  if (grant.radiusAdd !== undefined) parts.push(`Radius ${signed(grant.radiusAdd)}`);
  if (grant.radiusByRank !== undefined) parts.push(`Radius [${grant.radiusByRank.map((n) => signed(n)).join(' / ')}]`);
  if (grant.cooldownByRank !== undefined) parts.push(`Cooldown [${grant.cooldownByRank.map((n) => signed(n)).join(' / ')}]`);
  if (grant.cooldownAdd !== undefined) parts.push(`Cooldown ${signed(grant.cooldownAdd)}`);
  if (grant.cooldownPct !== undefined) parts.push(`Cooldown ${signed(grant.cooldownPct, '%')}`);
  if (grant.mpAdd !== undefined) parts.push(`MP ${signed(grant.mpAdd)}`);
  if (grant.strikeDamageAdd !== undefined) parts.push(`Strike damage ${signed(grant.strikeDamageAdd)}`);
  if (grant.strikeDamagePct !== undefined) parts.push(`Strike damage ${signed(grant.strikeDamagePct, '%')}`);
  if (grant.strikeAccuracyAdd !== undefined) parts.push(`Strike accuracy ${signed(grant.strikeAccuracyAdd)}`);
  if (grant.strikeAccuracyPct !== undefined) parts.push(`Strike accuracy ${signed(grant.strikeAccuracyPct, '%')}`);
  if (grant.effectAmountAdd !== undefined) {
    const what = grant.amountKinds === undefined ? 'Effect' : grant.amountKinds.map((k) => AMOUNT_LABEL[k]).join(' / ');
    parts.push(`${what} ${signed(grant.effectAmountAdd)}`);
  }
  if (grant.effectAmountPct !== undefined) parts.push(`Effect ${signed(grant.effectAmountPct, '%')}`);
  const turnsLabel = (prefix: string) =>
    grant.turnsStatuses === undefined
      ? prefix
      : `${grant.turnsStatuses.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' / ')} ${prefix.toLowerCase()}`;
  if (grant.effectTurnsAdd !== undefined) parts.push(turnsLabel(`Duration ${signed(grant.effectTurnsAdd, Math.abs(grant.effectTurnsAdd) === 1 ? ' turn' : ' turns')}`));
  if (grant.effectTurnsByRank !== undefined) parts.push(turnsLabel(`Duration [${grant.effectTurnsByRank.map((n) => signed(n, 't')).join(' / ')}]`));
  if (grant.statusPotencyAdd !== undefined) parts.push(
      grant.potencyStatuses === undefined
        ? `Potency ${signed(grant.statusPotencyAdd)}`
        : `${grant.potencyStatuses.map((id) => (STATUSES.has(id) ? STATUSES.get(id).name : id)).join(' / ')} potency ${signed(grant.statusPotencyAdd)}`,
    );
  if (grant.cutOnKill !== undefined) parts.push(`Each kill takes ${grant.cutOnKill} off the cooldown`);
  if (grant.hpBelowAdd !== undefined) parts.push(`Its "below x% HP" use-when threshold ${signed(grant.hpBelowAdd, '%')}`);
  if (grant.allySplashRadius !== undefined && grant.allySplashPct !== undefined) {
    parts.push(`Also heals allies within ${grant.allySplashRadius} for ${grant.allySplashPct}%`);
  }
  for (const add of grant.addEffects ?? []) {
    parts.push(`Also ${effectText(add.effect)}${add.perRank === true ? ' (turns per rank)' : ''}${add.splashOnly === true ? ', on every other foe around the target only' : ''}`);
  }
  for (const ze of grant.addZoneEffects ?? []) {
    parts.push(`Zone also ${effectText(ze)}`);
  }
  return `${targets}: ${parts.join(', ')}`;
}

function statusModText(grant: StatusModGrant): string {
  const statusName = STATUSES.has(grant.status) ? STATUSES.get(grant.status).name : grant.status;
  const changes = grant.modifiers.map((m) => changeText(m.stat, m.op, m.value)).join(', ');
  const scope = grant.scope === 'party' ? 'party' : grant.scope === 'foes' ? 'foes' : 'self';
  return `${statusName} (${scope}): ${changes}`;
}

/** Text summary of a single talent grant for Codex entries and Prepare talent tooltips. */
export function grantText(grant: TalentGrant): string {
  switch (grant.kind) {
    case 'bundle': {
      const text = bundleText(grant.bundle);
      if (grant.scope === 'party') return `Party: ${text}`;
      if (grant.scope === 'allies') return `Other allies: ${text}`;
      return text;
    }
    case 'ability': {
      const name = ABILITIES.has(grant.ability) ? ABILITIES.get(grant.ability).name : grant.ability;
      return `Grants ability: ${name}`;
    }
    case 'tactic': {
      const name = TACTICS.has(grant.tactic) ? TACTICS.get(grant.tactic).name : grant.tactic;
      return `Unlocks tactic: ${name}`;
    }
    case 'statusMod':
      return statusModText(grant);
    case 'provider':
      return grant.text;
    case 'abilityMod':
      return abilityModText(grant);
  }
}

function treeLabel(def: TalentDef): string {
  if (!TALENT_TREES.has(def.tree)) return def.tree;
  const tree = TALENT_TREES.get(def.tree);
  const cls = CLASSES.has(tree.classId) ? CLASSES.get(tree.classId).name : tree.classId;
  return `${cls} · ${tree.name}`;
}

function treeGroup(def: TalentDef): string {
  return TALENT_TREES.has(def.tree) ? TALENT_TREES.get(def.tree).name : def.tree;
}

function peerChoiceNames(def: TalentDef): string | undefined {
  if (def.exclusiveGroup === undefined) return undefined;
  const peers = TALENTS.all()
    .filter((t) => t.exclusiveGroup === def.exclusiveGroup && t.id !== def.id)
    .map((t) => t.name);
  return peers.length > 0 ? peers.join(', ') : undefined;
}

export default defineCodexRenderer({
  registry: TALENTS,
  label: 'Talents',
  order: 13,
  alwaysKnown: true,
  group: (def) => treeGroup(def as TalentDef),
  fields: (raw) => {
    const def = raw as TalentDef;
    const gate = talentRowGate(def.row);
    const peers = peerChoiceNames(def);
    const reqs = def.requires ?? [];
    return [
      { label: 'Tree', value: treeLabel(def), hint: 'Which class and talent tree holds this node.', key: true },
      { label: 'Kind', value: KIND_LABEL[def.kind], hint: 'Ability unlocks, ability upgrades, passive bonuses, or row-5 capstones.', key: true },
      {
        label: 'Row gate',
        value: gate === 0 ? `Row ${def.row} (open immediately)` : `Row ${def.row} (needs ${gate} earlier points in tree)`,
        hint: 'Deeper rows open once enough points are spent in shallower rows of the same tree.',
        key: true,
      },
      { label: 'Ranks', value: talentMaxRank(def), hint: 'How many points can be spent in this talent.', key: true },
      ...(reqs.length === 0
        ? []
        : [{ label: 'Requires', value: reqs.map((id) => (TALENTS.has(id) ? TALENTS.get(id).name : id)).join(', '), hint: 'Prerequisite talents needed first.', key: true }]),
      ...(peers === undefined ? [] : [{ label: 'Pick one with', value: peers, hint: 'Only one talent in a pick-one group can be active at a time.', key: true }]),
      ...(def.locked === undefined ? [] : [{ label: 'Locked', value: def.locked, hint: 'This node is in the tree but cannot be bought yet.', key: true }]),
      { label: 'Effect per rank', value: def.grants.length === 0 ? 'Nothing yet.' : def.grants.map(grantText).join('; '), hint: 'Ranked talents apply each grant once per rank spent.', key: true },
    ];
  },
});
