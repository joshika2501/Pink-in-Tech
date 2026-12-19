
// Pure helpers for live web discovery.
// No Forge or network dependencies.

export const DISCOVERY_STATUS = 'DISCOVERED_UNVERIFIED';

export const SEARCH_PROVIDERS = Object.freeze([
  'exa',
  'tavily',
  'both',
]);

export function validateDiscoveryInput(payload = {}) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new Error('A valid search input object is required.');
  }

  const query = String(payload.query ?? '')
    .trim()
    .replace(/\s+/g, ' ');

  const category = String(payload.category ?? '').trim();
  const country = String(payload.country ?? '').trim();

  const provider = String(payload.provider ?? 'both')
    .trim()
    .toLowerCase();

  if (!query) {
    throw new Error('A search query is required.');
  }

  if (query.length > 300) {
    throw new Error('Search query must be 300 characters or fewer.');
  }

  if (category.length > 60) {
    throw new Error('Category must be 60 characters or fewer.');
  }

  if (country.length > 80) {
    throw new Error('Country must be 80 characters or fewer.');
  }

  if (!SEARCH_PROVIDERS.includes(provider)) {
    throw new Error('Provider must be exa, tavily, or both.');
  }

  return {
    query,
    category,
    country,
    provider,
  };
}

export function buildDiscoveryQuery(input) {
  const parts = [input.query];

  if (input.category) {
    parts.push(input.category);
  }

  if (input.country) {
    parts.push(input.country);
  }

  parts.push('official opportunity announcement or application page');

  return parts.join(' ');
}

// Only secure HTTPS URLs are accepted.
// Embedded credentials and unsupported URL schemes are rejected.
function safeHttpUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim());

    if (
      url.protocol !== 'https:' ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    url.hash = '';

    return url.toString();
  } catch {
    return null;
  }
}

function cleanText(value, maxLength = 1200) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function normalizeExaResults(
  payload,
  discoveredAt = new Date().toISOString()
) {
  const rows = Array.isArray(payload?.results)
    ? payload.results
    : [];

  return rows
    .map(row => {
      const url = safeHttpUrl(row?.url);

      if (!url) {
        return null;
      }

      const highlights = Array.isArray(row?.highlights)
        ? row.highlights.join(' ')
        : '';

      return {
        id: `live-${hash(`${url}|exa`)}`,
        title:
          cleanText(row?.title, 240) ||
          'Untitled search result',
        url,
        snippet: cleanText(
          highlights || row?.text || '',
          700
        ),
        publishedAt:
          cleanText(
            row?.publishedDate ||
            row?.published_date ||
            '',
            80
          ) || null,
        author:
          cleanText(row?.author || '', 120) || null,
        provider: 'exa',
        status: DISCOVERY_STATUS,
        discoveredAt,
      };
    })
    .filter(Boolean);
}

export function normalizeTavilyResults(
  payload,
  discoveredAt = new Date().toISOString()
) {
  const rows = Array.isArray(payload?.results)
    ? payload.results
    : [];

  return rows
    .map(row => {
      const url = safeHttpUrl(row?.url);

      if (!url) {
        return null;
      }

      const score =
        typeof row?.score === 'number' &&
        Number.isFinite(row.score)
          ? row.score
          : null;

      return {
        id: `live-${hash(`${url}|tavily`)}`,
        title:
          cleanText(row?.title, 240) ||
          'Untitled search result',
        url,
        snippet: cleanText(row?.content || '', 700),
        publishedAt:
          cleanText(
            row?.published_date ||
            row?.publishedDate ||
            '',
            80
          ) || null,
        author: null,
        provider: 'tavily',
        score,
        status: DISCOVERY_STATUS,
        discoveredAt,
      };
    })
    .filter(Boolean);
}

export function mergeDiscoveryResults(
  resultGroups,
  limit = 15
) {
  const byUrl = new Map();

  for (const result of resultGroups.flat()) {
    const key = canonicalUrl(result.url);

    if (!key) {
      continue;
    }

    const previous = byUrl.get(key);

    if (!previous) {
      byUrl.set(key, result);
      continue;
    }

    const providers = [
      ...new Set([
        ...(previous.providers || [previous.provider]),
        result.provider,
      ]),
    ];

    const richer =
      (result.snippet?.length || 0) >
      (previous.snippet?.length || 0)
        ? { ...previous, ...result }
        : previous;

    byUrl.set(key, {
      ...richer,
      providers,
      provider:
        providers.length > 1
          ? 'exa+tavily'
          : richer.provider,
      status: DISCOVERY_STATUS,
    });
  }

  return [...byUrl.values()].slice(0, limit);
}

function canonicalUrl(value) {
  const safe = safeHttpUrl(value);

  if (!safe) {
    return null;
  }

  const url = new URL(safe);

  url.hostname = url.hostname.toLowerCase();

  if (url.pathname.length > 1) {
    url.pathname = url.pathname.replace(/\/+$/, '');
  }

  return url.toString();
}

function hash(value) {
  // Deterministic non-cryptographic ID.
  // Never use this ID for authentication or authorization.
  let result = 2166136261;

  for (let i = 0; i < value.length; i += 1) {
    result ^= value.charCodeAt(i);
    result = Math.imul(result, 16777619);
  }

  return (result >>> 0).toString(36);
}
