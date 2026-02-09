import { OrderProfitAnalyzer } from '../src/analyzer';
import { Order } from '../src/types';

describe('Integration Tests', () => {
  describe('Test 1: Simple Trade (1 buy, 1 sell)', () => {
    it('should calculate correct profit with no warnings', () => {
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

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
      expect(result.summary.totalProfitBRL).toBe(5000);
      expect(result.warnings.length).toBe(0);
    });
  });

  describe('Test 2: Partial Orders', () => {
    it('should combine multiple buys into one trade', () => {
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

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(10);
      expect(result.trades[0]!.totalBuyCostBRL).toBe(1005000);
      expect(result.trades[0]!.totalSellRevenueBRL).toBe(1050000);
      expect(result.trades[0]!.profitBRL).toBe(45000);
      expect(result.trades[0]!.profitPercentage).toBeCloseTo(4.4776, 2);
    });
  });

  describe('Test 3: Orphan Orders', () => {
    it('should handle sell larger than buy and generate warning', () => {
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

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(1);

      const unmatchedSellWarning = result.warnings.find(
        (w) => w.type === 'unmatched_sell'
      );
      expect(unmatchedSellWarning).toBeDefined();
      expect(unmatchedSellWarning!.data).toHaveProperty('unmatchedAmount', 1);
    });
  });

  describe('Test 4: Multiple Strategies', () => {
    it('should separate results by strategy', () => {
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

      const analyzer = new OrderProfitAnalyzer({ groupByStrategy: true });
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(2);
      expect(result.byStrategy).toBeDefined();

      expect(result.byStrategy!['arbitrage']!.profitBRL).toBe(5000);
      expect(result.byStrategy!['arbitrage']!.tradeCount).toBe(1);

      expect(result.byStrategy!['mirror']!.profitBRL).toBe(2000);
      expect(result.byStrategy!['mirror']!.tradeCount).toBe(1);
    });
  });

  describe('Test 5: Outside Time Window', () => {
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

      const analyzer = new OrderProfitAnalyzer({ matchingWindow: 5000 }); // 5 seconds
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(0);
      expect(result.warnings.some((w) => w.type === 'unmatched_buy')).toBe(true);
      expect(result.warnings.some((w) => w.type === 'unmatched_sell')).toBe(true);
    });
  });

  describe('Complex Scenarios', () => {
    it('should handle multiple assets', () => {
      const orders: Order[] = [
        // BTC trades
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
        // ETH trades
        {
          id: '3',
          type: 'buy',
          asset: 'ETH',
          amount: 10,
          price: 5000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '4',
          type: 'sell',
          asset: 'ETH',
          amount: 10,
          price: 5500,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(2);
      expect(result.summary.totalProfitBRL).toBe(10000); // 5000 BTC + 5000 ETH
    });

    it('should handle complex partial matching', () => {
      const orders: Order[] = [
        // 3 buys of different sizes
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 2,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'buy',
          asset: 'BTC',
          amount: 3,
          price: 101000,
          timestamp: new Date('2024-01-01T10:00:01'),
        },
        {
          id: '3',
          type: 'buy',
          asset: 'BTC',
          amount: 5,
          price: 102000,
          timestamp: new Date('2024-01-01T10:00:02'),
        },
        // Sell that uses all buys
        {
          id: '4',
          type: 'sell',
          asset: 'BTC',
          amount: 10,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:04'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(10);
      // Total buy cost: 2*100000 + 3*101000 + 5*102000 = 200000 + 303000 + 510000 = 1013000
      expect(result.trades[0]!.totalBuyCostBRL).toBe(1013000);
      // Total sell revenue: 10*105000 = 1050000
      expect(result.trades[0]!.totalSellRevenueBRL).toBe(1050000);
      // Profit: 1050000 - 1013000 = 37000
      expect(result.trades[0]!.profitBRL).toBe(37000);
    });

    it('should handle multiple sells consuming one buy', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 10,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 3,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:02'),
        },
        {
          id: '3',
          type: 'sell',
          asset: 'BTC',
          amount: 4,
          price: 106000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
        {
          id: '4',
          type: 'sell',
          asset: 'BTC',
          amount: 3,
          price: 107000,
          timestamp: new Date('2024-01-01T10:00:04'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(3);
      expect(result.summary.matchedVolume).toBe(10);

      // Trade 1: 3 BTC @ 100k -> 105k = 15000 profit
      // Trade 2: 4 BTC @ 100k -> 106k = 24000 profit
      // Trade 3: 3 BTC @ 100k -> 107k = 21000 profit
      // Total: 60000 profit
      expect(result.summary.totalProfitBRL).toBe(60000);
    });

    it('should calculate correct summary statistics', () => {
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
          type: 'sell',
          asset: 'BTC',
          amount: 3,
          price: 110000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.summary.totalBuyVolume).toBe(5);
      expect(result.summary.totalSellVolume).toBe(3);
      expect(result.summary.matchedVolume).toBe(3);
      expect(result.summary.unmatchedBuyVolume).toBe(2);
      expect(result.summary.unmatchedSellVolume).toBe(0);

      // Profit: 3 * 110000 - 3 * 100000 = 30000
      expect(result.summary.totalProfitBRL).toBe(30000);

      // Profit margin: 30000 / 300000 = 10%
      expect(result.summary.profitMargin).toBe(10);
    });
  });

  describe('Edge Cases', () => {
    it('should handle orders with same timestamp', () => {
      const timestamp = new Date('2024-01-01T10:00:00');
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp,
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp, // Same timestamp
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      // Buy comes before sell in input, so should match
      expect(result.trades.length).toBe(1);
    });

    it('should handle very small amounts', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: 0.00000001,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          id: '2',
          type: 'sell',
          asset: 'BTC',
          amount: 0.00000001,
          price: 105000,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
      expect(result.trades[0]!.volume).toBe(0.00000001);
    });

    it('should handle case-insensitive asset names', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'buy',
          asset: 'btc',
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

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(1);
    });
  });

  describe('Performance', () => {
    it('should handle 1000+ orders efficiently', () => {
      const orders: Order[] = [];
      const baseTime = new Date('2024-01-01T10:00:00').getTime();

      for (let i = 0; i < 500; i++) {
        orders.push({
          id: `buy-${i}`,
          type: 'buy',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date(baseTime + i * 1000),
        });
        orders.push({
          id: `sell-${i}`,
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 105000,
          timestamp: new Date(baseTime + i * 1000 + 500),
        });
      }

      const analyzer = new OrderProfitAnalyzer({ matchingWindow: 1000 });

      const startTime = Date.now();
      const result = analyzer.analyze(orders);
      const endTime = Date.now();

      expect(result.trades.length).toBe(500);
      expect(endTime - startTime).toBeLessThan(5000); // Should complete in < 5 seconds
    });
  });
});
