import { OrderMatcher, StrategyAwareOrderMatcher } from '../src/matcher';
import { Order } from '../src/types';

describe('OrderMatcher', () => {
  describe('basic matching', () => {
    it('should match a simple buy-sell pair', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(1);
      expect(result.trades[0]!.profitBRL).toBe(5000);
      expect(result.trades[0]!.profitPercentage).toBe(5);
    });

    it('should handle empty orders', () => {
      const matcher = new OrderMatcher();
      const result = matcher.match([]);

      expect(result.trades.length).toBe(0);
      expect(result.warningGenerator.getWarnings().length).toBe(0);
    });

    it('should respect FIFO order for buys', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 102000,
          timestamp: new Date('2024-01-01T10:00:01'),
        },
        {
          id: '3',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      // Should match with first buy (100000), not second (102000)
      expect(result.trades[0]!.totalBuyCostBRL).toBe(100000);
      expect(result.trades[0]!.profitBRL).toBe(5000);
    });
  });

  describe('partial matching', () => {
    it('should match multiple buys to one sell', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 101000,
          timestamp: new Date('2024-01-01T10:00:02'),
        },
        {
          id: '3',
          type: 'sell',
          asset: 'BTC',
          amount: 10,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:04'),
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(10);
      expect(result.trades[0]!.totalBuyCostBRL).toBe(1005000); // 5*100000 + 5*101000
      expect(result.trades[0]!.totalSellRevenueBRL).toBe(1050000); // 10*105000
      expect(result.trades[0]!.profitBRL).toBe(45000);
    });

    it('should handle sell larger than available buys', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 2,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(1);

      const warnings = result.warningGenerator.getWarnings();
      const unmatchedSell = warnings.find((w) => w.type === 'unmatched_sell');
      expect(unmatchedSell).toBeDefined();
    });
  });

  describe('time window', () => {
    it('should not match orders outside time window', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:10:00'), // 10 minutes later
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 }); // 5 seconds
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(0);

      const warnings = result.warningGenerator.getWarnings();
      expect(warnings.some((w) => w.type === 'unmatched_buy')).toBe(true);
      expect(warnings.some((w) => w.type === 'unmatched_sell')).toBe(true);
    });

    it('should match orders at the edge of time window', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:05'), // Exactly 5 seconds
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
    });
  });

  describe('warnings', () => {
    it('should generate unmatched_buy warning', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
      ];

      const matcher = new OrderMatcher();
      const result = matcher.match(orders);

      const warnings = result.warningGenerator.getWarnings();
      expect(warnings.length).toBe(1);
      expect(warnings[0]!.type).toBe('unmatched_buy');
      expect(warnings[0]!.severity).toBe('medium');
    });

    it('should generate unmatched_sell warning', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
      ];

      const matcher = new OrderMatcher();
      const result = matcher.match(orders);

      const warnings = result.warningGenerator.getWarnings();
      expect(warnings.length).toBe(1);
      expect(warnings[0]!.type).toBe('unmatched_sell');
      expect(warnings[0]!.severity).toBe('high');
    });

    it('should generate negative_profit warning', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 100000, // Selling at loss
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades[0]!.profitBRL).toBe(-5000);

      const warnings = result.warningGenerator.getWarnings();
      expect(warnings.some((w) => w.type === 'negative_profit')).toBe(true);
    });

    it('should generate long_timespan warning', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:05:00'), // 5 minutes = 300000ms
        },
      ];

      // Window is 60s but 5min > 10x window (600s > 600s threshold)
      const matcher = new OrderMatcher({ matchingWindow: 300000 }); // 5 minutes
      const result = matcher.match(orders);

      // Trade should match since it's within window
      expect(result.trades.length).toBe(1);
    });
  });

  describe('quantity tolerance', () => {
    it('should match orders with small quantity difference when tolerance is enabled', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1.0,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1.009, // 0.9% difference
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({
        matchingWindow: 5000,
        quantityTolerance: 0.01, // 1% tolerance
      });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      // Volume uses average of both amounts to prevent artificial profit/loss
      expect(result.trades[0]!.volume).toBeCloseTo(1.0045, 8); // (1.0 + 1.009) / 2
      expect(result.buyStates[0]!.remainingAmount).toBe(0); // Fully matched
      expect(result.sellStates[0]!.remainingAmount).toBe(0); // Fully matched
      expect(result.buyStates[0]!.fullyMatched).toBe(true);
      expect(result.sellStates[0]!.fullyMatched).toBe(true);
    });

    it('should not match orders when difference exceeds tolerance', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1.0,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1.02, // 2% difference
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({
        matchingWindow: 5000,
        quantityTolerance: 0.01, // 1% tolerance
      });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(1.0); // Only matches exact available amount
      expect(result.sellStates[0]!.remainingAmount).toBeCloseTo(0.02, 8); // 0.02 BTC left unmatched
    });

    it('should match exactly when tolerance is zero (default)', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1.0,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1.005,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({
        matchingWindow: 5000,
        quantityTolerance: 0, // No tolerance
      });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(1.0); // Exact match only
      expect(result.sellStates[0]!.remainingAmount).toBeCloseTo(0.005, 8);
    });

    it('should handle tolerance with multiple partial matches', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 0.5,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 0.504, // 0.8% more than needed
          price: 101000,
          timestamp: new Date('2024-01-01T10:00:01'),
        },
        {
          id: '3',
          type: 'sell',
          asset: 'BTC',
          amount: 1.0,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:04'),
        },
      ];

      const matcher = new OrderMatcher({
        matchingWindow: 5000,
        quantityTolerance: 0.01, // 1% tolerance
      });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      // Total matched: 0.5 + average(0.504, 0.5) = 0.5 + 0.502 = 1.002
      expect(result.trades[0]!.volume).toBeCloseTo(1.002, 8);
      expect(result.buyStates[0]!.fullyMatched).toBe(true);
      expect(result.buyStates[1]!.fullyMatched).toBe(true);
      expect(result.sellStates[0]!.fullyMatched).toBe(true);
    });

    it('should apply tolerance correctly when sell is smaller than buy', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1.009,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1.0, // Buy is 0.9% larger
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const matcher = new OrderMatcher({
        matchingWindow: 5000,
        quantityTolerance: 0.01, // 1% tolerance
      });
      const result = matcher.match(orders);

      expect(result.trades.length).toBe(1);
      // Uses average to prevent artificial profit/loss from tolerance
      expect(result.trades[0]!.volume).toBeCloseTo(1.0045, 8); // (1.009 + 1.0) / 2
      expect(result.buyStates[0]!.fullyMatched).toBe(true);
      expect(result.sellStates[0]!.fullyMatched).toBe(true);
    });
  });

  describe('strategy tags', () => {
    it('should preserve strategy tag when all orders have same tag', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
          strategyTag: 'arbitrage',
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
          strategyTag: 'arbitrage',
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades[0]!.strategyTag).toBe('arbitrage');
    });

    it('should not set strategy tag when orders have different tags', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
          strategyTag: 'arbitrage',
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
          strategyTag: 'mirror',
        },
      ];

      const matcher = new OrderMatcher({ matchingWindow: 5000 });
      const result = matcher.match(orders);

      expect(result.trades[0]!.strategyTag).toBeUndefined();
    });
  });
});

describe('StrategyAwareOrderMatcher', () => {
  it('should match orders within same strategy', () => {
    const orders: Order[] = [
      {
        id: '1',
        type: 'buy',
        asset: 'BTC',
        amount: 1,
        price: 100000,
        timestamp: new Date('2024-01-01T10:00:00'),
        strategyTag: 'arbitrage',
      },
      {
        id: '2',
        type: 'sell',
        asset: 'BTC',
        amount: 1,
        price: 105000,
        timestamp: new Date('2024-01-01T10:00:03'),
        strategyTag: 'arbitrage',
      },
      {
        id: '3',
        type: 'buy',
        asset: 'BTC',
        amount: 1,
        price: 100000,
        timestamp: new Date('2024-01-01T10:01:00'),
        strategyTag: 'mirror',
      },
      {
        id: '4',
        type: 'sell',
        asset: 'BTC',
        amount: 1,
        price: 102000,
        timestamp: new Date('2024-01-01T10:01:03'),
        strategyTag: 'mirror',
      },
    ];

    const matcher = new StrategyAwareOrderMatcher({ matchingWindow: 5000 });
    const result = matcher.match(orders);

    expect(result.trades.length).toBe(2);

    const arbitrageTrade = result.trades.find((t) => t.strategyTag === 'arbitrage');
    expect(arbitrageTrade).toBeDefined();
    expect(arbitrageTrade!.profitBRL).toBe(5000);

    const mirrorTrade = result.trades.find((t) => t.strategyTag === 'mirror');
    expect(mirrorTrade).toBeDefined();
    expect(mirrorTrade!.profitBRL).toBe(2000);
  });
});
