import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const InsiderTradesInputSchema = z.object({
  ticker: z
    .string()
    .describe("The stock ticker symbol to fetch insider trades for. For example, 'AAPL' for Apple."),
  limit: z
    .number()
    .default(100)
    .describe('Maximum number of insider trades to return (default: 100).'),
});

/**
 * Finnhub /stock/insider-transactions returns:
 * { data: [{ name, share, change, filingDate, transactionDate, transactionPrice, transactionCode }], symbol }
 */
export const getInsiderTrades = new DynamicStructuredTool({
  name: 'get_insider_trades',
  description: `Retrieves insider trading transactions for a given company ticker. Insider trades include purchases and sales of company stock by executives, directors, and other insiders. This data is sourced from SEC Form 4 filings.`,
  schema: InsiderTradesInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/stock/insider-transactions', {
      symbol: input.ticker.toUpperCase(),
    });
    const trades = (data.data as Array<Record<string, unknown>> | undefined) || [];
    const limitedTrades = trades.slice(0, input.limit).map((t) => ({
      name: t.name,
      shares: t.share,
      change: t.change,
      filing_date: t.filingDate,
      transaction_date: t.transactionDate,
      transaction_price: t.transactionPrice,
      transaction_code: t.transactionCode,
    }));
    return formatToolResult(limitedTrades, [url]);
  },
});
