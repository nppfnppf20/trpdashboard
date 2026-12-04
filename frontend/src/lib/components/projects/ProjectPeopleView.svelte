<script>
  // People view on the Projects page: who is on what, from each project's Director, Lead and Manager. With no one or
  // one person picked there is a card per person; with two or more, only the projects all of them are on.
  import { openProjectModal } from '$lib/stores/projectViewModal.js';
  import { selectProject } from '$lib/stores/projectSelection.js';
  import GroupActionExport from '$lib/components/workbook/GroupActionExport.svelte';

  export let projects = [];

  const ROLES = [
    ['Director', 'project_director', 'project_director_user_id'],
    ['Lead', 'project_lead', 'project_lead_user_id'],
    ['Manager', 'project_manager', 'project_manager_user_id'],
  ];
  // Dummy-data projects left out of this view only, so their made-up people do not appear. Matched on the project name.
  const HIDDEN_PROJECTS = ['kirkby moor solar farm'];

  const TONES = ['info', 'success', 'purple', 'orange', 'indigo', 'warning'];

  let picked = [];   // person keys, in the order they were clicked

  const openOverview = id => { selectProject(id); openProjectModal(id, 'details'); };
  const nameKey = name => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();

  // People are matched by name, so a project saved with the account link and one with only the typed name still count
  // as the same person.
  function build(list) {
    const people = new Map();   // key -> { key, name }
    const rows = list.map(project => {
      const team = new Map();   // key -> [roles]
      for (const [role, field] of ROLES) {
        const name = String(project[field] || '').trim();
        if (!name) continue;
        const key = nameKey(name);
        if (!people.has(key)) people.set(key, { key, name });
        team.set(key, [...(team.get(key) || []), role]);
      }
      return { project, team };
    });
    const sorted = [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
      .map((p, i) => ({ ...p, tone: TONES[i % TONES.length], initials: p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() }));
    rows.sort((a, b) => String(a.project.project_name).localeCompare(String(b.project.project_name)));
    return { people: sorted, rows };
  }

  $: ({ people, rows } = build(projects.filter(p => !HIDDEN_PROJECTS.includes(nameKey(p.project_name)))));
  $: byKey = new Map(people.map(p => [p.key, p]));
  // Someone filtered out by the search box is no longer counted as picked.
  $: chosen = picked.filter(k => byKey.has(k));
  $: cards = (chosen.length === 1 ? [byKey.get(chosen[0])] : people)
    .map(person => ({ person, mine: rows.filter(r => r.team.has(person.key)) }));
  $: shared = chosen.length > 1 ? rows.filter(r => chosen.every(k => r.team.has(k))) : [];
  $: unassigned = rows.filter(r => !r.team.size).length;

  const toggle = key => (picked = picked.includes(key) ? picked.filter(k => k !== key) : [...picked, key]);
  const forExport = list => list.map(r => ({ id: r.project.id, name: r.project.project_name }));
  const roleText = (row, key) => row.team.get(key).join(', ');
  // The picked people first, then the rest of the project's team.
  const teamOf = row => [...row.team.keys()].sort((a, b) => chosen.includes(b) - chosen.includes(a));
</script>

<div class="pv">
  <div class="pv-chips" role="group" aria-label="People">
    <button type="button" class="pv-chip" class:on={!chosen.length} aria-pressed={!chosen.length} on:click={() => (picked = [])}>Everyone</button>
    {#each people as p (p.key)}
      <button type="button" class="pv-chip" class:on={chosen.includes(p.key)} aria-pressed={chosen.includes(p.key)} on:click={() => toggle(p.key)}>{p.name}</button>
    {/each}
    <span class="pv-hint">{chosen.length > 1 ? 'Only projects they are all on' : 'Pick two or more people to see what they share'}</span>
  </div>

  {#if !people.length}
    <p class="pv-empty">None of these projects has a Director, Lead or Manager set.</p>
  {:else if chosen.length > 1}
    <section class="pv-shared">
      <h3>{shared.length} project{shared.length === 1 ? '' : 's'} with {chosen.map(k => byKey.get(k).name).join(' and ')}</h3>
      {#each shared as row (row.project.id)}
        <div class="pv-row">
          <button type="button" class="pv-name" on:click={() => openOverview(row.project.id)}>{row.project.project_name}</button>
          <span class="pv-status">{row.project.status || 'No status'}</span>
          <span class="pv-team">
            {#each teamOf(row) as k (k)}
              <span class="pv-member" class:other={!chosen.includes(k)}><span class="pv-av {byKey.get(k).tone}" aria-hidden="true">{byKey.get(k).initials}</span>{byKey.get(k).name} · {roleText(row, k)}</span>
            {/each}
          </span>
        </div>
      {:else}
        <p class="pv-empty">No project has all of them on it. Remove a name to widen it.</p>
      {/each}
      {#if shared.length}
        <div class="pv-export"><GroupActionExport projects={forExport(shared)} fileName={chosen.map(k => byKey.get(k).name).join(' and ')} /></div>
      {/if}
    </section>
  {:else}
    <div class="pv-grid" class:single={chosen.length === 1}>
      {#each cards as { person, mine } (person.key)}
        <section class="pv-card">
          <header>
            <span class="pv-av {person.tone}" aria-hidden="true">{person.initials}</span>
            <button type="button" class="pv-person" on:click={() => toggle(person.key)}>{person.name}</button>
            <span class="pv-count">{mine.length} project{mine.length === 1 ? '' : 's'}</span>
          </header>
          {#each mine as row (row.project.id)}
            <div class="pv-item">
              <button type="button" class="pv-name" on:click={() => openOverview(row.project.id)}>{row.project.project_name}</button>
              <span class="pv-meta"><span class="pv-role">{roleText(row, person.key)}</span>{row.project.status || 'No status'}</span>
              {#if row.team.size > 1}
                <span class="pv-with">with
                  {#each [...row.team.keys()].filter(k => k !== person.key) as k (k)}
                    <span class="pv-av {byKey.get(k).tone}" title="{byKey.get(k).name} · {roleText(row, k)}" aria-label={byKey.get(k).name}>{byKey.get(k).initials}</span>
                  {/each}
                </span>
              {/if}
            </div>
          {/each}
          {#if mine.length}
            <div class="pv-export"><GroupActionExport projects={forExport(mine)} fileName={person.name} /></div>
          {/if}
        </section>
      {/each}
    </div>
  {/if}

  {#if unassigned && !chosen.length}
    <p class="pv-empty">{unassigned} project{unassigned === 1 ? ' has' : 's have'} no one assigned and {unassigned === 1 ? 'is' : 'are'} not shown.</p>
  {/if}
</div>

<style>
  .pv { display: flex; flex-direction: column; gap: var(--space-4); padding: var(--space-4); }
  .pv-chips { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
  .pv-chip { font: inherit; font-size: 0.8125rem; font-weight: 500; color: var(--color-slate-600); background: var(--color-white); border: 1px solid var(--color-slate-300); border-radius: var(--radius-pill); padding: 0.25rem 0.8rem; cursor: pointer; }
  .pv-chip.on { background: var(--color-primary-50); border-color: var(--color-primary-500); color: var(--color-primary-700); font-weight: 600; }
  .pv-hint { font-size: 0.75rem; color: var(--color-slate-500); margin-left: var(--space-2); }
  .pv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--space-3); align-items: start; }
  .pv-grid.single { grid-template-columns: minmax(0, 36rem); }
  .pv-card, .pv-shared { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-lg); padding: var(--space-3) var(--space-4); }
  .pv-card header { display: flex; align-items: center; gap: var(--space-2); padding-bottom: var(--space-2); }
  .pv-person { font: inherit; font-size: 0.9rem; font-weight: 700; color: var(--color-slate-900); background: none; border: none; padding: 0; cursor: pointer; }
  .pv-count { margin-left: auto; font-size: 0.75rem; color: var(--color-slate-500); }
  .pv-item { display: flex; flex-direction: column; align-items: flex-start; gap: 0.3rem; border-top: 1px solid var(--color-slate-100); padding: var(--space-2) 0; }
  .pv-name { font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--color-slate-800); background: none; border: none; padding: 0; text-align: left; cursor: pointer; }
  .pv-name:hover { color: var(--color-primary-700); text-decoration: underline; }
  .pv-meta { display: flex; align-items: center; gap: var(--space-2); font-size: 0.75rem; color: var(--color-slate-500); }
  .pv-role { font-size: 0.6875rem; font-weight: 600; background: var(--color-slate-100); color: var(--color-slate-700); border-radius: var(--radius-pill); padding: 0.05rem 0.5rem; }
  .pv-with { display: flex; align-items: center; gap: 0.25rem; font-size: 0.75rem; color: var(--color-slate-500); }
  .pv-av { display: inline-flex; width: 1.5rem; height: 1.5rem; border-radius: 50%; align-items: center; justify-content: center; font-size: 0.625rem; font-weight: 700; flex: none; }
  .pv-av.info { background: var(--color-badge-info-bg); color: var(--color-badge-info-fg); }
  .pv-av.success { background: var(--color-badge-success-bg); color: var(--color-badge-success-fg); }
  .pv-av.purple { background: var(--color-badge-purple-bg); color: var(--color-badge-purple-fg); }
  .pv-av.orange { background: var(--color-badge-orange-bg); color: var(--color-badge-orange-fg); }
  .pv-av.indigo { background: var(--color-badge-indigo-bg); color: var(--color-badge-indigo-fg); }
  .pv-av.warning { background: var(--color-badge-warning-bg); color: var(--color-badge-warning-fg); }
  .pv-shared h3 { margin: 0 0 var(--space-2); font-size: 0.9rem; color: var(--color-slate-900); }
  .pv-row { display: grid; grid-template-columns: minmax(12rem, 1fr) 9rem minmax(0, 2fr); gap: var(--space-3); align-items: center; border-top: 1px solid var(--color-slate-100); padding: var(--space-2) 0; }
  .pv-status { font-size: 0.75rem; color: var(--color-slate-500); }
  .pv-team { display: flex; flex-wrap: wrap; gap: var(--space-3); }
  .pv-member { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.75rem; color: var(--color-slate-700); }
  .pv-member.other { color: var(--color-slate-500); }
  .pv-export { border-top: 1px solid var(--color-slate-200); padding-top: var(--space-2); }
  .pv-empty { margin: 0; font-size: 0.8125rem; color: var(--color-slate-500); }
  @media (max-width: 48rem) { .pv-row { grid-template-columns: 1fr; gap: var(--space-1); } }
</style>
