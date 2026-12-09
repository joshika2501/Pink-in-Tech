
// ==========================================
// PINK IN TECH - MODULAR OPPORTUNITY AGGREGATOR
// ==========================================

// Add a source here only after its terms explicitly
// permit displaying or redistributing its listings.

export const OPPORTUNITY_SOURCES = [];

// ==========================================
// COMMON HELPERS
// ==========================================

function text(value, maxLength = 500) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function safeHttpsUrl(value) {
  try {
    const parsed = new URL(String(value ?? '').trim());

    if (parsed.protocol !== 'https:') {
      return '';
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

// ==========================================
// CATEGORY NORMALIZATION
// ==========================================

function normalizeCategory(value) {
  const category = text(value, 60).toLowerCase();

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

// ==========================================
// SOURCE PERMISSION CHECK
// ==========================================

function isApprovedSource(source) {
  return Boolean(
    source &&
    source.id &&
    source.name &&
    source.redistributionAllowed === true &&
    source.attributionRequired === true &&
    typeof source.adapter === 'function' &&
    safeHttpsUrl(source.attributionUrl)
  );
}

// ==========================================
// STABLE ID GENERATION
// ==========================================

function createStableId(title, organization, applicationUrl) {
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

// ==========================================
// OPPORTUNITY NORMALIZATION
// ==========================================

function normalizeOpportunity(record, source) {
  if (!record || typeof record !== 'object') {
    return null;
  }

  const title = text(record.title, 250);
  const organization = text(record.organization, 200);
  const applicationUrl = safeHttpsUrl(record.applicationUrl);

  if (!title || !organization || !applicationUrl) {
    return null;
  }

  const sourceListingId = text(record.sourceListingId, 200);

  const id = sourceListingId
    ? `${source.id}-${sourceListingId}`
    : `${source.id}-${createStableId(
        title,
        organization,
        applicationUrl
      )}`;

  return {
    id,
    title,
    organization,
    category: normalizeCategory(record.category),
    mode: text(record.mode, 50) || 'Not specified',
    description: text(record.description, 2000),
    country: text(record.country, 100) || 'Not specified',
    eligibility: text(record.eligibility, 1000) || 'Not specified',

    // Do not infer gender eligibility.
    genderEligibility:
      record.genderEligibility === 'WOMEN_ONLY' ||
      record.genderEligibility === 'WOMEN_PREFERRED' ||
      record.genderEligibility === 'OPEN_TO_ALL'
        ? record.genderEligibility
        : 'NOT_SPECIFIED',

    deadline: text(record.deadline, 100),
    applicationUrl,
    sourceName: text(source.name, 120),
    sourceUrl: safeHttpsUrl(source.attributionUrl),
    publishedAt: text(record.publishedAt, 50),
    expiresAt: text(record.expiresAt, 50),

    verificationStatus: 'SOURCE_LISTED',
    lastVerifiedAt: new Date().toISOString(),
  };
}

// ==========================================
// DUPLICATE REMOVAL
// ==========================================

function deduplicateOpportunities(opportunities) {
  const seen = new Set();

  return opportunities.filter(item => {
    const key = [
      item.title.toLowerCase(),
      item.organization.toLowerCase(),
      item.applicationUrl.toLowerCase(),
    ].join('|');

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

// ==========================================
// MAIN AGGREGATOR
// ==========================================

export async function getAggregatedOpportunities() {
  const collected = [];
  const sourceResults = [];

  for (const source of OPPORTUNITY_SOURCES) {
    if (!isApprovedSource(source)) {
      sourceResults.push({
        source: source?.name || 'Unknown source',
        status: 'BLOCKED',
        count: 0,
      });

      continue;
    }

    try {
      const records = await source.adapter();

      if (!Array.isArray(records)) {
        throw new Error(
          'Source adapter did not return a listing array.'
        );
      }

      const normalized = records
        .map(record => normalizeOpportunity(record, source))
        .filter(Boolean);

      collected.push(...normalized);

      sourceResults.push({
        source: source.name,
        status: 'SUCCESS',
        count: normalized.length,
      });
    } catch (error) {
      console.error(
        `Opportunity source failed: ${source.name}`,
        error
      );

      sourceResults.push({
        source: source.name,
        status: 'ERROR',
        count: 0,
      });
    }
  }

  const opportunities = deduplicateOpportunities(collected);

  return {
    opportunities,
    source: 'AGGREGATOR',
    sourceCount: sourceResults.length,
    sources: sourceResults,
    lastUpdated: new Date().toISOString(),
  };
}
