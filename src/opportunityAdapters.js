
import {
  XMLParser,
  XMLValidator,
} from 'fast-xml-parser';
// ==========================================
// PINK IN TECH - OPPORTUNITY SOURCE ADAPTERS
// ==========================================

const REQUEST_TIMEOUT_MS = 15000;
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_RECORDS_PER_SOURCE = 100;

const SUPPORTED_ADAPTERS = [
  'RSS',
  'ATOM',
  'JSON_API',
];

// ==========================================
// COMMON HELPERS
// ==========================================

function cleanText(value, maxLength = 2000) {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim().slice(0, maxLength);
  }

  if (typeof value === 'object') {
    if (value['#text'] !== undefined) {
      return cleanText(value['#text'], maxLength);
    }

    if (value.__cdata !== undefined) {
      return cleanText(value.__cdata, maxLength);
    }

    if (value.value !== undefined) {
      return cleanText(value.value, maxLength);
    }

    if (value.content !== undefined) {
      return cleanText(value.content, maxLength);
    }
  }

  return '';
}

function safeHttpsUrl(value) {
  try {
    const parsed = new URL(String(value ?? '').trim());

    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password
    ) {
      return '';
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

function asArray(value) {
  if (value === null || value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}
function enforceRecordLimit(records, format) {
  if (records.length > MAX_RECORDS_PER_SOURCE) {
    throw new Error(
      `${format} source returned ${records.length} records. ` +
      `The maximum allowed is ${MAX_RECORDS_PER_SOURCE}.`
    );
  }

  return records;
}
function normalizeCountryList(value) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[;,]/)
      : [];

  return [
    ...new Set(
      values
        .map(item => cleanText(item, 80))
        .filter(Boolean)
    ),
  ].slice(0, 100);
}

// ==========================================
// REQUEST VALIDATION
// ==========================================

function getSourceEndpoint(source) {
  const endpoint =
    source?.endpointUrl ||
    source?.feedUrl ||
    source?.apiUrl;

  const url = safeHttpsUrl(endpoint);

  if (!url) {
    throw new Error('A valid HTTPS source endpoint is required.');
  }

  return url;
}

// ==========================================
// SAFE HTTP FETCH
// ==========================================


async function fetchSourceContent(url, accept) {
  let response;

  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: accept,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw new Error('Source request timed out.');
    }

    throw new Error(
      `Unable to fetch source: ${error?.message || 'Network error.'}`
    );
  }

  if (!response.ok) {
    throw new Error(
      `Source returned HTTP ${response.status}.`
    );
  }

  const contentLength = Number(
    response.headers.get('content-length') || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_RESPONSE_BYTES
  ) {
    throw new Error('Source response exceeds the allowed size.');
  }

  if (!response.body) {
    throw new Error('Source response has no readable body.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let totalBytes = 0;
  let content = '';

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error(
          'Source response exceeds the allowed size.'
        );
      }

      content += decoder.decode(value, { stream: true });
    }

    content += decoder.decode();
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancellation errors.
    }

    throw error;
  } finally {
    reader.releaseLock();
  }

  if (!content.trim()) {
    throw new Error('Source returned an empty response.');
  }

  return content;
}

// ==========================================
// XML PARSER
// ==========================================

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
  processEntities: false,
});

function parseXml(content) {
  // Reject document type and entity declarations.
  if (/<!DOCTYPE|<!ENTITY/i.test(content)) {
    throw new Error(
      'XML document type and entity declarations are not allowed.'
    );
  }

  const validation = XMLValidator.validate(content);

  if (validation !== true) {
    throw new Error('XML feed is not well-formed.');
  }

  try {
    return xmlParser.parse(content);
  } catch {
    throw new Error('Unable to parse the XML feed.');
  }
}
// ==========================================
// RSS AND ATOM FIELD HELPERS
// ==========================================

function getAtomLink(link) {
  const links = asArray(link);

  const alternate = links.find(item =>
    item &&
    typeof item === 'object' &&
    (!item['@_rel'] || item['@_rel'] === 'alternate') &&
    item['@_href']
  );

  if (alternate) {
    return alternate['@_href'];
  }

  const first = links[0];

  if (typeof first === 'string') {
    return first;
  }

  return first?.['@_href'] || '';
}

function getXmlDescription(record) {
  return (
    record['content:encoded'] ||
    record.description ||
    record.summary ||
    record.content ||
    ''
  );
}

function normalizeXmlRecord(record, source, format) {
  if (!record || typeof record !== 'object') {
    return null;
  }

  const title = cleanText(record.title, 250);

  const organization = cleanText(
    source.organizationName || source.name,
    200
  );

  const rawLink = format === 'ATOM'
    ? getAtomLink(record.link)
    : cleanText(record.link, 1000);

  const applicationUrl = safeHttpsUrl(rawLink);

  if (!title || !organization || !applicationUrl) {
    return null;
  }

  const rawCategory = record.category;

  const category = Array.isArray(rawCategory)
    ? cleanText(rawCategory[0], 60)
    : cleanText(rawCategory, 60);

  return {
    sourceListingId: cleanText(
      record.guid || record.id,
      200
    ),

    title,
    organization,
    category,

    description: cleanText(
      getXmlDescription(record),
      2000
    ),

    applicationUrl,

    publishedAt: cleanText(
      record.pubDate ||
      record.published ||
      record.updated,
      50
    ),

    deadline: '',
    mode: '',
    country: '',
    opportunityScope: 'UNSPECIFIED',
    eligibleCountries: [],
    eligibleCountriesStatus: 'NOT_SPECIFIED',
    eligibility: '',
  };
}

// ==========================================
// RSS ADAPTER
// ==========================================

export async function fetchRssFeed(source) {
  const endpoint = getSourceEndpoint(source);

  const content = await fetchSourceContent(
    endpoint,
    'application/rss+xml, application/xml, text/xml'
  );

  const parsed = parseXml(content);

  const records =
    parsed?.rss?.channel?.item ||
    parsed?.channel?.item;

  if (!records) {
    throw new Error('RSS feed does not contain channel items.');
  }

const items = enforceRecordLimit(
  asArray(records),
  'RSS'
);

return items
  .map(item => normalizeXmlRecord(item, source, 'RSS'))
  .filter(Boolean);
}

// ==========================================
// ATOM ADAPTER
// ==========================================

export async function fetchAtomFeed(source) {
  const endpoint = getSourceEndpoint(source);

  const content = await fetchSourceContent(
    endpoint,
    'application/atom+xml, application/xml, text/xml'
  );

  const parsed = parseXml(content);

  const records = parsed?.feed?.entry;

  if (!records) {
    throw new Error('Atom feed does not contain entries.');
  }

  const items = enforceRecordLimit(
  asArray(records),
  'ATOM'
);

return items
  .map(item => normalizeXmlRecord(item, source, 'ATOM'))
  .filter(Boolean);
}

// ==========================================
// JSON FIELD MAPPING
// ==========================================

function getNestedValue(object, path) {
  if (!path || typeof path !== 'string') {
    return undefined;
  }

  const parts = path.split('.');

  if (
    parts.length > 10 ||
    parts.some(part =>
      !part ||
      ['__proto__', 'prototype', 'constructor'].includes(part)
    )
  ) {
    return undefined;
  }

  let current = object;

  for (const part of parts) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== 'object'
    ) {
      return undefined;
    }

    current = current[part];
  }

  return current;
}

function mapJsonRecord(record, source) {
  if (!record || typeof record !== 'object') {
    return null;
  }

  const mapping = source.fieldMapping || {};

  const getField = (field, fallback) => {
    const path = mapping[field] || fallback;
    return getNestedValue(record, path);
  };

  const title = cleanText(
    getField('title', 'title'),
    250
  );

  const organization = cleanText(
    getField('organization', 'organization'),
    200
  ) || cleanText(source.organizationName || source.name, 200);

  const applicationUrl = safeHttpsUrl(
    getField('applicationUrl', 'applicationUrl')
  );

  if (!title || !organization || !applicationUrl) {
    return null;
  }

  return {
    sourceListingId: cleanText(
      getField('sourceListingId', 'id'),
      200
    ),

    title,
    organization,

    category: cleanText(
      getField('category', 'category'),
      60
    ),

    description: cleanText(
      getField('description', 'description'),
      2000
    ),

    applicationUrl,

    publishedAt: cleanText(
      getField('publishedAt', 'publishedAt'),
      50
    ),

    deadline: cleanText(
      getField('deadline', 'deadline'),
      100
    ),

    mode: cleanText(
      getField('mode', 'mode'),
      50
    ),

    country: cleanText(
      getField('country', 'country'),
      100
    ),
    opportunityScope: cleanText(
      getField('opportunityScope', 'opportunityScope'),
      30
    ).toUpperCase(),

    eligibleCountries: normalizeCountryList(
      getField('eligibleCountries', 'eligibleCountries')
    ),

    eligibleCountriesStatus: normalizeCountryList(
      getField('eligibleCountries', 'eligibleCountries')
    ).length > 0
      ? 'SPECIFIED'
      : 'NOT_SPECIFIED',

    eligibility: cleanText(
      getField('eligibility', 'eligibility'),
      1000
    ),

    genderEligibility: cleanText(
      getField('genderEligibility', 'genderEligibility'),
      50
    ),
  };
}

// ==========================================
// JSON API ADAPTER
// ==========================================

export async function fetchJsonApi(source) {
  const endpoint = getSourceEndpoint(source);

  const content = await fetchSourceContent(
    endpoint,
    'application/json'
  );

  let parsed;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('JSON API returned invalid JSON.');
  }

  const itemsPath = source.itemsPath || 'items';

  const records = Array.isArray(parsed)
    ? parsed
    : getNestedValue(parsed, itemsPath);

  if (!Array.isArray(records)) {
    throw new Error(
      `JSON API must return an array at "${itemsPath}".`
    );
  }

const items = enforceRecordLimit(
  records,
  'JSON API'
);

return items
  .map(record => mapJsonRecord(record, source))
  .filter(Boolean);
}

// ==========================================
// ADAPTER REGISTRY
// ==========================================

const ADAPTERS = {
  RSS: fetchRssFeed,
  ATOM: fetchAtomFeed,
  JSON_API: fetchJsonApi,
};

// ==========================================
// PUBLIC SOURCE FETCH FUNCTION
// ==========================================

export async function fetchSourceRecords(source) {
  if (!source || typeof source !== 'object') {
    throw new Error('A valid source configuration is required.');
  }

  const adapterType = String(
    source.adapterType || ''
  ).trim().toUpperCase();

  if (!SUPPORTED_ADAPTERS.includes(adapterType)) {
    throw new Error(
      `Unsupported source adapter: ${adapterType || 'Not specified'}.`
    );
  }

  const adapter = ADAPTERS[adapterType];

  const records = await adapter(source);

  return records;
}
