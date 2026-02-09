/**
 * Represents a trading order (buy or sell)
 */
export interface Order {
  /** Unique identifier for the order */
  id: string;
  /** Type of order: buy or sell */
  type: 'buy' | 'sell';
  /** Asset symbol (e.g., 'BTC', 'ETH') */
  asset: string;
  /** Amount in the asset's unit */
  amount: number;
  /** Unit price in BRL */
  price: number;
  /** Timestamp when the order was executed */
  timestamp: Date;
  /** Strategy that generated this order (e.g., 'arbitrage', 'mirror', 'market-making') */
  strategyTag?: string;
  /** Exchange where the order was executed (useful for arbitrage) */
  exchange?: string;
}

/**
 * Configuration options for the analyzer
 */
export interface AnalyzerConfig {
  /** Time window in milliseconds for matching orders (default: 5000ms) */
  matchingWindow?: number;
  /** If true, throws an error when orphan orders are found (default: false) */
  strictMode?: boolean;
  /** If true, groups results by strategy tag (default: true) */
  groupByStrategy?: boolean;
  /**
   * Quantity tolerance for matching orders as a percentage (0-1, default: 0)
   * Example: 0.01 = 1% tolerance
   *
   * Allows matching orders with small quantity differences, useful for bots that may not
   * operate exact amounts (e.g., rounding differences < $10 that will be recovered in next trade).
   *
   * When enabled, if the difference between buy and sell amounts is within this tolerance,
   * the smaller amount will be adjusted to match the larger amount for a complete match.
   */
  quantityTolerance?: number;
}

/**
 * Summary statistics for the analysis
 */
export interface AnalysisSummary {
  /** Total profit/loss in BRL */
  totalProfitBRL: number;
  /** Total volume traded in asset units */
  totalVolume: number;
  /** Total buy volume in asset units */
  totalBuyVolume: number;
  /** Total sell volume in asset units */
  totalSellVolume: number;
  /** Volume that was successfully matched */
  matchedVolume: number;
  /** Buy volume that couldn't be matched */
  unmatchedBuyVolume: number;
  /** Sell volume that couldn't be matched */
  unmatchedSellVolume: number;
  /** Average profit per matched trade in BRL */
  averageProfit: number;
  /** Profit margin as a percentage */
  profitMargin: number;
}

/**
 * Complete analysis result
 */
export interface AnalysisResult {
  /** Summary statistics */
  summary: AnalysisSummary;
  /** List of matched trades */
  trades: MatchedTrade[];
  /** Warnings generated during analysis */
  warnings: Warning[];
  /** Results grouped by strategy tag */
  byStrategy?: {
    [strategyTag: string]: StrategyResult;
  };
}

/**
 * Results for a specific strategy
 */
export interface StrategyResult {
  /** Total profit for this strategy in BRL */
  profitBRL: number;
  /** Total volume traded with this strategy */
  volume: number;
  /** Number of completed trades */
  tradeCount: number;
  /** Average profit per trade in BRL */
  averageProfit: number;
  /** List of trades for this strategy */
  trades: MatchedTrade[];
}

/**
 * A matched trade composed of buy and sell orders
 */
export interface MatchedTrade {
  /** Unique identifier for this trade (UUID) */
  id: string;
  /** Buy orders that contributed to this trade */
  buyOrders: OrderWithUsedAmount[];
  /** Sell orders that contributed to this trade */
  sellOrders: OrderWithUsedAmount[];
  /** Total volume of the matched trade in asset units */
  volume: number;
  /** Total cost of purchases in BRL */
  totalBuyCostBRL: number;
  /** Total revenue from sales in BRL */
  totalSellRevenueBRL: number;
  /** Profit/loss in BRL (revenue - cost) */
  profitBRL: number;
  /** Profit percentage relative to cost */
  profitPercentage: number;
  /** Time span in milliseconds between first buy and last sell */
  timeSpanMs: number;
  /** Strategy tag if all orders share the same strategy */
  strategyTag?: string;
}

/**
 * Order with information about how much of it was used in a trade
 */
export interface OrderWithUsedAmount extends Order {
  /** Amount of this order used in the trade */
  usedAmount: number;
}

/**
 * Warning types that can be generated during analysis
 */
export type WarningType =
  | 'unmatched_buy'
  | 'unmatched_sell'
  | 'negative_profit'
  | 'long_timespan'
  | 'partial_match';

/**
 * Severity levels for warnings
 */
export type WarningSeverity = 'low' | 'medium' | 'high';

/**
 * Warning generated during analysis
 */
export interface Warning {
  /** Type of warning */
  type: WarningType;
  /** Severity level */
  severity: WarningSeverity;
  /** Human-readable warning message */
  message: string;
  /** IDs of orders related to this warning */
  relatedOrders?: string[];
  /** Additional data related to the warning */
  data?: Record<string, unknown>;
}

/**
 * Internal representation of an order with remaining amount
 */
export interface OrderState {
  /** Original order */
  order: Order;
  /** Remaining amount available for matching */
  remainingAmount: number;
  /** Whether this order has been fully matched */
  fullyMatched: boolean;
}

/**
 * Internal representation of a partial match
 */
export interface PartialMatch {
  /** Buy order state */
  buyState: OrderState;
  /** Sell order state */
  sellState: OrderState;
  /** Amount matched between these orders */
  matchedAmount: number;
}

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: Required<AnalyzerConfig> = {
  matchingWindow: 5000, // 5 seconds
  strictMode: false,
  groupByStrategy: true,
  quantityTolerance: 0, // 0% = exact match required
};

/**
 * Validation error thrown when input validation fails
 */
export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
    public readonly value?: unknown
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Analysis error thrown when analysis fails in strict mode
 */
export class AnalysisError extends Error {
  constructor(
    message: string,
    public readonly warnings: Warning[]
  ) {
    super(message);
    this.name = 'AnalysisError';
  }
}
