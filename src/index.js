
import Resolver from '@forge/resolver';
import { searchLiveOpportunities } from './liveDiscovery.js';
import { kvs } from '@forge/kvs';

import {
  getAllOpportunities,
  getAllSources,
  getSource,
  saveSource,
  deleteSource,
  getSyncState,
  deleteSyncState,
  getSourceLinks,
  deleteSourceLink,
} from './opportunityStore.js';

import {
  syncOpportunitySources,
  syncOpportunitySource,
} from './opportunitySync.js';

import {
  validateSourceConfiguration,
  SUPPORTED_ADAPTER_TYPES,
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_SCOPES,
} from './opportunitySources.js';

const resolver = new Resolver();
// ==========================================
// UNIFIED OPPORTUNITY CATALOGUE
// ==========================================



async function getOpportunityCatalogue() {
  const [
    persistedOpportunities,
    existingApproved,
  ] = await Promise.all([
    getAllOpportunities(),
    kvs.get(APPROVED_OPPORTUNITIES_KEY),
  ]);

  const approved = Array.isArray(existingApproved)
    ? existingApproved
    : [];

  const persisted = Array.isArray(persistedOpportunities)
    ? persistedOpportunities
    : [];

  // Preserve the established precedence:
  // Demo -> Persisted -> Admin-approved.
  const catalogue = [
    ...DEMO_OPPORTUNITIES,
    ...persisted,
    ...approved,
  ];

  // First, keep the latest record for duplicate IDs.
  const opportunitiesById = new Map();

    for (const opportunity of catalogue) {
    if (opportunity?.id) {
      // Move repeated IDs to the latest source position.
      opportunitiesById.delete(opportunity.id);

      opportunitiesById.set(
        opportunity.id,
        opportunity
      );
    }
  }

  // Next, remove duplicates based on listing content.
  // Later records take precedence over earlier records.
  const opportunitiesByContent = new Map();

  for (const opportunity of opportunitiesById.values()) {
    const title = String(
      opportunity?.title ?? ''
    ).trim().toLowerCase();

    const organization = String(
      opportunity?.organization ?? ''
    ).trim().toLowerCase();

    const applicationUrl = String(
      opportunity?.applicationUrl ?? ''
    ).trim().toLowerCase();

    // Keep incomplete records separately rather than
    // accidentally grouping unrelated opportunities.
    if (!title || !organization || !applicationUrl) {
      opportunitiesByContent.set(
        `id:${opportunity.id}`,
        opportunity
      );
      continue;
    }

    const contentKey = JSON.stringify([
      title,
      organization,
      applicationUrl,
    ]);

    opportunitiesByContent.set(
      contentKey,
      opportunity
    );
  }

  return Array.from(opportunitiesByContent.values());
}

// ==========================================
// DEMO OPPORTUNITIES
// ==========================================

const DEMO_OPPORTUNITIES = [
  {
    id: 'demo-internship-001',
    title: 'Women in Tech Summer Internship',
    organization: 'Example Technology Company',
    category: 'Internships',
    mode: 'Remote',
    description: 'Explore software engineering and AI opportunities.',
    verificationStatus: 'DEMO',
  },
  {
    id: 'demo-hackathon-001',
    title: 'Women Innovators Hackathon',
    organization: 'Example Innovation Community',
    category: 'Hackathons',
    mode: 'Hybrid',
    description: 'Build solutions and showcase your ideas.',
    verificationStatus: 'DEMO',
  },
  {
    id: 'demo-research-001',
    title: 'AI Research Fellowship',
    organization: 'Example Research Institute',
    category: 'Research',
    mode: 'On-site',
    description: 'Explore research opportunities in artificial intelligence.',
    verificationStatus: 'DEMO',
  },
];

// ==========================================
// COMMON HELPERS
// ==========================================

function getAccountId(accountId) {
  if (!accountId || accountId === 'unidentified') {
    throw new Error('A signed-in Atlassian user is required.');
  }

  return accountId;
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cleanText(value, field, maxLength = 500, required = false) {
  const result = String(value ?? '').trim();

  if (required && !result) {
    throw new Error(`${field} is required.`);
  }

  if (result.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }

  return result;
}

function validateOptionalUrl(value, field) {
  const url = cleanText(value, field, 1000);

  if (!url) return '';

  try {
    const parsed = new URL(url);

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error();
    }

    return url;
  } catch {
    throw new Error(`${field} must be a valid HTTP or HTTPS URL.`);
  }
}

// ==========================================
// STORAGE KEYS
// ==========================================

function getUserStorageKey(accountId) {
  return `pink-in-tech:saved:${getAccountId(accountId)}`;
}

function getApplicationsStorageKey(accountId) {
  return `pink-in-tech:applications:${getAccountId(accountId)}`;
}

function getTasksStorageKey(accountId) {
  return `pink-in-tech:tasks:${getAccountId(accountId)}`;
}

function getProjectsStorageKey(accountId) {
  return `pink-in-tech:projects:${getAccountId(accountId)}`;
}
// Shared queue for opportunity submissions awaiting review.
const OPPORTUNITY_SUBMISSIONS_KEY =
  'pink-in-tech:opportunity-submissions';
// Shared storage for opportunities approved by an admin.
const APPROVED_OPPORTUNITIES_KEY =
  'pink-in-tech:approved-opportunities';

// Verify the actual Forge user account against the encrypted admin list.
function isOpportunityAdmin(accountId) {
  const configuredAdmins = String(
    process.env.PINK_IN_TECH_ADMIN_ACCOUNT_IDS || ''
  )
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);

  return configuredAdmins.includes(getAccountId(accountId));
}

 // ==========================================
 // 1. OPPORTUNITY DISCOVERY
 // ==========================================

resolver.define('searchLiveOpportunities', async ({ payload }) => {
  return searchLiveOpportunities(payload || {});
});

resolver.define('getOpportunities', async () => {
  const opportunities = await getOpportunityCatalogue();

  return {
    opportunities,
    source: 'AGGREGATOR',
  };
});

resolver.define('getDashboardSummary', async () => {
  const opportunities = await getOpportunityCatalogue();

  return {
    totalOpportunities: opportunities.length,

    internships: opportunities.filter(
      item => item.category === 'Internships'
    ).length,

    hackathons: opportunities.filter(
      item => item.category === 'Hackathons'
    ).length,

    research: opportunities.filter(
      item => item.category === 'Research'
    ).length,

    source: 'AGGREGATOR',
  };
});

resolver.define('getSavedOpportunities', async ({ context }) => {
  const savedIds = await kvs.get(
    getUserStorageKey(context.accountId)
  );

  const ids = Array.isArray(savedIds) ? savedIds : [];
  const opportunities = await getOpportunityCatalogue();

  return opportunities.filter(item => ids.includes(item.id));
});

resolver.define('saveOpportunity', async ({ payload, context }) => {
  const opportunityId = payload?.opportunityId;

  if (typeof opportunityId !== 'string') {
    throw new Error('A valid opportunity ID is required.');
  }

  const opportunities = await getOpportunityCatalogue();

  const exists = opportunities.some(
    item => item.id === opportunityId
  );

  if (!exists) {
    throw new Error('Opportunity not found.');
  }

  const key = getUserStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const savedIds = Array.isArray(existing) ? existing : [];

  if (!savedIds.includes(opportunityId)) {
    savedIds.push(opportunityId);
    await kvs.set(key, savedIds);
  }

  return {
    success: true,
    message: 'Opportunity saved successfully.',
  };
});

// ==========================================
// OPPORTUNITY SUBMISSION AND REVIEW QUEUE
// ==========================================

const SUBMISSION_CATEGORIES = [
  'Internships',
  'Jobs',
  'Research',
  'Scholarships',
  'Fellowships',
  'Hackathons',
  'Conferences',
  'Workshops',
  'Competitions',
  'Other',
];

const GENDER_ELIGIBILITY_OPTIONS = [
  'WOMEN_ONLY',
  'WOMEN_PREFERRED',
  'OPEN_TO_ALL',
  'NOT_SPECIFIED',
];

const SUBMISSION_SOURCE_TYPES = [
  'WhatsApp Channel',
  'Official Portal',
  'Company Career Page',
  'University or IIT Announcement',
  'Recruiter',
  'Other',
];

resolver.define('submitOpportunity', async ({ payload, context }) => {
  const accountId = getAccountId(context.accountId);

  const title = cleanText(
    payload?.title,
    'Opportunity title',
    250,
    true
  );

  const organization = cleanText(
    payload?.organization,
    'Organization',
    200,
    true
  );

  const category = cleanText(
    payload?.category,
    'Category',
    60,
    true
  );

  if (!SUBMISSION_CATEGORIES.includes(category)) {
    throw new Error('Please select a valid opportunity category.');
  }

  const genderEligibility =
    payload?.genderEligibility || 'NOT_SPECIFIED';

  if (!GENDER_ELIGIBILITY_OPTIONS.includes(genderEligibility)) {
    throw new Error('Invalid gender eligibility selection.');
  }

  const sourceType = cleanText(
    payload?.sourceType,
    'Source type',
    80,
    true
  );

  if (!SUBMISSION_SOURCE_TYPES.includes(sourceType)) {
    throw new Error('Please select a valid source type.');
  }

  const applicationUrl = validateOptionalUrl(
    payload?.applicationUrl,
    'Application URL'
  );

  const sourceUrl = validateOptionalUrl(
    payload?.sourceUrl,
    'Original source URL'
  );

  if (!applicationUrl || !sourceUrl) {
    throw new Error(
      'Both the original source URL and application URL are required.'
    );
  }

  const sourceName = cleanText(
    payload?.sourceName,
    'Source name',
    200,
    true
  );

  const submission = {
    id: makeId('submission'),
    title,
    organization,
    category,
    description: cleanText(
      payload?.description,
      'Description',
      2000
    ),
    country: cleanText(
      payload?.country,
      'Country',
      100
    ) || 'Not specified',
    location: cleanText(
      payload?.location,
      'Location',
      200
    ),
    mode: cleanText(
      payload?.mode,
      'Mode',
      50
    ) || 'Not specified',
    eligibility: cleanText(
      payload?.eligibility,
      'Eligibility',
      1000
    ) || 'Not specified',
    genderEligibility,
    deadline: cleanText(
      payload?.deadline,
      'Deadline',
      100
    ),
    applicationUrl,
    sourceType,
    sourceName,
    sourceUrl,

    submittedBy: accountId,
    status: 'PENDING_REVIEW',
    reviewNotes: '',
    submittedAt: new Date().toISOString(),
    reviewedAt: null,
  };

  const existing = await kvs.get(OPPORTUNITY_SUBMISSIONS_KEY);
  const submissions = Array.isArray(existing) ? existing : [];

  // Avoid duplicate submissions with the same application URL.
  const duplicate = submissions.find(item =>
    item.applicationUrl === applicationUrl &&
    item.status !== 'REJECTED'
  );

  if (duplicate) {
    return {
      success: true,
      duplicate: true,
      message: 'This application link has already been submitted.',
      submissionId: duplicate.id,
    };
  }

  submissions.unshift(submission);

  await kvs.set(
    OPPORTUNITY_SUBMISSIONS_KEY,
    submissions
  );

  return {
    success: true,
    duplicate: false,
    message: 'Opportunity submitted for review.',
    submissionId: submission.id,
    status: submission.status,
  };
});

// Contributors can check the status of their own submissions.
resolver.define('getMyOpportunitySubmissions', async ({ context }) => {
  const accountId = getAccountId(context.accountId);

  const existing = await kvs.get(OPPORTUNITY_SUBMISSIONS_KEY);
  const submissions = Array.isArray(existing) ? existing : [];

  return submissions
    .filter(item => item.submittedBy === accountId)
    .map(item => ({
      id: item.id,
      title: item.title,
      organization: item.organization,
      category: item.category,
      status: item.status,
      reviewNotes: item.reviewNotes || '',
      submittedAt: item.submittedAt,
      reviewedAt: item.reviewedAt,
    }));
});

// ==========================================
// ADMIN-ONLY OPPORTUNITY REVIEW
// ==========================================
// Tell the frontend whether the signed-in user is an authorized admin.
resolver.define('getOpportunityAdminStatus', async ({ context }) => {
  return {
    isAdmin: isOpportunityAdmin(context.accountId),
  };
});

// Only authorized admins can access pending submissions.
resolver.define('getPendingOpportunitySubmissions', async ({ context }) => {
  if (!isOpportunityAdmin(context.accountId)) {
    throw new Error('Access denied. Admin permission is required.');
  }

  const existing = await kvs.get(OPPORTUNITY_SUBMISSIONS_KEY);
  const submissions = Array.isArray(existing) ? existing : [];

  return submissions.filter(
    item => item.status === 'PENDING_REVIEW'
  );
});

// Approve or reject a pending opportunity submission.
resolver.define('reviewOpportunitySubmission', async ({ payload, context }) => {
  if (!isOpportunityAdmin(context.accountId)) {
    throw new Error('Access denied. Admin permission is required.');
  }

  const submissionId = cleanText(
    payload?.submissionId,
    'Submission ID',
    200,
    true
  );

  const decision = cleanText(
    payload?.decision,
    'Review decision',
    20,
    true
  ).toUpperCase();

  if (!['APPROVE', 'REJECT'].includes(decision)) {
    throw new Error('Decision must be APPROVE or REJECT.');
  }

  const reviewNotes = cleanText(
    payload?.reviewNotes,
    'Review notes',
    1000
  );

  const existingSubmissions = await kvs.get(
    OPPORTUNITY_SUBMISSIONS_KEY
  );

  const submissions = Array.isArray(existingSubmissions)
    ? existingSubmissions
    : [];

  const index = submissions.findIndex(
    item => item.id === submissionId
  );

  if (index === -1) {
    throw new Error('Opportunity submission not found.');
  }

  const submission = submissions[index];

  if (submission.status !== 'PENDING_REVIEW') {
    throw new Error('This submission has already been reviewed.');
  }

  if (decision === 'APPROVE') {
    const existingApproved = await kvs.get(
      APPROVED_OPPORTUNITIES_KEY
    );

    const approved = Array.isArray(existingApproved)
      ? existingApproved
      : [];

    const duplicate = approved.some(
      item => item.applicationUrl === submission.applicationUrl
    );

    if (duplicate) {
      throw new Error('This opportunity has already been approved.');
    }

    approved.unshift({
      id: submission.id,
      title: submission.title,
      organization: submission.organization,
      category: submission.category,
      description: submission.description,
      country: submission.country,
      location: submission.location,
      mode: submission.mode,
      eligibility: submission.eligibility,
      genderEligibility: submission.genderEligibility,
      deadline: submission.deadline,
      applicationUrl: submission.applicationUrl,
      sourceName: submission.sourceName,
      sourceType: submission.sourceType,
      sourceUrl: submission.sourceUrl,
      verificationStatus: 'APPROVED_BY_ADMIN',
      publishedAt: new Date().toISOString(),
    });

    await kvs.set(APPROVED_OPPORTUNITIES_KEY, approved);
  }

  submissions[index] = {
    ...submission,
    status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    reviewNotes,
    reviewedAt: new Date().toISOString(),
    reviewedBy: getAccountId(context.accountId),
  };

  await kvs.set(OPPORTUNITY_SUBMISSIONS_KEY, submissions);

  return {
    success: true,
    submissionId,
    status: submissions[index].status,
    message: decision === 'APPROVE'
      ? 'Opportunity approved successfully.'
      : 'Opportunity rejected.',
  };
});


// ==========================================
// 2. APPLICATION TRACKER
// ==========================================

const APPLICATION_STAGES = [
  'Interested',
  'Applied',
  'Assessment',
  'Interview',
  'Offer',
  'Rejected',
];

resolver.define('getApplications', async ({ context }) => {
  const records = await kvs.get(
    getApplicationsStorageKey(context.accountId)
  );

  return Array.isArray(records) ? records : [];
});

resolver.define('addApplication', async ({ payload, context }) => {
  const opportunityId = String(payload?.opportunityId || '').trim();

  if (!opportunityId) {
    throw new Error('An opportunity ID is required.');
  }

  const opportunities = await getOpportunityCatalogue();

  const opportunity = opportunities.find(
  item => item.id === opportunityId
  );
  if (!opportunity) {
    throw new Error('Opportunity not found in the current catalogue.');
  }

  const key = getApplicationsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const applications = Array.isArray(existing) ? existing : [];

  const alreadyTracked = applications.find(
    item => item.opportunityId === opportunityId
  );

  if (alreadyTracked) {
    return {
      success: true,
      alreadyTracked: true,
      application: alreadyTracked,
    };
  }

  const now = new Date().toISOString();

  const application = {
    id: makeId('application'),
    opportunityId: opportunity.id,
    title: opportunity.title,
    organization: opportunity.organization,
    category: opportunity.category,
    mode: opportunity.mode || '',
    verificationStatus: opportunity.verificationStatus || 'Not specified',
    applicationDate: cleanText(payload?.applicationDate, 'Application date', 30),
    deadline: cleanText(payload?.deadline, 'Deadline', 30),
    stage: 'Interested',
    notes: '',
    createdAt: now,
    updatedAt: now,
  };

  applications.push(application);
  await kvs.set(key, applications);

  return {
    success: true,
    alreadyTracked: false,
    application,
  };
});

resolver.define('updateApplication', async ({ payload, context }) => {
  const applicationId = cleanText(
    payload?.applicationId,
    'Application ID',
    200,
    true
  );

  const key = getApplicationsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const applications = Array.isArray(existing) ? existing : [];

  const index = applications.findIndex(
    item => item.id === applicationId
  );

  if (index === -1) {
    throw new Error('Application not found.');
  }

  const updates = payload?.updates || {};
  const allowedFields = ['stage', 'applicationDate', 'deadline', 'notes'];

  for (const field of allowedFields) {
    if (!Object.prototype.hasOwnProperty.call(updates, field)) continue;

    if (
      field === 'stage' &&
      !APPLICATION_STAGES.includes(updates.stage)
    ) {
      throw new Error('Invalid application stage.');
    }

    applications[index][field] = cleanText(
      updates[field],
      field,
      field === 'notes' ? 2000 : 100
    );
  }

  applications[index].updatedAt = new Date().toISOString();

  await kvs.set(key, applications);

  return {
    success: true,
    application: applications[index],
  };
});

resolver.define('deleteApplication', async ({ payload, context }) => {
  const applicationId = cleanText(
    payload?.applicationId,
    'Application ID',
    200,
    true
  );

  const key = getApplicationsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const applications = Array.isArray(existing) ? existing : [];

  const updated = applications.filter(
    item => item.id !== applicationId
  );

  if (updated.length === applications.length) {
    throw new Error('Application not found.');
  }

  await kvs.set(key, updated);

  return { success: true, applications: updated };
});


// ==========================================
// SOURCE MANAGEMENT - ADMIN ONLY
// ==========================================

function requireSourceManagementAdmin(accountId) {
  if (!isOpportunityAdmin(accountId)) {
    throw new Error('Access denied. Admin permission is required.');
  }
}

function getManagedSourceId(value) {
  return cleanText(value, 'Source ID', 120, true);
}

// 1. List all managed sources with their sync state.
resolver.define('getManagedSources', async ({ context }) => {
  requireSourceManagementAdmin(context.accountId);

  const sources = await getAllSources();

  return Promise.all(
    sources.map(async source => {
      const syncState = await getSyncState(source.id);

      return {
        ...source,
        syncState: syncState || null,
      };
    })
  );
});

// 2. Create or update a source.


resolver.define('saveManagedSource', async ({ payload, context }) => {
  requireSourceManagementAdmin(context.accountId);

  const input = payload?.source || payload;

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('A valid source configuration is required.');
  }

  const requestedId = cleanText(input.id, 'Source ID', 120);
  const sourceId = requestedId || makeId('source');

  const existing = await getSource(sourceId);

  // Validate supported JSON field mapping keys.
  const allowedMappingFields = [
    'title',
    'organization',
    'applicationUrl',
    'sourceListingId',
    'category',
    'description',
    'publishedAt',
    'deadline',
    'mode',
    'country',
    'opportunityScope',
    'eligibleCountries',
    'eligibility',
    'genderEligibility',
  ];

  const fieldMapping = input.fieldMapping ?? existing?.fieldMapping ?? {};

  if (
    !fieldMapping ||
    typeof fieldMapping !== 'object' ||
    Array.isArray(fieldMapping)
  ) {
    throw new Error('Field mapping must be a valid object.');
  }

  for (const [field, rawPath] of Object.entries(fieldMapping)) {
    if (!allowedMappingFields.includes(field)) {
      throw new Error(`Unsupported field mapping: ${field}`);
    }

    const path = cleanText(rawPath, `Mapping path for ${field}`, 200, true);
    const parts = path.split('.');

    if (
      parts.length > 10 ||
      parts.some(part =>
        !part ||
        ['__proto__', 'prototype', 'constructor'].includes(part)
      )
    ) {
      throw new Error(`Invalid mapping path for ${field}.`);
    }

    fieldMapping[field] = path;
  }

  // Validate JSON response array path.
  const itemsPath = cleanText(
    input.itemsPath ?? existing?.itemsPath ?? 'items',
    'Items path',
    200
  ) || 'items';

  const itemsPathParts = itemsPath.split('.');

  if (
    itemsPathParts.length > 10 ||
    itemsPathParts.some(part =>
      !part ||
      ['__proto__', 'prototype', 'constructor'].includes(part)
    )
  ) {
    throw new Error('Invalid JSON API items path.');
  }

  // Normalize supported endpoint aliases.
  const endpointUrl = cleanText(
    input.endpointUrl || input.feedUrl || input.apiUrl ||
      existing?.endpointUrl || existing?.feedUrl || existing?.apiUrl,
    'Endpoint URL',
    1000,
    true
  );

  const categories = Array.isArray(input.opportunityCategories)
    ? input.opportunityCategories
    : existing?.opportunityCategories || [];

  const source = {
    id: sourceId,

    name: cleanText(
      input.name ?? existing?.name,
      'Source name',
      150,
      true
    ),

    organizationName: cleanText(
      input.organizationName ?? existing?.organizationName ?? '',
      'Organization name',
      200
    ),

    adapterType: cleanText(
      input.adapterType ?? existing?.adapterType,
      'Adapter type',
      30,
      true
    ).toUpperCase(),

    endpointUrl,

    itemsPath,
    fieldMapping,

    attributionUrl: cleanText(
      input.attributionUrl ?? existing?.attributionUrl,
      'Attribution URL',
      1000,
      true
    ),

    redistributionAllowed:
      typeof input.redistributionAllowed === 'boolean'
        ? input.redistributionAllowed
        : existing?.redistributionAllowed === true,

    attributionRequired:
      typeof input.attributionRequired === 'boolean'
        ? input.attributionRequired
        : existing?.attributionRequired === true,

    permissionEvidenceUrl: cleanText(
      input.permissionEvidenceUrl ?? existing?.permissionEvidenceUrl,
      'Permission evidence URL',
      1000,
      true
    ),

    opportunityCategories: categories,

    opportunityScope: cleanText(
      input.opportunityScope ?? existing?.opportunityScope ?? '',
      'Opportunity scope',
      30
    ).toUpperCase(),

    enabled: typeof input.enabled === 'boolean'
      ? input.enabled
      : existing?.enabled === true,
  };

  const validation = validateSourceConfiguration(source);

  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const saved = await saveSource(source);

  return {
    success: true,
    source: saved,
    message: existing
      ? 'Source configuration updated.'
      : 'Source configuration created.',
  };
});

// 3. Enable or disable a source.
resolver.define('toggleManagedSource', async ({ payload, context }) => {
  requireSourceManagementAdmin(context.accountId);

  const sourceId = getManagedSourceId(payload?.sourceId);
  const enabled = payload?.enabled;

  if (typeof enabled !== 'boolean') {
    throw new Error('Enabled must be true or false.');
  }

  const source = await getSource(sourceId);

  if (!source) {
    throw new Error('Source not found.');
  }

  if (enabled) {
    const validation = validateSourceConfiguration(source);

    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
  }

  const saved = await saveSource({
    ...source,
    enabled,
  });

  return {
    success: true,
    source: saved,
    message: enabled ? 'Source enabled.' : 'Source disabled.',
  };
});

// 4. Synchronize one selected source only.
resolver.define('syncManagedSource', async ({ payload, context }) => {
  requireSourceManagementAdmin(context.accountId);

  const sourceId = getManagedSourceId(payload?.sourceId);
  const source = await getSource(sourceId);

  if (!source) {
    throw new Error('Source not found.');
  }

  const result = await syncOpportunitySource(source);
  const syncState = await getSyncState(sourceId);

  return {
    success: ['SUCCESS', 'PARTIAL'].includes(result.status),
    result,
    syncState: syncState || null,
  };
});

// 5. Delete one source and its relationships.
// Opportunity records are deliberately preserved.
resolver.define('deleteManagedSource', async ({ payload, context }) => {
  requireSourceManagementAdmin(context.accountId);

  const sourceId = getManagedSourceId(payload?.sourceId);
  const source = await getSource(sourceId);

  if (!source) {
    throw new Error('Source not found.');
  }

  const links = await getSourceLinks(sourceId);

  for (const link of links) {
    await deleteSourceLink(sourceId, link.opportunityId);
  }

  await deleteSyncState(sourceId);
  await deleteSource(sourceId);

  return {
    success: true,
    sourceId,
    deletedLinks: links.length,
    message: 'Source configuration and relationships deleted. Opportunity records were preserved.',
  };
});


// ==========================================
// 3. MY TASKS - PERSONAL TASK MANAGER
// ==========================================

const TASK_PRIORITIES = ['Low', 'Medium', 'High'];

resolver.define('getTasks', async ({ context }) => {
  const records = await kvs.get(
    getTasksStorageKey(context.accountId)
  );

  return Array.isArray(records) ? records : [];
});

// Add a personal task.
resolver.define('addTask', async ({ payload, context }) => {
  const title = cleanText(payload?.title, 'Task title', 200, true);

  const priority = payload?.priority || 'Medium';

  if (!TASK_PRIORITIES.includes(priority)) {
    throw new Error('Invalid task priority.');
  }

  const task = {
    id: makeId('task'),
    title,
    description: cleanText(payload?.description, 'Description', 1000),
    dueDate: cleanText(payload?.dueDate, 'Due date', 30),
    priority,
    done: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const key = getTasksStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const tasks = Array.isArray(existing) ? existing : [];

  tasks.unshift(task);
  await kvs.set(key, tasks);

  return { success: true, task, tasks };
});

// Update a task, including its completion status.
resolver.define('updateTask', async ({ payload, context }) => {
  const taskId = cleanText(payload?.taskId, 'Task ID', 200, true);
  const updates = payload?.updates || {};

  const key = getTasksStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const tasks = Array.isArray(existing) ? existing : [];

  const index = tasks.findIndex(item => item.id === taskId);

  if (index === -1) {
    throw new Error('Task not found.');
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'title')) {
    tasks[index].title = cleanText(
      updates.title,
      'Task title',
      200,
      true
    );
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'description')) {
    tasks[index].description = cleanText(
      updates.description,
      'Description',
      1000
    );
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'dueDate')) {
    tasks[index].dueDate = cleanText(
      updates.dueDate,
      'Due date',
      30
    );
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'priority')) {
    if (!TASK_PRIORITIES.includes(updates.priority)) {
      throw new Error('Invalid task priority.');
    }

    tasks[index].priority = updates.priority;
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'done')) {
    if (typeof updates.done !== 'boolean') {
      throw new Error('Task completion must be true or false.');
    }

    tasks[index].done = updates.done;
  }

  tasks[index].updatedAt = new Date().toISOString();

  await kvs.set(key, tasks);

  return { success: true, task: tasks[index], tasks };
});

// Delete a task.
resolver.define('deleteTask', async ({ payload, context }) => {
  const taskId = cleanText(payload?.taskId, 'Task ID', 200, true);

  const key = getTasksStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const tasks = Array.isArray(existing) ? existing : [];

  const updated = tasks.filter(item => item.id !== taskId);

  if (updated.length === tasks.length) {
    throw new Error('Task not found.');
  }

  await kvs.set(key, updated);

  return { success: true, tasks: updated };
});

// ==========================================
// 4. MY WORK - PROJECT AND HACKATHON MANAGER
// ==========================================

const WORK_TYPES = [
  'Hackathon',
  'Project',
  'Research',
  'Assignment',
  'Other',
];

const WORK_STATUSES = [
  'Not Started',
  'In Progress',
  'Pending Submission',
  'Submitted',
  'Completed',
];

resolver.define('getProjects', async ({ context }) => {
  const records = await kvs.get(
    getProjectsStorageKey(context.accountId)
  );

  return Array.isArray(records) ? records : [];
});

// Add a project, hackathon or other work.
resolver.define('addProject', async ({ payload, context }) => {
  const title = cleanText(payload?.title, 'Work title', 200, true);

  const type = payload?.type || 'Project';

  if (!WORK_TYPES.includes(type)) {
    throw new Error('Invalid work type.');
  }

  const status = payload?.status || 'Not Started';

  if (!WORK_STATUSES.includes(status)) {
    throw new Error('Invalid work status.');
  }

  const project = {
    id: makeId('project'),
    title,
    type,
    organization: cleanText(payload?.organization, 'Organization', 200),
    description: cleanText(payload?.description, 'Description', 2000),
    githubUrl: validateOptionalUrl(payload?.githubUrl, 'GitHub URL'),
    submissionUrl: validateOptionalUrl(
      payload?.submissionUrl,
      'Submission URL'
    ),
    deadline: cleanText(payload?.deadline, 'Deadline', 30),
    status,
    teamMembers: cleanText(payload?.teamMembers, 'Team members', 1000),
    notes: cleanText(payload?.notes, 'Notes', 2000),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const key = getProjectsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const projects = Array.isArray(existing) ? existing : [];

  projects.unshift(project);
  await kvs.set(key, projects);

  return { success: true, project, projects };
});

// Update an existing project.
resolver.define('updateProject', async ({ payload, context }) => {
  const projectId = cleanText(
    payload?.projectId,
    'Project ID',
    200,
    true
  );

  const updates = payload?.updates || {};

  const key = getProjectsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const projects = Array.isArray(existing) ? existing : [];

  const index = projects.findIndex(item => item.id === projectId);

  if (index === -1) {
    throw new Error('Project or work item not found.');
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'title')) {
    projects[index].title = cleanText(
      updates.title,
      'Work title',
      200,
      true
    );
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'type')) {
    if (!WORK_TYPES.includes(updates.type)) {
      throw new Error('Invalid work type.');
    }

    projects[index].type = updates.type;
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
    if (!WORK_STATUSES.includes(updates.status)) {
      throw new Error('Invalid work status.');
    }

    projects[index].status = updates.status;
  }

  const textFields = {
    organization: 200,
    description: 2000,
    deadline: 30,
    teamMembers: 1000,
    notes: 2000,
  };

  for (const [field, maxLength] of Object.entries(textFields)) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      projects[index][field] = cleanText(
        updates[field],
        field,
        maxLength
      );
    }
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'githubUrl')) {
    projects[index].githubUrl = validateOptionalUrl(
      updates.githubUrl,
      'GitHub URL'
    );
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'submissionUrl')) {
    projects[index].submissionUrl = validateOptionalUrl(
      updates.submissionUrl,
      'Submission URL'
    );
  }

  projects[index].updatedAt = new Date().toISOString();

  await kvs.set(key, projects);

  return {
    success: true,
    project: projects[index],
    projects,
  };
});

// Delete a project or work item.
resolver.define('deleteProject', async ({ payload, context }) => {
  const projectId = cleanText(
    payload?.projectId,
    'Project ID',
    200,
    true
  );

  const key = getProjectsStorageKey(context.accountId);
  const existing = await kvs.get(key);
  const projects = Array.isArray(existing) ? existing : [];

  const updated = projects.filter(item => item.id !== projectId);

  if (updated.length === projects.length) {
    throw new Error('Project or work item not found.');
  }

  await kvs.set(key, updated);

  return { success: true, projects: updated };
});

// ==========================================
// FORGE RESOLVER EXPORT
// ==========================================

export const handler = resolver.getDefinitions();

// ==========================================
// 5. ROVO ACTION - OPPORTUNITY SEARCH
// ==========================================


export async function rovoLiveOpportunitySearch(payload) {
  return searchLiveOpportunities(payload || {});
}

export async function rovoOpportunitySearch(payload) {
  const keyword = String(payload?.keyword || '').trim().toLowerCase();
  const category = String(payload?.category || '').trim().toLowerCase();

  const opportunities = await getOpportunityCatalogue();

  const matches = opportunities.filter(item => {
    const searchableText = [
      item.title,
      item.organization,
      item.description,
      item.category,
      item.mode,
      item.country,
      item.eligibility,
      item.genderEligibility,
    ].join(' ').toLowerCase();

    const matchesKeyword =
      !keyword || searchableText.includes(keyword);

    const matchesCategory =
      !category || String(item.category ?? '').trim().toLowerCase() === category;

    return matchesKeyword && matchesCategory;
  });

  return {
    source: 'AGGREGATOR',
    message: matches.length
      ? 'These listings are from the current opportunity catalogue. Check each source and original application link for details.'
      : 'No matching opportunities were found in the current catalogue.',
    count: matches.length,
    opportunities: matches,
  };
}

// ==========================================
// SCHEDULED OPPORTUNITY SYNCHRONIZATION
// ==========================================

export async function opportunitySyncScheduledTrigger() {
  console.log('Pink in Tech opportunity sync started.');

  try {
    const result = await syncOpportunitySources();

    console.log(
      'Pink in Tech opportunity sync completed:',
      JSON.stringify(result)
    );

    return result;
  } catch (error) {
    console.error(
      'Pink in Tech scheduled synchronization failed:',
      error
    );

    throw error;
  }
}