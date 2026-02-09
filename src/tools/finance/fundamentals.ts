import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { callAlphaVantage } from './api.js';
import { formatToolResult } from '../types.js';

const FinancialStatementsInputSchema = z.object({
  ticker: z
    .string()
    .describe(
      "The stock ticker symbol to fetch financial statements for. For example, 'AAPL' for Apple."
    ),
  period: z
    .enum(['annual', 'quarterly'])
    .describe(
      "The reporting period for the financial statements. 'annual' for yearly, 'quarterly' for quarterly."
    ),
  limit: z
    .number()
    .default(10)
    .describe(
      'Maximum number of report periods to return (default: 10). Returns the most recent N periods based on the period type.'
    ),
});

/**
 * Alpha Vantage returns { annualReports: [...], quarterlyReports: [...] }
 * We select the appropriate array based on period and apply the limit.
 */
function extractReports(
  data: Record<string, unknown>,
  period: string,
  limit: number
): unknown[] {
  const key = period === 'annual' ? 'annualReports' : 'quarterlyReports';
  const reports = data[key];
  if (Array.isArray(reports)) {
    return reports.slice(0, limit);
  }
  return [];
}

export const getIncomeStatements = new DynamicStructuredTool({
  name: 'get_income_statements',
  description: `Fetches a company's income statements, detailing its revenues, expenses, net income, etc. over a reporting period. Useful for evaluating a company's profitability and operational efficiency.`,
  schema: FinancialStatementsInputSchema,
  func: async (input) => {
    const { data, url } = await callAlphaVantage('INCOME_STATEMENT', {
      symbol: input.ticker.toUpperCase(),
    });
    const reports = extractReports(data, input.period, input.limit);
    return formatToolResult(reports, [url]);
  },
});

export const getBalanceSheets = new DynamicStructuredTool({
  name: 'get_balance_sheets',
  description: `Retrieves a company's balance sheets, providing a snapshot of its assets, liabilities, shareholders' equity, etc. at a specific point in time. Useful for assessing a company's financial position.`,
  schema: FinancialStatementsInputSchema,
  func: async (input) => {
    const { data, url } = await callAlphaVantage('BALANCE_SHEET', {
      symbol: input.ticker.toUpperCase(),
    });
    const reports = extractReports(data, input.period, input.limit);
    return formatToolResult(reports, [url]);
  },
});

export const getCashFlowStatements = new DynamicStructuredTool({
  name: 'get_cash_flow_statements',
  description: `Retrieves a company's cash flow statements, showing how cash is generated and used across operating, investing, and financing activities. Useful for understanding a company's liquidity and solvency.`,
  schema: FinancialStatementsInputSchema,
  func: async (input) => {
    const { data, url } = await callAlphaVantage('CASH_FLOW', {
      symbol: input.ticker.toUpperCase(),
    });
    const reports = extractReports(data, input.period, input.limit);
    return formatToolResult(reports, [url]);
  },
});

export const getAllFinancialStatements = new DynamicStructuredTool({
  name: 'get_all_financial_statements',
  description: `Retrieves all three financial statements (income statements, balance sheets, and cash flow statements) for a company. Note: this makes 3 API calls to Alpha Vantage (which has a 25/day free tier limit), so use only when you truly need all three statements.`,
  schema: FinancialStatementsInputSchema,
  func: async (input) => {
    const symbol = input.ticker.toUpperCase();
    const [income, balance, cashflow] = await Promise.all([
      callAlphaVantage('INCOME_STATEMENT', { symbol }),
      callAlphaVantage('BALANCE_SHEET', { symbol }),
      callAlphaVantage('CASH_FLOW', { symbol }),
    ]);

    const urls = [income.url, balance.url, cashflow.url];
    const financials = {
      income_statements: extractReports(income.data, input.period, input.limit),
      balance_sheets: extractReports(balance.data, input.period, input.limit),
      cash_flow_statements: extractReports(cashflow.data, input.period, input.limit),
    };
    return formatToolResult(financials, urls);
  },
});
