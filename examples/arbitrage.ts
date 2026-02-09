/**
 * Arbitrage strategy example for order-profit-analyzer
 *
 * This example demonstrates:
 * - Multi-exchange arbitrage orders
 * - Using strategy tags for grouping
 * - Analyzing cross-exchange profit
 */

import { OrderProfitAnalyzer, Order } from '../src';

// Arbitrage orders - buying on one exchange, selling on another
const orders: Order[] = [
  // Arbitrage opportunity 1: Binance -> Mercado Bitcoin
  {
    id: 'arb-001-buy',
    type: 'buy',
    asset: 'BTC',
    amount: 0.5,
    price: 100000, // R$ 100,000 on Binance
    timestamp: new Date('2024-01-15T09:15:00'),
    strategyTag: 'arbitrage',
    exchange: 'binance',
  },
  {
    id: 'arb-001-sell',
    type: 'sell',
    asset: 'BTC',
    amount: 0.5,
    price: 102000, // R$ 102,000 on Mercado Bitcoin (2% spread)
    timestamp: new Date('2024-01-15T09:15:02'),
    strategyTag: 'arbitrage',
    exchange: 'mercado_bitcoin',
  },

  // Arbitrage opportunity 2: FTX -> Coinbase
  {
    id: 'arb-002-buy',
    type: 'buy',
    asset: 'ETH',
    amount: 5,
    price: 5000, // R$ 5,000 per ETH
    timestamp: new Date('2024-01-15T10:30:00'),
    strategyTag: 'arbitrage',
    exchange: 'ftx',
  },
  {
    id: 'arb-002-sell',
    type: 'sell',
    asset: 'ETH',
    amount: 5,
    price: 5150, // R$ 5,150 per ETH (3% spread)
    timestamp: new Date('2024-01-15T10:30:01'),
    strategyTag: 'arbitrage',
    exchange: 'coinbase',
  },

  // Arbitrage opportunity 3: Quick scalp
  {
    id: 'arb-003-buy',
    type: 'buy',
    asset: 'BTC',
    amount: 1,
    price: 103000,
    timestamp: new Date('2024-01-15T14:00:00'),
    strategyTag: 'arbitrage',
    exchange: 'kraken',
  },
  {
    id: 'arb-003-sell',
    type: 'sell',
    asset: 'BTC',
    amount: 1,
    price: 103500, // 0.48% spread
    timestamp: new Date('2024-01-15T14:00:02'),
    strategyTag: 'arbitrage',
    exchange: 'bitstamp',
  },
];

// Create analyzer with custom config
const analyzer = new OrderProfitAnalyzer({
  matchingWindow: 5000, // 5 second window for arbitrage
  groupByStrategy: true,
  strictMode: false,
});

const result = analyzer.analyze(orders);

// Print summary
console.log('=== ARBITRAGE ANALYSIS ===');
console.log(`Total Arbitrage Profit: R$ ${result.summary.totalProfitBRL.toLocaleString('pt-BR')}`);
console.log(`Total Volume Traded: ${result.summary.totalBuyVolume} units across assets`);
console.log(`Number of Arbitrage Opportunities: ${result.trades.length}`);
console.log(`Average Profit per Opportunity: R$ ${result.summary.averageProfit.toLocaleString('pt-BR')}`);
console.log(`Overall Profit Margin: ${result.summary.profitMargin.toFixed(2)}%`);
console.log();

// Print by strategy (all should be 'arbitrage')
if (result.byStrategy) {
  console.log('=== STRATEGY BREAKDOWN ===');
  for (const [strategy, data] of Object.entries(result.byStrategy)) {
    console.log(`\nStrategy: ${strategy}`);
    console.log(`  Total Profit: R$ ${data.profitBRL.toLocaleString('pt-BR')}`);
    console.log(`  Trade Count: ${data.tradeCount}`);
    console.log(`  Average Profit: R$ ${data.averageProfit.toLocaleString('pt-BR')}`);
  }
}
console.log();

// Print detailed trades with exchange info
console.log('=== ARBITRAGE TRADES DETAIL ===');
result.trades.forEach((trade, index) => {
  const buyOrder = trade.buyOrders[0];
  const sellOrder = trade.sellOrders[0];

  console.log(`\nArbitrage #${index + 1}:`);
  console.log(`  Asset: ${buyOrder?.asset}`);
  console.log(`  Volume: ${trade.volume}`);
  console.log(`  Buy: R$ ${buyOrder?.price.toLocaleString('pt-BR')} @ ${buyOrder?.exchange || 'unknown'}`);
  console.log(`  Sell: R$ ${sellOrder?.price.toLocaleString('pt-BR')} @ ${sellOrder?.exchange || 'unknown'}`);
  console.log(`  Profit: R$ ${trade.profitBRL.toLocaleString('pt-BR')} (${trade.profitPercentage.toFixed(2)}%)`);
  console.log(`  Execution Time: ${trade.timeSpanMs}ms`);
});

// Export to JSON for logging/storage
console.log('\n=== JSON EXPORT (first trade) ===');
const firstTrade = result.trades[0];
if (firstTrade) {
  console.log(JSON.stringify(firstTrade, null, 2));
}
