export { SCHEMA_VERSION } from '@runray/schema';
export type {
  Candidate,
  ParseOptions,
  RawRun,
  RawSpan,
  RunWarning,
  SourceAdapter,
} from './adapter.js';
export { NoSessionYet } from './adapter.js';
export type { AdapterRegistry } from './adapters/index.js';
export { adapters, createAdapterRegistry } from './adapters/index.js';
export type {
  AlignedPair,
  DiffDelta,
  RunDiff,
  RunDiffHeader,
  SpanAlignment,
  SubtreePairDelta,
} from './diff/index.js';
export { diffRuns } from './diff/index.js';
export type {
  Finding,
  InsightRule,
  Playbook,
  PlaybookSource,
  RuleContext,
  RuleMeta,
  SeverityThresholds,
  ThresholdOverrides,
  Thresholds,
} from './insights/index.js';
export {
  applyInsights,
  DEFAULT_THRESHOLDS,
  extractPlaybooksBlock,
  gradeSeverity,
  PLAYBOOK_SOURCE_LABEL,
  PLAYBOOK_SOURCES,
  playbookActions,
  RULE_META,
  renderPlaybooksMarkdown,
  replacePlaybooksBlock,
  resolvePlaybookSource,
  resolveThresholds,
  V0_RULES,
} from './insights/index.js';
export {
  extractBlock,
  PLAYBOOKS_END,
  PLAYBOOKS_START,
  replaceBlock,
} from './insights/playbook-markdown.js';
export type { NormalizeOptions } from './normalize.js';
export { normalize } from './normalize.js';
export type {
  DowngradeSuggestion,
  PricingEntry,
  PricingTable,
  RepricedSpan,
  RepricedSubtree,
  RepriceResult,
  RepriceRiskThresholds,
  SubtreeRiskFlag,
  TierStage,
  TokenCounts,
  UnpricedCoverage,
} from './pricing/index.js';
export {
  bundledListSize,
  bundledPricing,
  CACHE_WRITE_1H_ATTR,
  cacheWrite1hTokens,
  computeCostUSD,
  DEFAULT_REPRICE_RISK,
  downgradeMap,
  effectiveCacheWriteRate,
  hasNoPublishedPrice,
  MODEL_TIERS,
  MODELS_WITHOUT_PUBLISHED_PRICE,
  matchModel,
  priceRun,
  repriceRun,
  repriceSpans,
  suggestedDowngrade,
  unpricedCoverage,
} from './pricing/index.js';
export type {
  ConvertOptions,
  PriceListOptions,
} from './pricing/litellm.js';
export {
  convertLitellmPricing,
  DEFAULT_PRICING_PROVIDERS,
  LITELLM_PRICING_URL,
  PriceListTooShortError,
  priceListFromText,
} from './pricing/litellm.js';
export type {
  IdentityTable,
  SanitizationManifest,
  SanitizeIntents,
  SanitizeProfile,
} from './sanitize/index.js';
export {
  assertNoPathShapes,
  createIdentityTable,
  createManifest,
  findPathShapes,
  hasPathShape,
  isAttributeAllowed,
  isSanitizeProfile,
  profileIntents,
  pruneToMetadata,
  pruneTraceFileToMetadata,
  resolveProfile,
  sanitize,
  sanitizeRun,
  sanitizeTraceFile,
  scrubAttributes,
  scrubIdentity,
  scrubIdentityRuns,
} from './sanitize/index.js';
export { stripBom } from './text.js';
export {
  ACTIVITIES,
  type Activity,
  type Classification,
  classifyCommand,
  harnessActivity,
  type IdentityContext,
  identityContext,
  RUNNER_IDS,
  type ShellDialect,
  TOOL_ATTR,
  TOOL_FAMILIES,
  TOOL_IDS,
  type ToolFamily,
  type ToolIdentity,
  type ToolRow,
  type ToolSubRow,
  type ToolUsage,
  type ToolUsageOptions,
  toolIdentity,
  toolLabel,
  toolUsage,
  toolUsageAttributes,
  type UsageGroup,
} from './tools/index.js';
export type {
  TranscriptOptions,
  TranscriptProvenance,
  TranscriptSegment,
  TranscriptSlice,
} from './transcript.js';
export { readTranscriptSlice } from './transcript.js';
export type {
  ClusterOutcome,
  ClusterProgram,
  ErrorClassId,
  ErrorClassification,
  ErrorClassMeta,
  ErrorCluster,
  ErrorOccurrence,
  ErrorOwner,
  ErrorOwnerMeta,
  RecoveryKind,
  RunTriage,
  TriageTone,
} from './triage/index.js';
export {
  classifyError,
  ERROR_CLASS_IDS,
  ERROR_CLASS_META,
  ERROR_CLASSES_END,
  ERROR_CLASSES_START,
  ERROR_OWNER_META,
  ERROR_OWNER_ORDER,
  errorClassOwner,
  renderErrorClassesMarkdown,
  triageRun,
  triageTone,
} from './triage/index.js';
export {
  type BreakShape,
  type BreakShapeThresholds,
  breakShape,
  type ContextPoint,
  contextTokens,
  DEFAULT_BREAK_SHAPE,
  type LeakEvent,
  type LeakKind,
  type RunWaste,
  type WasteGroup,
  type WasteOccurrence,
  type WasteOptions,
  wasteRun,
} from './waste/index.js';
