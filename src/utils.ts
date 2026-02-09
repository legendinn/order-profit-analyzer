import { Order, ValidationError } from './types';

/**
 * Generates a UUID v4 string
 */
export function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Validates a single order
 * @throws ValidationError if validation fails
 */
export function validateOrder(order: Order, index: number): void {
  if (!order.id || typeof order.id !== 'string') {
    throw new ValidationError(`Order at index ${index} has invalid id`, 'id', order.id);
  }

  if (order.type !== 'buy' && order.type !== 'sell') {
    throw new ValidationError(
      `Order ${order.id} has invalid type: ${String(order.type)}`,
      'type',
      order.type
    );
  }

  if (!order.asset || typeof order.asset !== 'string') {
    throw new ValidationError(`Order ${order.id} has invalid asset`, 'asset', order.asset);
  }

  if (typeof order.amount !== 'number' || order.amount <= 0 || !isFinite(order.amount)) {
    throw new ValidationError(
      `Order ${order.id} has invalid amount: ${order.amount}`,
      'amount',
      order.amount
    );
  }

  if (typeof order.price !== 'number' || order.price <= 0 || !isFinite(order.price)) {
    throw new ValidationError(
      `Order ${order.id} has invalid price: ${order.price}`,
      'price',
      order.price
    );
  }

  if (!(order.timestamp instanceof Date) || isNaN(order.timestamp.getTime())) {
    throw new ValidationError(
      `Order ${order.id} has invalid timestamp`,
      'timestamp',
      order.timestamp
    );
  }
}

/**
 * Validates an array of orders
 * @throws ValidationError if validation fails
 */
export function validateOrders(orders: Order[]): void {
  if (!Array.isArray(orders)) {
    throw new ValidationError('Orders must be an array', 'orders', orders);
  }

  orders.forEach((order, index) => {
    validateOrder(order, index);
  });

  // Check for duplicate IDs
  const ids = new Set<string>();
  for (const order of orders) {
    if (ids.has(order.id)) {
      throw new ValidationError(`Duplicate order ID found: ${order.id}`, 'id', order.id);
    }
    ids.add(order.id);
  }
}

/**
 * Groups orders by asset
 */
export function groupOrdersByAsset(orders: Order[]): Map<string, Order[]> {
  const groups = new Map<string, Order[]>();

  for (const order of orders) {
    const asset = order.asset.toUpperCase();
    const group = groups.get(asset);
    if (group) {
      group.push(order);
    } else {
      groups.set(asset, [order]);
    }
  }

  return groups;
}

/**
 * Groups orders by strategy tag
 */
export function groupOrdersByStrategy(orders: Order[]): Map<string | undefined, Order[]> {
  const groups = new Map<string | undefined, Order[]>();

  for (const order of orders) {
    const strategy = order.strategyTag;
    const group = groups.get(strategy);
    if (group) {
      group.push(order);
    } else {
      groups.set(strategy, [order]);
    }
  }

  return groups;
}

/**
 * Sorts orders by timestamp (ascending)
 */
export function sortOrdersByTimestamp(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

/**
 * Rounds a number to a specified number of decimal places
 */
export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Formats a number as BRL currency
 */
export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

/**
 * Formats a percentage value
 */
export function formatPercentage(value: number, decimals: number = 2): string {
  return `${roundTo(value, decimals)}%`;
}

/**
 * Formats a duration in milliseconds to a human-readable string
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${roundTo(ms / 1000, 2)}s`;
  }
  if (ms < 3600000) {
    return `${roundTo(ms / 60000, 2)}min`;
  }
  return `${roundTo(ms / 3600000, 2)}h`;
}

/**
 * Checks if two timestamps are within a given time window
 */
export function isWithinTimeWindow(
  timestamp1: Date,
  timestamp2: Date,
  windowMs: number
): boolean {
  return Math.abs(timestamp1.getTime() - timestamp2.getTime()) <= windowMs;
}

/**
 * Gets the time difference in milliseconds between two timestamps
 */
export function getTimeDifferenceMs(timestamp1: Date, timestamp2: Date): number {
  return Math.abs(timestamp1.getTime() - timestamp2.getTime());
}

/**
 * Escapes a string for CSV output
 */
export function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Converts a value to a CSV-safe string
 */
export function toCSVValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'number') {
    return value.toString();
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  return escapeCSV(String(value));
}

/**
 * Calculates safe division, returning 0 if divisor is 0
 */
export function safeDivide(numerator: number, denominator: number): number {
  if (denominator === 0) {
    return 0;
  }
  return numerator / denominator;
}

/**
 * Deep clones an object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

/**
 * Gets the minimum timestamp from an array of orders
 */
export function getMinTimestamp(orders: Order[]): Date | undefined {
  if (orders.length === 0) {
    return undefined;
  }
  return orders.reduce(
    (min, order) => (order.timestamp < min ? order.timestamp : min),
    orders[0]!.timestamp
  );
}

/**
 * Gets the maximum timestamp from an array of orders
 */
export function getMaxTimestamp(orders: Order[]): Date | undefined {
  if (orders.length === 0) {
    return undefined;
  }
  return orders.reduce(
    (max, order) => (order.timestamp > max ? order.timestamp : max),
    orders[0]!.timestamp
  );
}
