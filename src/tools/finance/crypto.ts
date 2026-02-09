import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callTwelveData, callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const CryptoPriceSnapshotInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The crypto ticker symbol to fetch the price snapshot for. Use format like 'BTC/USD' for Bitcoin in USD, 'ETH/USD' for Ethereum."
    ),
});

/**
 * Twelve Data /quote endpoint for crypto.
 * Symbols use slash format: BTC/USD, ETH/USD, etc.
 */
export const getCryptoPriceSnapshot = new DynamicStructuredTool({
  name: 'get_crypto_price_snapshot',
  description: `Fetches the most recent price snapshot for a specific cryptocurrency, including the latest price, trading volume, and other open, high, low, and close price data. Ticker format: use 'BTC/USD' for Bitcoin in USD, 'ETH/USD' for Ethereum, etc.`,
  schema: CryptoPriceSnapshotInputSchema,
  func: async (input) => {
    // Normalize: BTC-USD → BTC/USD for Twelve Data
    const symbol = input.ticker.replace('-', '/').toUpperCase();
    const { data, url } = await callTwelveData('/quote', { symbol });
    const snapshot = {
      ticker: symbol,
      name: data.name,
      price: data.close ? parseFloat(data.close as string) : null,
      open: data.open ? parseFloat(data.open as string) : null,
      high: data.high ? parseFloat(data.high as string) : null,
      low: data.low ? parseFloat(data.low as string) : null,
      previous_close: data.previous_close ? parseFloat(data.previous_close as string) : null,
      volume: data.volume ? parseInt(data.volume as string, 10) : null,
      change: data.change ? parseFloat(data.change as string) : null,
      percent_change: data.percent_change ? parseFloat(data.percent_change as string) : null,
      datetime: data.datetime,
    };
    return formatToolResult(snapshot, [url]);
  },
});

const CryptoPricesInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The crypto ticker symbol to fetch aggregated prices for. Use format like 'BTC/USD' for Bitcoin in USD."
    ),
  interval: z
    .enum(['1min', '5min', '15min', '1day', '1week', '1month'])
    .default('1day')
    .describe("The time interval for price data. Defaults to '1day'."),
  start_date: z.string().describe('Start date in YYYY-MM-DD format. Required.'),
  end_date: z.string().describe('End date in YYYY-MM-DD format. Required.'),
});

/**
 * Twelve Data /time_series for crypto historical prices.
 */
export const getCryptoPrices = new DynamicStructuredTool({
  name: 'get_crypto_prices',
  description: `Retrieves historical price data for a cryptocurrency over a specified date range, including open, high, low, close prices, and volume. Ticker format: use 'BTC/USD' for Bitcoin in USD, 'ETH/USD' for Ethereum, etc.`,
  schema: CryptoPricesInputSchema,
  func: async (input) => {
    // Normalize: BTC-USD → BTC/USD for Twelve Data
    const symbol = input.ticker.replace('-', '/').toUpperCase();
    const params: Record<string, string | number | undefined> = {
      symbol,
      interval: input.interval,
      start_date: input.start_date,
      end_date: input.end_date,
      outputsize: 5000,
    };
    // Cache when the date window is fully closed
    const endDate = new Date(input.end_date + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { data, url } = await callTwelveData('/time_series', params, { cacheable: endDate < today });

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

/**
 * Finnhub /crypto/symbol returns available crypto symbols for an exchange.
 */
export const getCryptoTickers = new DynamicStructuredTool({
  name: 'get_available_crypto_tickers',
  description: `Retrieves the list of available cryptocurrency tickers that can be used with the crypto price tools. Returns symbols from major exchanges.`,
  schema: z.object({}),
  func: async () => {
    // Finnhub requires an exchange param; use 'binance' as the most common default
    const { data, url } = await callFinnhub('/crypto/symbol', { exchange: 'binance' });
    const symbols = Array.isArray(data)
      ? (data as Array<Record<string, unknown>>).map((s) => ({
          symbol: s.symbol,
          description: s.description,
          display_symbol: s.displaySymbol,
        }))
      : [];
    return formatToolResult(symbols, [url]);
  },
});
