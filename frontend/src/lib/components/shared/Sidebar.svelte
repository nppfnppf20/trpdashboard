<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { user, userRole, userDisplayName, signOut } from '$lib/stores/auth.js';
  import {
    projects, selectedProjectId, selectedProject, hasSelectedProject,
    loadProjects, selectProject, clearProjectSelection
  } from '$lib/stores/projectSelection.js';
  import {
    mainView, mainViewInitialTab,
    openProjectModal, closeProjectModal,
    openSurveyorManagement, openPlanningDeliverables, openProfile
  } from '$lib/stores/projectViewModal.js';

  onMount(() => {
    loadProjects();
  });

  const globalNavItems = [
    { href: '/', label: 'Projects', icon: 'la-project-diagram' },
    { href: '/team', label: 'Team', icon: 'la-users' },
    { href: '/policy', label: 'Policy', icon: 'la-newspaper' },
    { href: '/company-policies', label: 'Dolphin', icon: 'la-book' },
    { href: '/meeting-notes', label: 'Meeting Notes', icon: 'la-file-signature' },
    { href: '/workbook-beta', label: 'Workbook (Beta)', icon: 'la-clipboard-list' },
    { href: '/webscraper', label: 'Scraper', icon: 'la-database' }
  ];
  // Global pages still being built, tucked into a collapsed folder.
  const underConstructionItems = [
    { href: '/appeal-search', label: 'Appeals', icon: 'la-gavel' },
    { href: '/tenders', label: 'Tenders', icon: 'la-landmark' },
    { href: '/marketing', label: 'Marketing', icon: 'la-bullhorn' }
    // Temporarily hidden — re-add to bring back:
    // { href: '/socioeconomics', label: 'Socioeconomics', icon: 'la-chart-bar' }
  ];
  let underConstructionOpen = false;
  // With a project selected the project links are the focus, so the Global list folds into one row.
  // It opens by hand, and stays open while you are on a global page.
  let globalOpen = false;
  $: onGlobalPage = $mainView === null && (
    globalNavItems.some(i => $page.url.pathname === i.href || (i.href !== '/' && $page.url.pathname.startsWith(i.href))) ||
    underConstructionItems.some(i => $page.url.pathname.startsWith(i.href))
  );
  $: showGlobal = !$hasSelectedProject || globalOpen || onGlobalPage;
  // Keep the folder open when you're on one of its pages.
  $: if ($mainView === null && underConstructionItems.some(i => $page.url.pathname.startsWith(i.href))) {
    underConstructionOpen = true;
  }
  const adminNavItem = { href: '/admin-console', label: 'Admin Console', icon: 'la-cog' };

  const overviewItem = { label: 'Overview', icon: 'la-info-circle', tab: 'details' };
  const projectDetailsItem = { label: 'Project Details', icon: 'la-id-card', tab: 'project_details' };
  const surveyorManagementItem = { label: 'Surveyor Management', icon: 'la-user-tie' };
  const planningDeliverablesItem = { label: 'Planning Deliverables', icon: 'la-clipboard-list' };
  const workspaceGroups = [
    {
      label: 'Site & Policy',
      items: [
        { label: 'Site Boundary', icon: 'la-map-marked-alt', tab: 'site_boundary' },
        { label: 'Policy & History', icon: 'la-history', tab: 'policy_and_history' }
      ]
    },
    {
      label: 'Trackers and Programme',
      collapsible: true,
      icon: 'la-tasks',
      items: [
        { label: 'Consultation Tracker', icon: 'la-clipboard-list', tab: 'consultation_tracker' },
        { label: 'Conditions Tracker', icon: 'la-shield-alt', tab: 'conditions_tracker' },
        { label: 'Project Tracker', icon: 'la-chart-line', tab: 'progress_tracker' },
        { label: 'Programme', icon: 'la-calendar-alt', tab: 'programme' }
      ]
    },
    {
      label: 'Team',
      items: [
        { label: 'Project Chat', icon: 'la-comments', tab: 'project_chat' },
        { label: 'Meeting Notes', icon: 'la-comment-alt', tab: 'meeting_notes' }
      ]
    }
  ];

  // Still-in-construction tools, tucked away behind a collapsed "Beta"
  // group so the main Project Workspace list stays short.
  const betaItems = [
    { label: 'Similar Schemes', icon: 'la-search', tab: 'similar_schemes' },
    { label: 'Appeal Precedent', icon: 'la-gavel', tab: 'appeal_precedent' },
    { label: 'Project Workbook', icon: 'la-clipboard-list', tab: 'project_workbook' }
    // Temporarily hidden from the menu — re-add to bring them back:
    // { label: 'LPA Decision Analysis', icon: 'la-balance-scale', tab: 'lpa_decision_analysis' },
    // { label: 'Conflict Check', icon: 'la-exclamation-triangle', tab: 'conflict' },
    // { label: 'HLPV', icon: 'la-sun', tab: 'hlpv' },
    // { label: 'Project Docs', icon: 'la-folder-open', tab: 'project_docs' },
    // { label: 'Stages', icon: 'la-layer-group', tab: 'stages' },
    // { label: 'Completeness', icon: 'la-check-circle', tab: 'completeness' }
  ];
  let betaOpen = false;
  // The Trackers and Programme group folds away like Beta. It stays open while one of its pages is showing.
  let trackersOpen = false;
  const trackerTabs = workspaceGroups.find(g => g.collapsible).items.map(i => i.tab);
  $: if ($mainView === 'project' && trackerTabs.includes($mainViewInitialTab)) trackersOpen = true;

  let switcherOpen = false;

  // Typing narrows the list by project name or code; Enter opens the first match.
  let switcherSearch = '';
  $: switcherQuery = switcherSearch.trim().toLowerCase();
  $: switcherProjects = $projects.filter(p => !switcherQuery ||
    [p.project_name, p.project_id].some(v => String(v || '').toLowerCase().includes(switcherQuery)));
  const focusOnOpen = node => node.focus();

  function toggleSwitcher() {
    switcherOpen = !switcherOpen;
    switcherSearch = '';
  }

  function searchKeys(e) {
    if (e.key === 'Enter' && switcherProjects.length) pickProject(switcherProjects[0].id);
    if (e.key === 'Escape') switcherOpen = false;
  }

  function pickProject(id) {
    selectProject(id);
    switcherOpen = false;
    // Always snap to the newly-picked project's Overview — regardless of
    // what page/tab you were on (a global page, another project's tab,
    // surveyor/planning, or someone's profile) — rather than leaving you
    // stranded on a view that no longer matches the selected project.
    openProjectModal(id, 'details');
  }

  function goToGlobalPage() {
    // Global pages aren't about any one project, so drop the selection
    // entirely — otherwise the switcher and Project Workspace nav below it
    // keep showing the last-picked project, making it look like you're
    // still inside its workspace.
    closeProjectModal();
    clearProjectSelection();
  }

  function openWorkspaceTab(tab) {
    if ($selectedProjectId) {
      openProjectModal($selectedProjectId, tab);
    }
  }

  function openWorkspaceSurveyorManagement() {
    if ($selectedProjectId) {
      openSurveyorManagement($selectedProjectId);
    }
  }

  function openWorkspacePlanningDeliverables() {
    if ($selectedProjectId) {
      openPlanningDeliverables($selectedProjectId);
    }
  }

  function initials(name) {
    if (!name) return '?';
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0].toUpperCase())
      .join('');
  }

  $: displayName = $userDisplayName || $user?.user_metadata?.full_name || $user?.email || '';

  async function handleLogout() {
    await signOut();
    window.location.href = '/auth/login';
  }
</script>

<div class="sidebar">
  <a class="brand" href="/" on:click={goToGlobalPage} title="Home: all projects">
    <img class="brand-mark" src="/logo.png" alt="TRP logo" />
    <div class="brand-name">TRP Dashboard</div>
  </a>

  <div class="nav-scroll">
    <div class="switcher-wrap">
      <button class="switcher" class:filled={$hasSelectedProject} on:click={toggleSwitcher}>
        <span class="switcher-left">
          {#if $hasSelectedProject}
            <span class="switcher-icon filled">{initials($selectedProject?.project_name)}</span>
            <span class="switcher-text-wrap">
              <span class="switcher-title">{$selectedProject?.project_name}</span>
              <span class="switcher-meta">{$selectedProject?.project_id}</span>
            </span>
          {:else}
            <span class="switcher-icon"><i class="las la-folder"></i></span>
            <span class="switcher-text">Select a project&hellip;</span>
          {/if}
        </span>
        <i class="las la-angle-down switcher-caret {switcherOpen ? 'open' : ''}"></i>
      </button>
      {#if switcherOpen}
        <div class="switcher-dropdown" role="menu">
          <input class="form-input switcher-search" type="text" placeholder="Type a project name or code" aria-label="Find a project"
            autocomplete="off" bind:value={switcherSearch} on:keydown={searchKeys} use:focusOnOpen>
          {#if $hasSelectedProject}
            <button class="switcher-dropdown-item clear" on:click={() => { clearProjectSelection(); switcherOpen = false; }}>
              <i class="las la-times"></i> Clear selection
            </button>
            <div class="switcher-dropdown-divider"></div>
          {/if}
          {#each switcherProjects as project (project.id)}
            <button
              class="switcher-dropdown-item {project.id === $selectedProjectId ? 'active' : ''}"
              on:click={() => pickProject(project.id)}
              role="menuitem"
            >
              <span class="switcher-dropdown-name">{project.project_name}</span>
              <span class="switcher-dropdown-ref">{project.project_id}</span>
            </button>
          {:else}
            <div class="switcher-none">No matching project</div>
          {/each}
        </div>
      {/if}
    </div>

    {#if $hasSelectedProject}
      <button
        class="nav-item workspace-item"
        class:active={$mainView === 'project' && $mainViewInitialTab === overviewItem.tab}
        on:click={() => openWorkspaceTab(overviewItem.tab)}
      >
        <i class="las {overviewItem.icon}"></i>
        <span>{overviewItem.label}</span>
      </button>
      <button
        class="nav-item workspace-item"
        class:active={$mainView === 'project' && $mainViewInitialTab === projectDetailsItem.tab}
        on:click={() => openWorkspaceTab(projectDetailsItem.tab)}
      >
        <i class="las {projectDetailsItem.icon}"></i>
        <span>{projectDetailsItem.label}</span>
      </button>
      <button
        class="nav-item workspace-item"
        class:active={$mainView === 'surveyor'}
        on:click={openWorkspaceSurveyorManagement}
      >
        <i class="las {surveyorManagementItem.icon}"></i>
        <span>{surveyorManagementItem.label}</span>
      </button>
      {#each workspaceGroups as group}
        {#if group.collapsible}
          <button class="beta-toggle" on:click={() => trackersOpen = !trackersOpen} aria-expanded={trackersOpen}>
            <i class="las {group.icon}"></i>
            <span>{group.label}</span>
            <i class="las la-angle-down beta-caret {trackersOpen ? 'open' : ''}"></i>
          </button>
        {:else}
          <div class="group-divider" role="separator" aria-label={group.label}></div>
        {/if}
        {#if !group.collapsible || trackersOpen}
          {#each group.items as item}
            <button
              class="nav-item workspace-item"
              class:active={$mainView === 'project' && $mainViewInitialTab === item.tab}
              on:click={() => openWorkspaceTab(item.tab)}
            >
              <i class="las {item.icon}"></i>
              <span>{item.label}</span>
            </button>
          {/each}
        {/if}
      {/each}

      <button class="beta-toggle" on:click={() => betaOpen = !betaOpen}>
        <i class="las la-flask"></i>
        <span>Beta</span>
        <i class="las la-angle-down beta-caret {betaOpen ? 'open' : ''}"></i>
      </button>
      {#if betaOpen}
        <button
          class="nav-item workspace-item"
          class:active={$mainView === 'planning'}
          on:click={openWorkspacePlanningDeliverables}
        >
          <i class="las {planningDeliverablesItem.icon}"></i>
          <span>{planningDeliverablesItem.label}</span>
        </button>
        {#each betaItems as item}
          <button
            class="nav-item workspace-item"
            class:active={$mainView === 'project' && $mainViewInitialTab === item.tab}
            on:click={() => openWorkspaceTab(item.tab)}
          >
            <i class="las {item.icon}"></i>
            <span>{item.label}</span>
          </button>
        {/each}
      {/if}
    {:else}
      <div class="workspace-empty">
        <i class="las la-folder-open"></i>
        <div>Pick a project above to open its trackers, chat, docs and more.</div>
      </div>
    {/if}

    <div class="divider"></div>
    {#if $hasSelectedProject}
      <button class="beta-toggle" on:click={() => globalOpen = !globalOpen}>
        <i class="las la-globe"></i>
        <span>Global pages</span>
        <i class="las la-angle-down beta-caret {showGlobal ? 'open' : ''}"></i>
      </button>
    {:else}
      <div class="section-label">Global</div>
    {/if}
    {#if showGlobal}
      {#each globalNavItems as item}
        <a href={item.href} class="nav-item" class:active={$mainView === null && ($page.url.pathname === item.href || (item.href !== '/' && $page.url.pathname.startsWith(item.href)))} on:click={goToGlobalPage}>
          <i class="las {item.icon}"></i>
          <span>{item.label}</span>
        </a>
      {/each}

      <button class="beta-toggle" on:click={() => underConstructionOpen = !underConstructionOpen}>
        <i class="las la-hard-hat"></i>
        <span>Under Construction</span>
        <i class="las la-angle-down beta-caret {underConstructionOpen ? 'open' : ''}"></i>
      </button>
      {#if underConstructionOpen}
        {#each underConstructionItems as item}
          <a href={item.href} class="nav-item" class:active={$mainView === null && $page.url.pathname.startsWith(item.href)} on:click={goToGlobalPage}>
            <i class="las {item.icon}"></i>
            <span>{item.label}</span>
          </a>
        {/each}
      {/if}
    {/if}

    <div class="divider"></div>
    <a href={adminNavItem.href} class="nav-item" class:active={$mainView === null && $page.url.pathname.startsWith(adminNavItem.href)} on:click={goToGlobalPage}>
      <i class="las {adminNavItem.icon}"></i>
      <span>{adminNavItem.label}</span>
    </a>
  </div>

  <div class="profile">
    <div class="profile-who">
      <div class="avatar">{initials(displayName)}</div>
      <div class="profile-text">
        <div class="profile-name" title={displayName}>{displayName}</div>
        <div class="profile-role">{$userRole}</div>
      </div>
    </div>
    <div class="profile-actions">
      <button class="profile-btn" on:click={() => openProfile($user.id)}>
        <i class="las la-user"></i>
        Profile
      </button>
      <button class="profile-btn logout-btn" on:click={handleLogout}>
        <i class="las la-sign-out-alt"></i>
        Log out
      </button>
    </div>
  </div>
</div>

<style>
  .sidebar {
    width: var(--sidebar-width);
    flex-shrink: 0;
    background: var(--color-white);
    border-right: 1px solid var(--color-slate-200);
    display: flex;
    flex-direction: column;
    height: 100vh;
    position: sticky;
    top: 0;
  }

  .brand {
    text-decoration: none;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-5) var(--space-5) var(--space-4);
  }

  .brand-mark {
    width: 30px;
    height: 30px;
    object-fit: contain;
    flex-shrink: 0;
  }

  .brand-name {
    font-weight: 700;
    font-size: 0.90625rem;
    color: var(--color-slate-900);
  }

  .nav-scroll {
    flex: 1;
    overflow-y: auto;
    padding: var(--space-1) var(--space-2) var(--space-2);
  }

  .section-label {
    font-size: 0.65625rem;
    font-weight: 700;
    letter-spacing: 0.07em;
    color: var(--color-slate-400);
    text-transform: uppercase;
    padding: var(--space-3) var(--space-2) var(--space-2);
  }

  /* A thin rule between the groups of project links (replaces the small group headings). */
  .group-divider {
    height: 1px;
    background: var(--color-slate-100);
    margin: var(--space-2) var(--space-2);
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0.4375rem var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--color-slate-600);
    font-size: 0.8125rem;
    font-weight: 500;
    margin-bottom: 1px;
    text-decoration: none;
    width: 100%;
    background: none;
    border: none;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }

  .nav-item i {
    flex-shrink: 0;
    color: var(--color-slate-400);
    font-size: 1rem;
    width: 1rem;
    text-align: center;
  }

  .nav-item:hover {
    background: var(--color-slate-100);
  }

  .nav-item.active {
    background: var(--color-primary-50);
    color: var(--color-primary-700);
    font-weight: 600;
  }

  .nav-item.active i {
    color: var(--color-primary-600);
  }

  .beta-toggle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: 0.4375rem var(--space-2);
    margin-top: var(--space-1);
    border-radius: var(--radius-sm);
    background: none;
    border: none;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    color: var(--color-slate-400);
    font-size: 0.65625rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .beta-toggle:hover {
    background: var(--color-slate-100);
    color: var(--color-slate-600);
  }

  .beta-toggle i:first-child {
    font-size: 0.875rem;
  }

  .beta-caret {
    margin-left: auto;
    font-size: 0.875rem;
    transition: transform 0.15s ease;
  }

  .beta-caret.open {
    transform: rotate(180deg);
  }

  .divider {
    height: 1px;
    background: var(--color-slate-200);
    margin: var(--space-2) var(--space-2);
  }

  .switcher-wrap {
    position: relative;
    margin: var(--space-1) var(--space-2) var(--space-2);
  }

  .switcher {
    width: 100%;
    border: 1px solid var(--color-slate-200);
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-2);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    background: var(--color-white);
    cursor: pointer;
    font-family: inherit;
  }

  .switcher.filled {
    border-color: var(--color-primary-200);
    background: var(--color-primary-50);
  }

  .switcher-left {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .switcher-icon {
    width: 26px;
    height: 26px;
    border-radius: var(--radius-sm);
    background: var(--color-slate-100);
    color: var(--color-slate-400);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 0.6875rem;
    font-weight: 700;
  }

  .switcher-icon.filled {
    background: var(--color-primary-600);
    color: var(--color-white);
  }

  .switcher-text {
    font-size: 0.8125rem;
    color: var(--color-slate-500);
    font-weight: 500;
  }

  .switcher-text-wrap {
    min-width: 0;
    text-align: left;
  }

  .switcher-title {
    display: block;
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--color-slate-900);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .switcher-meta {
    display: block;
    font-size: 0.6875rem;
    color: var(--color-slate-500);
  }

  .switcher-caret {
    color: var(--color-slate-400);
    flex-shrink: 0;
    transition: transform 0.15s ease;
  }

  .switcher-caret.open {
    transform: rotate(180deg);
  }

  .switcher.filled .switcher-caret {
    color: var(--color-primary-600);
  }

  .switcher-dropdown {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 4px);
    background: var(--color-white);
    border: 1px solid var(--color-slate-200);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-dropdown);
    z-index: 20;
    padding: var(--space-1);
    max-height: 320px;
    overflow-y: auto;
  }

  .switcher-search { position: sticky; top: 0; z-index: 1; width: 100%; background: var(--color-white); margin-bottom: var(--space-1); font-size: 0.8125rem; }
  .switcher-none { padding: var(--space-2); font-size: 0.8125rem; color: var(--color-slate-500); }

  .switcher-dropdown-item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
    padding: var(--space-2);
    border-radius: var(--radius-sm);
    background: none;
    border: none;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }

  .switcher-dropdown-item:hover,
  .switcher-dropdown-item.active {
    background: var(--color-slate-100);
  }

  .switcher-dropdown-item.clear {
    flex-direction: row;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-slate-500);
    font-size: 0.8125rem;
  }

  .switcher-dropdown-divider {
    height: 1px;
    background: var(--color-slate-100);
    margin: var(--space-1) 0;
  }

  .switcher-dropdown-name {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--color-slate-800);
  }

  .switcher-dropdown-ref {
    font-size: 0.6875rem;
    color: var(--color-slate-400);
  }

  .workspace-empty {
    margin: var(--space-1) var(--space-2) var(--space-2);
    padding: var(--space-4) var(--space-3);
    border: 1px dashed var(--color-slate-300);
    border-radius: var(--radius-md);
    text-align: center;
    color: var(--color-slate-400);
    font-size: 0.71875rem;
    line-height: 1.5;
  }

  .workspace-empty i {
    font-size: 1.25rem;
    margin-bottom: var(--space-1);
    display: block;
  }

  .profile {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-slate-200);
    background: var(--color-slate-50);
  }

  .profile-who {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--color-primary-600);
    color: var(--color-white);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.75rem;
    font-weight: 700;
    flex-shrink: 0;
  }

  .profile-text {
    min-width: 0;
    flex: 1;
  }

  .profile-name {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--color-slate-800);
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .profile-role {
    font-size: 0.6875rem;
    color: var(--color-slate-500);
    line-height: 1.25;
    text-transform: capitalize;
  }

  .profile-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }

  .profile-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 8px;
    border-radius: var(--radius-md, 6px);
    border: 1px solid var(--color-slate-200);
    background: var(--color-white);
    color: var(--color-slate-700);
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }

  .profile-btn:hover {
    background: var(--color-slate-100);
    border-color: var(--color-slate-300);
  }

  .profile-btn.logout-btn:hover {
    background: var(--color-red-50);
    border-color: var(--color-red-200);
    color: var(--color-red-600);
  }

  .profile-btn i {
    font-size: 1rem;
  }
</style>
