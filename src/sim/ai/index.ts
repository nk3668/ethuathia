/**
 * The decision engine and the baseline AI (docs/ARCHITECTURE.md §4).
 */
export { bestByTag, bestItemByTag, requestOf, sourcesByTag } from './abilities';
export { ACT_USE_ABILITY, TACTIC_RULE_ACTIONS } from './tacticActions';
export { applyTactics, buildTacticRules, defaultPicks, focusPreference, optionName, resolveTactics, startingPicks, tacticPickProblems, tacticsOf } from './tactics';
export { cohesionOfPicks, partyCohesionOf } from './stanceParams';
export { NO_HITS, tallyOptionHits } from './optionHits';
export type { OptionHits } from './optionHits';
export type { PartyCohesion } from './stanceParams';
export { TACTICS_COMMANDS } from './tacticsCommand';
export type { SetTacticsCommand } from './tacticsCommand';
export type { SourceFilter, TaggedSource } from './abilities';
export { COND_ALWAYS, COND_STUCK, CORE_CONDITIONS } from './conditions';
export { BASELINE_RULES, baselineRuleAt, chooseRule, DROP_TURNS, LOOT_STUCK_TURNS, ruleDecide, STUCK_TURNS, WAIT_STUCK_TURNS } from './engine';
export type { Choice } from './engine';
export {
  awaitsPlayer,
  compassName,
  describePlayerAction,
  isPossessed,
  PLAYER_RULE,
  POSSESSION_COMMANDS,
  possessedMember,
  tracePlayerAction,
} from './possession';
export type { PossessCommand, PossessionCommand, ReleaseCommand } from './possession';
export { aiPathGrid, ALLY_OCCUPIED_COST, followMap, frontier, OCCUPIED_COST, willingToSwap } from './navigate';
export { ACT_BACK_OFF, ACT_EXPLORE, ACT_WAIT, CORE_RULE_ACTIONS } from './ruleActions';
export {
  checkRequirement,
  CONDITION_TARGET,
  describeCondition,
  describeRequirement,
  requirementProblems,
  requirementScope,
} from './requirements';
export { defineCondition, defineRuleAction, hasActor, newAiPart, noParams } from './types';
export type {
  AiActor,
  AiCtx,
  AiMemory,
  ThreatMark,
  AiPart,
  ConditionDef,
  ConditionResult,
  ConditionScope,
  DroppedGoal,
  Intent,
  ParamParser,
  ProgressMark,
  ResolvedTactics,
  TacticPicks,
  Resolved,
  ResolveResult,
  Rule,
  RuleActionDef,
  RulePart,
  RuleRef,
  RuleSkipped,
  RunCtx,
} from './types';
