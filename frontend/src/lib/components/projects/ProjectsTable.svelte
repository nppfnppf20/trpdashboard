<script>
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { authFetch } from '$lib/api/client.js';
  import { getPlanningStagesOverview } from '$lib/api/planningStages.js';
  import ProjectStageTracker from './ProjectStageTracker.svelte';
  import ProjectPeopleView from './ProjectPeopleView.svelte';
  import {
    editModalOpen, createProjectModalOpen,
    openEditModal as openSharedEditModal
  } from '$lib/stores/projectViewModal.js';

  let projects = [];
  let loading = true;
  let error = null;
  let searchTerm = '';
  let sortColumn = 'created_at';
  let sortDirection = 'desc';
  // 'stage' (planning stage squares, opens by default) or 'info' (all the project detail columns)
  // or 'people' (who is on what)
  let view = 'stage';

  // Top scrollbar mirror
  let tableWrapper;
  let topScroller;
  let phantomWidth = 0;

  $: if (tableWrapper && sortedProjects && view) {
    tick().then(() => {
      if (tableWrapper) phantomWidth = tableWrapper.scrollWidth;
    });
  }

  function onTopScroll() {
    if (tableWrapper) tableWrapper.scrollLeft = topScroller.scrollLeft;
  }

  function onBottomScroll() {
    if (topScroller) topScroller.scrollLeft = tableWrapper.scrollLeft;
  }

  // Refetch the list whenever the (now globally-shared) edit modal closes,
  // whether the edit was saved or cancelled — simple and safe, just an
  // occasional extra fetch on cancel.
  let wasEditModalOpen = false;
  $: {
    if (wasEditModalOpen && !$editModalOpen) {
      fetchProjects();
    }
    wasEditModalOpen = $editModalOpen;
  }

  // Same pattern for the permanent top-right "+" create-project button,
  // which lives in the root layout rather than on this page.
  let wasCreateProjectModalOpen = false;
  $: {
    if (wasCreateProjectModalOpen && !$createProjectModalOpen) {
      fetchProjects();
    }
    wasCreateProjectModalOpen = $createProjectModalOpen;
  }

  onMount(async () => {
    await fetchProjects();
  });

  export async function refresh() {
    await fetchProjects();
  }

  async function fetchProjects() {
    loading = true;
    error = null;
    try {
      const response = await authFetch('/api/projects');
      if (!response.ok) throw new Error('Failed to fetch projects');
      projects = await response.json();
    } catch (err) {
      console.error('Error fetching projects:', err);
      error = err.message;
    } finally {
      loading = false;
    }
    fetchStages();
  }

  // Planning stage squares. If this fails (e.g. migration 190 not applied yet) the stage columns are
  // left out so the rest of the table is unaffected.
  let stageMap = new Map();
  let stagesLoaded = false;
  async function fetchStages() {
    try {
      const rows = await getPlanningStagesOverview();
      stageMap = new Map(rows.map(r => [r.project_id, r]));
      stagesLoaded = true;
    } catch (err) {
      console.error('Error fetching planning stages:', err);
      stagesLoaded = false;
    }
  }

  async function deleteProject(id, projectName) {
    if (!confirm(`Are you sure you want to delete "${projectName}"?`)) return;

    try {
      const response = await authFetch(`/api/projects/${id}`, {
        method: 'DELETE'
      });

      if (!response.ok) throw new Error('Failed to delete project');

      // Refresh the list
      await fetchProjects();
    } catch (err) {
      console.error('Error deleting project:', err);
      alert('Failed to delete project');
    }
  }

  function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatLPA(lpaArray) {
    if (!lpaArray || !Array.isArray(lpaArray)) return '-';
    if (lpaArray.length === 0) return '-';
    if (lpaArray.length === 1) return lpaArray[0];
    return `${lpaArray[0]} +${lpaArray.length - 1}`;
  }

  function sortTable(column) {
    if (sortColumn === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortColumn = column;
      sortDirection = 'asc';
    }
  }

  $: filteredProjects = projects.filter(project => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      project.project_id?.toLowerCase().includes(search) ||
      project.project_name?.toLowerCase().includes(search) ||
      project.client?.toLowerCase().includes(search) ||
      project.project_lead?.toLowerCase().includes(search) ||
      (project.sectors || []).some(s => s.toLowerCase().includes(search))
    );
  });

  $: sortedProjects = [...filteredProjects].sort((a, b) => {
    let aVal = a[sortColumn];
    let bVal = b[sortColumn];

    // Handle null values
    if (aVal === null || aVal === undefined) return 1;
    if (bVal === null || bVal === undefined) return -1;

    // Handle dates
    if (sortColumn === 'created_at' || sortColumn === 'updated_at') {
      aVal = new Date(aVal);
      bVal = new Date(bVal);
    }

    // Handle arrays (LPA)
    if (Array.isArray(aVal)) aVal = aVal.join(', ');
    if (Array.isArray(bVal)) bVal = bVal.join(', ');

    // String comparison
    if (typeof aVal === 'string') {
      aVal = aVal.toLowerCase();
      bVal = bVal.toLowerCase();
    }

    if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
    if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });
</script>

<div class="table-container projects-table-container">
  <div class="table-header">
    <h2>Projects</h2>
    <div class="table-controls">
      <input
        type="text"
        placeholder="Search projects..."
        bind:value={searchTerm}
        class="form-input search-input"
      />
      <span class="project-count">{filteredProjects.length} project{filteredProjects.length !== 1 ? 's' : ''}</span>
    </div>
  </div>

  <div class="view-tabs" role="tablist">
    <button class="view-tab" class:active={view === 'stage'} role="tab" aria-selected={view === 'stage'} on:click={() => (view = 'stage')}>Stage view</button>
    <button class="view-tab" class:active={view === 'info'} role="tab" aria-selected={view === 'info'} on:click={() => (view = 'info')}>Table view</button>
    <button class="view-tab" class:active={view === 'people'} role="tab" aria-selected={view === 'people'} on:click={() => (view = 'people')}>People view</button>
  </div>

  {#if loading}
    <div class="loading-state">
      <div class="spinner"></div>
      <p>Loading projects...</p>
    </div>
  {:else if error}
    <div class="error-state">
      <i class="las la-exclamation-circle"></i>
      <p>Error loading projects: {error}</p>
      <button class="btn btn-primary" on:click={fetchProjects}>Retry</button>
    </div>
  {:else if sortedProjects.length === 0}
    <div class="empty-state">
      <i class="las la-folder-open"></i>
      <p>No projects found</p>
      {#if searchTerm}
        <button class="btn btn-primary" on:click={() => searchTerm = ''}>Clear search</button>
      {/if}
    </div>
  {:else if view === 'stage'}
    <ProjectStageTracker projects={sortedProjects} {stageMap} {stagesLoaded} />
  {:else if view === 'people'}
    <ProjectPeopleView projects={sortedProjects} />
  {:else}
    <div class="top-scroller" bind:this={topScroller} on:scroll={onTopScroll}>
      <div style="width: {phantomWidth}px; height: 1px;"></div>
    </div>
    <div class="table-wrapper" bind:this={tableWrapper} on:scroll={onBottomScroll}>
      <table class="data-table">
        <thead>
          <tr>
            <th on:click={() => sortTable('project_id')} class:sorted={sortColumn === 'project_id'}>
              Project ID
              {#if sortColumn === 'project_id'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('project_name')} class:sorted={sortColumn === 'project_name'}>
              Project Name
              {#if sortColumn === 'project_name'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th class="actions-column">Actions</th>
            <th on:click={() => sortTable('client')} class:sorted={sortColumn === 'client'}>
              Client
              {#if sortColumn === 'client'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th>Local Planning Authority</th>
            <th on:click={() => sortTable('project_lead')} class:sorted={sortColumn === 'project_lead'}>
              Project Lead
              {#if sortColumn === 'project_lead'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('sector')} class:sorted={sortColumn === 'sector'}>
              Sector
              {#if sortColumn === 'sector'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('sub_sector')} class:sorted={sortColumn === 'sub_sector'}>
              Sub-sector
              {#if sortColumn === 'sub_sector'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th>Area</th>
            <th on:click={() => sortTable('status')} class:sorted={sortColumn === 'status'}>
              Status
              {#if sortColumn === 'status'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('created_at')} class:sorted={sortColumn === 'created_at'}>
              Created
              {#if sortColumn === 'created_at'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('case_officer_name')} class:sorted={sortColumn === 'case_officer_name'}>
              Case Officer Name
              {#if sortColumn === 'case_officer_name'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('case_officer_email')} class:sorted={sortColumn === 'case_officer_email'}>
              Case Officer Email
              {#if sortColumn === 'case_officer_email'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('case_officer_phone_number')} class:sorted={sortColumn === 'case_officer_phone_number'}>
              Case Officer Phone
              {#if sortColumn === 'case_officer_phone_number'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('lpa_reference')} class:sorted={sortColumn === 'lpa_reference'}>
              LPA Reference
              {#if sortColumn === 'lpa_reference'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('submission_date')} class:sorted={sortColumn === 'submission_date'}>
              Submission Date
              {#if sortColumn === 'submission_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('validation_date')} class:sorted={sortColumn === 'validation_date'}>
              Validation Date
              {#if sortColumn === 'validation_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('lpa_consultation_end_date')} class:sorted={sortColumn === 'lpa_consultation_end_date'}>
              LPA Consultation End
              {#if sortColumn === 'lpa_consultation_end_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('committee_date')} class:sorted={sortColumn === 'committee_date'}>
              Committee Date
              {#if sortColumn === 'committee_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('target_determination_date')} class:sorted={sortColumn === 'target_determination_date'}>
              Target Determination
              {#if sortColumn === 'target_determination_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('determined_date')} class:sorted={sortColumn === 'determined_date'}>
              Determined Date
              {#if sortColumn === 'determined_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('expiry_of_1st_stat_period_date')} class:sorted={sortColumn === 'expiry_of_1st_stat_period_date'}>
              1st Stat Period Expiry
              {#if sortColumn === 'expiry_of_1st_stat_period_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('eot_date')} class:sorted={sortColumn === 'eot_date'}>
              EOT Date
              {#if sortColumn === 'eot_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th on:click={() => sortTable('six_months_appeal_window_date')} class:sorted={sortColumn === 'six_months_appeal_window_date'}>
              6-Month Appeal Window
              {#if sortColumn === 'six_months_appeal_window_date'}
                <i class="las la-sort-{sortDirection === 'asc' ? 'up' : 'down'}"></i>
              {/if}
            </th>
            <th>Comments</th>
          </tr>
        </thead>
        <tbody>
          {#each sortedProjects as project}
            <tr>
              <td class="project-id">{project.project_id || '-'}</td>
              <td class="project-name">{project.project_name}</td>
              <td class="actions-cell">
                <button
                  class="action-btn edit-btn"
                  title="Edit project"
                  on:click|stopPropagation={() => openSharedEditModal(project.id)}
                >
                  <i class="las la-edit"></i>
                </button>
                <button
                  class="action-btn delete-btn"
                  title="Delete project"
                  on:click|stopPropagation={() => deleteProject(project.id, project.project_name)}
                >
                  <i class="las la-trash"></i>
                </button>
              </td>
              <td>{project.client || '-'}</td>
              <td class="lpa-cell" title={project.local_planning_authority?.join(', ') || '-'}>
                {formatLPA(project.local_planning_authority)}
              </td>
              <td>{project.project_lead || '-'}</td>
              <td>{(project.sectors || []).join(', ') || '-'}</td>
              <td>{(project.sub_sectors || []).join(', ') || '-'}</td>
              <td>{project.area || '-'}</td>
              <td class="status-cell">
                <span
                  class="status-badge status-{project.status?.toLowerCase().replace(/\s+/g, '-').replace('post-submission', 'post-sub')}"
                  class:status-not-set={!project.status}
                >
                  {project.status || 'Not set'}
                </span>
              </td>
              <td class="date-cell">{formatDate(project.created_at)}</td>
              <td>{project.case_officer_name || '-'}</td>
              <td>{project.case_officer_email || '-'}</td>
              <td>{project.case_officer_phone_number || '-'}</td>
              <td>{project.lpa_reference || '-'}</td>
              <td class="date-cell">{formatDate(project.submission_date)}</td>
              <td class="date-cell">{formatDate(project.validation_date)}</td>
              <td class="date-cell">{formatDate(project.lpa_consultation_end_date)}</td>
              <td class="date-cell">{formatDate(project.committee_date)}</td>
              <td class="date-cell">{formatDate(project.target_determination_date)}</td>
              <td class="date-cell">{formatDate(project.determined_date)}</td>
              <td class="date-cell">{formatDate(project.expiry_of_1st_stat_period_date)}</td>
              <td class="date-cell">{formatDate(project.eot_date)}</td>
              <td class="date-cell">{formatDate(project.six_months_appeal_window_date)}</td>
              <td class="comments-cell">{project.comments || '-'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  /* background/border/radius/shadow/width/overflow now come from the
     shared .table-container in tables.css; padding stays local since
     the shared class doesn't set one. */
  .projects-table-container {
    padding: 1.5rem;
  }

  .table-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1.5rem;
    /* Clear the fixed global "+" create-project button (top-right, from +layout.svelte). */
    padding-right: 3.5rem;
    min-width: 0;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .table-header h2 {
    margin: 0;
    font-size: 1.5rem;
    color: var(--color-slate-800);
  }

  .table-controls {
    display: flex;
    gap: 1rem;
    align-items: center;
    min-width: 0;
    flex-shrink: 0;
  }

  /* Base look/focus ring now come from the shared .form-input; only the
     fixed width is a local override. */
  .search-input {
    width: 250px;
    max-width: 250px;
  }

  .view-tabs {
    display: flex;
    gap: 0.25rem;
    border-bottom: 2px solid var(--color-slate-200);
    margin-bottom: 1rem;
  }
  .view-tab {
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    padding: 0.5rem 1rem;
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--color-slate-500);
    cursor: pointer;
  }
  .view-tab:hover { color: var(--color-slate-800); }
  .view-tab.active { color: var(--color-primary-600); border-bottom-color: var(--color-primary-600); }


  .project-count {
    font-size: 0.875rem;
    color: var(--color-slate-500);
    font-weight: 500;
  }

  /* A thin, theme-matching mirror scrollbar above the table so you don't
     have to scroll to the bottom edge to reach the horizontal scrollbar —
     styled to sit inside the table card rather than reading as a bare
     native scrollbar. */
  .top-scroller {
    overflow-x: auto;
    overflow-y: hidden;
    height: 14px;
    margin-bottom: 0.5rem;
    scrollbar-width: thin;
    scrollbar-color: var(--color-slate-300) var(--color-slate-50);
  }
  .top-scroller::-webkit-scrollbar {
    height: 8px;
  }
  .top-scroller::-webkit-scrollbar-track {
    background: var(--color-slate-50);
    border-radius: var(--radius-pill);
  }
  .top-scroller::-webkit-scrollbar-thumb {
    background: var(--color-slate-300);
    border-radius: var(--radius-pill);
  }
  .top-scroller::-webkit-scrollbar-thumb:hover {
    background: var(--color-slate-400);
  }

  /* .table-wrapper now comes entirely from the shared tables.css — same
     class name there, so no local override needed here at all. */

  /* Renamed from .projects-table to the shared .data-table (tables.css) —
     that covers width/font-size/thead/th/td/hover styling identically;
     only the row cursor (rows are clickable here) and the
     actions-column behavior are genuinely local. */
  .data-table th.actions-column {
    cursor: default;
  }

  .data-table th.actions-column:hover {
    background: var(--color-slate-50);
  }

  .project-id {
    font-weight: 500;
  }

  .project-name {
    font-weight: 500;
    color: var(--color-slate-800);
  }

  .lpa-cell {
    max-width: 150px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .date-cell {
    white-space: nowrap;
    color: var(--color-slate-500);
  }

  .comments-cell {
    max-width: 200px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .status-cell {
    white-space: nowrap;
  }

  /* .status-badge's shape/weight now comes from the shared tables.css
     (same class name) — only these project-pipeline color variants
     (a different set from tables.css's own pending/instructed/etc.) stay local. */
  .status-not-set {
    background: var(--color-slate-100);
    color: var(--color-slate-600);
  }

  .status-prospective {
    background: var(--color-badge-warning-bg);
    color: var(--color-badge-warning-fg);
  }

  .status-instructed {
    background: var(--color-badge-info-bg);
    color: var(--color-badge-info-fg);
  }

  .status-submitted {
    background: var(--color-badge-indigo-bg);
    color: var(--color-badge-indigo-fg);
  }

  .status-post-sub {
    background: var(--color-badge-danger-bg);
    color: var(--color-badge-danger-fg);
  }

  .status-closed {
    background: var(--color-badge-success-bg);
    color: var(--color-badge-success-fg);
  }

  /* .loading-state/.error-state/.empty-state/.spinner now come entirely
     from the shared tables.css (same class names); their buttons use the
     shared .btn .btn-primary classes directly in the markup. */
  .error-state .btn,
  .empty-state .btn {
    margin-top: 1rem;
  }
</style>
