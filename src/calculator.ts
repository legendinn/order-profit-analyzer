import {
  Order,
  OrderWithUsedAmount,
  MatchedTrade,
  AnalysisSummary,
  StrategyResult,
  OrderState,
} from './types';
import {
  generateUUID,
  safeDivide,
  roundTo,
  getMinTimestamp,
  getMaxTimestamp,
} from './utils';

/**
 * Calculates the total cost for buy orders
 */
export function calculateBuyCost(buyOrders: OrderWithUsedAmount[]): number {
  return buyOrders.reduce((total, order) => {
    return total + order.usedAmount * order.price;
  }, 0);
}

/**
 * Calculates the total revenue for sell orders
 */
export function calculateSellRevenue(sellOrders: OrderWithUsedAmount[]): number {
  return sellOrders.reduce((total, order) => {
    return total + order.usedAmount * order.price;
  }, 0);
}

/**
 * Calculates the profit from a trade
 */
export function calculateProfit(cost: number, revenue: number): number {
  return revenue - cost;
}

/**
 * Calculates the profit percentage
 */
export function calculateProfitPercentage(cost: number, profit: number): number {
  return safeDivide(profit, cost) * 100;
}

/**
 * Calculates the time span between first buy and last sell
 */
export function calculateTimeSpan(
  buyOrders: OrderWithUsedAmount[],
  sellOrders: OrderWithUsedAmount[]
): number {
  const buyOrders_ = buyOrders as Order[];
  const sellOrders_ = sellOrders as Order[];

  const firstBuy = getMinTimestamp(buyOrders_);
  const lastSell = getMaxTimestamp(sellOrders_);

  if (!firstBuy || !lastSell) {
    return 0;
  }

  return lastSell.getTime() - firstBuy.getTime();
}

/**
 * Calculates the total volume from a list of orders
 */
export function calculateVolume(orders: Order[]): number {
  return orders.reduce((total, order) => total + order.amount, 0);
}

/**
 * Calculates the total volume from orders with used amounts
 */
export function calculateUsedVolume(orders: OrderWithUsedAmount[]): number {
  return orders.reduce((total, order) => total + order.usedAmount, 0);
}

/**
 * Creates a matched trade from buy and sell order states
 */
export function createMatchedTrade(
  buyOrders: OrderWithUsedAmount[],
  sellOrders: OrderWithUsedAmount[],
  volume: number,
  strategyTag?: string
): MatchedTrade {
  const totalBuyCostBRL = calculateBuyCost(buyOrders);
  const totalSellRevenueBRL = calculateSellRevenue(sellOrders);
  const profitBRL = calculateProfit(totalBuyCostBRL, totalSellRevenueBRL);
  const profitPercentage = calculateProfitPercentage(totalBuyCostBRL, profitBRL);
  const timeSpanMs = calculateTimeSpan(buyOrders, sellOrders);

  return {
    id: generateUUID(),
    buyOrders,
    sellOrders,
    volume: roundTo(volume, 8),
    totalBuyCostBRL: roundTo(totalBuyCostBRL, 2),
    totalSellRevenueBRL: roundTo(totalSellRevenueBRL, 2),
    profitBRL: roundTo(profitBRL, 2),
    profitPercentage: roundTo(profitPercentage, 4),
    timeSpanMs,
    ...(strategyTag && { strategyTag }),
  };
}

/**
 * Creates an OrderWithUsedAmount from an OrderState
 */
export function createOrderWithUsedAmount(
  orderState: OrderState,
  usedAmount: number
): OrderWithUsedAmount {
  return {
    ...orderState.order,
    usedAmount: roundTo(usedAmount, 8),
  };
}

/**
 * Calculates the summary statistics from trades and order states
 */
export function calculateSummary(
  trades: MatchedTrade[],
  buyStates: OrderState[],
  sellStates: OrderState[]
): AnalysisSummary {
  const totalBuyVolume = buyStates.reduce((sum, s) => sum + s.order.amount, 0);
  const totalSellVolume = sellStates.reduce((sum, s) => sum + s.order.amount, 0);
  const totalVolume = totalBuyVolume + totalSellVolume;

  const matchedVolume = trades.reduce((sum, t) => sum + t.volume, 0);
  const totalProfitBRL = trades.reduce((sum, t) => sum + t.profitBRL, 0);

  const unmatchedBuyVolume = buyStates.reduce((sum, s) => sum + s.remainingAmount, 0);
  const unmatchedSellVolume = sellStates.reduce((sum, s) => sum + s.remainingAmount, 0);

  const averageProfit = safeDivide(totalProfitBRL, trades.length);

  // Calculate profit margin based on total buy cost of matched trades
  const totalBuyCost = trades.reduce((sum, t) => sum + t.totalBuyCostBRL, 0);
  const profitMargin = safeDivide(totalProfitBRL, totalBuyCost) * 100;

  return {
    totalProfitBRL: roundTo(totalProfitBRL, 2),
    totalVolume: roundTo(totalVolume, 8),
    totalBuyVolume: roundTo(totalBuyVolume, 8),
    totalSellVolume: roundTo(totalSellVolume, 8),
    matchedVolume: roundTo(matchedVolume, 8),
    unmatchedBuyVolume: roundTo(unmatchedBuyVolume, 8),
    unmatchedSellVolume: roundTo(unmatchedSellVolume, 8),
    averageProfit: roundTo(averageProfit, 2),
    profitMargin: roundTo(profitMargin, 4),
  };
}

/**
 * Calculates strategy results from trades grouped by strategy
 */
export function calculateStrategyResults(
  trades: MatchedTrade[]
): Map<string, StrategyResult> {
  const results = new Map<string, StrategyResult>();

  for (const trade of trades) {
    const strategyKey = trade.strategyTag ?? 'unknown';

    const existing = results.get(strategyKey);
    if (existing) {
      existing.profitBRL = roundTo(existing.profitBRL + trade.profitBRL, 2);
      existing.volume = roundTo(existing.volume + trade.volume, 8);
      existing.tradeCount++;
      existing.trades.push(trade);
    } else {
      results.set(strategyKey, {
        profitBRL: roundTo(trade.profitBRL, 2),
        volume: roundTo(trade.volume, 8),
        tradeCount: 1,
        averageProfit: 0, // Will be calculated after
        trades: [trade],
      });
    }
  }

  // Calculate average profit for each strategy
  for (const [, result] of results) {
    result.averageProfit = roundTo(safeDivide(result.profitBRL, result.tradeCount), 2);
  }

  return results;
}

/**
 * Converts strategy results map to a plain object
 */
export function strategyResultsToObject(
  results: Map<string, StrategyResult>
): Record<string, StrategyResult> {
  const obj: Record<string, StrategyResult> = {};
  for (const [key, value] of results) {
    obj[key] = value;
  }
  return obj;
}

/**
 * Calculates weighted average price for a list of orders
 */
export function calculateWeightedAveragePrice(orders: OrderWithUsedAmount[]): number {
  const totalVolume = orders.reduce((sum, o) => sum + o.usedAmount, 0);
  if (totalVolume === 0) {
    return 0;
  }

  const weightedSum = orders.reduce((sum, o) => sum + o.usedAmount * o.price, 0);
  return weightedSum / totalVolume;
}
