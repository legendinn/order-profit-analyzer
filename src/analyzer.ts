import {
  Order,
  AnalyzerConfig,
  AnalysisResult,
  MatchedTrade,
  DEFAULT_CONFIG,
  AnalysisError,
} from './types';
import { validateOrders, groupOrdersByAsset, toCSVValue } from './utils';
import { OrderMatcher } from './matcher';
import {
  calculateSummary,
  calculateStrategyResults,
  strategyResultsToObject,
} from './calculator';
import { sortWarningsBySeverity, hasHighSeverityWarnings } from './warnings';

/**
 * Main analyzer class for calculating profit/loss from trading orders
 */
export class OrderProfitAnalyzer {
  private config: Required<AnalyzerConfig>;

  constructor(config?: AnalyzerConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Analyzes orders and returns profit/loss results
   * @throws AnalysisError in strict mode when unmatched orders are found
   */
  analyze(orders: Order[]): AnalysisResult {
    // Validate input
    validateOrders(orders);

    // Handle empty orders
    if (orders.length === 0) {
      return this.createEmptyResult();
    }

    // Group orders by asset and analyze each group
    const ordersByAsset = groupOrdersByAsset(orders);
    const allTrades: MatchedTrade[] = [];
    const allBuyStates: import('./types').OrderState[] = [];
    const allSellStates: import('./types').OrderState[] = [];
    const allWarnings: import('./types').Warning[] = [];

    for (const [, assetOrders] of ordersByAsset) {
      const matcher = new OrderMatcher(this.config);
      const result = matcher.match(assetOrders);

      allTrades.push(...result.trades);
      allBuyStates.push(...result.buyStates);
      allSellStates.push(...result.sellStates);
      allWarnings.push(...result.warningGenerator.getWarnings());
    }

    // Sort warnings by severity
    const sortedWarnings = sortWarningsBySeverity(allWarnings);

    // Check strict mode
    if (this.config.strictMode && hasHighSeverityWarnings(sortedWarnings)) {
      throw new AnalysisError(
        'Analysis failed due to unmatched orders (strict mode enabled)',
        sortedWarnings
      );
    }

    // Calculate summary
    const summary = calculateSummary(allTrades, allBuyStates, allSellStates);

    // Build result
    const result: AnalysisResult = {
      summary,
      trades: allTrades,
      warnings: sortedWarnings,
    };

    // Add strategy breakdown if enabled
    if (this.config.groupByStrategy) {
      const strategyResults = calculateStrategyResults(allTrades);
      result.byStrategy = strategyResultsToObject(strategyResults);
    }

    return result;
  }

  /**
   * Exports analysis result to CSV format
   */
  exportToCSV(result: AnalysisResult): string {
    const lines: string[] = [];

    // Summary section
    lines.push('=== SUMMARY ===');
    lines.push('Metric,Value');
    lines.push(`Total Profit (BRL),${result.summary.totalProfitBRL}`);
    lines.push(`Total Volume,${result.summary.totalVolume}`);
    lines.push(`Total Buy Volume,${result.summary.totalBuyVolume}`);
    lines.push(`Total Sell Volume,${result.summary.totalSellVolume}`);
    lines.push(`Matched Volume,${result.summary.matchedVolume}`);
    lines.push(`Unmatched Buy Volume,${result.summary.unmatchedBuyVolume}`);
    lines.push(`Unmatched Sell Volume,${result.summary.unmatchedSellVolume}`);
    lines.push(`Average Profit (BRL),${result.summary.averageProfit}`);
    lines.push(`Profit Margin (%),${result.summary.profitMargin}`);
    lines.push('');

    // Trades section
    lines.push('=== TRADES ===');
    lines.push(
      'Trade ID,Volume,Buy Cost (BRL),Sell Revenue (BRL),Profit (BRL),Profit (%),Time Span (ms),Strategy'
    );

    for (const trade of result.trades) {
      lines.push(
        [
          toCSVValue(trade.id),
          toCSVValue(trade.volume),
          toCSVValue(trade.totalBuyCostBRL),
          toCSVValue(trade.totalSellRevenueBRL),
          toCSVValue(trade.profitBRL),
          toCSVValue(trade.profitPercentage),
          toCSVValue(trade.timeSpanMs),
          toCSVValue(trade.strategyTag ?? ''),
        ].join(',')
      );
    }
    lines.push('');

    // Warnings section
    if (result.warnings.length > 0) {
      lines.push('=== WARNINGS ===');
      lines.push('Type,Severity,Message,Related Orders');

      for (const warning of result.warnings) {
        lines.push(
          [
            toCSVValue(warning.type),
            toCSVValue(warning.severity),
            toCSVValue(warning.message),
            toCSVValue(warning.relatedOrders?.join(';') ?? ''),
          ].join(',')
        );
      }
      lines.push('');
    }

    // Strategy breakdown section
    if (result.byStrategy) {
      lines.push('=== BY STRATEGY ===');
      lines.push('Strategy,Profit (BRL),Volume,Trade Count,Average Profit');

      for (const [strategy, data] of Object.entries(result.byStrategy)) {
        lines.push(
          [
            toCSVValue(strategy),
            toCSVValue(data.profitBRL),
            toCSVValue(data.volume),
            toCSVValue(data.tradeCount),
            toCSVValue(data.averageProfit),
          ].join(',')
        );
      }
    }

    return lines.join('\n');
  }

  /**
   * Exports analysis result to JSON format (pretty-printed)
   */
  exportToJSON(result: AnalysisResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * Creates an empty result for when no orders are provided
   */
  private createEmptyResult(): AnalysisResult {
    return {
      summary: {
        totalProfitBRL: 0,
        totalVolume: 0,
        totalBuyVolume: 0,
        totalSellVolume: 0,
        matchedVolume: 0,
        unmatchedBuyVolume: 0,
        unmatchedSellVolume: 0,
        averageProfit: 0,
        profitMargin: 0,
      },
      trades: [],
      warnings: [],
      ...(this.config.groupByStrategy && { byStrategy: {} }),
    };
  }

  /**
   * Gets the current configuration
   */
  getConfig(): Required<AnalyzerConfig> {
    return { ...this.config };
  }

  /**
   * Creates a new analyzer with updated configuration
   */
  withConfig(config: Partial<AnalyzerConfig>): OrderProfitAnalyzer {
    return new OrderProfitAnalyzer({ ...this.config, ...config });
  }
}

/**
 * Convenience function to analyze orders without creating an instance
 */
export function analyzeOrders(orders: Order[], config?: AnalyzerConfig): AnalysisResult {
  const analyzer = new OrderProfitAnalyzer(config);
  return analyzer.analyze(orders);
}
