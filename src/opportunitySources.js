
// ==========================================
// PINK IN TECH - OPPORTUNITY SOURCE REGISTRY
// ==========================================

// No provider is approved by default.
// Add a domain only after reviewing its terms
// and confirming permission to redistribute listings.

export const APPROVED_SOURCE_DOMAINS = [];

export const SUPPORTED_ADAPTER_TYPES = Object.freeze([
  'RSS',
  'ATOM',
  'JSON_API',
]);

export const OPPORTUNITY_CATEGORIES = Object.freeze([
  'Internships',
  'Jobs',
  'Hackathons',
  'Research',
  'Scholarships',
  'Conferences',
  'Competitions',
  'Workshops',
]);

export const OPPORTUNITY_SCOPES = Object.freeze([
  'INDIA',
  'INTERNATIONAL',
  'GLOBAL',
]);

// ==========================================
// HTTPS URL VALIDATION
// ==========================================

function isValidHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }

  try {
    const url = new URL(value.trim());

    return (
      url.protocol === 'https:' &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

// ==========================================
// DOMAIN VALIDATION
// ==========================================

export function isApprovedSourceDomain(endpointUrl) {
  try {
    const url = new URL(endpointUrl);

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    ) {
      return false;
    }

    const hostname = url.hostname.toLowerCase();

    return APPROVED_SOURCE_DOMAINS.some(
      domain => hostname === domain.toLowerCase()
    );
  } catch {
    return false;
  }
}

// ==========================================
// SOURCE CONFIGURATION VALIDATION
// ==========================================

export function validateSourceConfiguration(source) {
  const errors = [];

  if (
    !source ||
    typeof source !== 'object' ||
    Array.isArray(source)
  ) {
    return {
      valid: false,
      errors: ['A valid source configuration is required.'],
    };
  }

  if (
    typeof source.id !== 'string' ||
    !source.id.trim()
  ) {
    errors.push('Source ID is required.');
  }

  if (
    typeof source.name !== 'string' ||
    !source.name.trim()
  ) {
    errors.push('Source name is required.');
  }

  if (
    source.opportunityScope &&
    !OPPORTUNITY_SCOPES.includes(
      String(source.opportunityScope).trim().toUpperCase()
    )
  ) {
    errors.push('Unsupported opportunity scope.');
  }

  // Enabled/disabled status is not a configuration error.
  // Synchronization independently blocks disabled sources.

  if (
    !SUPPORTED_ADAPTER_TYPES.includes(
      String(source.adapterType || '').toUpperCase()
    )
  ) {
    errors.push('Unsupported source adapter.');
  }

  if (!isApprovedSourceDomain(source.endpointUrl)) {
    errors.push('Source endpoint domain is not approved.');
  }

  if (!isValidHttpsUrl(source.attributionUrl)) {
    errors.push('A valid HTTPS attribution URL is required.');
  }

  if (source.redistributionAllowed !== true) {
    errors.push(
      'Explicit redistribution permission is required.'
    );
  }

  if (source.attributionRequired !== true) {
    errors.push(
      'Attribution requirements must be explicitly confirmed.'
    );
  }

  if (!isValidHttpsUrl(source.permissionEvidenceUrl)) {
    errors.push(
      'Evidence of redistribution permission is required.'
    );
  }

  if (!Array.isArray(source.opportunityCategories)) {
    errors.push('Opportunity categories must be an array.');
  } else {
    const invalidCategories = source.opportunityCategories.filter(
      category => !OPPORTUNITY_CATEGORIES.includes(category)
    );

    if (
      source.opportunityCategories.length === 0 ||
      invalidCategories.length > 0
    ) {
      errors.push(
        'Source must contain at least one supported opportunity category.'
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
