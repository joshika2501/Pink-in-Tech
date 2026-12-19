
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';

// ------------------------------------------
// MOCK DATA AND MOCK STORAGE
// ------------------------------------------

let sources;
let storedStates;
let opportunities;
let sourceLinks;
let stateHistory;

let fetchedRecords;
let validationResult;
let adapterError;
let sourceLinkError;
let fetchCalls;

const storeMocks = {
  getAllSources: async () => sources,

  getOpportunity: async id =>
    opportunities.get(id) || null,

  getSyncState: async id =>
    storedStates.get(id) || null,

  saveOpportunity: async opportunity => {
    opportunities.set(opportunity.id, { ...opportunity });
  },

  saveSourceLink: async (sourceId, opportunityId, link) => {
    if (sourceLinkError) {
      throw sourceLinkError;
    }

    sourceLinks.push({ sourceId, opportunityId, link });
  },

  saveSyncState: async (id, state) => {
    const copy = { ...state };
    storedStates.set(id, copy);
    stateHistory.push({ id, state: copy });
  },
};

mock.module('./src/opportunityStore.js', {
  namedExports: storeMocks,
});

mock.module('./src/opportunitySources.js', {
  namedExports: {
    validateSourceConfiguration: () => validationResult,
  },
});

mock.module('./src/opportunityAdapters.js', {
  namedExports: {
    fetchSourceRecords: async () => {
      fetchCalls += 1;

      if (adapterError) {
        throw adapterError;
      }

      return fetchedRecords;
    },
  },
});

// Import production code only after registering mocks.
const {
  syncOpportunitySource,
  syncOpportunitySources,
} = await import('./src/opportunitySync.js');

// ------------------------------------------
// TEST HELPERS
// ------------------------------------------

function makeSource(id = 'source-1') {
  return {
    id,
    name: `Test Source ${id}`,
    enabled: true,
    attributionUrl: 'https://example.org/source',
  };
}

function makeRecord(title = 'Machine Learning Intern') {
  return {
    title,
    organization: 'Example Organization',
    category: 'internship',
    mode: 'Remote',
    description: 'A test opportunity.',
    country: 'India',
    opportunityScope: 'INDIA',
    eligibleCountries: ['India'],
    eligibility: 'Students',
    genderEligibility: 'OPEN_TO_ALL',
    applicationUrl: 'https://example.org/apply',
    sourceListingId: 'listing-001',
  };
}

function resetMocks() {
  sources = [];
  storedStates = new Map();
  opportunities = new Map();
  sourceLinks = [];
  stateHistory = [];

  fetchedRecords = [];
  validationResult = {
    valid: true,
    errors: [],
  };

  adapterError = null;
  sourceLinkError = null;
  fetchCalls = 0;
}

beforeEach(() => {
  resetMocks();
});

// ------------------------------------------
// TEST 1: SUCCESSFUL SOURCE SYNCHRONIZATION
// ------------------------------------------

test('successful sync saves opportunities and completes state', async () => {
  fetchedRecords = [makeRecord()];

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'SUCCESS');
  assert.equal(result.recordsFetched, 1);
  assert.equal(result.recordsProcessed, 1);
  assert.equal(result.count, 1);

  assert.equal(opportunities.size, 1);
  assert.equal(sourceLinks.length, 1);

  const savedOpportunity = [...opportunities.values()][0];

  assert.equal(savedOpportunity.title, 'Machine Learning Intern');
  assert.equal(savedOpportunity.category, 'Internships');
  assert.equal(savedOpportunity.verificationStatus, 'SOURCE_LISTED');

  const state = storedStates.get('source-1');

  assert.equal(state.status, 'SUCCESS');
  assert.ok(state.lastSuccessAt);
  assert.equal(state.checkpointIndex, 0);
  assert.equal(state.checkpointAnchor, null);
});


// ------------------------------------------
// TEST: PRESERVE EXISTING OPTIONAL METADATA
// ------------------------------------------

test('sync preserves existing metadata when feed omits optional fields', async () => {
  const existing = {
    id: 'source-1-listing-001',
    title: 'Machine Learning Intern',
    organization: 'Example Organization',
    category: 'Research',
    mode: 'Hybrid',
    description: 'Previously saved detailed description.',
    country: 'India',
    eligibility: 'Third-year students with Python experience.',
    genderEligibility: 'WOMEN_PREFERRED',
    deadline: '2027-01-15',
    publishedAt: '2026-12-01',
    expiresAt: '2027-01-20',
    applicationUrl: 'https://example.org/apply',
    verificationStatus: 'SOURCE_LISTED',
  };

  opportunities.set(existing.id, existing);

  const refreshedRecord = makeRecord();
  delete refreshedRecord.category;
  delete refreshedRecord.mode;
  delete refreshedRecord.description;
  delete refreshedRecord.country;
  delete refreshedRecord.eligibility;
  delete refreshedRecord.genderEligibility;
  delete refreshedRecord.deadline;
  delete refreshedRecord.publishedAt;
  delete refreshedRecord.expiresAt;

  fetchedRecords = [refreshedRecord];

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'SUCCESS');

  const saved = opportunities.get(existing.id);

  assert.equal(saved.description, existing.description);
  assert.equal(saved.deadline, existing.deadline);
  assert.equal(saved.publishedAt, existing.publishedAt);
  assert.equal(saved.expiresAt, existing.expiresAt);
  assert.equal(saved.eligibility, existing.eligibility);
  assert.equal(saved.genderEligibility, existing.genderEligibility);
  assert.equal(saved.category, existing.category);
  assert.equal(saved.mode, existing.mode);
  assert.equal(saved.country, existing.country);
});


// ------------------------------------------
// TEST 2: DISABLED SOURCE
// ------------------------------------------

test('disabled source is not fetched', async () => {
  validationResult = {
    valid: false,
    errors: ['Source is disabled.'],
  };

  const source = {
    ...makeSource(),
    enabled: false,
  };

  const result = await syncOpportunitySource(source);

  assert.equal(result.status, 'DISABLED');
  assert.equal(fetchCalls, 0);
  assert.equal(opportunities.size, 0);
});

// ------------------------------------------
// TEST 3: BLOCKED INVALID SOURCE
// ------------------------------------------

test('invalid source is blocked without fetching', async () => {
  validationResult = {
    valid: false,
    errors: ['Unapproved source domain.'],
  };

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'BLOCKED');
  assert.equal(fetchCalls, 0);
});

// ------------------------------------------
// TEST 4: INVALID ADAPTER RESPONSE
// ------------------------------------------

test('invalid adapter response records a failure', async () => {
  fetchedRecords = null;

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'ERROR');

  const state = storedStates.get('source-1');

  assert.equal(state.status, 'FAILED');
  assert.match(state.lastError, /invalid result/i);
});

// ------------------------------------------
// TEST 5: ADAPTER FAILURE
// ------------------------------------------

test('adapter failure preserves the previous checkpoint', async () => {
  storedStates.set('source-1', {
    checkpointIndex: 4,
    checkpointAnchor: 'rec_previous',
    lastSuccessAt: '2026-12-01T10:00:00.000Z',
    lastCompletedAt: '2026-12-01T10:00:00.000Z',
  });

  adapterError = new Error('Simulated feed failure.');

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'ERROR');

  const state = storedStates.get('source-1');

  assert.equal(state.status, 'FAILED');
  assert.equal(state.checkpointIndex, 4);
  assert.equal(state.checkpointAnchor, 'rec_previous');
  assert.equal(
    state.lastSuccessAt,
    '2026-12-01T10:00:00.000Z'
  );
});

// ------------------------------------------
// TEST 6: BUDGET EXHAUSTED BEFORE FETCH
// ------------------------------------------

test('budget cutoff returns partial without fetching', async () => {
  storedStates.set('source-1', {
    checkpointIndex: 7,
    checkpointAnchor: 'rec_saved',
  });

  const result = await syncOpportunitySource(
    makeSource(),
    {
      deadlineAt: Date.now() + 20_000,
    }
  );

  assert.equal(result.status, 'PARTIAL');
  assert.equal(fetchCalls, 0);

  const state = storedStates.get('source-1');

  assert.equal(state.status, 'PARTIAL');
  assert.equal(state.checkpointIndex, 7);
  assert.equal(state.checkpointAnchor, 'rec_saved');
});

// ------------------------------------------
// TEST 7: RESUME FROM SAVED CHECKPOINT
// ------------------------------------------

test('sync resumes after the saved checkpoint index', async () => {
  const first = makeRecord('First Opportunity');
  const second = makeRecord('Second Opportunity');

  fetchedRecords = [first, second];

  storedStates.set('source-1', {
    checkpointIndex: 1,
    checkpointAnchor: null,
  });

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'SUCCESS');
  assert.equal(result.recordsFetched, 2);
  assert.equal(result.recordsProcessed, 1);
  assert.equal(result.count, 1);

  assert.equal(sourceLinks.length, 1);
  assert.equal(opportunities.size, 1);

  assert.equal(
    [...opportunities.values()][0].title,
    'Second Opportunity'
  );
});

// ------------------------------------------
// TEST 8: FAILURE DURING SOURCE-LINK SAVE
// ------------------------------------------

test('failed source-link save does not advance checkpoint', async () => {
  storedStates.set('source-1', {
    checkpointIndex: 0,
    checkpointAnchor: null,
    lastSuccessAt: '2026-12-02T10:00:00.000Z',
  });

  fetchedRecords = [makeRecord()];
  sourceLinkError = new Error('Simulated source-link failure.');

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'ERROR');

  const state = storedStates.get('source-1');

  assert.equal(state.status, 'FAILED');
  assert.equal(state.checkpointIndex, 0);
  assert.equal(state.checkpointAnchor, null);
  assert.equal(
    state.lastSuccessAt,
    '2026-12-02T10:00:00.000Z'
  );

  // The opportunity write happened before the link failure.
  assert.equal(opportunities.size, 1);
});

// ------------------------------------------
// TEST 9: PERIODIC CHECKPOINT
// ------------------------------------------

test('sync persists a checkpoint after five records', async () => {
  fetchedRecords = Array.from(
    { length: 6 },
    (_, index) => makeRecord(`Opportunity ${index + 1}`)
  );

  const result = await syncOpportunitySource(makeSource());

  assert.equal(result.status, 'SUCCESS');
  assert.equal(result.recordsProcessed, 6);

  const checkpointWasSaved = stateHistory.some(
    entry =>
      entry.id === 'source-1' &&
      entry.state.status === 'RUNNING' &&
      entry.state.checkpointIndex === 5
  );

  assert.equal(checkpointWasSaved, true);

  assert.equal(
    storedStates.get('source-1').checkpointIndex,
    0
  );
});

// ------------------------------------------
// TEST 10: EMPTY SOURCE SCHEDULER
// ------------------------------------------

test('scheduler handles an empty source list', async () => {
  sources = [];

  const result = await syncOpportunitySources();

  assert.equal(result.source, 'OPPORTUNITY_SYNC');
  assert.equal(result.totalSources, 0);
  assert.equal(result.processedSources, 0);
  assert.equal(result.successful, 0);
  assert.equal(result.failed, 0);
  assert.equal(result.budgetExhausted, false);
});

// ------------------------------------------
// TEST 11: SCHEDULER ROTATION
// ------------------------------------------

test('scheduler processes sources and rotates next starting index', async () => {
  sources = [
    makeSource('source-1'),
    makeSource('source-2'),
  ];

  fetchedRecords = [];

  const result = await syncOpportunitySources();

  assert.equal(result.totalSources, 2);
  assert.equal(result.successful, 2);
  assert.equal(result.failed, 0);
  assert.equal(result.partial, 0);
  assert.equal(result.notStarted, 0);

  assert.equal(result.nextSourceIndex, 1);

  const schedulerState = storedStates.get(
    '__system__pink_in_tech_scheduler__'
  );

  assert.equal(schedulerState.sourceRotationIndex, 1);
  assert.equal(schedulerState.lastRunBudgetExhausted, false);
});
