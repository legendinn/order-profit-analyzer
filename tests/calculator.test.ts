import {
  calculateBuyCost,
  calculateSellRevenue,
  calculateProfit,
  calculateProfitPercentage,
  calculateTimeSpan,
  calculateVolume,
  createMatchedTrade,
  calculateSummary,
  calculateStrategyResults,
} from '../src/calculator';
import { Order, OrderWithUsedAmount, OrderState } from '../src/types';

describe('Calculator', () => {
  describe('calculateBuyCost', () => {
    it('should calculate total buy cost correctly', () => {
      const buyOrders: OrderWithUsedAmount[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 100000,
          timestamp: new Date(),
          usedAmount: 5,
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 101000,
          timestamp: new Date(),
          usedAmount: 5,
        },
      ];

      const cost = calculateBuyCost(buyOrders);
      expect(cost).toBe(1005000); // 5*100000 + 5*101000
    });

    it('should handle partial used amounts', () => {
      const buyOrders: OrderWithUsedAmount[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 10,
          price: 100000,
          timestamp: new Date(),
          usedAmount: 3,
        },
      ];

      const cost = calculateBuyCost(buyOrders);
      expect(cost).toBe(300000); // 3*100000
    });

    it('should return 0 for empty array', () => {
      expect(calculateBuyCost([])).toBe(0);
    });
  });

  describe('calculateSellRevenue', () => {
    it('should calculate total sell revenue correctly', () => {
      const sellOrders: OrderWithUsedAmount[] = [
        {
          id: '1',
          type: 'sell',
          asset: 'BTC',
          amount: 10,
          price: 105000,
          timestamp: new Date(),
          usedAmount: 10,
        },
      ];

      const revenue = calculateSellRevenue(sellOrders);
      expect(revenue).toBe(1050000);
    });
  });

  describe('calculateProfit', () => {
    it('should calculate positive profit correctly', () => {
      expect(calculateProfit(1000, 1500)).toBe(500);
    });

    it('should calculate negative profit (loss) correctly', () => {
      expect(calculateProfit(1500, 1000)).toBe(-500);
    });

    it('should return 0 for break-even', () => {
      expect(calculateProfit(1000, 1000)).toBe(0);
    });
  });

  describe('calculateProfitPercentage', () => {
    it('should calculate profit percentage correctly', () => {
      expect(calculateProfitPercentage(1000, 100)).toBe(10);
    });

    it('should handle negative profit', () => {
      expect(calculateProfitPercentage(1000, -100)).toBe(-10);
    });

    it('should return 0 for zero cost', () => {
      expect(calculateProfitPercentage(0, 100)).toBe(0);
    });
  });

  describe('calculateTimeSpan', () => {
    it('should calculate time span correctly', () => {
      const buyOrders: OrderWithUsedAmount[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
          usedAmount: 1,
        },
      ];

      const sellOrders: OrderWithUsedAmount[] = [
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:05'),
          usedAmount: 1,
        },
      ];

      expect(calculateTimeSpan(buyOrders, sellOrders)).toBe(5000);
    });

    it('should return 0 for empty arrays', () => {
      expect(calculateTimeSpan([], [])).toBe(0);
    });
  });

  describe('calculateVolume', () => {
    it('should calculate total volume correctly', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 100000,
          timestamp: new Date(),
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 3,
          price: 101000,
          timestamp: new Date(),
        },
      ];

      expect(calculateVolume(orders)).toBe(8);
    });
  });

  describe('createMatchedTrade', () => {
    it('should create a matched trade with correct calculations', () => {
      const buyOrders: OrderWithUsedAmount[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
          usedAmount: 1,
        },
      ];

      const sellOrders: OrderWithUsedAmount[] = [
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
          usedAmount: 1,
        },
      ];

      const trade = createMatchedTrade(buyOrders, sellOrders, 1, 'arbitrage');

      expect(trade.volume).toBe(1);
      expect(trade.totalBuyCostBRL).toBe(100000);
      expect(trade.totalSellRevenueBRL).toBe(105000);
      expect(trade.profitBRL).toBe(5000);
      expect(trade.profitPercentage).toBe(5);
      expect(trade.timeSpanMs).toBe(3000);
      expect(trade.strategyTag).toBe('arbitrage');
      expect(trade.id).toBeDefined();
    });
  });

  describe('calculateSummary', () => {
    it('should calculate summary correctly', () => {
      const buyStates: OrderState[] = [
        {
          order: {
            id: '1',
            type: 'buy',
            asset: 'BTC',
            amount: 1,
            price: 100000,
            timestamp: new Date(),
          },
          remainingAmount: 0,
          fullyMatched: true,
        },
      ];

      const sellStates: OrderState[] = [
        {
          order: {
            id: '2',
            type: 'sell',
            asset: 'BTC',
            amount: 1,
            price: 105000,
            timestamp: new Date(),
          },
          remainingAmount: 0,
          fullyMatched: true,
        },
      ];

      const trades = [
        {
          id: 'trade-1',
          buyOrders: [{ ...buyStates[0]!.order, usedAmount: 1 }],
          sellOrders: [{ ...sellStates[0]!.order, usedAmount: 1 }],
          volume: 1,
          totalBuyCostBRL: 100000,
          totalSellRevenueBRL: 105000,
          profitBRL: 5000,
          profitPercentage: 5,
          timeSpanMs: 3000,
        },
      ];

      const summary = calculateSummary(trades, buyStates, sellStates);

      expect(summary.totalProfitBRL).toBe(5000);
      expect(summary.totalVolume).toBe(2); // buy + sell
      expect(summary.totalBuyVolume).toBe(1);
      expect(summary.totalSellVolume).toBe(1);
      expect(summary.matchedVolume).toBe(1);
      expect(summary.unmatchedBuyVolume).toBe(0);
      expect(summary.unmatchedSellVolume).toBe(0);
      expect(summary.averageProfit).toBe(5000);
      expect(summary.profitMargin).toBe(5);
    });
  });

  describe('calculateStrategyResults', () => {
    it('should group trades by strategy', () => {
      const trades = [
        {
          id: 'trade-1',
          buyOrders: [],
          sellOrders: [],
          volume: 1,
          totalBuyCostBRL: 100000,
          totalSellRevenueBRL: 105000,
          profitBRL: 5000,
          profitPercentage: 5,
          timeSpanMs: 3000,
          strategyTag: 'arbitrage',
        },
        {
          id: 'trade-2',
          buyOrders: [],
          sellOrders: [],
          volume: 2,
          totalBuyCostBRL: 200000,
          totalSellRevenueBRL: 204000,
          profitBRL: 4000,
          profitPercentage: 2,
          timeSpanMs: 2000,
          strategyTag: 'mirror',
        },
        {
          id: 'trade-3',
          buyOrders: [],
          sellOrders: [],
          volume: 1,
          totalBuyCostBRL: 100000,
          totalSellRevenueBRL: 103000,
          profitBRL: 3000,
          profitPercentage: 3,
          timeSpanMs: 1000,
          strategyTag: 'arbitrage',
        },
      ];

      const results = calculateStrategyResults(trades);

      expect(results.size).toBe(2);

      const arbitrage = results.get('arbitrage');
      expect(arbitrage).toBeDefined();
      expect(arbitrage!.profitBRL).toBe(8000);
      expect(arbitrage!.volume).toBe(2);
      expect(arbitrage!.tradeCount).toBe(2);
      expect(arbitrage!.averageProfit).toBe(4000);

      const mirror = results.get('mirror');
      expect(mirror).toBeDefined();
      expect(mirror!.profitBRL).toBe(4000);
      expect(mirror!.tradeCount).toBe(1);
    });
  });
});
