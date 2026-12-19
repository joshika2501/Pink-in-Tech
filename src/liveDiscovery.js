import api from '@forge/api';
import {
  buildDiscoveryQuery,
  mergeDiscoveryResults,
  normalizeExaResults,
  normalizeTavilyResults,
  validateDiscoveryInput,
} from './liveDiscoveryCore.js';

const EXA_ENDPOINT = 'https://api.exa.ai/search';
const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const REQUEST_TIMEOUT_MS = 12000;
const MAX_RESULTS = 10;

function getProviderConfig(provider) {
  const env = process.env || {};
  if (provider === 'exa') {
    return env.EXA_API_KEY ? { provider, key: env.EXA_API_KEY } : null;
  }
  if (provider === 'tavily') {
    return env.TAVILY_API_KEY ? { provider, key: env.TAVILY_API_KEY } : null;
  }
  return null;
}

async function postJson(url, headers, body) {
  const response = await api.fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    // Do not return provider response bodies; they may contain sensitive diagnostics.
    throw new Error(`Search provider returned HTTP ${response.status}.`);
  }
  return response.json();
}

async function searchExa(query) {
  const config = getProviderConfig('exa');
  if (!config) throw new Error('Exa is not configured.');
  const payload = await postJson(
    EXA_ENDPOINT,
    { 'x-api-key': config.key },
    {
      query,
      type: 'auto',
      numResults: MAX_RESULTS,
      contents: { highlights: true },
    }
  );
  return normalizeExaResults(payload);
}

async function searchTavily(query) {
  const config = getProviderConfig('tavily');
  if (!config) throw new Error('Tavily is not configured.');
  const payload = await postJson(
    TAVILY_ENDPOINT,
    { Authorization: `Bearer ${config.key}` },
    {
      query,
      search_depth: 'basic',
      max_results: MAX_RESULTS,
      include_answer: false,
      include_raw_content: false,
    }
  );
  return normalizeTavilyResults(payload);
}

export async function searchLiveOpportunities(payload = {}) {
  const input = validateDiscoveryInput(payload);
  const query = buildDiscoveryQuery(input);
  const selected = input.provider === 'both'
    ? ['exa', 'tavily']
    : [input.provider];

  const settled = await Promise.allSettled(
    selected.map(provider => provider === 'exa'
      ? searchExa(query)
      : searchTavily(query))
  );

  const resultsByProvider = {};
  const errors = [];
  settled.forEach((entry, index) => {
    const provider = selected[index];
    if (entry.status === 'fulfilled') {
      resultsByProvider[provider] = entry.value;
    } else {
      const reason = String(entry.reason?.message || '');

errors.push({
  provider,
  message: reason.includes('not configured')
    ? 'Provider is not configured.'
    : 'Provider search failed.',
});
    }
  });

  const results = mergeDiscoveryResults(
    Object.values(resultsByProvider),
    15
  );

  if (results.length === 0 && errors.length > 0) {
    const configurationMissing = errors.every(item =>
      item.message.includes('not configured')
    );
    throw new Error(configurationMissing
      ? 'Live search is not configured. An administrator must configure the Exa and/or Tavily API key.'
      : 'Live search providers could not return results. Check provider configuration and try again.');
  }

  return {
    source: 'LIVE_WEB_DISCOVERY',
    query,
    provider: input.provider,
    providersUsed: Object.keys(resultsByProvider),
    count: results.length,
    status: 'DISCOVERED_UNVERIFIED',
    discoveredAt: new Date().toISOString(),
    partial: errors.length > 0,
    providerErrors: errors,
    message: results.length
      ? 'These are live web search results, not verified active opportunities. Open the original announcement and confirm eligibility, deadline, and application status before applying.'
      : 'No live search results were returned. Try a broader query.',
    results,
  };
}
