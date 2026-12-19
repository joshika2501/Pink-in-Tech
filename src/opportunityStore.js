
import { kvs, WhereConditions } from '@forge/kvs';

// ==========================================
// PINK IN TECH - OPPORTUNITY STORAGE
// ==========================================

const PREFIX = 'pink-in-tech:';

export const STORAGE_PREFIXES = {
  SOURCES: `${PREFIX}source:`,
  OPPORTUNITIES: `${PREFIX}opportunity:`,
  SYNC_STATE: `${PREFIX}sync:`,
  SOURCE_LINKS: `${PREFIX}source-link:`,
};

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

// ==========================================
// KEY HELPERS
// ==========================================

function validateId(id) {
  const safeId = String(id ?? '').trim();

  if (!safeId || safeId.length > 250) {
    throw new Error('A valid record ID is required.');
  }

  return safeId;
}

function createKey(prefix, id) {
  return `${prefix}${encodeURIComponent(validateId(id))}`;
}

function createLinkKey(sourceId, opportunityId) {
  const safeSourceId = encodeURIComponent(validateId(sourceId));
  const safeOpportunityId = encodeURIComponent(validateId(opportunityId));

  return `${STORAGE_PREFIXES.SOURCE_LINKS}${safeSourceId}:${safeOpportunityId}`;
}

function validateRecord(record) {
  if (
    !record ||
    typeof record !== 'object' ||
    Array.isArray(record)
  ) {
    throw new Error('Storage record must be an object.');
  }
}

// ==========================================
// GENERIC RECORD OPERATIONS
// ==========================================

async function getRecord(prefix, id) {
  const key = createKey(prefix, id);
  return await kvs.get(key);
}

async function saveRecord(prefix, id, record) {
  validateRecord(record);

  const safeId = validateId(id);
  const key = createKey(prefix, safeId);

  // Preserve original creation timestamp.
  const existing = await kvs.get(key);

  const now = new Date().toISOString();

  const value = {
    ...record,
    id: safeId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  await kvs.set(key, value);

  return value;
}

async function deleteRecord(prefix, id) {
  const key = createKey(prefix, id);

  await kvs.delete(key);

  return {
    success: true,
    id: String(id),
  };
}

// ==========================================
// PAGINATED RECORD RETRIEVAL
// ==========================================

async function getRecordsByPrefix(prefix) {
  const records = [];

  let cursor;
  const seenCursors = new Set();

  for (let page = 0; page < MAX_PAGES; page += 1) {
    let query = kvs
      .query()
      .where('key', WhereConditions.beginsWith(prefix))
      .limit(PAGE_SIZE);

    if (cursor) {
      query = query.cursor(cursor);
    }

    const result = await query.getMany();

    const items = result?.results || [];

    for (const item of items) {
      if (item && item.value) {
        records.push(item.value);
      }
    }

    const nextCursor = result?.nextCursor;

    if (!nextCursor) {
      return records;
    }

    // Prevent repeated cursor loops.
    if (seenCursors.has(nextCursor)) {
      throw new Error(
        'Pagination stopped because a repeated cursor was detected.'
      );
    }

    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  throw new Error(
    `Storage pagination exceeded the safety limit of ${MAX_PAGES} pages.`
  );
}

// ==========================================
// SOURCE CONFIGURATION STORAGE
// ==========================================

export async function saveSource(source) {
  validateRecord(source);

  return saveRecord(
    STORAGE_PREFIXES.SOURCES,
    source.id,
    source
  );
}

export async function getSource(sourceId) {
  return getRecord(
    STORAGE_PREFIXES.SOURCES,
    sourceId
  );
}

export async function getAllSources() {
  return getRecordsByPrefix(
    STORAGE_PREFIXES.SOURCES
  );
}

export async function deleteSource(sourceId) {
  return deleteRecord(
    STORAGE_PREFIXES.SOURCES,
    sourceId
  );
}

// ==========================================
// OPPORTUNITY STORAGE
// ==========================================

export async function saveOpportunity(opportunity) {
  validateRecord(opportunity);

  return saveRecord(
    STORAGE_PREFIXES.OPPORTUNITIES,
    opportunity.id,
    opportunity
  );
}

export async function getOpportunity(opportunityId) {
  return getRecord(
    STORAGE_PREFIXES.OPPORTUNITIES,
    opportunityId
  );
}

export async function getAllOpportunities() {
  return getRecordsByPrefix(
    STORAGE_PREFIXES.OPPORTUNITIES
  );
}

export async function deleteOpportunity(opportunityId) {
  return deleteRecord(
    STORAGE_PREFIXES.OPPORTUNITIES,
    opportunityId
  );
}

// ==========================================
// SOURCE SYNCHRONIZATION STATE
// ==========================================

export async function saveSyncState(sourceId, state) {
  validateRecord(state);

  return saveRecord(
    STORAGE_PREFIXES.SYNC_STATE,
    sourceId,
    {
      ...state,
      sourceId: validateId(sourceId),
    }
  );
}

export async function getSyncState(sourceId) {
  return getRecord(
    STORAGE_PREFIXES.SYNC_STATE,
    sourceId
  );
}

export async function getAllSyncStates() {
  return getRecordsByPrefix(
    STORAGE_PREFIXES.SYNC_STATE
  );
}

export async function deleteSyncState(sourceId) {
  return deleteRecord(
    STORAGE_PREFIXES.SYNC_STATE,
    sourceId
  );
}

// ==========================================
// SOURCE-OPPORTUNITY RELATIONSHIPS
// ==========================================

export async function saveSourceLink(
  sourceId,
  opportunityId,
  metadata = {}
) {
  validateRecord(metadata);

  const key = createLinkKey(sourceId, opportunityId);

  const existing = await kvs.get(key);

  const now = new Date().toISOString();

  const value = {
    ...metadata,
    sourceId: validateId(sourceId),
    opportunityId: validateId(opportunityId),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  await kvs.set(key, value);

  return value;
}

export async function getSourceLink(
  sourceId,
  opportunityId
) {
  const key = createLinkKey(sourceId, opportunityId);

  return kvs.get(key);
}

export async function getAllSourceLinks() {
  return getRecordsByPrefix(
    STORAGE_PREFIXES.SOURCE_LINKS
  );
}

export async function deleteSourceLink(
  sourceId,
  opportunityId
) {
  const key = createLinkKey(sourceId, opportunityId);

  await kvs.delete(key);

  return {
    success: true,
    sourceId: String(sourceId),
    opportunityId: String(opportunityId),
  };
}

// ==========================================
// SOURCE-SPECIFIC OPPORTUNITY LINKS
// ==========================================

export async function getSourceLinks(sourceId) {
  const safeSourceId = encodeURIComponent(
    validateId(sourceId)
  );

  const prefix =
    `${STORAGE_PREFIXES.SOURCE_LINKS}${safeSourceId}:`;

  return getRecordsByPrefix(prefix);
}

// ==========================================
// STORAGE HEALTH CHECK
// ==========================================

export async function getOpportunityStorageStats() {
  const [
    sources,
    opportunities,
    syncStates,
    sourceLinks,
  ] = await Promise.all([
    getAllSources(),
    getAllOpportunities(),
    getAllSyncStates(),
    getAllSourceLinks(),
  ]);

  return {
    sourceCount: sources.length,
    opportunityCount: opportunities.length,
    syncStateCount: syncStates.length,
    sourceLinkCount: sourceLinks.length,
    checkedAt: new Date().toISOString(),
  };
}
