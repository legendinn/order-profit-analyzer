// Main exports
export { OrderProfitAnalyzer, analyzeOrders } from './analyzer';

// Type exports
export type {
  Order,
  AnalyzerConfig,
  AnalysisResult,
  AnalysisSummary,
  MatchedTrade,
  OrderWithUsedAmount,
  StrategyResult,
  Warning,
  WarningType,
  WarningSeverity,
} from './types';

// Error exports
export { ValidationError, AnalysisError, DEFAULT_CONFIG } from './types';

// Utility exports (for advanced usage)
export {
  validateOrder,
  validateOrders,
  formatBRL,
  formatPercentage,
  formatDuration,
} from './utils';

// Warning utilities (for advanced usage)
export {
  sortWarningsBySeverity,
  filterWarningsBySeverity,
  filterWarningsByType,
  hasHighSeverityWarnings,
} from './warnings';

// Default export
export { analyzeOrders as default } from './analyzer';
