/**
 * Basic usage example for order-profit-analyzer
 *
 * This example demonstrates:
 * - Simple buy/sell order matching
 * - Accessing summary statistics
 * - Viewing matched trades
 */

import { analyzeOrders, Order } from '../src';

// Sample orders - a simple trading day
const orders: Order[] = [
  // First trade: Buy 1 BTC, sell at profit
  {
    id: 'order-001',
    type: 'buy',
    asset: 'BTC',
    amount: 1,
    price: 100000, // R$ 100,000 per BTC
    timestamp: new Date('2024-01-15T09:00:00'),
  },
  {
    id: 'order-002',
    type: 'sell',
    asset: 'BTC',
    amount: 1,
    price: 105000, // R$ 105,000 per BTC
    timestamp: new Date('2024-01-15T09:00:03'),
  },

  // Second trade: Buy 2 BTC, sell at profit
  {
    id: 'order-003',
    type: 'buy',
    asset: 'BTC',
    amount: 2,
    price: 104000,
    timestamp: new Date('2024-01-15T10:30:00'),
  },
  {
    id: 'order-004',
    type: 'sell',
    asset: 'BTC',
    amount: 2,
    price: 107000,
    timestamp: new Date('2024-01-15T10:30:04'),
  },
];

// Analyze the orders
const result = analyzeOrders(orders);

// Print summary
console.log('=== ANALYSIS SUMMARY ===');
console.log(`Total Profit: R$ ${result.summary.totalProfitBRL.toLocaleString('pt-BR')}`);
console.log(`Total Volume: ${result.summary.totalVolume} BTC`);
console.log(`Matched Volume: ${result.summary.matchedVolume} BTC`);
console.log(`Average Profit per Trade: R$ ${result.summary.averageProfit.toLocaleString('pt-BR')}`);
console.log(`Profit Margin: ${result.summary.profitMargin.toFixed(2)}%`);
console.log();

// Print individual trades
console.log('=== MATCHED TRADES ===');
result.trades.forEach((trade, index) => {
  console.log(`\nTrade ${index + 1}:`);
  console.log(`  Volume: ${trade.volume} BTC`);
  console.log(`  Buy Cost: R$ ${trade.totalBuyCostBRL.toLocaleString('pt-BR')}`);
  console.log(`  Sell Revenue: R$ ${trade.totalSellRevenueBRL.toLocaleString('pt-BR')}`);
  console.log(`  Profit: R$ ${trade.profitBRL.toLocaleString('pt-BR')} (${trade.profitPercentage.toFixed(2)}%)`);
  console.log(`  Time Span: ${trade.timeSpanMs}ms`);
});

// Check for warnings
if (result.warnings.length > 0) {
  console.log('\n=== WARNINGS ===');
  result.warnings.forEach((warning) => {
    console.log(`[${warning.severity.toUpperCase()}] ${warning.message}`);
  });
} else {
  console.log('\n✓ No warnings - all orders matched successfully!');
}
