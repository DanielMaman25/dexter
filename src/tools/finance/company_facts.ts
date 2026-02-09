import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callFinnhub } from './api.js';
import { formatToolResult } from '../types.js';

const CompanyFactsInputSchema = z.object({
  ticker: z
    .string()
    .describe("The stock ticker symbol to fetch company facts for. For example, 'AAPL' for Apple."),
});

/**
 * Finnhub /stock/profile2 returns:
 * { country, currency, exchange, ipo, marketCapitalization, name, phone,
 *   shareOutstanding, ticker, weburl, logo, finnhubIndustry }
 */
export const getCompanyFacts = new DynamicStructuredTool({
  name: 'get_company_facts',
  description: `Retrieves company facts and metadata for a given ticker, including sector, industry, market cap, number of employees, listing date, exchange, location, website. Useful for getting an overview of a company's profile and basic information.`,
  schema: CompanyFactsInputSchema,
  func: async (input) => {
    const { data, url } = await callFinnhub('/stock/profile2', {
      symbol: input.ticker.toUpperCase(),
    });
    const facts = {
      ticker: data.ticker || input.ticker.toUpperCase(),
      name: data.name,
      country: data.country,
      currency: data.currency,
      exchange: data.exchange,
      ipo_date: data.ipo,
      market_capitalization: data.marketCapitalization,
      shares_outstanding: data.shareOutstanding,
      industry: data.finnhubIndustry,
      website: data.weburl,
      phone: data.phone,
      logo: data.logo,
    };
    return formatToolResult(facts, [url]);
  },
});
