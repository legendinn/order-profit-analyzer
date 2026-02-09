import { Warning, WarningType, WarningSeverity, OrderState, MatchedTrade } from './types';
import { formatBRL, formatDuration, roundTo } from './utils';

/**
 * Creates a warning object
 */
export function createWarning(
  type: WarningType,
  severity: WarningSeverity,
  message: string,
  relatedOrders?: string[],
  data?: Record<string, unknown>
): Warning {
  return {
    type,
    severity,
    message,
    ...(relatedOrders && { relatedOrders }),
    ...(data && { data }),
  };
}

/**
 * Creates an unmatched buy warning
 */
export function createUnmatchedBuyWarning(orderState: OrderState): Warning {
  const { order, remainingAmount } = orderState;
  const unmatchedValue = remainingAmount * order.price;

  return createWarning(
    'unmatched_buy',
    'medium',
    `Buy order ${order.id} has ${remainingAmount} ${order.asset} unmatched (${formatBRL(unmatchedValue)})`,
    [order.id],
    {
      orderId: order.id,
      asset: order.asset,
      unmatchedAmount: remainingAmount,
      unmatchedValueBRL: unmatchedValue,
      originalAmount: order.amount,
      timestamp: order.timestamp.toISOString(),
    }
  );
}

/**
 * Creates an unmatched sell warning
 */
export function createUnmatchedSellWarning(orderState: OrderState): Warning {
  const { order, remainingAmount } = orderState;
  const unmatchedValue = remainingAmount * order.price;

  return createWarning(
    'unmatched_sell',
    'high',
    `Sell order ${order.id} has ${remainingAmount} ${order.asset} unmatched (${formatBRL(unmatchedValue)})`,
    [order.id],
    {
      orderId: order.id,
      asset: order.asset,
      unmatchedAmount: remainingAmount,
      unmatchedValueBRL: unmatchedValue,
      originalAmount: order.amount,
      timestamp: order.timestamp.toISOString(),
    }
  );
}

/**
 * Creates a negative profit warning
 */
export function createNegativeProfitWarning(trade: MatchedTrade): Warning {
  const buyOrderIds = trade.buyOrders.map((o) => o.id);
  const sellOrderIds = trade.sellOrders.map((o) => o.id);

  return createWarning(
    'negative_profit',
    'medium',
    `Trade ${trade.id} resulted in loss of ${formatBRL(Math.abs(trade.profitBRL))} (${roundTo(trade.profitPercentage, 2)}%)`,
    [...buyOrderIds, ...sellOrderIds],
    {
      tradeId: trade.id,
      profitBRL: trade.profitBRL,
      profitPercentage: trade.profitPercentage,
      volume: trade.volume,
      totalBuyCostBRL: trade.totalBuyCostBRL,
      totalSellRevenueBRL: trade.totalSellRevenueBRL,
    }
  );
}

/**
 * Creates a long timespan warning
 */
export function createLongTimespanWarning(
  trade: MatchedTrade,
  matchingWindow: number
): Warning {
  const buyOrderIds = trade.buyOrders.map((o) => o.id);
  const sellOrderIds = trade.sellOrders.map((o) => o.id);
  const threshold = matchingWindow * 10;

  return createWarning(
    'long_timespan',
    'low',
    `Trade ${trade.id} has timespan of ${formatDuration(trade.timeSpanMs)}, which is ${roundTo(trade.timeSpanMs / matchingWindow, 1)}x the matching window`,
    [...buyOrderIds, ...sellOrderIds],
    {
      tradeId: trade.id,
      timeSpanMs: trade.timeSpanMs,
      matchingWindow,
      threshold,
      multiplier: trade.timeSpanMs / matchingWindow,
    }
  );
}

/**
 * Creates a partial match warning
 */
export function createPartialMatchWarning(
  orderState: OrderState,
  matchedAmount: number
): Warning {
  const { order, remainingAmount } = orderState;
  const matchedPercentage = (matchedAmount / order.amount) * 100;

  return createWarning(
    'partial_match',
    'low',
    `Order ${order.id} was partially matched: ${matchedAmount}/${order.amount} ${order.asset} (${roundTo(matchedPercentage, 1)}%)`,
    [order.id],
    {
      orderId: order.id,
      orderType: order.type,
      asset: order.asset,
      originalAmount: order.amount,
      matchedAmount,
      remainingAmount,
      matchedPercentage,
    }
  );
}

/**
 * Warning generator class that tracks and deduplicates warnings
 */
export class WarningGenerator {
  private warnings: Warning[] = [];
  private seenWarnings = new Set<string>();

  /**
   * Adds a warning if it hasn't been added before (deduplicated by key)
   */
  addWarning(warning: Warning): void {
    const key = this.getWarningKey(warning);
    if (!this.seenWarnings.has(key)) {
      this.seenWarnings.add(key);
      this.warnings.push(warning);
    }
  }

  /**
   * Adds an unmatched buy warning
   */
  addUnmatchedBuy(orderState: OrderState): void {
    if (orderState.remainingAmount > 0) {
      this.addWarning(createUnmatchedBuyWarning(orderState));
    }
  }

  /**
   * Adds an unmatched sell warning
   */
  addUnmatchedSell(orderState: OrderState): void {
    if (orderState.remainingAmount > 0) {
      this.addWarning(createUnmatchedSellWarning(orderState));
    }
  }

  /**
   * Adds a negative profit warning
   */
  addNegativeProfit(trade: MatchedTrade): void {
    if (trade.profitBRL < 0) {
      this.addWarning(createNegativeProfitWarning(trade));
    }
  }

  /**
   * Adds a long timespan warning if applicable
   */
  addLongTimespan(trade: MatchedTrade, matchingWindow: number): void {
    const threshold = matchingWindow * 10;
    if (trade.timeSpanMs > threshold) {
      this.addWarning(createLongTimespanWarning(trade, matchingWindow));
    }
  }

  /**
   * Adds a partial match warning
   */
  addPartialMatch(orderState: OrderState, matchedAmount: number): void {
    if (orderState.remainingAmount > 0 && matchedAmount > 0) {
      this.addWarning(createPartialMatchWarning(orderState, matchedAmount));
    }
  }

  /**
   * Gets all generated warnings
   */
  getWarnings(): Warning[] {
    return [...this.warnings];
  }

  /**
   * Clears all warnings
   */
  clear(): void {
    this.warnings = [];
    this.seenWarnings.clear();
  }

  /**
   * Generates a unique key for a warning to enable deduplication
   */
  private getWarningKey(warning: Warning): string {
    const orderIds = warning.relatedOrders?.sort().join(',') ?? '';
    return `${warning.type}:${orderIds}`;
  }
}

/**
 * Sorts warnings by severity (high first, then medium, then low)
 */
export function sortWarningsBySeverity(warnings: Warning[]): Warning[] {
  const severityOrder: Record<WarningSeverity, number> = {
    high: 0,
    medium: 1,
    low: 2,
  };

  return [...warnings].sort((a, b) => {
    const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (severityDiff !== 0) {
      return severityDiff;
    }
    // Secondary sort by type
    return a.type.localeCompare(b.type);
  });
}

/**
 * Filters warnings by severity
 */
export function filterWarningsBySeverity(
  warnings: Warning[],
  severity: WarningSeverity
): Warning[] {
  return warnings.filter((w) => w.severity === severity);
}

/**
 * Filters warnings by type
 */
export function filterWarningsByType(warnings: Warning[], type: WarningType): Warning[] {
  return warnings.filter((w) => w.type === type);
}

/**
 * Checks if there are any high severity warnings
 */
export function hasHighSeverityWarnings(warnings: Warning[]): boolean {
  return warnings.some((w) => w.severity === 'high');
}
