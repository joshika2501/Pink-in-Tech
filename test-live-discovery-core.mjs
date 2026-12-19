
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDiscoveryQuery,
  mergeDiscoveryResults,
  normalizeExaResults,
  normalizeTavilyResults,
  validateDiscoveryInput,
} from './src/liveDiscoveryCore.js';

// 1. Input validation

test('requires a non-empty bounded query', () => {
  assert.throws(() => validateDiscoveryInput({ query: ' ' }), /required/);
  assert.throws(
    () => validateDiscoveryInput({ query: 'x'.repeat(301) }),
    /300/
  );
});

test('validates provider selection and normalizes input', () => {
  assert.deepEqual(
    validateDiscoveryInput({
      query: '  VIVA   internship ',
      provider: 'EXA',
    }),
    {
      query: 'VIVA internship',
      category: '',
      country: '',
      provider: 'exa',
    }
  );

  assert.throws(
    () => validateDiscoveryInput({
      query: 'internship',
      provider: 'unknown',
    }),
    /Provider/
  );
});

test('rejects malformed input payloads', () => {
  assert.throws(() => validateDiscoveryInput(null));
  assert.throws(() => validateDiscoveryInput([]));
  assert.throws(() => validateDiscoveryInput('internship'));
  assert.throws(() => validateDiscoveryInput(123));
});

test('enforces category and country length limits', () => {
  assert.throws(
    () => validateDiscoveryInput({
      query: 'internship',
      category: 'x'.repeat(61),
    }),
    /Category/
  );

  assert.throws(
    () => validateDiscoveryInput({
      query: 'internship',
      country: 'x'.repeat(81),
    }),
    /Country/
  );
});

// 2. Search query construction

test('builds query with optional category and country', () => {
  assert.equal(
    buildDiscoveryQuery({
      query: 'VIVA internship',
      category: 'Internships',
      country: 'India',
    }),
    'VIVA internship Internships India official opportunity announcement or application page'
  );
});

// 3. Exa normalization

test('normalizes Exa results and rejects unsafe URLs', () => {
  const results = normalizeExaResults(
    {
      results: [
        {
          title: 'VIVA Internship',
          url: 'https://careers.viva.example/jobs/1',
          highlights: ['Apply now'],
        },
        {
          title: 'Bad',
          url: 'javascript:alert(1)',
        },
        {
          title: 'Credentials',
          url: 'https://user:pass@example.com/',
        },
      ],
    },
    '2026-12-17T00:00:00.000Z'
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].status, 'DISCOVERED_UNVERIFIED');
  assert.equal(results[0].provider, 'exa');
  assert.equal(results[0].snippet, 'Apply now');
});

test('rejects insecure HTTP URLs from Exa', () => {
  const results = normalizeExaResults({
    results: [
      {
        title: 'Insecure opportunity',
        url: 'http://example.org/jobs/1',
      },
    ],
  });

  assert.equal(results.length, 0);
});

test('handles malformed Exa responses safely', () => {
  assert.deepEqual(normalizeExaResults(null), []);
  assert.deepEqual(normalizeExaResults({ results: 'invalid' }), []);
  assert.deepEqual(normalizeExaResults({}), []);
});

// 4. Tavily normalization

test('normalizes Tavily results and removes URL fragments', () => {
  const results = normalizeTavilyResults(
    {
      results: [
        {
          title: 'Research role',
          url: 'https://example.org/research#apply',
          content: 'Open call',
          score: 0.91,
        },
      ],
    },
    '2026-12-17T00:00:00.000Z'
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].url, 'https://example.org/research');
  assert.equal(results[0].score, 0.91);
  assert.equal(results[0].status, 'DISCOVERED_UNVERIFIED');
});

test('rejects insecure HTTP URLs from Tavily', () => {
  const results = normalizeTavilyResults({
    results: [
      {
        title: 'Insecure opportunity',
        url: 'http://example.org/research',
      },
    ],
  });

  assert.equal(results.length, 0);
});

test('handles missing and invalid Tavily scores', () => {
  const results = normalizeTavilyResults({
    results: [
      {
        title: 'Missing score',
        url: 'https://example.org/1',
      },
      {
        title: 'Null score',
        url: 'https://example.org/2',
        score: null,
      },
      {
        title: 'Empty score',
        url: 'https://example.org/3',
        score: '',
      },
      {
        title: 'Invalid score',
        url: 'https://example.org/4',
        score: 'not-a-number',
      },
    ],
  });

  assert.equal(results.length, 4);

  for (const result of results) {
    assert.equal(result.score, null);
  }
});

test('handles malformed Tavily responses safely', () => {
  assert.deepEqual(normalizeTavilyResults(null), []);
  assert.deepEqual(normalizeTavilyResults({ results: 'invalid' }), []);
  assert.deepEqual(normalizeTavilyResults({}), []);
});

// 5. Deduplication and provider provenance

test('deduplicates equivalent URLs and records provider provenance', () => {
  const exa = normalizeExaResults({
    results: [
      {
        title: 'Opportunity',
        url: 'https://example.org/jobs/1',
        highlights: ['short'],
      },
    ],
  });

  const tavily = normalizeTavilyResults({
    results: [
      {
        title: 'Opportunity',
        url: 'https://example.org/jobs/1#apply',
        content: 'A longer announcement snippet.',
      },
    ],
  });

  const merged = mergeDiscoveryResults([exa, tavily]);

  assert.equal(merged.length, 1);
  assert.deepEqual(
    [...merged[0].providers].sort(),
    ['exa', 'tavily']
  );
  assert.equal(merged[0].provider, 'exa+tavily');
  assert.equal(merged[0].status, 'DISCOVERED_UNVERIFIED');
});

test('does not merge URLs with different meaningful query parameters', () => {
  const results = mergeDiscoveryResults([
    [
      {
        url: 'https://example.org/apply?role=intern',
        provider: 'exa',
        snippet: 'Internship',
        status: 'DISCOVERED_UNVERIFIED',
      },
      {
        url: 'https://example.org/apply?role=graduate',
        provider: 'tavily',
        snippet: 'Graduate role',
        status: 'DISCOVERED_UNVERIFIED',
      },
    ],
  ]);

  assert.equal(results.length, 2);
});

test('enforces the requested result limit', () => {
  const results = Array.from({ length: 5 }, (_, index) => ({
    url: `https://example.org/jobs/${index}`,
    provider: 'exa',
    status: 'DISCOVERED_UNVERIFIED',
  }));

  assert.equal(mergeDiscoveryResults([results], 3).length, 3);
});
