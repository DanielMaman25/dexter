import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const KeyRatiosSnapshotInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch key ratios snapshot for. For example, 'AAPL' for Apple."
    ),
});

/**
 * Finnhub /stock/metric endpoint returns:
 * { metric: { peBasicExclExtraTTM, marketCapitalization, dividendYieldIndicatedAnnual, ... }, series: { annual: {...} } }
 */
export const getKeyRatiosSnapshot = new DynamicStructuredTool({
  name: 'get_key_ratios_snapshot',
  description: `Fetches a snapshot of the most current key ratios for a company, including key indicators like market capitalization, P/E ratio, and dividend yield. Useful for a quick overview of a company's financial health.`,
  schema: KeyRatiosSnapshotInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/stock/metric', {
      symbol: input.ticker.toUpperCase(),
      metric: 'all',
    });
    const metric = (data.metric as Record<string, unknown>) || {};
    const snapshot = {
      ticker: input.ticker.toUpperCase(),
      market_capitalization: metric.marketCapitalization,
      pe_ratio: metric.peBasicExclExtraTTM,
      pe_ttm: metric.peTTM,
      eps_ttm: metric.epsBasicExclExtraItemsTTM,
      dividend_yield: metric.dividendYieldIndicatedAnnual,
      price_to_book: metric.pbAnnual,
      price_to_sales_ttm: metric.psAnnual,
      beta: metric.beta,
      '52_week_high': metric['52WeekHigh'],
      '52_week_low': metric['52WeekLow'],
      '52_week_high_date': metric['52WeekHighDate'],
      '52_week_low_date': metric['52WeekLowDate'],
      revenue_per_share_ttm: metric.revenuePerShareTTM,
      net_profit_margin_ttm: metric.netProfitMarginTTM,
      operating_margin_ttm: metric.operatingMarginTTM,
      gross_margin_ttm: metric.grossMarginTTM,
      roe_ttm: metric.roeTTM,
      roa_ttm: metric.roaTTM,
      current_ratio: metric.currentRatioAnnual,
      debt_to_equity: metric.totalDebtToEquityAnnual,
      free_cash_flow_per_share_ttm: metric.freeCashFlowPerShareTTM,
      ev_to_ebitda: metric['enterpriseValue/ebitdaTTM'],
    };
    return formatToolResult(snapshot, [url]);
  },
});

const KeyRatiosInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch key ratios for. For example, 'AAPL' for Apple."
    ),
  period: z
    .enum(['annual', 'quarterly'])
    .default('annual')
    .describe(
      "The reporting period. 'annual' for yearly, 'quarterly' for quarterly."
    ),
  limit: z
    .number()
    .default(4)
    .describe('The number of past periods to retrieve.'),
});

/**
 * Finnhub /stock/metric also returns series data under the 'series' key.
 * series.annual contains historical metrics like currentRatio, netMargin, etc.
 */
export const getKeyRatios = new DynamicStructuredTool({
  name: 'get_key_ratios',
  description: `Retrieves historical key ratios for a company, such as current ratio, net margin, and other financial metrics over time. Useful for trend analysis and historical performance evaluation.`,
  schema: KeyRatiosInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/stock/metric', {
      symbol: input.ticker.toUpperCase(),
      metric: 'all',
    });

    const series = (data.series as Record<string, Record<string, unknown[]>> | undefined) || {};
    const periodData = series[input.period] || {};

    // Trim each metric series to the requested limit
    const trimmedSeries: Record<string, unknown[]> = {};
    for (const [metricName, values] of Object.entries(periodData)) {
      if (Array.isArray(values)) {
        trimmedSeries[metricName] = values.slice(0, input.limit);
      }
    }

    return formatToolResult(
      { ticker: input.ticker.toUpperCase(), period: input.period, metrics: trimmedSeries },
      [url]
    );
  },
});
