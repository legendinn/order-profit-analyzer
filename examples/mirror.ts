/**
 * Mirror trading strategy example for order-profit-analyzer
 *
 * This example demonstrates:
 * - Mirror/copy trading orders
 * - Multiple strategies in one analysis
 * - Handling partial fills and warnings
 * - Exporting results to CSV
 */

import { OrderProfitAnalyzer, Order } from '../src';

// Mirror trading orders - copying signals from a master trader
const orders: Order[] = [
  // Mirror trade 1: Following BTC long signal
  {
    id: 'mirror-001-buy',
    type: 'buy',
    asset: 'BTC',
    amount: 0.1,
    price: 150000,
    timestamp: new Date('2024-01-20T08:00:00'),
    strategyTag: 'mirror',
  },
  {
    id: 'mirror-001-sell',
    type: 'sell',
    asset: 'BTC',
    amount: 0.1,
    price: 152000,
    timestamp: new Date('2024-01-20T08:00:04'),
    strategyTag: 'mirror',
  },

  // Mirror trade 2: ETH scalp (partial fill scenario)
  {
    id: 'mirror-002-buy',
    type: 'buy',
    asset: 'ETH',
    amount: 2,
    price: 8000,
    timestamp: new Date('2024-01-20T10:15:00'),
    strategyTag: 'mirror',
  },
  {
    id: 'mirror-002-sell',
    type: 'sell',
    asset: 'ETH',
    amount: 1.5, // Only partially sold - 0.5 ETH orphaned
    price: 8200,
    timestamp: new Date('2024-01-20T10:15:03'),
    strategyTag: 'mirror',
  },

  // Market making orders (different strategy)
  {
    id: 'mm-001-buy',
    type: 'buy',
    asset: 'BTC',
    amount: 0.5,
    price: 149000,
    timestamp: new Date('2024-01-20T11:00:00'),
    strategyTag: 'market-making',
  },
  {
    id: 'mm-001-sell',
    type: 'sell',
    asset: 'BTC',
    amount: 0.5,
    price: 149500, // Small spread capture
    timestamp: new Date('2024-01-20T11:00:02'),
    strategyTag: 'market-making',
  },

  // Mirror trade 3: Loss scenario (bought high, sold low)
  {
    id: 'mirror-003-buy',
    type: 'buy',
    asset: 'SOL',
    amount: 10,
    price: 500,
    timestamp: new Date('2024-01-20T14:00:00'),
    strategyTag: 'mirror',
  },
  {
    id: 'mirror-003-sell',
    type: 'sell',
    asset: 'SOL',
    amount: 10,
    price: 480, // Stop loss triggered - selling at loss
    timestamp: new Date('2024-01-20T14:00:05'),
    strategyTag: 'mirror',
  },
];

const analyzer = new OrderProfitAnalyzer({
  matchingWindow: 10000, // 10 second window
  groupByStrategy: true,
  strictMode: false,
});

const result = analyzer.analyze(orders);

// Print overall summary
console.log('=== OVERALL TRADING SUMMARY ===');
console.log(`Total P&L: R$ ${result.summary.totalProfitBRL.toLocaleString('pt-BR')}`);
console.log(`Total Buy Volume: ${result.summary.totalBuyVolume} units`);
console.log(`Total Sell Volume: ${result.summary.totalSellVolume} units`);
console.log(`Matched Volume: ${result.summary.matchedVolume} units`);
console.log(`Unmatched Buy Volume: ${result.summary.unmatchedBuyVolume} units`);
console.log(`Trades Executed: ${result.trades.length}`);
console.log();

// Print strategy breakdown
if (result.byStrategy) {
  console.log('=== STRATEGY PERFORMANCE ===');

  for (const [strategy, data] of Object.entries(result.byStrategy)) {
    const isProfit = data.profitBRL >= 0;
    console.log(`\n${strategy.toUpperCase()}:`);
    console.log(`  P&L: ${isProfit ? '+' : ''}R$ ${data.profitBRL.toLocaleString('pt-BR')}`);
    console.log(`  Trades: ${data.tradeCount}`);
    console.log(`  Volume: ${data.volume} units`);
    console.log(`  Avg Profit/Trade: R$ ${data.averageProfit.toLocaleString('pt-BR')}`);
  }
}
console.log();

// Print warnings
if (result.warnings.length > 0) {
  console.log('=== WARNINGS ===');
  result.warnings.forEach((warning) => {
    const icon = warning.severity === 'high' ? '!' : warning.severity === 'medium' ? '?' : 'i';
    console.log(`[${icon}] ${warning.type}: ${warning.message}`);

    if (warning.data) {
      console.log(`    Data: ${JSON.stringify(warning.data)}`);
    }
  });
  console.log();
}

// Print trades with losses highlighted
console.log('=== TRADE DETAILS ===');
result.trades.forEach((trade, index) => {
  const isLoss = trade.profitBRL < 0;
  const prefix = isLoss ? '[LOSS]' : '[PROFIT]';
  const asset = trade.buyOrders[0]?.asset || 'UNKNOWN';

  console.log(`\n${prefix} Trade #${index + 1} (${trade.strategyTag || 'untagged'}):`);
  console.log(`  Asset: ${asset}`);
  console.log(`  Volume: ${trade.volume}`);
  console.log(`  Cost: R$ ${trade.totalBuyCostBRL.toLocaleString('pt-BR')}`);
  console.log(`  Revenue: R$ ${trade.totalSellRevenueBRL.toLocaleString('pt-BR')}`);
  console.log(`  P&L: R$ ${trade.profitBRL.toLocaleString('pt-BR')} (${trade.profitPercentage.toFixed(2)}%)`);
});
console.log();

// Export to CSV
console.log('=== CSV EXPORT ===');
const csv = analyzer.exportToCSV(result);
console.log(csv);
