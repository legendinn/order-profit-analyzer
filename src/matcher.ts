import {
  Order,
  OrderState,
  OrderWithUsedAmount,
  MatchedTrade,
  AnalyzerConfig,
  DEFAULT_CONFIG,
} from './types';
import { sortOrdersByTimestamp, roundTo } from './utils';
import { createMatchedTrade, createOrderWithUsedAmount } from './calculator';
import { WarningGenerator } from './warnings';

/**
 * Precision for floating point comparisons
 */
const EPSILON = 1e-10;

/**
 * Checks if a value is effectively zero
 */
function isEffectivelyZero(value: number): boolean {
  return Math.abs(value) < EPSILON;
}

/**
 * Creates an OrderState from an Order
 */
function createOrderState(order: Order): OrderState {
  return {
    order,
    remainingAmount: order.amount,
    fullyMatched: false,
  };
}

/**
 * Result of the matching process
 */
export interface MatchingResult {
  trades: MatchedTrade[];
  buyStates: OrderState[];
  sellStates: OrderState[];
  warningGenerator: WarningGenerator;
}

/**
 * FIFO Order Matcher
 * Matches buy and sell orders using First-In-First-Out algorithm
 * within a configurable time window
 */
export class OrderMatcher {
  private config: Required<AnalyzerConfig>;

  constructor(config?: AnalyzerConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Checks if the difference between two amounts is within the configured tolerance
   * @param smaller - The smaller amount
   * @param larger - The larger amount
   * @returns true if the difference is within tolerance percentage
   */
  private isWithinTolerance(smaller: number, larger: number): boolean {
    if (this.config.quantityTolerance === 0) {
      return false; // No tolerance, must be exact
    }

    const difference = Math.abs(larger - smaller);
    const percentageDiff = difference / larger;
    return percentageDiff <= this.config.quantityTolerance;
  }

  /**
   * Matches orders and returns the result
   */
  match(orders: Order[]): MatchingResult {
    const warningGenerator = new WarningGenerator();

    if (orders.length === 0) {
      return {
        trades: [],
        buyStates: [],
        sellStates: [],
        warningGenerator,
      };
    }

    // Sort orders by timestamp
    const sortedOrders = sortOrdersByTimestamp(orders);

    // Separate and create states
    const buyStates: OrderState[] = [];
    const sellStates: OrderState[] = [];

    for (const order of sortedOrders) {
      if (order.type === 'buy') {
        buyStates.push(createOrderState(order));
      } else {
        sellStates.push(createOrderState(order));
      }
    }

    const trades: MatchedTrade[] = [];

    // Process each sell order
    for (const sellState of sellStates) {
      if (isEffectivelyZero(sellState.remainingAmount)) {
        continue;
      }

      const matchedBuyOrders: OrderWithUsedAmount[] = [];
      let totalMatchedVolume = 0;

      // Find matching buy orders (FIFO within time window)
      for (const buyState of buyStates) {
        if (isEffectivelyZero(sellState.remainingAmount)) {
          break;
        }

        if (buyState.fullyMatched || isEffectivelyZero(buyState.remainingAmount)) {
          continue;
        }

        // Check if buy order is before or at same time as sell
        if (buyState.order.timestamp > sellState.order.timestamp) {
          continue;
        }

        // Check time window
        const timeDiff =
          sellState.order.timestamp.getTime() - buyState.order.timestamp.getTime();
        if (timeDiff > this.config.matchingWindow) {
          continue;
        }

        // Match as much as possible
        let matchableAmount = Math.min(
          buyState.remainingAmount,
          sellState.remainingAmount
        );
        let usedBuyAmount = matchableAmount;
        let usedSellAmount = matchableAmount;

        // Apply quantity tolerance: if amounts are within tolerance, consume both fully
        if (
          matchableAmount > 0 &&
          this.config.quantityTolerance > 0 &&
          buyState.remainingAmount !== sellState.remainingAmount
        ) {
          const buyRemaining = buyState.remainingAmount;
          const sellRemaining = sellState.remainingAmount;
          const largerAmount = Math.max(buyRemaining, sellRemaining);
          const smallerAmount = Math.min(buyRemaining, sellRemaining);

          // Check if the difference is within tolerance
          if (this.isWithinTolerance(smallerAmount, largerAmount)) {
            // Use the average of both amounts for the match volume
            // This prevents artificial profit/loss from the tolerance
            matchableAmount = roundTo((buyRemaining + sellRemaining) / 2, 8);
            usedBuyAmount = buyRemaining;
            usedSellAmount = sellRemaining;
          }
        }

        if (matchableAmount > 0) {
          // Record the match
          matchedBuyOrders.push(createOrderWithUsedAmount(buyState, matchableAmount));

          // Update states
          buyState.remainingAmount = roundTo(
            buyState.remainingAmount - usedBuyAmount,
            8
          );
          sellState.remainingAmount = roundTo(
            sellState.remainingAmount - usedSellAmount,
            8
          );
          totalMatchedVolume = roundTo(totalMatchedVolume + matchableAmount, 8);

          // Check if fully matched
          if (isEffectivelyZero(buyState.remainingAmount)) {
            buyState.fullyMatched = true;
          }

          // Track partial matches for warnings
          if (
            !buyState.fullyMatched &&
            buyState.remainingAmount < buyState.order.amount
          ) {
            warningGenerator.addPartialMatch(
              buyState,
              buyState.order.amount - buyState.remainingAmount
            );
          }
        }
      }

      // If we matched something, create a trade
      if (totalMatchedVolume > 0) {
        const sellOrderWithUsed = createOrderWithUsedAmount(sellState, totalMatchedVolume);

        // Determine strategy tag (use if all orders have the same tag)
        const strategyTag = this.determineStrategyTag([
          ...matchedBuyOrders,
          sellOrderWithUsed,
        ]);

        const trade = createMatchedTrade(
          matchedBuyOrders,
          [sellOrderWithUsed],
          totalMatchedVolume,
          strategyTag
        );

        trades.push(trade);

        // Check for long timespan warning
        warningGenerator.addLongTimespan(trade, this.config.matchingWindow);

        // Check for negative profit warning
        warningGenerator.addNegativeProfit(trade);
      }

      // Check if sell was fully matched
      if (isEffectivelyZero(sellState.remainingAmount)) {
        sellState.fullyMatched = true;
      } else if (totalMatchedVolume > 0) {
        // Partial match for sell
        warningGenerator.addPartialMatch(sellState, totalMatchedVolume);
      }
    }

    // Generate warnings for unmatched orders
    for (const buyState of buyStates) {
      if (!isEffectivelyZero(buyState.remainingAmount)) {
        warningGenerator.addUnmatchedBuy(buyState);
      }
    }

    for (const sellState of sellStates) {
      if (!isEffectivelyZero(sellState.remainingAmount)) {
        warningGenerator.addUnmatchedSell(sellState);
      }
    }

    return {
      trades,
      buyStates,
      sellStates,
      warningGenerator,
    };
  }

  /**
   * Determines the strategy tag for a trade
   * Returns the tag if all orders share the same strategy, undefined otherwise
   */
  private determineStrategyTag(orders: OrderWithUsedAmount[]): string | undefined {
    if (orders.length === 0) {
      return undefined;
    }

    const firstTag = orders[0]?.strategyTag;
    const allSameTag = orders.every((o) => o.strategyTag === firstTag);

    return allSameTag ? firstTag : undefined;
  }
}

/**
 * Matches orders by strategy
 * Useful when you want to ensure orders are only matched within the same strategy
 */
export class StrategyAwareOrderMatcher {
  private matcher: OrderMatcher;

  constructor(config?: AnalyzerConfig) {
    this.matcher = new OrderMatcher(config);
  }

  /**
   * Matches orders, grouping by strategy first
   */
  match(orders: Order[]): MatchingResult {
    const warningGenerator = new WarningGenerator();
    const allTrades: MatchedTrade[] = [];
    const allBuyStates: OrderState[] = [];
    const allSellStates: OrderState[] = [];

    // Group orders by strategy
    const ordersByStrategy = new Map<string | undefined, Order[]>();
    for (const order of orders) {
      const key = order.strategyTag;
      const group = ordersByStrategy.get(key);
      if (group) {
        group.push(order);
      } else {
        ordersByStrategy.set(key, [order]);
      }
    }

    // Match within each strategy group
    for (const [, strategyOrders] of ordersByStrategy) {
      const result = this.matcher.match(strategyOrders);
      allTrades.push(...result.trades);
      allBuyStates.push(...result.buyStates);
      allSellStates.push(...result.sellStates);

      // Merge warnings
      for (const warning of result.warningGenerator.getWarnings()) {
        warningGenerator.addWarning(warning);
      }
    }

    return {
      trades: allTrades,
      buyStates: allBuyStates,
      sellStates: allSellStates,
      warningGenerator,
    };
  }
}

/**
 * Factory function to create the appropriate matcher
 */
export function createMatcher(config?: AnalyzerConfig): OrderMatcher {
  return new OrderMatcher(config);
}
