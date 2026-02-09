import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const AnalystEstimatesInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch analyst estimates for. For example, 'AAPL' for Apple."
    ),
  period: z
    .enum(['annual', 'quarterly'])
    .default('annual')
    .describe("The period for the estimates, either 'annual' or 'quarterly'."),
});

/**
 * Finnhub /stock/eps-estimate returns:
 * { data: [{ epsAvg, epsHigh, epsLow, numberAnalysts, period, year, quarter }], freq, symbol }
 */
export const getAnalystEstimates = new DynamicStructuredTool({
  name: 'get_analyst_estimates',
  description: `Retrieves analyst estimates for a given company ticker, including metrics like estimated EPS. Useful for understanding consensus expectations, assessing future growth prospects, and performing valuation analysis.`,
  schema: AnalystEstimatesInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/stock/eps-estimate', {
      symbol: input.ticker.toUpperCase(),
      freq: input.period,
    });
    const estimates = (data.data as Array<Record<string, unknown>> | undefined) || [];
    const formatted = estimates.map((e) => ({
      period: e.period,
      year: e.year,
      quarter: e.quarter,
      eps_avg: e.epsAvg,
      eps_high: e.epsHigh,
      eps_low: e.epsLow,
      number_analysts: e.numberAnalysts,
    }));
    return formatToolResult(formatted, [url]);
  },
});
