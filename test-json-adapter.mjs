
import assert from 'node:assert/strict';
import {
  fetchJsonApi,
  fetchRssFeed,
  fetchAtomFeed,
} from './src/opportunityAdapters.js';
const baseSource = {
  adapterType: 'JSON_API',
  endpointUrl: 'https://example.test/api',
  itemsPath: 'data.opportunities',
  name: 'Local Test Source',
};

async function mockFetch(payload, raw = false) {
  globalThis.fetch = async () =>
    new Response(raw ? payload : JSON.stringify(payload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
}


async function mockXmlFetch(xml) {
  globalThis.fetch = async () =>
    new Response(xml, {
      status: 200,
      headers: { 'content-type': 'application/xml' },
    });
}

function makeRssFeed(count) {
  const items = Array.from({ length: count }, (_, index) => `
    <item>
      <title>RSS Internship ${index + 1}</title>
      <link>https://example.org/rss/${index + 1}</link>
    </item>
  `).join('');

  return `<?xml version="1.0"?>
    <rss version="2.0">
      <channel>
        <title>Example RSS</title>
        ${items}
      </channel>
    </rss>`;
}

function makeAtomFeed(count) {
  const entries = Array.from({ length: count }, (_, index) => `
    <entry>
      <title>Atom Internship ${index + 1}</title>
      <link
        rel="alternate"
        href="https://example.org/atom/${index + 1}"
      />
    </entry>
  `).join('');

  return `<?xml version="1.0"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <title>Example Atom</title>
      ${entries}
    </feed>`;
}


async function runTest(name, callback) {
  try {
    await callback();
    console.log(`PASS: ${name}`);
  } catch (error) {
    console.error(`FAIL: ${name} — ${error.message}`);
    process.exitCode = 1;
  }
}

// TEST 1: Nested extraction and country normalization
await runTest('Nested extraction and country normalization', async () => {
  await mockFetch({
    data: {
      opportunities: [{
        id: '101',
        title: 'ML Internship',
        organization: 'Example Labs',
        applicationUrl: 'https://example.org/apply',
        eligibleCountries: ['India', 'India', 'United States'],
      }],
    },
  });

  const records = await fetchJsonApi(baseSource);

  assert.equal(records.length, 1);
  assert.equal(records[0].title, 'ML Internship');
  assert.deepEqual(records[0].eligibleCountries, ['India', 'United States']);
  assert.equal(records[0].eligibleCountriesStatus, 'SPECIFIED');
});

// TEST 2: Custom field mapping
await runTest('Custom field mapping', async () => {
  await mockFetch({
    results: [{
      position: { name: 'Data Science Intern' },
      company: { label: 'Research Labs' },
      links: { apply: 'https://example.org/jobs/1' },
      details: { summary: 'Work on ML research.' },
      eligibility: { countries: 'India; Japan; India' },
    }],
  });

  const records = await fetchJsonApi({
    ...baseSource,
    itemsPath: 'results',
    fieldMapping: {
      title: 'position.name',
      organization: 'company.label',
      applicationUrl: 'links.apply',
      description: 'details.summary',
      eligibleCountries: 'eligibility.countries',
    },
  });

  assert.equal(records.length, 1);
  assert.equal(records[0].title, 'Data Science Intern');
  assert.equal(records[0].organization, 'Research Labs');
  assert.equal(records[0].description, 'Work on ML research.');
  assert.deepEqual(records[0].eligibleCountries, ['India', 'Japan']);
  assert.equal(records[0].eligibleCountriesStatus, 'SPECIFIED');
});

// TEST 3: Unspecified country eligibility
await runTest('Unspecified country eligibility', async () => {
  await mockFetch({
    data: {
      opportunities: [{
        title: 'Software Intern',
        organization: 'Tech Labs',
        applicationUrl: 'https://example.org/apply',
      }],
    },
  });

  const records = await fetchJsonApi(baseSource);

  assert.equal(records.length, 1);
  assert.deepEqual(records[0].eligibleCountries, []);
  assert.equal(records[0].eligibleCountriesStatus, 'NOT_SPECIFIED');
});

// TEST 4: Missing required fields and invalid HTTP URL
await runTest('Missing required fields are filtered', async () => {
  await mockFetch({
    data: {
      opportunities: [
        {
          title: 'Incomplete Listing',
          applicationUrl: 'https://example.org/apply',
        },
        {
          title: 'Valid Listing',
          organization: 'Valid Organization',
          applicationUrl: 'https://example.org/valid',
        },
        {
          title: 'Invalid URL',
          organization: 'Invalid Organization',
          applicationUrl: 'http://example.org/apply',
        },
      ],
    },
  });

  const records = await fetchJsonApi({
    ...baseSource,
    name: undefined,
    organizationName: undefined,
  });

  console.log(
    'Accepted records:',
    records.map(record => record.title)
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].title, 'Valid Listing');
});

// TEST 5: Invalid JSON rejection
await runTest('Invalid JSON is rejected', async () => {
  await mockFetch('{invalid json', true);

  await assert.rejects(
    () => fetchJsonApi(baseSource),
    /JSON API returned invalid JSON/
  );
});

// TEST 6: Incorrect itemsPath rejection
await runTest('Invalid itemsPath is rejected', async () => {
  await mockFetch({ unexpected: [] });

  await assert.rejects(
    () => fetchJsonApi(baseSource),
    /JSON API must return an array/
  );
});

// TEST 7: Exactly 100 JSON records are accepted
await runTest('JSON API accepts exactly 100 records', async () => {
  const opportunities = Array.from({ length: 100 }, (_, index) => ({
    title: `Internship ${index + 1}`,
    organization: 'Example Labs',
    applicationUrl: `https://example.org/apply/${index + 1}`,
  }));

  await mockFetch({
    data: { opportunities },
  });

  const records = await fetchJsonApi(baseSource);

  assert.equal(records.length, 100);
});

// TEST 8: More than 100 JSON records are rejected
await runTest('JSON API rejects 101 records', async () => {
  const opportunities = Array.from({ length: 101 }, (_, index) => ({
    title: `Internship ${index + 1}`,
    organization: 'Example Labs',
    applicationUrl: `https://example.org/apply/${index + 1}`,
  }));

  await mockFetch({
    data: { opportunities },
  });

  await assert.rejects(
    () => fetchJsonApi(baseSource),
    /maximum allowed is 100/
  );
});


const xmlSource = {
  name: 'Example XML Source',
  organizationName: 'Example Organization',
  endpointUrl: 'https://example.test/feed',
};

// TEST 9: RSS accepts exactly 100 records
await runTest('RSS accepts exactly 100 records', async () => {
  await mockXmlFetch(makeRssFeed(100));

  const records = await fetchRssFeed(xmlSource);

  assert.equal(records.length, 100);
});

// TEST 10: RSS rejects 101 records
await runTest('RSS rejects 101 records', async () => {
  await mockXmlFetch(makeRssFeed(101));

  await assert.rejects(
    () => fetchRssFeed(xmlSource),
    /maximum allowed is 100/
  );
});

// TEST 11: Atom accepts exactly 100 records
await runTest('Atom accepts exactly 100 records', async () => {
  await mockXmlFetch(makeAtomFeed(100));

  const records = await fetchAtomFeed(xmlSource);

  assert.equal(records.length, 100);
});

// TEST 12: Atom rejects 101 records
await runTest('Atom rejects 101 records', async () => {
  await mockXmlFetch(makeAtomFeed(101));

  await assert.rejects(
    () => fetchAtomFeed(xmlSource),
    /maximum allowed is 100/
  );
});



console.log('\nJSON adapter tests completed.');
