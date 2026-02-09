import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const NewsInputSchema = z.object({
  ticker: z
    .string()
    .describe("The stock ticker symbol to fetch news for. For example, 'AAPL' for Apple."),
  start_date: z
    .string()
    .optional()
    .describe('The start date to fetch news from (YYYY-MM-DD).'),
  end_date: z.string().optional().describe('The end date to fetch news to (YYYY-MM-DD).'),
  limit: z
    .number()
    .default(10)
    .describe('The number of news articles to retrieve. Max is 100.'),
});

/**
 * Finnhub /company-news requires from and to dates.
 * Returns array of { category, datetime, headline, id, image, related, source, summary, url }
 */
export const getNews = new DynamicStructuredTool({
  name: 'get_news',
  description: `Retrieves recent news articles for a given company ticker, covering financial announcements, market trends, and other significant events. Useful for staying up-to-date with market-moving information and investor sentiment.`,
  schema: NewsInputSchema,
  func: async (input) => {
    // Default date range: last 7 days if not specified
    const now = new Date();
    const defaultEnd = now.toISOString().split('T')[0];
    const defaultStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    const params: Record<string, string | number | undefined> = {
      symbol: input.ticker.toUpperCase(),
      from: input.start_date || defaultStart,
      to: input.end_date || defaultEnd,
    };
    const { data, url } = await callFinnhub('/company-news', params);

    // Finnhub returns an array directly — our callFinnhub wraps it in data
    let articles: Array<Record<string, unknown>> = [];
    if (Array.isArray(data)) {
      articles = data as Array<Record<string, unknown>>;
    }

    // Apply limit and normalize
    const limitedArticles = articles.slice(0, input.limit).map((a) => ({
      headline: a.headline,
      summary: a.summary,
      source: a.source,
      url: a.url,
      datetime: a.datetime ? new Date((a.datetime as number) * 1000).toISOString() : null,
      category: a.category,
    }));
    return formatToolResult(limitedArticles, [url]);
  },
});
