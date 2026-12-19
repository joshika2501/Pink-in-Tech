
import test, { beforeEach, mock, after } from 'node:test';
import assert from 'node:assert/strict';

const originalExaKey = process.env.EXA_API_KEY;
const originalTavilyKey = process.env.TAVILY_API_KEY;

let fetchMock;

const mockApi = {
  fetch: (...args) => fetchMock(...args),
};

mock.module('@forge/api', {
  defaultExport: mockApi,
});

const { searchLiveOpportunities } =
  await import('./src/liveDiscovery.js');

function successResponse(data) {
  return {
    ok: true,
    status: 200,
    json: async () => data,
  };
}

function failureResponse(status = 500) {
  return {
    ok: false,
    status,
    json: async () => ({
      error: 'Sensitive provider diagnostics',
    }),
  };
}

beforeEach(() => {
  process.env.EXA_API_KEY = 'test-exa-key';
  process.env.TAVILY_API_KEY = 'test-tavily-key';

  fetchMock = async () => {
    throw new Error('Unexpected API request');
  };
});

after(() => {
  if (originalExaKey === undefined) {
    delete process.env.EXA_API_KEY;
  } else {
    process.env.EXA_API_KEY = originalExaKey;
  }

  if (originalTavilyKey === undefined) {
    delete process.env.TAVILY_API_KEY;
  } else {
    process.env.TAVILY_API_KEY = originalTavilyKey;
  }
});

test('Exa sends the correct endpoint, authentication and payload', async () => {
  let captured;

  fetchMock = async (url, options) => {
    captured = { url, options };

    return successResponse({
      results: [{
        title: 'AI Internship',
        url: 'https://careers.example.org/internship',
        highlights: ['Official opportunity announcement'],
      }],
    });
  };

  const result = await searchLiveOpportunities({
    query: 'AI internship',
    provider: 'exa',
  });

  assert.equal(captured.url, 'https://api.exa.ai/search');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers['x-api-key'], 'test-exa-key');
  assert.equal(captured.options.headers['Content-Type'], 'application/json');

  const body = JSON.parse(captured.options.body);

  assert.equal(body.numResults, 10);
  assert.equal(body.type, 'auto');
  assert.equal(body.contents.highlights, true);

  assert.equal(result.count, 1);
  assert.equal(result.results[0].provider, 'exa');
  assert.equal(result.status, 'DISCOVERED_UNVERIFIED');
});

test('Tavily sends the correct endpoint, authentication and payload', async () => {
  let captured;

  fetchMock = async (url, options) => {
    captured = { url, options };

    return successResponse({
      results: [{
        title: 'Research Internship',
        url: 'https://research.example.org/apply',
        content: 'Research opportunity details',
        score: 0.95,
      }],
    });
  };

  const result = await searchLiveOpportunities({
    query: 'research internship',
    provider: 'tavily',
  });

  assert.equal(captured.url, 'https://api.tavily.com/search');
  assert.equal(captured.options.method, 'POST');
  assert.equal(
    captured.options.headers.Authorization,
    'Bearer test-tavily-key'
  );

  const body = JSON.parse(captured.options.body);

  assert.equal(body.search_depth, 'basic');
  assert.equal(body.max_results, 10);
  assert.equal(body.include_answer, false);
  assert.equal(body.include_raw_content, false);

  assert.equal(result.count, 1);
  assert.equal(result.results[0].provider, 'tavily');
});

test('both providers succeed and results are merged', async () => {
  fetchMock = async (url) => {
    if (url === 'https://api.exa.ai/search') {
      return successResponse({
        results: [{
          title: 'Shared Internship',
          url: 'https://example.org/jobs/1',
          highlights: ['From Exa'],
        }],
      });
    }

    if (url === 'https://api.tavily.com/search') {
      return successResponse({
        results: [{
          title: 'Shared Internship',
          url: 'https://example.org/jobs/1#apply',
          content: 'From Tavily',
        }],
      });
    }

    throw new Error('Unexpected endpoint');
  };

  const result = await searchLiveOpportunities({
    query: 'software internship',
    provider: 'both',
  });

  assert.equal(result.count, 1);
  assert.deepEqual(result.providersUsed, ['exa', 'tavily']);
  assert.deepEqual(
    result.results[0].providers.sort(),
    ['exa', 'tavily']
  );
  assert.equal(result.results[0].provider, 'exa+tavily');
  assert.equal(result.partial, false);
});

test('one provider failure preserves successful results', async () => {
  fetchMock = async (url) => {
    if (url === 'https://api.exa.ai/search') {
      throw new Error('Sensitive internal network diagnostic');
    }

    return successResponse({
      results: [{
        title: 'Available Internship',
        url: 'https://example.org/internship',
        content: 'Application details',
      }],
    });
  };

  const result = await searchLiveOpportunities({
    query: 'internship',
    provider: 'both',
  });

  assert.equal(result.count, 1);
  assert.equal(result.partial, true);
  assert.deepEqual(result.providersUsed, ['tavily']);
  assert.equal(result.providerErrors.length, 1);
  assert.equal(result.providerErrors[0].provider, 'exa');
  assert.equal(result.providerErrors[0].message, 'Provider search failed.');

  assert.equal(
    JSON.stringify(result).includes('Sensitive internal network diagnostic'),
    false
  );
});

test('missing credentials produce a configuration error', async () => {
  delete process.env.EXA_API_KEY;
  delete process.env.TAVILY_API_KEY;

  await assert.rejects(
    searchLiveOpportunities({
      query: 'AI internship',
      provider: 'both',
    }),
    /not configured/i
  );
});

test('HTTP errors do not expose provider response bodies', async () => {
  fetchMock = async () => failureResponse(401);

  await assert.rejects(
    searchLiveOpportunities({
      query: 'internship',
      provider: 'exa',
    }),
    (error) => {
      assert.match(error.message, /could not return results/i);

      assert.equal(
        error.message.includes('Sensitive provider diagnostics'),
        false
      );

      return true;
    }
  );
});

test('network errors are sanitized when another provider succeeds', async () => {
  fetchMock = async (url) => {
    if (url === 'https://api.exa.ai/search') {
      throw new Error('Private DNS or network details');
    }

    return successResponse({
      results: [{
        title: 'Available Research Internship',
        url: 'https://example.org/research',
        content: 'Research opportunity',
      }],
    });
  };

  const result = await searchLiveOpportunities({
    query: 'internship',
    provider: 'both',
  });

  assert.equal(result.count, 1);
  assert.equal(result.partial, true);
  assert.deepEqual(result.providersUsed, ['tavily']);
  assert.equal(
    result.providerErrors[0].message,
    'Provider search failed.'
  );

  assert.equal(
    JSON.stringify(result).includes('Private DNS or network details'),
    false
  );
});
