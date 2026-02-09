import { readCache, writeCache, describeRequest } from '../../utils/cache.js';
import { logger } from '../../utils/logger.js';

// ============================================================================
// Provider base URLs
// ============================================================================

const ALPHA_VANTAGE_BASE = 'https://www.alphavantage.co/query';
const FINNHUB_BASE = 'https://finnhub.io/api/v1';
const TWELVE_DATA_BASE = 'https://api.twelvedata.com';

// ============================================================================
// Shared types
// ============================================================================

export interface ApiResponse {
  data: Record<string, unknown>;
  url: string;
}

interface CallOptions {
  cacheable?: boolean;
}

// ============================================================================
// Generic fetch helper
// ============================================================================

async function fetchJson(
  url: string,
  label: string
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`API network error: ${label} — ${message}`);
    throw new Error(`API request failed for ${label}: ${message}`);
  }

  if (!response.ok) {
    const detail = `${response.status} ${response.statusText}`;
    logger.error(`API error: ${label} — ${detail}`);
    throw new Error(`API request failed: ${detail}`);
  }

  const data = await response.json().catch(() => {
    const detail = `invalid JSON (${response.status} ${response.statusText})`;
    logger.error(`API parse error: ${label} — ${detail}`);
    throw new Error(`API request failed: ${detail}`);
  });

  return data as Record<string, unknown>;
}

// ============================================================================
// Cache wrapper
// ============================================================================

async function withCache(
  endpoint: string,
  params: Record<string, string | number | string[] | undefined>,
  options: CallOptions | undefined,
  fetcher: () => Promise<ApiResponse>
): Promise<ApiResponse> {
  if (options?.cacheable) {
    const cached = readCache(endpoint, params);
    if (cached) return cached;
  }

  const result = await fetcher();

  if (options?.cacheable) {
    writeCache(endpoint, params, result.data, result.url);
  }
  return result;
}

// ============================================================================
// Alpha Vantage — financial statements & company overview
// Free tier: 25 requests/day, 5 requests/min
// Env: ALPHA_VANTAGE_API_KEY
// ============================================================================

export async function callAlphaVantage(
  functionName: string,
  params: Record<string, string | number | undefined>,
  options?: CallOptions
): Promise<ApiResponse> {
  const cacheEndpoint = `/alphavantage/${functionName}`;
  const cacheParams: Record<string, string | number | undefined> = { ...params, function: functionName };

  return withCache(cacheEndpoint, cacheParams, options, async () => {
    const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
    if (!apiKey) {
      logger.warn(`Alpha Vantage call without key: ${functionName}`);
    }

    const url = new URL(ALPHA_VANTAGE_BASE);
    url.searchParams.set('function', functionName);
    url.searchParams.set('apikey', apiKey || 'demo');

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    const label = describeRequest(cacheEndpoint, cacheParams);
    const data = await fetchJson(url.toString(), label);

    // Alpha Vantage returns errors inside the JSON body
    if (data['Error Message']) {
      throw new Error(`Alpha Vantage error: ${data['Error Message']}`);
    }
    if (data['Note']) {
      logger.warn(`Alpha Vantage rate limit note: ${data['Note']}`);
    }

    return { data, url: url.toString() };
  });
}

// ============================================================================
// Finnhub — quotes, company profile, metrics, news, insider trades, estimates
// Free tier: 60 requests/min, no daily limit
// Env: FINNHUB_API_KEY
// ============================================================================

export async function callFinnhub(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  options?: CallOptions
): Promise<ApiResponse> {
  const cacheEndpoint = `/finnhub${endpoint}`;

  return withCache(cacheEndpoint, params, options, async () => {
    const apiKey = process.env.FINNHUB_API_KEY;
    if (!apiKey) {
      logger.warn(`Finnhub call without key: ${endpoint}`);
    }

    const url = new URL(`${FINNHUB_BASE}${endpoint}`);
    url.searchParams.set('token', apiKey || '');

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    const label = describeRequest(cacheEndpoint, params);
    const data = await fetchJson(url.toString(), label);

    return { data, url: url.toString() };
  });
}

// ============================================================================
// Twelve Data — historical prices (stocks & crypto)
// Free tier: 8 credits/min, 800 credits/day (1 credit per time_series call)
// Env: TWELVE_DATA_API_KEY
// ============================================================================

export async function callTwelveData(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  options?: CallOptions
): Promise<ApiResponse> {
  const cacheEndpoint = `/twelvedata${endpoint}`;

  return withCache(cacheEndpoint, params, options, async () => {
    const apiKey = process.env.TWELVE_DATA_API_KEY;
    if (!apiKey) {
      logger.warn(`Twelve Data call without key: ${endpoint}`);
    }

    const url = new URL(`${TWELVE_DATA_BASE}${endpoint}`);
    url.searchParams.set('apikey', apiKey || '');

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    const label = describeRequest(cacheEndpoint, params);
    const data = await fetchJson(url.toString(), label);

    // Twelve Data returns errors in a status field
    if (data.status === 'error') {
      throw new Error(`Twelve Data error: ${data.message || 'Unknown error'}`);
    }

    return { data, url: url.toString() };
  });
}
