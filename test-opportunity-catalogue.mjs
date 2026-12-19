
import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';

let persistedOpportunities = [];
let approvedOpportunities = [];

const definitions = new Map();

class MockResolver {
  define(name, handler) {
    definitions.set(name, handler);
  }

  getDefinitions() {
    return definitions;
  }
}

mock.module('@forge/resolver', {
  defaultExport: MockResolver,
});

mock.module('@forge/kvs', {
  namedExports: {
    kvs: {
      get: async (key) => {
        if (key === 'pink-in-tech:approved-opportunities') {
          return approvedOpportunities;
        }
        return undefined;
      },
    },
  },
});


mock.module('./src/opportunityStore.js', {
  namedExports: {
    getAllOpportunities: async () => persistedOpportunities,
    getAllSources: async () => [],
    getSource: async () => null,
    saveSource: async source => source,
    deleteSource: async () => ({ success: true }),
    getSyncState: async () => null,
    deleteSyncState: async () => ({ success: true }),
    getSourceLinks: async () => [],
    deleteSourceLink: async () => ({ success: true }),
  },
});


mock.module('./src/opportunitySync.js', {
  namedExports: {
    syncOpportunitySources: async () => ({}),
    syncOpportunitySource: async () => ({
      status: 'SUCCESS',
      count: 0,
      recordsFetched: 0,
      recordsProcessed: 0,
    }),
  },
});

await import('./src/index.js');

const getOpportunities =
  definitions.get('getOpportunities');

assert.equal(
  typeof getOpportunities,
  'function',
  'getOpportunities resolver should be registered',
);

function makeOpportunity(
  id,
  title,
  organization,
  applicationUrl,
  extra = {},
) {
  return {
    id,
    title,
    organization,
    applicationUrl,
    category: 'Internships',
    ...extra,
  };
}

async function getCatalogue() {
  const result = await getOpportunities();

  assert.ok(
    result && Array.isArray(result.opportunities),
    'Resolver should return an opportunities array',
  );

  return result.opportunities;
}

beforeEach(() => {
  persistedOpportunities = [];
  approvedOpportunities = [];
});

test('approved record wins when the same ID exists in persisted data', async () => {
  persistedOpportunities = [
    makeOpportunity(
      'shared-001',
      'Old Internship',
      'Example Company',
      'https://example.com/old',
    ),
  ];

  approvedOpportunities = [
    makeOpportunity(
      'shared-001',
      'Updated Internship',
      'Example Company',
      'https://example.com/new',
    ),
  ];

  const catalogue = await getCatalogue();

  const matches = catalogue.filter(
    (item) => item.id === 'shared-001',
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, 'Updated Internship');
  assert.equal(
    matches[0].applicationUrl,
    'https://example.com/new',
  );
});

test('approved record wins when content is duplicated with different IDs', async () => {
  persistedOpportunities = [
    makeOpportunity(
      'persisted-001',
      'Machine Learning Internship',
      'Example Labs',
      'https://example.com/apply',
    ),
  ];

  approvedOpportunities = [
    makeOpportunity(
      'approved-001',
      ' machine learning internship ',
      ' EXAMPLE LABS ',
      'HTTPS://EXAMPLE.COM/APPLY',
    ),
  ];

  const catalogue = await getCatalogue();

  const matches = catalogue.filter((item) =>
    String(item.title).trim().toLowerCase() ===
      'machine learning internship' &&
    String(item.organization).trim().toLowerCase() ===
      'example labs'
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 'approved-001');
});

test('persisted record replaces a demo record when their IDs match', async () => {
  persistedOpportunities = [
    makeOpportunity(
      'demo-internship-001',
      'Real Internship',
      'Real Organization',
      'https://example.com/real',
    ),
  ];

  const catalogue = await getCatalogue();

  const matches = catalogue.filter(
    (item) => item.id === 'demo-internship-001',
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, 'Real Internship');
});

test('incomplete records with different IDs are retained separately', async () => {
  persistedOpportunities = [
    makeOpportunity(
      'incomplete-001',
      'Opportunity Without URL',
      'Organization A',
      '',
    ),
    makeOpportunity(
      'incomplete-002',
      'Opportunity Without URL',
      'Organization A',
      '',
    ),
  ];

  const catalogue = await getCatalogue();

  assert.equal(
    catalogue.filter((item) =>
      item.id === 'incomplete-001' ||
      item.id === 'incomplete-002'
    ).length,
    2,
  );
});

test('catalogue response identifies its source as AGGREGATOR', async () => {
  const result = await getOpportunities();

  assert.equal(result.source, 'AGGREGATOR');
  assert.ok(Array.isArray(result.opportunities));
});
