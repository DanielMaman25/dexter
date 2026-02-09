import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub, callTwelveData } from './api.js';
import { formatToolResult } from '../types.js';

const PriceSnapshotInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch the price snapshot for. For example, 'AAPL' for Apple."
    ),
});

/**
 * Finnhub /quote endpoint returns:
 * { c: current, d: change, dp: percent_change, h: high, l: low, o: open, pc: prev_close, t: timestamp }
 */
export const getPriceSnapshot = new DynamicStructuredTool({
  name: 'get_price_snapshot',
  description: `Fetches the most recent price snapshot for a specific stock ticker, including the latest price, trading volume, and other open, high, low, and close price data.`,
  schema: PriceSnapshotInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/quote', { symbol: input.ticker.toUpperCase() });
    const snapshot = {
      ticker: input.ticker.toUpperCase(),
      price: data.c,
      open: data.o,
      high: data.h,
      low: data.l,
      previous_close: data.pc,
      change: data.d,
      percent_change: data.dp,
      timestamp: data.t,
    };
    return formatToolResult(snapshot, [url]);
  },
});

const PricesInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch aggregated prices for. For example, 'AAPL' for Apple."
    ),
  interval: z
    .enum(['1min', '5min', '15min', '1day', '1week', '1month'])
    .default('1day')
    .describe("The time interval for price data. Defaults to '1day'. Options: 1min, 5min, 15min, 1day, 1week, 1month."),
  start_date: z.string().describe('Start date in YYYY-MM-DD format. Must be in past. Required.'),
  end_date: z.string().describe('End date in YYYY-MM-DD format. Must be today or in the past. Required.'),
});

/**
 * Twelve Data /time_series endpoint returns:
 * { meta: {...}, values: [{ datetime, open, high, low, close, volume }] }
 */
export const getPrices = new DynamicStructuredTool({
  name: 'get_prices',
  description: `Retrieves historical price data for a stock over a specified date range, including open, high, low, close prices, and volume.`,
  schema: PricesInputSchema,
  func: async (input) => {
    const params: Record<string, string | number | undefined> = {
      symbol: input.ticker.toUpperCase(),
      interval: input.interval,
      start_date: input.start_date,
      end_date: input.end_date,
      outputsize: 5000,
    };
    // Cache when the date window is fully closed (OHLCV data is final)
    const endDate = new Date(input.end_date + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { data, url } = await callTwelveData('/time_series', params, { cacheable: endDate < today });

    // Normalize Twelve Data response to match expected format
    const values = (data.values as Array<Record<string, string>> | undefined) || [];
    const prices = values.map((v) => ({
      date: v.datetime,
      open: parseFloat(v.open),
      high: parseFloat(v.high),
      low: parseFloat(v.low),
      close: parseFloat(v.close),
      volume: parseInt(v.volume, 10),
    }));
    return formatToolResult(prices, [url]);
  },
});
