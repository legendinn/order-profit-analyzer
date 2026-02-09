import * as fs from 'fs';
import * as path from 'path';
import { OrderProfitAnalyzer, Order, AnalysisResult, MatchedTrade, formatBRL, formatPercentage, formatDuration } from './src';

// --- Types for the raw JSON ---
interface CbtcExecOrder {
  exchangeName: string;
  id: string;
  amount: number;
  avgFillPrice: number;
  base: string;
  execAmount: number;
  fee: number;
  origin: string;
  price: number;
  quote: string;
  side: 'buy' | 'sell';
  status: string;
  timestamp: string;
  type: string;
}

// --- Map CBTC origin to strategy tag ---
function mapOriginToStrategy(origin: string | undefined): string {
  if (!origin) return 'unknown';
  const map: Record<string, string> = {
    SPECULATIVE: 'speculative',
    RECOVER: 'recover',
    ARBITRAGE: 'arbitrage',
  };
  return map[origin] ?? origin.toLowerCase();
}

// --- Convert raw order to Order format ---
function toOrder(raw: CbtcExecOrder): Order {
  return {
    id: raw.id,
    type: raw.side,
    asset: raw.base,
    amount: raw.execAmount,
    price: raw.avgFillPrice,
    timestamp: new Date(raw.timestamp),
    strategyTag: mapOriginToStrategy(raw.origin),
    exchange: raw.exchangeName,
  };
}

// --- Format timestamp to local BR string ---
function fmtTime(date: Date): string {
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

// --- Get asset symbol from a trade (from its orders) ---
function getTradeAsset(trade: MatchedTrade): string {
  const first = trade.buyOrders[0] ?? trade.sellOrders[0];
  return first?.asset ?? '?';
}

// --- Print trade details ---
function printTrade(trade: MatchedTrade, index: number, labelProfit: string): void {
  const asset = getTradeAsset(trade);
  console.log(`\n  #${index}`);
  console.log(`    ${labelProfit}: ${formatBRL(trade.profitBRL)} (${formatPercentage(trade.profitPercentage)})`);
  console.log(`    Asset:     ${asset}`);
  console.log(`    Volume:    ${trade.volume.toFixed(8)} ${asset}`);
  console.log(`    Duration:  ${formatDuration(trade.timeSpanMs)}`);
  console.log(`    Strategy:  ${trade.strategyTag ?? 'mixed'}`);
  console.log(`    Trade ID:  ${trade.id}`);
  for (const o of trade.buyOrders) {
    console.log(`    Buy:       #${o.id} | ${o.exchange ?? '?'} | ${fmtTime(o.timestamp)} | ${o.usedAmount} ${asset} @ ${formatBRL(o.price)}`);
  }
  for (const o of trade.sellOrders) {
    console.log(`    Sell:      #${o.id} | ${o.exchange ?? '?'} | ${fmtTime(o.timestamp)} | ${o.usedAmount} ${asset} @ ${formatBRL(o.price)}`);
  }
}

// --- Print per-asset summary ---
function printAssetSummary(asset: string, result: AnalysisResult): void {
  console.log(`\n  [${asset}]`);
  console.log(`    Total Profit:          ${formatBRL(result.summary.totalProfitBRL)}`);
  console.log(`    Profit Margin:         ${formatPercentage(result.summary.profitMargin)}`);
  console.log(`    Trades Matched:        ${result.trades.length}`);
  console.log(`    Total Buy Volume:      ${result.summary.totalBuyVolume.toFixed(8)} ${asset}`);
  console.log(`    Total Sell Volume:     ${result.summary.totalSellVolume.toFixed(8)} ${asset}`);
  console.log(`    Matched Volume:        ${result.summary.matchedVolume.toFixed(8)} ${asset}`);
  console.log(`    Unmatched Buy Volume:  ${result.summary.unmatchedBuyVolume.toFixed(8)} ${asset}`);
  console.log(`    Unmatched Sell Volume: ${result.summary.unmatchedSellVolume.toFixed(8)} ${asset}`);
  console.log(`    Avg Profit per Trade:  ${formatBRL(result.summary.averageProfit)}`);
}

// --- Escape CSV value ---
function csvVal(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = value instanceof Date ? value.toISOString() : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// --- Build CSV with full order details ---
function buildCSV(
  allTrades: MatchedTrade[],
  assetResults: Map<string, AnalysisResult>,
  totalProfit: number,
  strategyAgg: Record<string, { profitBRL: number; volume: number; tradeCount: number }>,
  allWarnings: import('./src').Warning[],
): string {
  const lines: string[] = [];

  // Summary per asset
  lines.push('=== SUMMARY PER ASSET ===');
  lines.push('Asset,Total Profit (BRL),Profit Margin (%),Trades Matched,Total Buy Volume,Total Sell Volume,Matched Volume,Unmatched Buy Volume,Unmatched Sell Volume,Avg Profit (BRL)');
  for (const [asset, result] of assetResults) {
    const s = result.summary;
    lines.push([
      csvVal(asset), csvVal(s.totalProfitBRL), csvVal(s.profitMargin), csvVal(result.trades.length),
      csvVal(s.totalBuyVolume), csvVal(s.totalSellVolume), csvVal(s.matchedVolume),
      csvVal(s.unmatchedBuyVolume), csvVal(s.unmatchedSellVolume), csvVal(s.averageProfit),
    ].join(','));
  }
  lines.push(`TOTAL,${csvVal(totalProfit)},,${csvVal(allTrades.length)}`);
  lines.push('');

  // Trades section with order IDs
  lines.push('=== TRADES ===');
  lines.push('Trade ID,Asset,Volume,Buy Cost (BRL),Sell Revenue (BRL),Profit (BRL),Profit (%),Time Span (ms),Strategy,Buy Order IDs,Buy Exchanges,Buy Timestamps,Buy Amounts,Buy Prices,Sell Order IDs,Sell Exchanges,Sell Timestamps,Sell Amounts,Sell Prices');

  for (const trade of allTrades) {
    const asset = getTradeAsset(trade);
    lines.push([
      csvVal(trade.id),
      csvVal(asset),
      csvVal(trade.volume),
      csvVal(trade.totalBuyCostBRL),
      csvVal(trade.totalSellRevenueBRL),
      csvVal(trade.profitBRL),
      csvVal(trade.profitPercentage),
      csvVal(trade.timeSpanMs),
      csvVal(trade.strategyTag ?? ''),
      csvVal(trade.buyOrders.map((o) => o.id).join(';')),
      csvVal(trade.buyOrders.map((o) => o.exchange ?? '').join(';')),
      csvVal(trade.buyOrders.map((o) => o.timestamp.toISOString()).join(';')),
      csvVal(trade.buyOrders.map((o) => o.usedAmount).join(';')),
      csvVal(trade.buyOrders.map((o) => o.price).join(';')),
      csvVal(trade.sellOrders.map((o) => o.id).join(';')),
      csvVal(trade.sellOrders.map((o) => o.exchange ?? '').join(';')),
      csvVal(trade.sellOrders.map((o) => o.timestamp.toISOString()).join(';')),
      csvVal(trade.sellOrders.map((o) => o.usedAmount).join(';')),
      csvVal(trade.sellOrders.map((o) => o.price).join(';')),
    ].join(','));
  }
  lines.push('');

  // Strategy breakdown
  if (Object.keys(strategyAgg).length > 0) {
    lines.push('=== BY STRATEGY ===');
    lines.push('Strategy,Profit (BRL),Trade Count,Avg Profit (BRL)');
    for (const [strategy, data] of Object.entries(strategyAgg)) {
      lines.push([
        csvVal(strategy), csvVal(data.profitBRL), csvVal(data.tradeCount),
        csvVal(data.profitBRL / data.tradeCount),
      ].join(','));
    }
    lines.push('');
  }

  // Warnings
  if (allWarnings.length > 0) {
    lines.push('=== WARNINGS ===');
    lines.push('Type,Severity,Message,Related Orders');
    for (const w of allWarnings) {
      lines.push([
        csvVal(w.type), csvVal(w.severity), csvVal(w.message),
        csvVal(w.relatedOrders?.join(';') ?? ''),
      ].join(','));
    }
  }

  return lines.join('\n');
}

// --- Main ---
function main(): void {
  const jsonPath = path.resolve(__dirname, 'cbtc.robots.cycles.execOrders.json');

  if (!fs.existsSync(jsonPath)) {
    console.error(`File not found: ${jsonPath}`);
    process.exit(1);
  }

  const rawData: CbtcExecOrder[] = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  console.log(`Loaded ${rawData.length} raw orders from CBTC\n`);

  // Filter only CLOSED orders
  const closedOrders = rawData.filter((o) => o.status === 'CLOSED');
  console.log(`Filtered to ${closedOrders.length} CLOSED orders\n`);

  // Show asset distribution
  const assetCounts: Record<string, number> = {};
  for (const o of closedOrders) {
    assetCounts[o.base] = (assetCounts[o.base] ?? 0) + 1;
  }
  console.log('Assets found:', Object.entries(assetCounts).map(([a, c]) => `${a}(${c})`).join(', '));

  // Convert to Order format
  const orders: Order[] = closedOrders.map(toOrder);

  // Group orders by asset
  const ordersByAsset = new Map<string, Order[]>();
  for (const order of orders) {
    const asset = order.asset.toUpperCase();
    const group = ordersByAsset.get(asset);
    if (group) {
      group.push(order);
    } else {
      ordersByAsset.set(asset, [order]);
    }
  }

  // Use a larger matching window since bot cycles can span several seconds
  const matchingWindowMs = parseInt(process.argv[2] ?? '', 10) || 10000;
  console.log(`\nUsing matching window: ${matchingWindowMs}ms\n`);

  const analyzer = new OrderProfitAnalyzer({
    matchingWindow: matchingWindowMs,
    groupByStrategy: true,
  });

  // Analyze per asset and collect all trades
  const allTrades: MatchedTrade[] = [];
  const assetResults = new Map<string, AnalysisResult>();
  let totalProfit = 0;

  // --- Print Per-Asset Summary ---
  console.log('════════════════════════════════════════════════');
  console.log('            SUMMARY PER ASSET');
  console.log('════════════════════════════════════════════════');

  for (const [asset, assetOrders] of ordersByAsset) {
    const result = analyzer.analyze(assetOrders);
    assetResults.set(asset, result);
    allTrades.push(...result.trades);
    totalProfit += result.summary.totalProfitBRL;
    printAssetSummary(asset, result);
  }

  console.log('\n  ────────────────────────────────────────');
  console.log(`  TOTAL PROFIT (all assets): ${formatBRL(totalProfit)}`);
  console.log(`  TOTAL TRADES MATCHED:      ${allTrades.length}`);
  console.log();

  // --- Print Strategy Breakdown (all assets combined) ---
  const strategyAgg: Record<string, { profitBRL: number; volume: number; tradeCount: number }> = {};
  for (const [, result] of assetResults) {
    if (result.byStrategy) {
      for (const [strategy, data] of Object.entries(result.byStrategy)) {
        const existing = strategyAgg[strategy];
        if (existing) {
          existing.profitBRL += data.profitBRL;
          existing.tradeCount += data.tradeCount;
        } else {
          strategyAgg[strategy] = { profitBRL: data.profitBRL, volume: data.volume, tradeCount: data.tradeCount };
        }
      }
    }
  }

  if (Object.keys(strategyAgg).length > 0) {
    console.log('════════════════════════════════════════════════');
    console.log('         BREAKDOWN BY STRATEGY (all assets)');
    console.log('════════════════════════════════════════════════');
    for (const [strategy, data] of Object.entries(strategyAgg)) {
      console.log(`\n  [${strategy.toUpperCase()}]`);
      console.log(`    Profit:        ${formatBRL(data.profitBRL)}`);
      console.log(`    Trades:        ${data.tradeCount}`);
      console.log(`    Avg Profit:    ${formatBRL(data.profitBRL / data.tradeCount)}`);
    }
    console.log();
  }

  // --- Print Top 10 Most Profitable Trades ---
  const sortedTrades = [...allTrades].sort((a, b) => b.profitBRL - a.profitBRL);
  const top10 = sortedTrades.slice(0, 10);

  console.log('════════════════════════════════════════════════');
  console.log('       TOP 10 MOST PROFITABLE TRADES');
  console.log('════════════════════════════════════════════════');
  top10.forEach((trade, i) => printTrade(trade, i + 1, 'Profit'));
  console.log();

  // --- Print Top 10 Worst Trades ---
  const worst10 = sortedTrades.slice(-10).reverse();
  const hasLosses = worst10.some((t) => t.profitBRL < 0);

  if (hasLosses) {
    console.log('════════════════════════════════════════════════');
    console.log('            TOP 10 WORST TRADES');
    console.log('════════════════════════════════════════════════');
    worst10
      .filter((t) => t.profitBRL < 0)
      .forEach((trade, i) => printTrade(trade, i + 1, 'Loss  '));
    console.log();
  }

  // --- Print Warnings Summary ---
  const allWarnings = [...assetResults.values()].flatMap((r) => r.warnings);
  if (allWarnings.length > 0) {
    const warningCounts: Record<string, number> = {};
    for (const w of allWarnings) {
      warningCounts[w.type] = (warningCounts[w.type] ?? 0) + 1;
    }

    console.log('════════════════════════════════════════════════');
    console.log('              WARNINGS SUMMARY');
    console.log('════════════════════════════════════════════════');
    for (const [type, count] of Object.entries(warningCounts)) {
      console.log(`  ${type}: ${count}`);
    }
    console.log(`  Total: ${allWarnings.length}`);
    console.log();
  }

  // --- Export CSV with full order details ---
  const csvPath = path.resolve(__dirname, 'cbtc-analysis-result.csv');
  const csv = buildCSV(allTrades, assetResults, totalProfit, strategyAgg, allWarnings);
  fs.writeFileSync(csvPath, csv, 'utf-8');
  console.log(`CSV exported to: ${csvPath}`);
}

main();
