import { OrderProfitAnalyzer, analyzeOrders } from '../src/analyzer';
import { Order, ValidationError, AnalysisError } from '../src/types';

describe('OrderProfitAnalyzer', () => {
  describe('analyze', () => {
    it('should analyze a simple trade correctly', () => {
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
      expect(result.summary.matchedVolume).toBe(1);
      expect(result.warnings.length).toBe(0);
    });

    it('should handle empty orders', () => {
      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze([]);

      expect(result.trades.length).toBe(0);
      expect(result.summary.totalProfitBRL).toBe(0);
      expect(result.summary.totalVolume).toBe(0);
    });

    it('should validate orders', () => {
      const invalidOrders = [
        {
          id: '1',
          type: 'buy',
          asset: 'BTC',
          amount: -1, // Invalid: negative amount
          price: 100000,
          timestamp: new Date(),
        },
      ] as Order[];

      const analyzer = new OrderProfitAnalyzer();
      expect(() => analyzer.analyze(invalidOrders)).toThrow(ValidationError);
    });

    it('should throw in strict mode when unmatched orders exist', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer({ strictMode: true });
      expect(() => analyzer.analyze(orders)).toThrow(AnalysisError);
    });

    it('should not throw in non-strict mode when unmatched orders exist', () => {
      const orders: Order[] = [
        {
          id: '1',
          type: 'sell',
          asset: 'BTC',
          amount: 1,
          price: 100000,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer({ strictMode: false });
      const result = analyzer.analyze(orders);

      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('partial orders', () => {
    it('should handle multiple buys for one sell', () => {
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
    });

    it('should generate warning for orphan sell', () => {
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
    });
  });

  describe('multiple strategies', () => {
    it('should group results by strategy', () => {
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
      expect(result.byStrategy!['arbitrage']).toBeDefined();
      expect(result.byStrategy!['arbitrage']!.profitBRL).toBe(5000);
      expect(result.byStrategy!['mirror']).toBeDefined();
      expect(result.byStrategy!['mirror']!.profitBRL).toBe(2000);
    });

    it('should not group by strategy when disabled', () => {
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

      const analyzer = new OrderProfitAnalyzer({ groupByStrategy: false });
      const result = analyzer.analyze(orders);

      expect(result.byStrategy).toBeUndefined();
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

      const analyzer = new OrderProfitAnalyzer({ matchingWindow: 5000 });
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(0);
      expect(result.warnings.some((w) => w.type === 'unmatched_buy')).toBe(true);
      expect(result.warnings.some((w) => w.type === 'unmatched_sell')).toBe(true);
    });
  });

  describe('multiple assets', () => {
    it('should handle orders for different assets', () => {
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
          price: 5200,
          timestamp: new Date('2024-01-01T10:00:03'),
        },
      ];

      const analyzer = new OrderProfitAnalyzer();
      const result = analyzer.analyze(orders);

      expect(result.trades.length).toBe(2);
      expect(result.summary.totalProfitBRL).toBe(7000); // 5000 + 2000
    });
  });

  describe('exportToCSV', () => {
    it('should export result to CSV format', () => {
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
      const csv = analyzer.exportToCSV(result);

      expect(csv).toContain('=== SUMMARY ===');
      expect(csv).toContain('Total Profit (BRL),5000');
      expect(csv).toContain('=== TRADES ===');
    });
  });

  describe('exportToJSON', () => {
    it('should export result to JSON format', () => {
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
      const json = analyzer.exportToJSON(result);

      const parsed = JSON.parse(json);
      expect(parsed.summary.totalProfitBRL).toBe(5000);
    });
  });

  describe('withConfig', () => {
    it('should create new analyzer with updated config', () => {
      const analyzer = new OrderProfitAnalyzer({ matchingWindow: 5000 });
      const newAnalyzer = analyzer.withConfig({ strictMode: true });

      expect(analyzer.getConfig().strictMode).toBe(false);
      expect(newAnalyzer.getConfig().strictMode).toBe(true);
      expect(newAnalyzer.getConfig().matchingWindow).toBe(5000);
    });
  });
});

describe('analyzeOrders function', () => {
  it('should work as a convenience function', () => {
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

    const result = analyzeOrders(orders);

    expect(result.summary.totalProfitBRL).toBe(5000);
  });
});
