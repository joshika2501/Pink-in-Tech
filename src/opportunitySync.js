
import {
  getAllSources,
  getOpportunity,
  getSyncState,
  saveOpportunity,
  saveSourceLink,
  saveSyncState,
} from './opportunityStore.js';

import {
  validateSourceConfiguration,
} from './opportunitySources.js';

import { fetchSourceRecords } from './opportunityAdapters.js';

// ==========================================
// PINK IN TECH - OPPORTUNITY SYNC ENGINE
// ==========================================

const MAX_ERROR_LENGTH = 1000;

// Keep execution comfortably below the Forge 120-second timeout.
const SYNC_BUDGET_MS = 90 * 1000;
const FINALIZATION_RESERVE_MS = 15 * 1000;
const MIN_REMAINING_BEFORE_SOURCE_MS = 20 * 1000;

// Persist progress after every five processed feed records.
const CHECKPOINT_EVERY = 5;

// Reserved sync-state ID used for fair source rotation.
const SCHEDULER_STATE_ID =
  '__system__pink_in_tech_scheduler__';

// ==========================================
// COMMON HELPERS
// ==========================================

function cleanText(value, maxLength = 500) {
  return String(value ?? '').trim().slice(0, maxLength);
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

function normalizeCategory(value) {
  const category = cleanText(value, 60).toLowerCase();

  const categories = {
    internship: 'Internships',
    internships: 'Internships',
    job: 'Jobs',
    jobs: 'Jobs',
    hackathon: 'Hackathons',
    hackathons: 'Hackathons',
    research: 'Research',
    fellowship: 'Research',
    fellowships: 'Research',
    scholarship: 'Scholarships',
    scholarships: 'Scholarships',
    conference: 'Conferences',
    conferences: 'Conferences',
    competition: 'Competitions',
    competitions: 'Competitions',
    workshop: 'Workshops',
    workshops: 'Workshops',
  };

  return categories[category] || 'Other';
}

function validateSource(source) {
  const result = validateSourceConfiguration(source);

  return {
    valid: result.valid,
    reason: result.errors.join(' '),
  };
}

function hasTimeForWork(deadlineAt) {
  return Date.now() <
    deadlineAt - FINALIZATION_RESERVE_MS;
}

// ==========================================
// STABLE HASHES AND RECORD ANCHORS
// ==========================================

function hashText(value) {
  let hash1 = 0x811c9dc5;
  let hash2 = 0x45d9f3b;

  for (let index = 0; index < value.length; index += 1) {
    const character = value.charCodeAt(index);

    hash1 = Math.imul(
      hash1 ^ character,
      0x01000193
    );

    hash2 = Math.imul(
      hash2 ^ character,
      0x5bd1e995
    );
  }

  return (
    (hash1 >>> 0).toString(16).padStart(8, '0') +
    (hash2 >>> 0).toString(16).padStart(8, '0')
  );
}

function createStableId(
  title,
  organization,
  applicationUrl
) {
  const value = [
    title.toLowerCase(),
    organization.toLowerCase(),
    applicationUrl.toLowerCase(),
  ].join('|');

  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash).toString(36);
}
// Anchor supports recovery even for invalid records that
// cannot produce a valid opportunity ID.
function createRecordAnchor(record) {
  let serialized;

  try {
    serialized = JSON.stringify(record ?? null);
  } catch {
    serialized = String(record);
  }

  return `rec_${hashText(serialized || '')}`;
}

// Locate the record immediately after the last checkpoint.
// If the feed changed and the anchor disappeared, restart
// from the beginning rather than silently skipping records.
function findResumeIndex(records, previousState) {
  const checkpointIndex = Number(
    previousState?.checkpointIndex
  );

  const anchor = previousState?.checkpointAnchor;

  if (
    !Number.isInteger(checkpointIndex) ||
    checkpointIndex <= 0
  ) {
    return 0;
  }

  if (!anchor) {
    return Math.min(checkpointIndex, records.length);
  }

  const expectedAnchorIndex = checkpointIndex - 1;

  if (
    expectedAnchorIndex < records.length &&
    createRecordAnchor(records[expectedAnchorIndex]) === anchor
  ) {
    return checkpointIndex;
  }

  const relocatedIndex = records.findIndex(
    record => createRecordAnchor(record) === anchor
  );

  if (relocatedIndex >= 0) {
    return relocatedIndex + 1;
  }

  return 0;
}

// ==========================================
// OPPORTUNITY NORMALIZATION
// ==========================================


function normalizeOpportunity(record, source, existing) {
  if (!record || typeof record !== 'object') {
    return null;
  }

  const title = cleanText(record.title, 250);
  const organization = cleanText(record.organization, 200);
  const applicationUrl = safeHttpsUrl(record.applicationUrl);

  if (!title || !organization || !applicationUrl) {
    return null;
  }

  const sourceListingId = cleanText(
    record.sourceListingId,
    200
  );

  const id = sourceListingId
    ? `${source.id}-${sourceListingId}`
    : `${source.id}-${createStableId(
        title,
        organization,
        applicationUrl
      )}`;

  const incomingGenderEligibility = cleanText(
    record.genderEligibility,
    50
  );

  const genderEligibility = [
    'WOMEN_ONLY',
    'WOMEN_PREFERRED',
    'OPEN_TO_ALL',
  ].includes(incomingGenderEligibility)
    ? incomingGenderEligibility
    : incomingGenderEligibility
      ? 'NOT_SPECIFIED'
      : existing?.genderEligibility || 'NOT_SPECIFIED';

  const incomingCategory = cleanText(record.category, 100);
  const incomingMode = cleanText(record.mode, 50);
  const incomingDescription = cleanText(record.description, 2000);
  const incomingCountry = cleanText(record.country, 100);
  const incomingEligibility = cleanText(record.eligibility, 1000);
  const incomingDeadline = cleanText(record.deadline, 100);
  const incomingPublishedAt = cleanText(record.publishedAt, 50);
  const incomingExpiresAt = cleanText(record.expiresAt, 50);

  return {
    ...(existing || {}),

    id,
    title,
    organization,

    category: incomingCategory
      ? normalizeCategory(incomingCategory)
      : existing?.category || 'Other',

    mode: incomingMode
      || existing?.mode
      || 'Not specified',

    description: incomingDescription
      || existing?.description
      || '',

    country: incomingCountry
      || existing?.country
      || 'Not specified',

    // Use only explicitly supplied opportunity scope.
    opportunityScope: [
      'INDIA',
      'INTERNATIONAL',
      'GLOBAL',
    ].includes(
      cleanText(record.opportunityScope, 30).toUpperCase()
    )
      ? cleanText(record.opportunityScope, 30).toUpperCase()
      : existing?.opportunityScope || 'UNSPECIFIED',

    // Never infer applicant nationality eligibility.
    eligibleCountries: (
      Array.isArray(record.eligibleCountries) &&
      record.eligibleCountries.length > 0
    )
      ? record.eligibleCountries
          .map(country => cleanText(country, 80))
          .filter(Boolean)
          .slice(0, 100)
      : existing?.eligibleCountries || [],

    eligibleCountriesStatus: (
      Array.isArray(record.eligibleCountries) &&
      record.eligibleCountries.length > 0
    )
      ? 'SPECIFIED'
      : existing?.eligibleCountriesStatus || 'NOT_SPECIFIED',

    eligibility: incomingEligibility
      || existing?.eligibility
      || 'Not specified',

    genderEligibility,

    deadline: incomingDeadline
      || existing?.deadline
      || '',

    applicationUrl,

    sourceName: cleanText(source.name, 120),

    sourceUrl: safeHttpsUrl(source.attributionUrl),

    publishedAt: incomingPublishedAt
      || existing?.publishedAt
      || '',

    expiresAt: incomingExpiresAt
      || existing?.expiresAt
      || '',

    // Fetching is not independent verification.
    verificationStatus:
      existing?.verificationStatus || 'SOURCE_LISTED',

    // Preserve a previous verification timestamp.
    ...(existing?.lastVerifiedAt
      ? { lastVerifiedAt: existing.lastVerifiedAt }
      : {}),
  };
}


// ==========================================
// SYNC STATE HELPERS
// ==========================================

async function recordSyncFailure(
  source,
  error,
  startedAt,
  recordsFetched,
  recordsSaved,
  recordsProcessed,
  fallbackState
) {
  const latestState = await getSyncState(source.id)
    .catch(() => null);

  const previous = latestState || fallbackState || {};

  const completedAt = new Date().toISOString();

  await saveSyncState(source.id, {
    ...previous,

    status: 'FAILED',

    lastStartedAt: startedAt,
    lastAttemptCompletedAt: completedAt,

    // A failed run must not erase the last full success.
    lastSuccessAt: previous.lastSuccessAt || null,
    lastCompletedAt: previous.lastCompletedAt || null,

    lastError: cleanText(
      error?.message || 'Unknown synchronization error.',
      MAX_ERROR_LENGTH
    ),

    recordsFetched,
    recordsSaved,
    recordsProcessed,

    // Preserve the last durable checkpoint.
    checkpointIndex: previous.checkpointIndex || 0,
    checkpointAnchor: previous.checkpointAnchor || null,
  });
}

function buildSourceResult(
  source,
  status,
  recordsFetched,
  recordsSaved,
  recordsProcessed,
  extra = {}
) {
  return {
    sourceId: source?.id || null,
    source: source?.name || 'Unknown source',
    status,
    count: recordsSaved,
    recordsFetched,
    recordsProcessed,
    ...extra,
  };
}

// ==========================================
// SINGLE SOURCE SYNCHRONIZATION
// ==========================================

export async function syncOpportunitySource(
  source,
  options = {}
) {
  const startedAt = new Date().toISOString();

  const deadlineAt = Number.isFinite(options.deadlineAt)
    ? options.deadlineAt
    : Date.now() + SYNC_BUDGET_MS;

    // Disabled sources must never reach the fetch operation.
  if (source?.enabled !== true) {
    return buildSourceResult(
      source,
      'DISABLED',
      0,
      0,
      0,
      { error: 'Source is disabled.' }
    );
  }

  // Validate the remaining source configuration.
  const validation = validateSource(source);

  if (!validation.valid) {
    return buildSourceResult(
      source,
      'BLOCKED',
      0,
      0,
      0,
      { error: validation.reason }
    );
  }
  let recordsFetched = 0;
  let savedCount = 0;
  let recordsProcessed = 0;

  let syncState = {};

  async function persistState(patch) {
    syncState = {
      ...syncState,
      ...patch,
    };

    await saveSyncState(source.id, syncState);
  }

  try {
    syncState = await getSyncState(source.id) || {};

    // Preserve existing checkpoint and metadata.
    await persistState({
      status: 'RUNNING',
      lastStartedAt: startedAt,
      lastError: null,
    });

        if (
      Date.now() >=
      deadlineAt - 30 * 1000
    ) {
      const completedAt = new Date().toISOString();

      await persistState({
        status: 'PARTIAL',
        lastPartialAt: completedAt,
        lastAttemptCompletedAt: completedAt,
        recordsFetched,
        recordsSaved: savedCount,
        recordsProcessed,
      });

      return buildSourceResult(
        source,
        'PARTIAL',
        recordsFetched,
        savedCount,
        recordsProcessed,
        { reason: 'Execution budget reached before fetching.' }
      );
    }

    const records = await fetchSourceRecords(source);

    if (!Array.isArray(records)) {
      throw new Error(
        'Source adapter returned an invalid result.'
      );
    }

    recordsFetched = records.length;

    let nextIndex = findResumeIndex(records, syncState);

    let lastAnchor = nextIndex > 0
      ? createRecordAnchor(records[nextIndex - 1])
      : null;

    console.log(
      `Sync source ${source.id}: resuming at record ${nextIndex} of ${records.length}.`
    );

    // --------------------------------------
    // PROCESS RECORDS SEQUENTIALLY
    // --------------------------------------

    for (
      let index = nextIndex;
      index < records.length;
      index += 1
    ) {
      // Do not start a new record when the budget
      // is too close to the finalization reserve.
      if (!hasTimeForWork(deadlineAt)) {
        const completedAt = new Date().toISOString();

        await persistState({
          status: 'PARTIAL',
          lastPartialAt: completedAt,
          lastAttemptCompletedAt: completedAt,
          checkpointIndex: nextIndex,
          checkpointAnchor: lastAnchor,
          recordsFetched,
          recordsSaved: savedCount,
          recordsProcessed,
        });

        return buildSourceResult(
          source,
          'PARTIAL',
          recordsFetched,
          savedCount,
          recordsProcessed,
          {
            nextRecordIndex: nextIndex,
            reason: 'Execution budget reached; checkpoint saved.',
          }
        );
      }

      const record = records[index];

      const title = cleanText(record?.title, 250);
      const organization = cleanText(record?.organization, 200);
      const applicationUrl = safeHttpsUrl(record?.applicationUrl);

      if (title && organization && applicationUrl) {
                const sourceListingId = cleanText(
          record.sourceListingId,
          200
        );

        const opportunityId = sourceListingId
          ? `${source.id}-${sourceListingId}`
          : `${source.id}-${createStableId(
              title,
              organization,
              applicationUrl
            )}`;

        const existing = await getOpportunity(opportunityId);

        const normalized = normalizeOpportunity(
          record,
          source,
          existing
        );

        if (normalized) {
          await saveOpportunity(normalized);

          savedCount += 1;

          await saveSourceLink(
            source.id,
            opportunityId,
            {
              sourceListingId: cleanText(
                record.sourceListingId,
                200
              ),
              sourceName: cleanText(source.name, 120),
              lastSeenAt: new Date().toISOString(),
            }
          );
        }
      }

      // Advance only after the current record has finished
      // all its storage operations.
      recordsProcessed += 1;
      nextIndex = index + 1;
      lastAnchor = createRecordAnchor(record);

      // Periodic durable checkpoint.
      if (recordsProcessed % CHECKPOINT_EVERY === 0) {
        await persistState({
          status: 'RUNNING',
          checkpointIndex: nextIndex,
          checkpointAnchor: lastAnchor,
          lastProgressAt: new Date().toISOString(),
          recordsFetched,
          recordsSaved: savedCount,
          recordsProcessed,
        });
      }

      // If the budget was reached during this record,
      // finish its writes first, then save the checkpoint.
      if (!hasTimeForWork(deadlineAt)) {
        const completedAt = new Date().toISOString();

        await persistState({
          status: 'PARTIAL',
          lastPartialAt: completedAt,
          lastAttemptCompletedAt: completedAt,
          checkpointIndex: nextIndex,
          checkpointAnchor: lastAnchor,
          recordsFetched,
          recordsSaved: savedCount,
          recordsProcessed,
        });

        return buildSourceResult(
          source,
          'PARTIAL',
          recordsFetched,
          savedCount,
          recordsProcessed,
          {
            nextRecordIndex: nextIndex,
            reason: 'Execution budget reached; checkpoint saved.',
          }
        );
      }
    }

    // --------------------------------------
    // SOURCE COMPLETED SUCCESSFULLY
    // --------------------------------------

    const completedAt = new Date().toISOString();

    await persistState({
      status: 'SUCCESS',

      lastCompletedAt: completedAt,
      lastAttemptCompletedAt: completedAt,
      lastSuccessAt: completedAt,

      lastError: null,

      recordsFetched,
      recordsSaved: savedCount,
      recordsProcessed,

      // Clear checkpoint only after full completion.
      checkpointIndex: 0,
      checkpointAnchor: null,

      lastPartialAt: null,
    });

    console.log(
      `Sync source ${source.id} completed: ${savedCount} opportunities saved.`
    );

    return buildSourceResult(
      source,
      'SUCCESS',
      recordsFetched,
      savedCount,
      recordsProcessed
    );

  } catch (error) {
    console.error(
      `Opportunity synchronization failed for ${source.name}:`,
      error
    );

    try {
      await recordSyncFailure(
        source,
        error,
        startedAt,
        recordsFetched,
        savedCount,
        recordsProcessed,
        syncState
      );
    } catch (stateError) {
      console.error(
        'Unable to persist synchronization failure:',
        stateError
      );
    }

    return buildSourceResult(
      source,
      'ERROR',
      recordsFetched,
      savedCount,
      recordsProcessed,
      {
        error: cleanText(
          error?.message || 'Synchronization failed.',
          MAX_ERROR_LENGTH
        ),
      }
    );
  }
}

// ==========================================
// ALL SOURCE SYNCHRONIZATION
// ==========================================

export async function syncOpportunitySources() {
  const runStartedAt = Date.now();
  const deadlineAt = runStartedAt + SYNC_BUDGET_MS;

  const sources = await getAllSources();

  const results = [];

  if (sources.length === 0) {
    return {
      source: 'OPPORTUNITY_SYNC',
      totalSources: 0,
      processedSources: 0,
      successful: 0,
      failed: 0,
      partial: 0,
      blocked: 0,
      disabled: 0,
      notStarted: 0,
      budgetExhausted: false,
      results,
      completedAt: new Date().toISOString(),
    };
  }

  let schedulerState =
    await getSyncState(SCHEDULER_STATE_ID) || {};

  const storedIndex = Number(
    schedulerState.sourceRotationIndex
  );

  const startIndex = (
    Number.isInteger(storedIndex) &&
    storedIndex >= 0 &&
    storedIndex < sources.length
  )
    ? storedIndex
    : 0;

  let nextSourceIndex = startIndex;
  let budgetExhausted = false;

  console.log(
    `Pink in Tech sync started. Sources: ${sources.length}. Starting source index: ${startIndex}.`
  );

  // --------------------------------------
  // PROCESS SOURCES IN ROTATING ORDER
  // --------------------------------------

  for (
    let offset = 0;
    offset < sources.length;
    offset += 1
  ) {
    const sourceIndex = (
      startIndex + offset
    ) % sources.length;

    const source = sources[sourceIndex];

    // Leave sufficient time for state persistence and
    // summary generation before the Forge timeout.
    if (
      Date.now() >=
      deadlineAt - MIN_REMAINING_BEFORE_SOURCE_MS
    ) {
      budgetExhausted = true;
      nextSourceIndex = sourceIndex;

      for (
        let pendingOffset = offset;
        pendingOffset < sources.length;
        pendingOffset += 1
      ) {
        const pendingIndex = (
          startIndex + pendingOffset
        ) % sources.length;

        results.push(
          buildSourceResult(
            sources[pendingIndex],
            'NOT_STARTED',
            0,
            0,
            0,
            { reason: 'Execution budget reserved for the next run.' }
          )
        );
      }

      break;
    }

    const result = await syncOpportunitySource(
      source,
      { deadlineAt }
    );

    results.push(result);

        if (result.status === 'PARTIAL') {
      // Preserve this source's checkpoint, but allow
      // the next scheduled run to start with another source.
      budgetExhausted = true;
      nextSourceIndex = (sourceIndex + 1) % sources.length;

      for (
        let pendingOffset = offset + 1;
        pendingOffset < sources.length;
        pendingOffset += 1
      ) {
        const pendingIndex = (
          startIndex + pendingOffset
        ) % sources.length;

        results.push(
          buildSourceResult(
            sources[pendingIndex],
            'NOT_STARTED',
            0,
            0,
            0,
            { reason: 'An earlier source needs to resume first.' }
          )
        );
      }

      break;
    }

    // Completed, failed, blocked, or disabled:
    // advance rotation to the next source.
    nextSourceIndex = (
      sourceIndex + 1
    ) % sources.length;

    schedulerState = {
      ...schedulerState,
      sourceRotationIndex: nextSourceIndex,
      lastProcessedSourceId: source.id,
      lastProgressAt: new Date().toISOString(),
    };

    await saveSyncState(
      SCHEDULER_STATE_ID,
      schedulerState
    );
  }

  // If the complete source list was processed, rotate
  // the starting point for the next scheduled execution.
  if (!budgetExhausted) {
    nextSourceIndex = (startIndex + 1) % sources.length;
  }

  schedulerState = {
    ...schedulerState,
    sourceRotationIndex: nextSourceIndex,
    lastSchedulerRunAt: new Date().toISOString(),
    lastRunBudgetExhausted: budgetExhausted,
  };

  await saveSyncState(
    SCHEDULER_STATE_ID,
    schedulerState
  );

  // --------------------------------------
  // SUMMARY
  // --------------------------------------

  const countStatus = status => (
    results.filter(result => result.status === status).length
  );

  const summary = {
    source: 'OPPORTUNITY_SYNC',

    totalSources: sources.length,

    processedSources: results.filter(
      result => result.status !== 'NOT_STARTED'
    ).length,

    successful: countStatus('SUCCESS'),
    failed: countStatus('ERROR'),
    partial: countStatus('PARTIAL'),
    blocked: countStatus('BLOCKED'),
    disabled: countStatus('DISABLED'),
    notStarted: countStatus('NOT_STARTED'),

    budgetExhausted,

    nextSourceIndex,

    results,

    completedAt: new Date().toISOString(),
  };

  console.log(
    'Pink in Tech opportunity sync summary:',
    JSON.stringify(summary)
  );

  return summary;
}
