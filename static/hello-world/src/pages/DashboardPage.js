import React, { useEffect, useMemo, useState } from 'react';
import { invoke } from '@forge/bridge';
import Sidebar from '../components/Sidebar';
import './DashboardPage.css';

const categories = [
  'All', 'Internships', 'Hackathons',
  'Research', 'Scholarships', 'Conferences'
];

const APPLICATION_STAGES = [
  'Interested', 'Applied', 'Assessment',
  'Interview', 'Offer', 'Rejected'
];

const TASK_PRIORITIES = ['Low', 'Medium', 'High'];

const WORK_TYPES = [
  'Hackathon', 'Project', 'Research', 'Assignment', 'Other'
];

const WORK_STATUSES = [
  'Not Started',
  'In Progress',
  'Pending Submission',
  'Submitted',
  'Completed'
];

const sectionDescriptions = {
  'Discover Opportunities': 'Explore opportunities from across the world.',
  'Saved Opportunities': 'Your bookmarked opportunities, all in one place.',
  'Application Tracker': 'Keep track of every step in your application journey.',
  'Calendar': 'Stay ahead of important dates and deadlines.',
  'My Work': 'Organize your projects, hackathons, tasks and submissions.',
  'Submit Opportunity': 'Share internships, research opportunities, hackathons and other career opportunities with the Pink in Tech community.'
};

const emptyTask = {
  title: '',
  description: '',
  dueDate: '',
  priority: 'Medium'
};

const emptyProject = {
  title: '',
  type: 'Project',
  organization: '',
  description: '',
  githubUrl: '',
  submissionUrl: '',
  deadline: '',
  status: 'Not Started',
  teamMembers: '',
  notes: ''
};
const emptyOpportunitySubmission = {
  title: '',
  organization: '',
  category: 'Internships',
  description: '',
  country: 'India',
  location: '',
  mode: 'Remote',
  eligibility: '',
  genderEligibility: 'NOT_SPECIFIED',
  deadline: '',
  applicationUrl: '',
  sourceType: 'Official Portal',
  sourceName: '',
  sourceUrl: ''
};

export default function DashboardPage({ onSignOut }) {
  const [activePage, setActivePage] = useState('Discover Opportunities');
  const [activeCategory, setActiveCategory] = useState('All');
  const [showAdminReview, setShowAdminReview] = useState(false);
  const [pendingSubmissions, setPendingSubmissions] = useState([]);
const [adminLoading, setAdminLoading] = useState(false);
const [reviewingSubmissionId, setReviewingSubmissionId] = useState(null);
const [reviewNotesDraft, setReviewNotesDraft] = useState({});
  const [search, setSearch] = useState('');

  const [opportunities, setOpportunities] = useState([]);
  const [savedIds, setSavedIds] = useState([]);
  const [applications, setApplications] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [submissionForm, setSubmissionForm] = useState({
  ...emptyOpportunitySubmission
});
const [submittingOpportunity, setSubmittingOpportunity] = useState(false);
const [mySubmissions, setMySubmissions] = useState([]);
const [submissionsLoading, setSubmissionsLoading] = useState(false);

  // SOURCE MANAGEMENT STATE
  const [managedSources, setManagedSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourceSaving, setSourceSaving] = useState(false);
  const [sourceActionId, setSourceActionId] = useState(null);
  const [editingSourceId, setEditingSourceId] = useState(null);

  const emptyManagedSource = {
    name: '',
    organizationName: '',
    adapterType: 'RSS',
    endpointUrl: '',
    itemsPath: 'items',
    fieldMappingText: '',
    attributionUrl: '',
    redistributionAllowed: false,
    attributionRequired: true,
    permissionEvidenceUrl: '',
    opportunityCategories: [],
    opportunityScope: 'INDIA',
    enabled: false
  };

  const [sourceForm, setSourceForm] = useState(emptyManagedSource);

  const [loading, setLoading] = useState(true);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [savingId, setSavingId] = useState(null);
  const [trackingId, setTrackingId] = useState(null);
  const [updatingApplicationId, setUpdatingApplicationId] = useState(null);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [updatingProjectId, setUpdatingProjectId] = useState(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Task modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [taskForm, setTaskForm] = useState(emptyTask);

  // Project modal state
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [projectFilter, setProjectFilter] = useState('All');

  // Safely capture input values before scheduling React state updates.
  const updateTaskField = (field, value) => {
    setTaskForm(previous => ({
      ...previous,
      [field]: value
    }));
  };

  const updateProjectField = (field, value) => {
    setProjectForm(previous => ({
      ...previous,
      [field]: value
    }));
  };
const updateSubmissionField = (field, value) => {
  setSubmissionForm(previous => ({
    ...previous,
    [field]: value
  }));
};
async function handleOpportunitySubmission(event) {
  event.preventDefault();

  try {
    setSubmittingOpportunity(true);
    setError('');
    setNotice('');

    const result = await invoke('submitOpportunity', submissionForm);

    if (result?.success) {
      setNotice(
        result.duplicate
          ? (result.message || 'This opportunity has already been submitted.')
          : 'Opportunity submitted successfully! It is now pending admin review.'
      );

      setSubmissionForm({ ...emptyOpportunitySubmission });

      setSubmissionsLoading(true);

      const submissionsResult = await invoke('getMyOpportunitySubmissions');

      setMySubmissions(
        Array.isArray(submissionsResult)
          ? submissionsResult
          : submissionsResult?.submissions || []
      );
    } else {
      setError(result?.message || 'Unable to submit this opportunity.');
    }
  } catch (err) {
    console.error('Opportunity submission failed:', err);
    setError(err?.message || 'Something went wrong while submitting the opportunity.');
  } finally {
    setSubmittingOpportunity(false);
    setSubmissionsLoading(false);
  }
}

  // ==========================================
  // SOURCE MANAGEMENT FUNCTIONS
  // ==========================================

  async function loadManagedSources() {
    try {
      setSourcesLoading(true);
      setError('');

      const result = await invoke('getManagedSources');
      setManagedSources(Array.isArray(result) ? result : []);
    } catch (err) {
      console.error('Source loading failed:', err);
      setError(err?.message || 'Unable to load managed sources.');
    } finally {
      setSourcesLoading(false);
    }
  }

  async function handleSaveManagedSource(event) {
    event.preventDefault();

    try {
      setSourceSaving(true);
      setError('');
      setNotice('');

      let fieldMapping = {};

      if (sourceForm.fieldMappingText.trim()) {
        fieldMapping = JSON.parse(sourceForm.fieldMappingText);

        if (
          !fieldMapping ||
          typeof fieldMapping !== 'object' ||
          Array.isArray(fieldMapping)
        ) {
          throw new Error('Field mapping must be a JSON object.');
        }
      }

      const source = {
        ...(editingSourceId ? { id: editingSourceId } : {}),
        name: sourceForm.name.trim(),
        organizationName: sourceForm.organizationName.trim(),
        adapterType: sourceForm.adapterType,
        endpointUrl: sourceForm.endpointUrl.trim(),
        itemsPath: sourceForm.itemsPath.trim() || 'items',
        fieldMapping,
        attributionUrl: sourceForm.attributionUrl.trim(),
        redistributionAllowed: sourceForm.redistributionAllowed,
        attributionRequired: sourceForm.attributionRequired,
        permissionEvidenceUrl: sourceForm.permissionEvidenceUrl.trim(),
        opportunityCategories: sourceForm.opportunityCategories,
        opportunityScope: sourceForm.opportunityScope,
        enabled: sourceForm.enabled
      };

      const result = await invoke('saveManagedSource', { source });

      if (!result?.success) {
        throw new Error(result?.message || 'Could not save source.');
      }

      setNotice(result.message || 'Source saved successfully.');
      setSourceForm(emptyManagedSource);
      setEditingSourceId(null);

      await loadManagedSources();
    } catch (err) {
      console.error('Source save failed:', err);
      setError(err?.message || 'Unable to save source configuration.');
    } finally {
      setSourceSaving(false);
    }
  }

  async function handleToggleManagedSource(sourceId, enabled) {
    try {
      setSourceActionId(sourceId);
      setError('');
      setNotice('');

      const result = await invoke('toggleManagedSource', {
        sourceId,
        enabled
      });

      if (!result?.success) {
        throw new Error(result?.message || 'Could not update source status.');
      }

      setNotice(result.message || 'Source status updated.');
      await loadManagedSources();
    } catch (err) {
      console.error('Source status update failed:', err);
      setError(err?.message || 'Unable to update source status.');
    } finally {
      setSourceActionId(null);
    }
  }

  async function handleSyncManagedSource(sourceId) {
    try {
      setSourceActionId(sourceId);
      setError('');
      setNotice('');

      const result = await invoke('syncManagedSource', { sourceId });

      const status = result?.result?.status || 'UNKNOWN';

      if (result?.success) {
        setNotice(`Source sync completed: ${status}.`);
      } else {
        setError(
          result?.result?.error ||
          `Source sync did not complete successfully: ${status}.`
        );
      }

      await loadManagedSources();
    } catch (err) {
      console.error('Source synchronization failed:', err);
      setError(err?.message || 'Unable to synchronize source.');
    } finally {
      setSourceActionId(null);
    }
  }

  async function handleDeleteManagedSource(sourceId) {
    if (
      !window.confirm(
        'Delete this source configuration and its relationships? Existing opportunity records will be preserved.'
      )
    ) {
      return;
    }

    try {
      setSourceActionId(sourceId);
      setError('');
      setNotice('');

      const result = await invoke('deleteManagedSource', { sourceId });

      if (!result?.success) {
        throw new Error(result?.message || 'Could not delete source.');
      }

      setNotice(result.message || 'Source deleted successfully.');
      await loadManagedSources();
    } catch (err) {
      console.error('Source deletion failed:', err);
      setError(err?.message || 'Unable to delete source.');
    } finally {
      setSourceActionId(null);
    }
  }

  function handleEditManagedSource(source) {
    setEditingSourceId(source.id);

    setSourceForm({
      name: source.name || '',
      organizationName: source.organizationName || '',
      adapterType: source.adapterType || 'RSS',
      endpointUrl: source.endpointUrl || '',
      itemsPath: source.itemsPath || 'items',
      fieldMappingText: JSON.stringify(source.fieldMapping || {}, null, 2),
      attributionUrl: source.attributionUrl || '',
      redistributionAllowed: source.redistributionAllowed === true,
      attributionRequired: source.attributionRequired !== false,
      permissionEvidenceUrl: source.permissionEvidenceUrl || '',
      opportunityCategories: source.opportunityCategories || [],
      opportunityScope: source.opportunityScope || 'INDIA',
      enabled: source.enabled === true
    });

    setError('');
    setNotice('');
  }

  function resetManagedSourceForm() {
    setEditingSourceId(null);
    setSourceForm(emptyManagedSource);
    setError('');
    setNotice('');
  }


  // Application notes
  const [notesDraft, setNotesDraft] = useState({});

  // AI companion chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Welcome to Pink in Tech. I can help you explore the opportunities currently available in your catalogue. Try asking me about AI internships, hackathons, or research opportunities!'
    }
  ]);

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  async function loadTasks() {
    try {
      setTasksLoading(true);
      const result = await invoke('getTasks');
      setTasks(Array.isArray(result) ? result : []);
    } catch (err) {
      console.error('Task loading failed:', err);
      setError('Unable to load your tasks. Please refresh and try again.');
    } finally {
      setTasksLoading(false);
    }
  }

  async function loadProjects() {
    try {
      setProjectsLoading(true);
      const result = await invoke('getProjects');
      setProjects(Array.isArray(result) ? result : []);
    } catch (err) {
      console.error('Project loading failed:', err);
      setError('Unable to load your work items. Please try again.');
    } finally {
      setProjectsLoading(false);
    }
  }

// ==========================================
// ADMIN REVIEW FUNCTIONS
// ==========================================
async function loadMySubmissions() {
  try {
    setSubmissionsLoading(true);

    const result = await invoke('getMyOpportunitySubmissions');

    setMySubmissions(
      Array.isArray(result)
        ? result
        : result?.submissions || []
    );
  } catch (err) {
    console.error('My submissions loading failed:', err);
    setError(err?.message || 'Unable to load your submission history.');
  } finally {
    setSubmissionsLoading(false);
  }
}

async function loadPendingSubmissions() {
  try {
    setAdminLoading(true);
    setError('');

    const result = await invoke('getPendingOpportunitySubmissions');

    setPendingSubmissions(
      Array.isArray(result) ? result : []
    );
  } catch (err) {
    console.error('Pending submissions loading failed:', err);
    setError(err?.message || 'Unable to load pending submissions.');
  } finally {
    setAdminLoading(false);
  }
}

async function handleSubmissionReview(submissionId, decision) {
  try {
    setReviewingSubmissionId(submissionId);
    setError('');
    setNotice('');

    const reviewNotes = reviewNotesDraft[submissionId] || '';

    const result = await invoke('reviewOpportunitySubmission', {
      submissionId,
      decision,
      reviewNotes,
    });

    if (result?.success) {
      setPendingSubmissions(previous =>
        previous.filter(item => item.id !== submissionId)
      );

      setReviewNotesDraft(previous => {
        const updated = { ...previous };
        delete updated[submissionId];
        return updated;
      });

      setNotice(
        decision === 'APPROVE'
          ? 'Opportunity approved and published successfully.'
          : 'Opportunity rejected successfully.'
      );
    }
  } catch (err) {
    console.error('Opportunity review failed:', err);
    setError(err?.message || 'Could not process this review.');
  } finally {
    setReviewingSubmissionId(null);
  }
}

  useEffect(() => {
    async function loadDashboard() {
      try {
        setLoading(true);

        const [
          opportunityResult,
          savedResult,
          applicationResult,
          taskResult,
          projectResult
        ] = await Promise.all([
          invoke('getOpportunities'),
          invoke('getSavedOpportunities'),
          invoke('getApplications'),
          invoke('getTasks'),
          invoke('getProjects')
        ]);

        setOpportunities(opportunityResult?.opportunities || []);

        setSavedIds(
          Array.isArray(savedResult)
            ? savedResult.map(item => item.id)
            : []
        );

        setApplications(
          Array.isArray(applicationResult) ? applicationResult : []
        );

        setTasks(Array.isArray(taskResult) ? taskResult : []);
        setProjects(Array.isArray(projectResult) ? projectResult : []);
      } catch (err) {
        console.error('Dashboard loading failed:', err);
        setError(
          'Unable to load dashboard data. Please refresh and try again.'
        );
      } finally {
        setLoading(false);
      }
    }
 async function loadAdminStatus() {
  try {
    const result = await invoke('getOpportunityAdminStatus');
    setShowAdminReview(result?.isAdmin === true);
  } catch (err) {
    console.error('Admin status loading failed:', err);
    setShowAdminReview(false);
  }
}
    loadDashboard();
    loadAdminStatus();
  }, []);
useEffect(() => {
  if (activePage === 'Admin Review' && showAdminReview) {
    loadPendingSubmissions();
  }
}, [activePage, showAdminReview]);

useEffect(() => {
  if (activePage === 'Source Management' && showAdminReview) {
    loadManagedSources();
  }
}, [activePage, showAdminReview]);
useEffect(() => {
  if (activePage === 'Submit Opportunity') {
    loadMySubmissions();
  }
}, [activePage]);

  // ==========================================
  // OPPORTUNITY DISCOVERY
  // ==========================================

  const filteredOpportunities = useMemo(() => {
    return opportunities.filter(item => {
      const matchesCategory =
        activeCategory === 'All' || item.category === activeCategory;

      const matchesSearch =
        `${item.title || ''} ${item.organization || ''} ${item.description || ''}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesSaved =
        activePage !== 'Saved Opportunities' || savedIds.includes(item.id);

      return matchesCategory && matchesSearch && matchesSaved;
    });
  }, [opportunities, activeCategory, search, activePage, savedIds]);

  async function handleSave(id) {
    try {
      setSavingId(id);
      setError('');

      await invoke('saveOpportunity', { opportunityId: id });

      setSavedIds(previous =>
        previous.includes(id) ? previous : [...previous, id]
      );
    } catch (err) {
      console.error('Save failed:', err);
      setError('Could not save this opportunity. Please try again.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleTrackApplication(item) {
    try {
      setTrackingId(item.id);
      setError('');

      const result = await invoke('addApplication', {
        opportunityId: item.id,
        applicationDate: '',
        deadline: ''
      });

      if (result?.application) {
        setApplications(previous => {
          const exists = previous.some(
            app => app.opportunityId === item.id
          );

          return exists ? previous : [...previous, result.application];
        });
      }
    } catch (err) {
      console.error('Adding application failed:', err);
      setError(err?.message || 'Could not add this opportunity to your tracker.');
    } finally {
      setTrackingId(null);
    }
  }

  function renderOpportunities() {
    if (loading) {
      return <div className="pit-empty">Finding opportunities for you...</div>;
    }

    if (!filteredOpportunities.length) {
      return (
        <div className="pit-empty">
          <span className="pit-empty-icon">♡</span>
          <h3>No opportunities found</h3>
          <p>Try another category or search term.</p>
        </div>
      );
    }

    return (
      <div className="pit-opportunity-grid">
        {filteredOpportunities.map(item => {
          const isSaved = savedIds.includes(item.id);
          const isTracked = applications.some(
            app => app.opportunityId === item.id
          );

          return (
            <article className="pit-opportunity-card" key={item.id}>
              <div className="pit-card-top">
                <span className="pit-category">{item.category}</span>
                <span className="pit-card-sparkle">✧</span>
              </div>

              <h3>{item.title}</h3>
              <p className="pit-organization">{item.organization}</p>
              <p className="pit-description">{item.description}</p>

              <div className="pit-meta">
                {item.mode && <span>{item.mode}</span>}
                {item.verificationStatus && (
                  <span>{item.verificationStatus}</span>
                )}
              </div>

              <button
                className={`pit-save-button ${isSaved ? 'is-saved' : ''}`}
                onClick={() => handleSave(item.id)}
                disabled={isSaved || savingId === item.id}
              >
                {savingId === item.id
                  ? 'Saving...'
                  : isSaved ? '✓ Saved' : '♡ Save opportunity'}
              </button>

              <button
                type="button"
                className="pit-track-button"
                onClick={() => handleTrackApplication(item)}
                disabled={isTracked || trackingId === item.id}
              >
                {trackingId === item.id
                  ? 'Adding...'
                  : isTracked ? '✓ In tracker' : '+ Track application'}
              </button>
            </article>
          );
        })}
      </div>
    );
  }

  // ==========================================
  // APPLICATION TRACKER
  // ==========================================

  async function handleApplicationUpdate(applicationId, updates) {
    try {
      setUpdatingApplicationId(applicationId);
      setError('');

      const result = await invoke('updateApplication', {
        applicationId,
        updates
      });

      if (result?.application) {
        setApplications(previous =>
          previous.map(app =>
            app.id === applicationId ? result.application : app
          )
        );
      }
    } catch (err) {
      console.error('Application update failed:', err);
      setError(err?.message || 'Could not update this application.');
    } finally {
      setUpdatingApplicationId(null);
    }
  }

  async function handleApplicationDelete(applicationId) {
    if (!window.confirm('Remove this application from your tracker?')) return;

    try {
      setUpdatingApplicationId(applicationId);

      await invoke('deleteApplication', { applicationId });

      setApplications(previous =>
        previous.filter(app => app.id !== applicationId)
      );
    } catch (err) {
      console.error('Application delete failed:', err);
      setError(err?.message || 'Could not remove this application.');
    } finally {
      setUpdatingApplicationId(null);
    }
  }

  async function saveApplicationNotes(applicationId) {
    await handleApplicationUpdate(applicationId, {
      notes: notesDraft[applicationId] ?? ''
    });
  }

  function renderApplicationTracker() {
    return (
      <section className="pit-panel pit-application-tracker">
        <span className="pit-eyebrow">YOUR CAREER JOURNEY</span>
        <h2>Application Tracker</h2>
        <p>Organize and monitor every opportunity you pursue.</p>

        <div className="pit-tracker-stages">
          {APPLICATION_STAGES.map(stage => (
            <div className="pit-stage" key={stage}>
              <span>{stage}</span>
              <strong>
                {applications.filter(app => app.stage === stage).length}
              </strong>
            </div>
          ))}
        </div>

        {applications.length === 0 ? (
          <div className="pit-calendar-placeholder">
            <span>♡</span>
            <h3>Your next opportunity starts here.</h3>
            <p>
              Go to Discover Opportunities and select Track application
              on a listing to add it here.
            </p>
            <button
              className="pit-hero-button"
              onClick={() => setActivePage('Discover Opportunities')}
            >
              Discover opportunities →
            </button>
          </div>
        ) : (
          <div className="pit-application-list">
            {applications.map(application => (
              <article className="pit-application-card" key={application.id}>
                <div className="pit-application-heading">
                  <div>
                    <span className="pit-category">{application.category}</span>
                    <h3>{application.title}</h3>
                    <p className="pit-organization">
                      {application.organization}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="pit-delete-application"
                    onClick={() => handleApplicationDelete(application.id)}
                    disabled={updatingApplicationId === application.id}
                    aria-label="Remove application"
                  >
                    ×
                  </button>
                </div>

                <div className="pit-application-fields">
                  <label>
                    Application stage
                    <select
                      value={application.stage}
                      onChange={event => {
                        const value = event.target.value;
                        handleApplicationUpdate(application.id, {
                          stage: value
                        });
                      }}
                      disabled={updatingApplicationId === application.id}
                    >
                      {APPLICATION_STAGES.map(stage => (
                        <option key={stage} value={stage}>{stage}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Applied on
                    <input
                      type="date"
                      value={application.applicationDate || ''}
                      onChange={event => {
                        const value = event.target.value;
                        handleApplicationUpdate(application.id, {
                          applicationDate: value
                        });
                      }}
                    />
                  </label>

                  <label>
                    Deadline
                    <input
                      type="date"
                      value={application.deadline || ''}
                      onChange={event => {
                        const value = event.target.value;
                        handleApplicationUpdate(application.id, {
                          deadline: value
                        });
                      }}
                    />
                  </label>
                </div>

                <label className="pit-application-notes">
                  Notes
                  <textarea
                    rows="2"
                    maxLength="2000"
                    placeholder="Add interview details, follow-ups or reminders..."
                    value={
                      notesDraft[application.id] ??
                      application.notes ??
                      ''
                    }
                    onChange={event => {
                      const value = event.target.value;

                      setNotesDraft(previous => ({
                        ...previous,
                        [application.id]: value
                      }));
                    }}
                  />
                </label>

                <div className="pit-application-actions">
                  <button
                    type="button"
                    className="pit-save-button"
                    onClick={() => saveApplicationNotes(application.id)}
                    disabled={updatingApplicationId === application.id}
                  >
                    {updatingApplicationId === application.id
                      ? 'Saving...'
                      : 'Save notes'}
                  </button>
                  <span>{application.verificationStatus || 'Not specified'}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }
  // ==========================================
  // MY TASKS - ADD, EDIT, COMPLETE, DELETE
  // ==========================================

  function openAddTask() {
    setEditingTaskId(null);
    setTaskForm({ ...emptyTask });
    setTaskModalOpen(true);
  }

  function openEditTask(task) {
    setEditingTaskId(task.id);
    setTaskForm({
      title: task.title || '',
      description: task.description || '',
      dueDate: task.dueDate || '',
      priority: task.priority || 'Medium'
    });
    setTaskModalOpen(true);
  }

  async function handleTaskSubmit(event) {
    event.preventDefault();

    if (!taskForm.title.trim()) {
      setError('Please enter a task title.');
      return;
    }

    try {
      setUpdatingTaskId(editingTaskId || 'new');
      setError('');

      if (editingTaskId) {
        const result = await invoke('updateTask', {
          taskId: editingTaskId,
          updates: taskForm
        });

        if (result?.task) {
          setTasks(previous =>
            previous.map(task =>
              task.id === editingTaskId ? result.task : task
            )
          );
        }

        setNotice('Task updated successfully.');
      } else {
        const result = await invoke('addTask', taskForm);

        if (result?.task) {
          setTasks(previous => [result.task, ...previous]);
        }

        setNotice('Your new task has been added.');
      }

      setTaskModalOpen(false);
      setTaskForm({ ...emptyTask });
      setEditingTaskId(null);
    } catch (err) {
      console.error('Task save failed:', err);
      setError(err?.message || 'Could not save your task.');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function toggleTask(task) {
    try {
      setUpdatingTaskId(task.id);

      const result = await invoke('updateTask', {
        taskId: task.id,
        updates: { done: !task.done }
      });

      if (result?.task) {
        setTasks(previous =>
          previous.map(item =>
            item.id === task.id ? result.task : item
          )
        );
      }
    } catch (err) {
      console.error('Task update failed:', err);
      setError(err?.message || 'Could not update task.');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function deleteTask(taskId) {
    if (!window.confirm('Delete this task?')) return;

    try {
      setUpdatingTaskId(taskId);

      await invoke('deleteTask', { taskId });

      setTasks(previous => previous.filter(task => task.id !== taskId));
      setNotice('Task deleted.');
    } catch (err) {
      console.error('Task delete failed:', err);
      setError(err?.message || 'Could not delete task.');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  const completedTasks = tasks.filter(task => task.done).length;
  const pendingTasks = tasks.length - completedTasks;

  function renderTaskList(compact = false) {
    if (tasksLoading) {
      return <p className="pit-widget-note">Loading tasks...</p>;
    }

    if (tasks.length === 0) {
      return (
        <div className="pit-no-tasks">
          <span>♡</span>
          <p>No tasks yet. Add your first task!</p>
        </div>
      );
    }

    const visibleTasks = compact ? tasks.slice(0, 4) : tasks;

    return visibleTasks.map(task => (
      <div
        className={compact ? 'pit-side-task-row' : 'pit-task-row'}
        key={task.id}
      >
        <label className={compact ? 'pit-side-task' : 'pit-task'}>
          <input
            type="checkbox"
            checked={Boolean(task.done)}
            onChange={() => toggleTask(task)}
            disabled={updatingTaskId === task.id}
          />

          <span className={task.done ? 'completed' : ''}>
            {task.title}

            {!compact && task.description && (
              <small>{task.description}</small>
            )}

            {!compact && task.dueDate && (
              <small>Due: {task.dueDate}</small>
            )}
          </span>
        </label>

        {!compact && (
          <div className="pit-task-row-actions">
            <span
              className={`pit-priority priority-${(task.priority || 'Medium').toLowerCase()}`}
            >
              {task.priority || 'Medium'}
            </span>

            <button
              type="button"
              onClick={() => openEditTask(task)}
              aria-label="Edit task"
              title="Edit task"
            >
              ✎
            </button>

            <button
              type="button"
              onClick={() => deleteTask(task.id)}
              aria-label="Delete task"
              title="Delete task"
            >
              ×
            </button>
          </div>
        )}
      </div>
    ));
  }

  function renderMyTasks() {
    return (
      <section className="pit-panel pit-my-tasks">
        <div className="pit-work-heading">
          <div>
            <span className="pit-eyebrow">YOUR PERSONAL TO-DO LIST</span>
            <h2>My Tasks</h2>
            <p>Plan your day, stay organized and celebrate every little win.</p>
          </div>

          <button
            type="button"
            className="pit-add-button"
            onClick={openAddTask}
          >
            <span>+</span> Add Task
          </button>
        </div>

        <div className="pit-task-summary">
          <div>
            <strong>{tasks.length}</strong>
            <span>Total tasks</span>
          </div>

          <div>
            <strong>{pendingTasks}</strong>
            <span>Pending</span>
          </div>

          <div>
            <strong>{completedTasks}</strong>
            <span>Completed</span>
          </div>
        </div>

        <div className="pit-task-progress">
          <div className="pit-task-progress-label">
            <strong>Daily progress</strong>
            <span>
              {tasks.length
                ? Math.round((completedTasks / tasks.length) * 100)
                : 0}%
            </span>
          </div>

          <div className="pit-progress-track">
            <div
              style={{
                width: `${
                  tasks.length
                    ? (completedTasks / tasks.length) * 100
                    : 0
                }%`
              }}
            />
          </div>
        </div>

        <div className="pit-full-task-list">
          {renderTaskList(false)}
        </div>
      </section>
    );
  }

  // ==========================================
  // MY WORK - PROJECT AND HACKATHON MANAGER
  // ==========================================

  function openAddProject() {
    setEditingProjectId(null);
    setProjectForm({ ...emptyProject });
    setProjectModalOpen(true);
  }

  function openEditProject(project) {
    setEditingProjectId(project.id);

    setProjectForm({
      title: project.title || '',
      type: project.type || 'Project',
      organization: project.organization || '',
      description: project.description || '',
      githubUrl: project.githubUrl || '',
      submissionUrl: project.submissionUrl || '',
      deadline: project.deadline || '',
      status: project.status || 'Not Started',
      teamMembers: project.teamMembers || '',
      notes: project.notes || ''
    });

    setProjectModalOpen(true);
  }

  async function handleProjectSubmit(event) {
    event.preventDefault();

    if (!projectForm.title.trim()) {
      setError('Please enter a project or work title.');
      return;
    }

    try {
      setUpdatingProjectId(editingProjectId || 'new');
      setError('');

      if (editingProjectId) {
        const result = await invoke('updateProject', {
          projectId: editingProjectId,
          updates: projectForm
        });

        if (result?.project) {
          setProjects(previous =>
            previous.map(project =>
              project.id === editingProjectId ? result.project : project
            )
          );
        }

        setNotice('Your work entry has been updated.');
      } else {
        const result = await invoke('addProject', projectForm);

        if (result?.project) {
          setProjects(previous => [result.project, ...previous]);
        }

        setNotice('Your new work entry has been added.');
      }

      setProjectModalOpen(false);
      setProjectForm({ ...emptyProject });
      setEditingProjectId(null);
    } catch (err) {
      console.error('Project save failed:', err);
      setError(err?.message || 'Could not save this work entry.');
    } finally {
      setUpdatingProjectId(null);
    }
  }

  async function deleteProject(projectId) {
    if (!window.confirm('Delete this project or work entry?')) return;

    try {
      setUpdatingProjectId(projectId);

      await invoke('deleteProject', { projectId });

      setProjects(previous =>
        previous.filter(project => project.id !== projectId)
      );

      setNotice('Work entry deleted.');
    } catch (err) {
      console.error('Project delete failed:', err);
      setError(err?.message || 'Could not delete this work entry.');
    } finally {
      setUpdatingProjectId(null);
    }
  }

  const filteredProjects = useMemo(() => {
    if (projectFilter === 'All') return projects;

    return projects.filter(project => project.type === projectFilter);
  }, [projects, projectFilter]);

  function renderMyWork() {
    const activeProjects = projects.filter(
      project => !['Completed', 'Submitted'].includes(project.status)
    ).length;

    const pendingSubmissions = projects.filter(
      project => project.status === 'Pending Submission'
    ).length;

    const completedProjects = projects.filter(
      project => ['Completed', 'Submitted'].includes(project.status)
    ).length;

    return (
      <section className="pit-panel pit-my-work">
        <div className="pit-work-heading">
          <div>
            <span className="pit-eyebrow">YOUR PERSONAL WORKSPACE</span>
            <h2>My Work</h2>
            <p>Manage your hackathons, projects, research and submissions.</p>
          </div>

          <button
            type="button"
            className="pit-add-button"
            onClick={openAddProject}
          >
            <span>+</span> Add New Work
          </button>
        </div>

        <div className="pit-project-summary">
          <div>
            <strong>{activeProjects}</strong>
            <span>Active work</span>
          </div>

          <div>
            <strong>{pendingSubmissions}</strong>
            <span>Pending submissions</span>
          </div>

          <div>
            <strong>{completedProjects}</strong>
            <span>Submitted / completed</span>
          </div>
        </div>

        <div className="pit-project-filters">
          {['All', ...WORK_TYPES].map(type => (
            <button
              key={type}
              type="button"
              className={projectFilter === type ? 'selected' : ''}
              onClick={() => setProjectFilter(type)}
            >
              {type}
            </button>
          ))}
        </div>

        {projectsLoading ? (
          <div className="pit-empty">Loading your workspace...</div>
        ) : filteredProjects.length === 0 ? (
          <div className="pit-calendar-placeholder">
            <span>✧</span>
            <h3>Your ideas deserve a workspace.</h3>
            <p>
              Add your first hackathon, project, research work or assignment.
              Keep its GitHub repository and submission link together.
            </p>

            <button
              type="button"
              className="pit-hero-button"
              onClick={openAddProject}
            >
              + Add your first work
            </button>
          </div>
        ) : (
          <div className="pit-project-grid">
            {filteredProjects.map(project => (
              <article className="pit-project-card" key={project.id}>
                <div className="pit-project-card-top">
                  <span className="pit-category">{project.type}</span>

                  <span
                    className={`pit-work-status status-${project.status.toLowerCase().replace(/\s+/g, '-')}`}
                  >
                    {project.status}
                  </span>
                </div>

                <h3>{project.title}</h3>

                {project.organization && (
                  <p className="pit-organization">
                    {project.organization}
                  </p>
                )}

                {project.description && (
                  <p className="pit-description">
                    {project.description}
                  </p>
                )}

                {project.deadline && (
                  <div className="pit-project-detail">
                    <span>◷</span>
                    Deadline: {project.deadline}
                  </div>
                )}

                {project.teamMembers && (
                  <div className="pit-project-detail">
                    <span>♧</span>
                    Team: {project.teamMembers}
                  </div>
                )}

                <div className="pit-project-links">
                  {project.githubUrl ? (
                    <a
                      href={project.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>⌘</span> GitHub Repository ↗
                    </a>
                  ) : (
                    <span className="pit-no-link">
                      No GitHub link added
                    </span>
                  )}

                  {project.submissionUrl && (
                    <a
                      href={project.submissionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>↗</span> Submission Link
                    </a>
                  )}
                </div>

                {project.notes && (
                  <div className="pit-project-notes">
                    <strong>Notes</strong>
                    <p>{project.notes}</p>
                  </div>
                )}

                <div className="pit-project-actions">
                  <button
                    type="button"
                    onClick={() => openEditProject(project)}
                  >
                    ✎ Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteProject(project.id)}
                    disabled={updatingProjectId === project.id}
                  >
                    {updatingProjectId === project.id
                      ? 'Deleting...'
                      : '× Delete'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }
  // ==========================================
  // CALENDAR
  // ==========================================

  function renderCalendar() {
    const datedItems = [
      ...tasks
        .filter(task => task.dueDate && !task.done)
        .map(task => ({
          id: `task-${task.id}`,
          title: task.title,
          date: task.dueDate,
          type: 'Task'
        })),
      ...projects
        .filter(project => project.deadline)
        .map(project => ({
          id: `project-${project.id}`,
          title: project.title,
          date: project.deadline,
          type: project.type
        })),
      ...applications
        .filter(application => application.deadline)
        .map(application => ({
          id: `application-${application.id}`,
          title: application.title,
          date: application.deadline,
          type: 'Application'
        }))
    ].sort((a, b) => a.date.localeCompare(b.date));

    return (
      <section className="pit-panel">
        <span className="pit-eyebrow">NEVER MISS A DEADLINE</span>
        <h2>Your Calendar</h2>
        <p>Upcoming deadlines from your tasks, projects and applications.</p>

        {datedItems.length === 0 ? (
          <div className="pit-calendar-placeholder">
            <span>♡</span>
            <h3>Your schedule, beautifully organized.</h3>
            <p>
              Add due dates to your tasks, projects or applications
              and they will appear here.
            </p>
          </div>
        ) : (
          <div className="pit-deadline-list">
            {datedItems.map(item => (
              <article className="pit-deadline-item" key={item.id}>
                <div>
                  <span className="pit-category">{item.type}</span>
                  <h3>{item.title}</h3>
                </div>
                <strong>{item.date}</strong>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  // ==========================================
// SUBMIT OPPORTUNITY SCREEN
// ==========================================

function renderSubmitOpportunity() {
  return (
    <section className="pit-panel pit-submit-opportunity">
      <span className="pit-eyebrow">GROW THE COMMUNITY</span>

      <h2>Share an Opportunity</h2>

      <p>
        Found an internship, hackathon, research opportunity or fellowship?
        Share it with the Pink in Tech community.
      </p>

      <div className="pit-calendar-placeholder">
        <span>♡</span>
        <h3>Every opportunity can open a door.</h3>
        <p>
          Your submission will be reviewed by our admin team before
          it appears in the opportunity catalogue.
        </p>
      </div>

      <form
        className="pit-submission-form"
        onSubmit={handleOpportunitySubmission}
      >
        <div className="pit-form-grid">
          <label>
            Opportunity Title *
            <input
              type="text"
              value={submissionForm.title}
              onChange={event =>
                updateSubmissionField('title', event.target.value)
              }
              placeholder="e.g. Software Engineering Internship"
              required
              maxLength="150"
            />
          </label>

          <label>
            Organization *
            <input
              type="text"
              value={submissionForm.organization}
              onChange={event =>
                updateSubmissionField('organization', event.target.value)
              }
              placeholder="Company or organization name"
              required
              maxLength="150"
            />
          </label>

          <label>
            Category *
            <select
              value={submissionForm.category}
              onChange={event =>
                updateSubmissionField('category', event.target.value)
              }
              required
            >
              {[
                'Internships',
                'Jobs',
                'Research',
                'Scholarships',
                'Fellowships',
                'Hackathons',
                'Conferences',
                'Workshops',
                'Competitions',
                'Other'
              ].map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            Opportunity Mode
            <select
              value={submissionForm.mode}
              onChange={event =>
                updateSubmissionField('mode', event.target.value)
              }
            >
              <option value="Remote">Remote</option>
              <option value="On-site">On-site</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </label>

          <label>
            Country
            <input
              type="text"
              value={submissionForm.country}
              onChange={event =>
                updateSubmissionField('country', event.target.value)
              }
              placeholder="India"
            />
          </label>

          <label>
            Location
            <input
              type="text"
              value={submissionForm.location}
              onChange={event =>
                updateSubmissionField('location', event.target.value)
              }
              placeholder="City or region"
            />
          </label>

          <label>
            Gender Eligibility
            <select
              value={submissionForm.genderEligibility}
              onChange={event =>
                updateSubmissionField('genderEligibility', event.target.value)
              }
            >
              <option value="NOT_SPECIFIED">Not specified</option>
              <option value="WOMEN_ONLY">Women only</option>
              <option value="WOMEN_PREFERRED">Women preferred</option>
              <option value="OPEN_TO_ALL">Open to all</option>
            </select>
          </label>

          <label>
            Application Deadline
            <input
              type="date"
              value={submissionForm.deadline}
              onChange={event =>
                updateSubmissionField('deadline', event.target.value)
              }
            />
          </label>
        </div>

        <label>
          Opportunity Description
          <textarea
            rows="4"
            value={submissionForm.description}
            onChange={event =>
              updateSubmissionField('description', event.target.value)
            }
            placeholder="Describe the opportunity, eligibility criteria and benefits..."
          />
        </label>

        <label>
          Additional Eligibility Details
          <textarea
            rows="3"
            value={submissionForm.eligibility}
            onChange={event =>
              updateSubmissionField('eligibility', event.target.value)
            }
            placeholder="Who can apply? Mention qualifications, year of study, experience, etc."
          />
        </label>

        <div className="pit-form-divider">
          <h3>Source Information</h3>
          <p>
            Please provide the original announcement source so the
            opportunity can be reviewed.
          </p>
        </div>

        <div className="pit-form-grid">
          <label>
            Source Type *
            <select
              value={submissionForm.sourceType}
              onChange={event =>
                updateSubmissionField('sourceType', event.target.value)
              }
              required
            >
              {[
                'WhatsApp Channel',
                'Official Portal',
                'Company Career Page',
                'University or IIT Announcement',
                'Recruiter',
                'Other'
              ].map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            Source Name *
            <input
              type="text"
              value={submissionForm.sourceName}
              onChange={event =>
                updateSubmissionField('sourceName', event.target.value)
              }
              placeholder="e.g. Official company careers page"
              required
            />
          </label>

          <label>
            Original Source URL *
            <input
              type="url"
              value={submissionForm.sourceUrl}
              onChange={event =>
                updateSubmissionField('sourceUrl', event.target.value)
              }
              placeholder="https://..."
              required
            />
          </label>

          <label>
            Application URL *
            <input
              type="url"
              value={submissionForm.applicationUrl}
              onChange={event =>
                updateSubmissionField('applicationUrl', event.target.value)
              }
              placeholder="https://..."
              required
            />
          </label>
        </div>

        <p className="pit-widget-note">
          Submit only announcements you are permitted to share.
          The original source and application link are required.
        </p>

        <button
          type="submit"
          className="pit-primary-button"
          disabled={submittingOpportunity}
        >
          {submittingOpportunity
            ? 'Submitting...'
            : '♡ Submit for Review'}
        </button>
      </form>
{/* MY SUBMISSION HISTORY */}
<section className="pit-my-submissions">
  <div className="pit-my-submissions-header">
    <div>
      <h3>My Submission History</h3>
      <p>Track the opportunities you have shared with the community.</p>
    </div>

    <button
      type="button"
      className="pit-refresh-button"
      onClick={loadMySubmissions}
      disabled={submissionsLoading}
    >
      {submissionsLoading ? 'Refreshing...' : '↻ Refresh'}
    </button>
  </div>

  {submissionsLoading ? (
    <p className="pit-widget-note">Loading your submissions...</p>
  ) : mySubmissions.length === 0 ? (
    <div className="pit-empty-submissions">
      <span>✧</span>
      <p>You haven't submitted any opportunities yet.</p>
      <small>Your submissions will appear here once you share them.</small>
    </div>
  ) : (
    <div className="pit-my-submission-list">
      {mySubmissions.map((submission) => (
        <article
          className="pit-my-submission-card"
          key={submission.id || submission.submissionId}
        >
          <div className="pit-my-submission-info">
            <h4>{submission.title}</h4>
            <p>{submission.organization}</p>
          </div>

          <span
            className={`pit-submission-status ${
              submission.status === 'APPROVED'
                ? 'approved'
                : submission.status === 'REJECTED'
                ? 'rejected'
                : 'pending'
            }`}
          >
            {submission.status === 'APPROVED'
              ? 'Approved'
              : submission.status === 'REJECTED'
              ? 'Rejected'
              : 'Pending Review'}
          </span>

          {submission.reviewNotes && (
            <p className="pit-submission-review-notes">
  <strong>Review note:</strong> {submission.reviewNotes}
</p>
          )}
        </article>
      ))}
    </div>
  )}
</section>
    </section>
  );
}

  // ==========================================
  // AI COMPANION CHAT
  // ==========================================

  function getAssistantResponse(question) {
    const q = question.toLowerCase();

    const matched = opportunities.filter(item => {
      const text = [
        item.title,
        item.organization,
        item.description,
        item.category,
        item.mode
      ].join(' ').toLowerCase();

      const words = q
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 2);

      return words.some(word => text.includes(word));
    });

    if (!matched.length) {
      return 'I could not find a matching listing in the currently loaded catalogue. Try internships, hackathons, research, scholarships, or conferences.';
    }

    return `I found ${matched.length} matching opportunity${matched.length > 1 ? 'ies' : ''} in the current catalogue:\n\n` +
      matched.slice(0, 5).map((item, index) =>
        `${index + 1}. ${item.title}\n${item.organization} · ${item.category} · ${item.mode || 'Mode not specified'}\nStatus: ${item.verificationStatus || 'Not specified'}`
      ).join('\n\n') +
      '\n\nThese results come from the current catalogue. Please verify details with the original provider before applying.';
  }

  function sendChatMessage(event) {
    event.preventDefault();

    const question = chatInput.trim();
    if (!question || chatLoading) return;

    setMessages(previous => [
      ...previous,
      { role: 'user', text: question }
    ]);

    setChatInput('');
    setChatLoading(true);

    window.setTimeout(() => {
      const answer = getAssistantResponse(question);

      setMessages(previous => [
        ...previous,
        { role: 'assistant', text: answer }
      ]);

      setChatLoading(false);
    }, 350);
  }


  // ==========================================
  // ADMIN REVIEW PAGE
  // ==========================================

  function renderAdminReview() {
    return (
      <section className="pit-panel">
        <span className="pit-eyebrow">ADMINISTRATION</span>
        <h2>Opportunity Review</h2>
        <p>Review community-submitted opportunities before publishing.</p>

        <div className="pit-section-heading">
          <strong>Pending submissions</strong>
          <span className="pit-count">
            {pendingSubmissions.length} pending
          </span>
        </div>

        {adminLoading ? (
          <div className="pit-calendar-placeholder">
            <p>Loading pending submissions...</p>
          </div>
        ) : pendingSubmissions.length === 0 ? (
          <div className="pit-calendar-placeholder">
            <span>♡</span>
            <h3>You're all caught up!</h3>
            <p>There are no opportunities waiting for review.</p>
          </div>
        ) : (
          <div className="pit-application-list">
            {pendingSubmissions.map(item => (
              <article className="pit-application-card" key={item.id}>
                <div className="pit-application-heading">
                  <div>
                    <span className="pit-category">{item.category}</span>
                    <h3>{item.title}</h3>
                    <p className="pit-organization">
                      {item.organization}
                    </p>
                  </div>
                  <span className="pit-count">Pending review</span>
                </div>

                <p>{item.description}</p>

                <div className="pit-application-fields">
                  <p><strong>Country:</strong> {item.country || 'Not specified'}</p>
                  <p><strong>Location:</strong> {item.location || 'Not specified'}</p>
                  <p><strong>Mode:</strong> {item.mode || 'Not specified'}</p>
                  <p><strong>Deadline:</strong> {item.deadline || 'Not specified'}</p>
                  <p><strong>Eligibility:</strong> {item.eligibility || 'Not specified'}</p>
                  <p><strong>Gender eligibility:</strong> {item.genderEligibility || 'Not specified'}</p>
                  <p><strong>Source:</strong> {item.sourceName || item.sourceType || 'Not specified'}</p>
                </div>

                {item.applicationUrl && (
                  <p>
                    <strong>Application link: </strong>
                    <a href={item.applicationUrl} target="_blank" rel="noopener noreferrer">
                      View application
                    </a>
                  </p>
                )}

                {item.sourceUrl && (
                  <p>
                    <strong>Source link: </strong>
                    <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                      View source
                    </a>
                  </p>
                )}

                <label className="pit-application-notes">
                  Admin review notes
                  <textarea
                    rows="3"
                    maxLength="1000"
                    placeholder="Add feedback or reason for rejection..."
                    value={reviewNotesDraft[item.id] || ''}
                    onChange={event =>
                      setReviewNotesDraft(previous => ({
                        ...previous,
                        [item.id]: event.target.value
                      }))
                    }
                    disabled={reviewingSubmissionId === item.id}
                  />
                </label>

                <div className="pit-form-actions">
                  <button
                    type="button"
                    className="pit-hero-button"
                    onClick={() => handleSubmissionReview(item.id, 'APPROVE')}
                    disabled={reviewingSubmissionId === item.id}
                  >
                    {reviewingSubmissionId === item.id ? 'Processing...' : 'Approve'}
                  </button>

                  <button
                    type="button"
                    className="pit-secondary-button"
                    onClick={() => handleSubmissionReview(item.id, 'REJECT')}
                    disabled={reviewingSubmissionId === item.id}
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  // ==========================================
  // SOURCE MANAGEMENT PAGE
  // ==========================================

  function renderSourceManagement() {
    const sourceCategories = [
      'Internships',
      'Jobs',
      'Hackathons',
      'Research',
      'Scholarships',
      'Conferences',
      'Competitions',
      'Workshops'
    ];

    return (
      <section className="pit-panel">
        <span className="pit-eyebrow">ADMINISTRATION</span>
        <h2>Source Management</h2>
        <p>
          Configure, manage and synchronize trusted opportunity sources.
        </p>

        <div className="pit-section-heading">
          <strong>Managed sources</strong>
          <span className="pit-count">
            {managedSources.length} sources
          </span>
        </div>

        <button
          type="button"
          className="pit-secondary-button"
          onClick={loadManagedSources}
          disabled={sourcesLoading}
        >
          {sourcesLoading ? 'Refreshing...' : 'Refresh sources'}
        </button>

        {sourcesLoading ? (
          <div className="pit-calendar-placeholder">
            <p>Loading managed sources...</p>
          </div>
        ) : managedSources.length === 0 ? (
          <div className="pit-calendar-placeholder">
            <h3>No managed sources yet</h3>
            <p>Add your first trusted opportunity source below.</p>
          </div>
        ) : (
          <div className="pit-application-list">
            {managedSources.map(source => {
              const syncState = source.syncState || {};

              return (
                <article
                  className="pit-application-card"
                  key={source.id}
                >
                  <div className="pit-application-heading">
                    <div>
                      <span className="pit-category">
                        {source.adapterType}
                      </span>
                      <h3>{source.name}</h3>
                      <p className="pit-organization">
                        {source.organizationName}
                      </p>
                    </div>

                    <span className="pit-count">
                      {source.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>

                  <div className="pit-application-fields">
                    <p>
                      <strong>Endpoint:</strong>{' '}
                      {source.endpointUrl}
                    </p>
                    <p>
                      <strong>Scope:</strong>{' '}
                      {source.opportunityScope}
                    </p>
                    <p>
                      <strong>Categories:</strong>{' '}
                      {(source.opportunityCategories || []).join(', ') ||
                        'Not specified'}
                    </p>
                    <p>
                      <strong>Last sync status:</strong>{' '}
                      {syncState.status || 'Never synchronized'}
                    </p>
                    <p>
                      <strong>Last sync:</strong>{' '}
                      {syncState.lastSyncAt
                        ? new Date(syncState.lastSyncAt).toLocaleString()
                        : 'Not available'}
                    </p>
                  </div>

                  <div className="pit-form-actions">
                    <button
                      type="button"
                      className="pit-secondary-button"
                      disabled={sourceActionId === source.id}
                      onClick={() =>
                        handleEditManagedSource(source)
                      }
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="pit-secondary-button"
                      disabled={sourceActionId === source.id}
                      onClick={() =>
                        handleToggleManagedSource(
                          source.id,
                          !source.enabled
                        )
                      }
                    >
                      {sourceActionId === source.id
                        ? 'Processing...'
                        : source.enabled
                          ? 'Disable'
                          : 'Enable'}
                    </button>

                    <button
                      type="button"
                      className="pit-hero-button"
                      disabled={
                        sourceActionId === source.id ||
                        !source.enabled
                      }
                      onClick={() =>
                        handleSyncManagedSource(source.id)
                      }
                    >
                      {sourceActionId === source.id
                        ? 'Processing...'
                        : 'Sync now'}
                    </button>

                    <button
                      type="button"
                      className="pit-secondary-button"
                      disabled={sourceActionId === source.id}
                      onClick={() =>
                        handleDeleteManagedSource(source.id)
                      }
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="pit-section-heading">
          <strong>
            {editingSourceId ? 'Edit source' : 'Add a new source'}
          </strong>
          {editingSourceId && (
            <span className="pit-count">Editing</span>
          )}
        </div>

        <form
          className="pit-submission-form"
          onSubmit={handleSaveManagedSource}
        >
          <label>
            Source name *
            <input
              type="text"
              required
              maxLength="150"
              value={sourceForm.name}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  name: event.target.value
                }))
              }
              placeholder="Example: Official Internship Portal"
            />
          </label>

          <label>
            Organization name *
            <input
              type="text"
              required
              maxLength="150"
              value={sourceForm.organizationName}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  organizationName: event.target.value
                }))
              }
              placeholder="Example: Organization name"
            />
          </label>

          <label>
            Adapter type *
            <select
              value={sourceForm.adapterType}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  adapterType: event.target.value
                }))
              }
            >
              <option value="RSS">RSS Feed</option>
              <option value="ATOM">Atom Feed</option>
              <option value="JSON_API">JSON API</option>
            </select>
          </label>

          <label>
            Source endpoint URL *
            <input
              type="url"
              required
              value={sourceForm.endpointUrl}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  endpointUrl: event.target.value
                }))
              }
              placeholder="https://example.org/feed"
            />
          </label>

          {sourceForm.adapterType === 'JSON_API' && (
            <label>
              JSON items path
              <input
                type="text"
                value={sourceForm.itemsPath}
                onChange={event =>
                  setSourceForm(previous => ({
                    ...previous,
                    itemsPath: event.target.value
                  }))
                }
                placeholder="items"
              />
            </label>
          )}

          <label>
            Field mapping (JSON object)
            <textarea
              rows="8"
              value={sourceForm.fieldMappingText}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  fieldMappingText: event.target.value
                }))
              }
              placeholder={'{\n  "title": "title",\n  "organization": "company",\n  "applicationUrl": "url",\n  "description": "description"\n}'}
            />
          </label>

          <p className="pit-form-hint">
            Map the source's fields to Pink in Tech opportunity fields.
            Enter valid JSON. Leave empty to use the adapter defaults.
          </p>

          <label>
            Attribution URL *
            <input
              type="url"
              required
              value={sourceForm.attributionUrl}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  attributionUrl: event.target.value
                }))
              }
              placeholder="https://example.org"
            />
          </label>

          <label>
            Permission evidence URL *
            <input
              type="url"
              required
              value={sourceForm.permissionEvidenceUrl}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  permissionEvidenceUrl: event.target.value
                }))
              }
              placeholder="https://example.org/terms"
            />
          </label>

          <label>
            Opportunity scope *
            <select
              value={sourceForm.opportunityScope}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  opportunityScope: event.target.value
                }))
              }
            >
              <option value="INDIA">India</option>
              <option value="INTERNATIONAL">International</option>
              <option value="GLOBAL">Global</option>
            </select>
          </label>

          <div>
            <strong>Opportunity categories *</strong>

            {sourceCategories.map(category => (
              <label key={category}>
                <input
                  type="checkbox"
                  checked={sourceForm.opportunityCategories.includes(category)}
                  onChange={event =>
                    setSourceForm(previous => ({
                      ...previous,
                      opportunityCategories: event.target.checked
                        ? [...previous.opportunityCategories, category]
                        : previous.opportunityCategories.filter(
                            item => item !== category
                          )
                    }))
                  }
                />
                {category}
              </label>
            ))}
          </div>

          <label>
            <input
              type="checkbox"
              checked={sourceForm.redistributionAllowed}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  redistributionAllowed: event.target.checked
                }))
              }
            />
            I confirm that redistribution is permitted.
          </label>

          <label>
            <input
              type="checkbox"
              checked={sourceForm.attributionRequired}
              disabled
              readOnly
            />
            Attribution is mandatory.
          </label>

          <label>
            <input
              type="checkbox"
              checked={sourceForm.enabled}
              onChange={event =>
                setSourceForm(previous => ({
                  ...previous,
                  enabled: event.target.checked
                }))
              }
            />
            Enable this source after saving
          </label>

          <p className="pit-form-hint">
            Source configurations must pass backend validation.
            Redistribution permission, HTTPS attribution and permission
            evidence are required. The endpoint domain must also be
            explicitly approved by the administrator.
          </p>

          <div className="pit-form-actions">
            <button
              type="submit"
              className="pit-hero-button"
              disabled={sourceSaving}
            >
              {sourceSaving
                ? 'Saving...'
                : editingSourceId
                  ? 'Update source'
                  : 'Save source'}
            </button>

            <button
              type="button"
              className="pit-secondary-button"
              onClick={resetManagedSourceForm}
              disabled={sourceSaving}
            >
              Reset form
            </button>
          </div>
        </form>
      </section>
    );
  }


  // ==========================================
  // MAIN SECTION ROUTER
  // ==========================================

  function renderMainSection() {
    if (
      activePage === 'Discover Opportunities' ||
      activePage === 'Saved Opportunities'
    ) {
      return (
        <>
          <div className="pit-section-heading">
            <div>
              <span className="pit-eyebrow">YOUR NEXT BIG MOVE</span>
              <h2>
                {activePage === 'Discover Opportunities'
                  ? 'Discover opportunities'
                  : activePage}
              </h2>
              <p>{sectionDescriptions[activePage]}</p>
            </div>
            <span className="pit-count">
              {filteredOpportunities.length} listings
            </span>
          </div>

          <div className="pit-category-tabs">
            {categories.map(category => (
              <button
                key={category}
                className={activeCategory === category ? 'selected' : ''}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          {renderOpportunities()}
        </>
      );
    }

    if (activePage === 'Application Tracker') {
      return renderApplicationTracker();
    }

    if (activePage === 'My Tasks') {
      return renderMyTasks();
    }

    if (activePage === 'My Work') {
      return renderMyWork();
    }

    if (activePage === 'Calendar') {
      return renderCalendar();
    }
if (activePage === 'Admin Review') {
  return showAdminReview
    ? renderAdminReview()
    : renderOpportunities();
}
    if (activePage === 'Source Management') {
  return showAdminReview
    ? renderSourceManagement()
    : renderOpportunities();
}
if (activePage === 'Submit Opportunity') {
  return renderSubmitOpportunity();
}
        return null;
  }

  // ==========================================
  // MAIN DASHBOARD
  // ==========================================

  return (
    <div className="pit-shell">
      <Sidebar
  activePage={activePage}
  showAdminReview={showAdminReview}
        onNavigate={page => {
          setActivePage(page);
          setSearch('');
          setActiveCategory('All');
          setError('');
          setNotice('');
        }}
      />

      <main className="pit-main">
        <header className="pit-topbar">
          <div>
            <span className="pit-eyebrow">YOUR OPPORTUNITY WORKSPACE</span>
            <h1>
              {activePage === 'Discover Opportunities'
                ? 'Hello, future leader!'
                : activePage}
            </h1>
            <p>Discover. Apply. Achieve. Repeat.</p>
          </div>

          <button className="pit-signout" onClick={onSignOut}>
            Sign out ↗
          </button>
        </header>

        {activePage === 'Discover Opportunities' && (
          <section className="pit-hero">
            <div className="pit-hero-copy">
              <span className="pit-hero-label">
                A SPACE BUILT FOR YOUR AMBITION
              </span>
              <h2>Your dreams deserve<br />a bigger stage.</h2>
              <p>
                Discover internships, hackathons, scholarships and research
                opportunities from around the world.
              </p>
              <button
                className="pit-hero-button"
                onClick={() =>
                  document.getElementById('pit-discover')?.scrollIntoView({
                    behavior: 'smooth'
                  })
                }
              >
                Explore opportunities <span>→</span>
              </button>
            </div>

            <div className="pit-hero-art" aria-hidden="true">
              <div className="pit-orbit orbit-one" />
              <div className="pit-orbit orbit-two" />
              <div className="pit-hero-circle">✧</div>
              <div className="pit-float float-one">✦</div>
              <div className="pit-float float-two">♡</div>
              <div className="pit-float float-three">✧</div>
              <div className="pit-float float-four">⌘</div>
            </div>
          </section>
        )}

        {activePage === 'Discover Opportunities' && (
          <section className="pit-stat-grid">
            <article className="pit-stat-card">
              <span>✧</span>
              <div>
                <strong>{opportunities.length}</strong>
                <p>Opportunities</p>
              </div>
            </article>

            <article className="pit-stat-card">
              <span>♡</span>
              <div>
                <strong>{savedIds.length}</strong>
                <p>Saved opportunities</p>
              </div>
            </article>

            <article className="pit-stat-card">
              <span>✓</span>
              <div>
                <strong>{completedTasks}/{tasks.length}</strong>
                <p>Tasks completed</p>
              </div>
            </article>
          </section>
        )}

        {activePage === 'Discover Opportunities' && (
          <section className="pit-search" id="pit-discover">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search opportunities, organizations or keywords..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            <span className="pit-search-hint">Search</span>
          </section>
        )}

        {(error || notice) && (
          <div
            className={error ? 'pit-global-message error' : 'pit-global-message success'}
            role="status"
          >
            {error || notice}
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
              }}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        <section className="pit-content">
          {renderMainSection()}
        </section>

        <footer className="pit-footer">
          <span>Pink in Tech</span>
          <span>Of the Women, For the Women, By the Women</span>
        </footer>
      </main>

      {/* RIGHT SIDEBAR */}
      <aside className="pit-right-panel">
        <div className="pit-right-heading">
          <span className="pit-eyebrow">YOUR PERSONAL SPACE</span>
          <h2>At a glance</h2>
        </div>

        <section className="pit-side-widget">
          <div className="pit-widget-title">
            <span>♡</span>
            <h3>Upcoming schedule</h3>
          </div>

          <div className="pit-mini-calendar">
            <div className="pit-calendar-month">December 2026</div>
            <div className="pit-calendar-days">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
                <span key={i}>{day}</span>
              ))}
              {Array.from({ length: 35 }, (_, i) => {
                const date = i - 1;
                return (
                  <span
                    key={i}
                    className={
                      date === 3
                        ? 'today'
                        : date < 1 || date > 31
                          ? 'muted'
                          : ''
                    }
                  >
                    {date < 1 || date > 31 ? '' : date}
                  </span>
                );
              })}
            </div>
          </div>

          <p className="pit-widget-note">
            Your task and project deadlines are available in Calendar.
          </p>
        </section>

        {/* MY TASKS WIDGET WITH PLUS BUTTON */}
        <section className="pit-side-widget">
          <div className="pit-widget-title pit-widget-title-actions">
            <div>
              <span>✧</span>
              <h3>My tasks</h3>
            </div>
            <button
              type="button"
              className="pit-task-plus"
              onClick={openAddTask}
              title="Add a task"
              aria-label="Add a task"
            >
              +
            </button>
          </div>

          <div className="pit-task-progress">
            <div>
              <strong>{completedTasks}/{tasks.length}</strong>
              <span> completed</span>
            </div>
            <div className="pit-progress-track">
              <div
                style={{
                  width: `${tasks.length ? (completedTasks / tasks.length) * 100 : 0}%`
                }}
              />
            </div>
          </div>

          {renderTaskList(true)}

          <button
            type="button"
            className="pit-view-all-tasks"
            onClick={() => setActivePage('My Tasks')}
          >
            View all tasks →
          </button>
        </section>

        {/* AI COMPANION */}
        <button
          type="button"
          className="pit-ai-card"
          onClick={() => setChatOpen(true)}
          aria-label="Open Pink in Tech AI assistant"
        >
          <span className="pit-ai-sparkle">✦</span>
          <span className="pit-eyebrow">YOUR AI COMPANION</span>
          <h3>Need a little career guidance?</h3>
          <p>Ask about internships, hackathons and research opportunities.</p>
          <span className="pit-ai-open">Chat with assistant →</span>
        </button>
      </aside>
      {/* ==========================================
          ADD / EDIT TASK MODAL
      ========================================== */}

      {taskModalOpen && (
        <div
          className="pit-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setTaskModalOpen(false);
            }
          }}
        >
          <div className="pit-modal">
            <div className="pit-modal-header">
              <div>
                <span className="pit-eyebrow">STAY ON TRACK</span>
                <h2>{editingTaskId ? 'Edit task' : 'Create a task'}</h2>
                <p>Every little step takes you closer to your goals.</p>
              </div>

              <button
                type="button"
                className="pit-modal-close"
                onClick={() => setTaskModalOpen(false)}
                aria-label="Close task form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleTaskSubmit}>
              <label className="pit-form-field">
                Task title *
                <input
                  type="text"
                  value={taskForm.title}
                  onChange={event =>
                    updateTaskField('title', event.target.value)
                  }
                  placeholder="What needs to get done?"
                  required
                />
              </label>

              <label className="pit-form-field">
                Description
                <textarea
                  value={taskForm.description}
                  onChange={event =>
                    updateTaskField('description', event.target.value)
                  }
                  placeholder="Add a few details..."
                  rows="3"
                />
              </label>

              <div className="pit-form-row">
                <label className="pit-form-field">
                  Due date
                  <input
                    type="date"
                    value={taskForm.dueDate}
                    onChange={event =>
                      updateTaskField('dueDate', event.target.value)
                    }
                  />
                </label>

                <label className="pit-form-field">
                  Priority
                  <select
                    value={taskForm.priority}
                    onChange={event =>
                      updateTaskField('priority', event.target.value)
                    }
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </label>
              </div>

              <div className="pit-modal-actions">
                <button
                  type="button"
                  className="pit-secondary-button"
                  onClick={() => setTaskModalOpen(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="pit-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingTaskId
                      ? 'Save changes'
                      : 'Create task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          ADD / EDIT PROJECT MODAL
      ========================================== */}

      {projectModalOpen && (
        <div
          className="pit-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setProjectModalOpen(false);
            }
          }}
        >
          <div className="pit-modal pit-project-modal">
            <div className="pit-modal-header">
              <div>
                <span className="pit-eyebrow">YOUR IDEAS, YOUR JOURNEY</span>
                <h2>
                  {editingProjectId ? 'Edit your work' : 'Add new work'}
                </h2>
                <p>Keep all your projects and submissions organized.</p>
              </div>

              <button
                type="button"
                className="pit-modal-close"
                onClick={() => setProjectModalOpen(false)}
                aria-label="Close project form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleProjectSubmit}>
              <label className="pit-form-field">
                Project / Work title *
                <input
                  type="text"
                  value={projectForm.title}
                  onChange={event =>
                    updateProjectField('title', event.target.value)
                  }
                  placeholder="Enter the project or hackathon name"
                  required
                />
              </label>

              <div className="pit-form-row">
                <label className="pit-form-field">
                  Type
                  <select
                    value={projectForm.type}
                    onChange={event =>
                      updateProjectField('type', event.target.value)
                    }
                  >
                    <option value="Hackathon">Hackathon</option>
                    <option value="Project">Project</option>
                    <option value="Research">Research</option>
                    <option value="Assignment">Assignment</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label className="pit-form-field">
                  Organization
                  <input
                    type="text"
                    value={projectForm.organization}
                    onChange={event =>
                      updateProjectField('organization', event.target.value)
                    }
                    placeholder="Organization name"
                  />
                </label>
              </div>

              <label className="pit-form-field">
                Description
                <textarea
                  value={projectForm.description}
                  onChange={event =>
                    updateProjectField('description', event.target.value)
                  }
                  placeholder="Describe your work..."
                  rows="3"
                />
              </label>

              <div className="pit-form-row">
                <label className="pit-form-field">
                  Deadline
                  <input
                    type="date"
                    value={projectForm.deadline}
                    onChange={event =>
                      updateProjectField('deadline', event.target.value)
                    }
                  />
                </label>

                <label className="pit-form-field">
                  Status
                  <select
                    value={projectForm.status}
                    onChange={event =>
                      updateProjectField('status', event.target.value)
                    }
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Pending Submission">Pending Submission</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Completed">Completed</option>
                  </select>
                </label>
              </div>

              <label className="pit-form-field">
                Team members
                <input
                  type="text"
                  value={projectForm.teamMembers}
                  onChange={event =>
                    updateProjectField('teamMembers', event.target.value)
                  }
                  placeholder="Names of your teammates"
                />
              </label>

              <div className="pit-form-row">
                <label className="pit-form-field">
                  GitHub URL
                  <input
                    type="url"
                    value={projectForm.githubUrl}
                    onChange={event =>
                      updateProjectField('githubUrl', event.target.value)
                    }
                    placeholder="https://github.com/..."
                  />
                </label>

                <label className="pit-form-field">
                  Submission URL
                  <input
                    type="url"
                    value={projectForm.submissionUrl}
                    onChange={event =>
                      updateProjectField('submissionUrl', event.target.value)
                    }
                    placeholder="https://..."
                  />
                </label>
              </div>

              <label className="pit-form-field">
                Notes
                <textarea
                  value={projectForm.notes}
                  onChange={event =>
                    updateProjectField('notes', event.target.value)
                  }
                  placeholder="Pending work, submission requirements, reminders..."
                  rows="3"
                />
              </label>

              <div className="pit-modal-actions">
                <button
                  type="button"
                  className="pit-secondary-button"
                  onClick={() => setProjectModalOpen(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="pit-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingProjectId
                      ? 'Save changes'
                      : 'Add to My Work'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          AI COMPANION CHAT WINDOW
      ========================================== */}

      {chatOpen && (
        <div className="pit-chat-window">
          <div className="pit-chat-header">
            <div className="pit-chat-avatar">✦</div>

            <div>
              <h3>Pink in Tech Assistant</h3>
              <span>Your career companion</span>
            </div>

            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Close chat"
            >
              ×
            </button>
          </div>

          <div className="pit-chat-messages">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`pit-chat-message ${message.role === 'user' ? 'user' : 'assistant'}`}
              >
                {message.text.split('\n').map((line, lineIndex) => (
                  <p key={lineIndex}>{line || '\u00A0'}</p>
                ))}
              </div>
            ))}

            {chatLoading && (
              <div className="pit-chat-message assistant">
                <p>Finding something helpful for you...</p>
              </div>
            )}
          </div>

          <form className="pit-chat-input" onSubmit={sendChatMessage}>
            <input
              type="text"
              value={chatInput}
              onChange={event => setChatInput(event.target.value)}
              placeholder="Ask about opportunities..."
              aria-label="Type your message"
            />

            <button
              type="submit"
              disabled={!chatInput.trim() || chatLoading}
              aria-label="Send message"
            >
              →
            </button>
          </form>

          <p className="pit-chat-disclaimer">
            Responses use the opportunities currently loaded in your catalogue.
            Verify application details with the original provider.
          </p>
        </div>
      )}
    </div>
  );
}