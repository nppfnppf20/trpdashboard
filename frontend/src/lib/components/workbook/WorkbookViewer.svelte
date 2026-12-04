<script>
  // Several projects' workbooks side by side, one tab each, for update meetings. Pick people to get their projects
  // (two or more: only those they are all on, unless ticked to include any of theirs), then add or remove projects. The choice is kept in the page address so
  // a refresh keeps your place. Each tab is the same workbook as inside the project, so edits here are real edits.
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import MultiSelectDropdown from '$lib/components/shared/MultiSelectDropdown.svelte';
  import WorkbookTab from '$lib/components/projects/WorkbookTab.svelte';
  import { buildProjectPeople } from '$lib/utils/projectPeople.js';

  export let projects = [];

  let picked = [];     // person keys
  let anyOf = false;   // two or more people: every project any of them is on, not just the shared ones
  let labels = [];     // chosen projects, as dropdown labels
  let openId = null;
  let restored = false;
  let picking = true;  // the people and project picker; once done it folds down to a "Change people" link
  let wanted = null;   // what the address asked for, applied once the projects have loaded

  const label = p => `${p.project_name} (#${p.id})`;

  $: ({ people, rows } = buildProjectPeople(projects));
  $: options = rows.map(r => ({ id: r.project.id, label: label(r.project) }));
  $: chosen = rows.filter(r => labels.includes(label(r.project))).map(r => r.project);
  $: current = chosen.find(p => p.id === openId) || chosen[0] || null;

  onMount(() => {
    const q = $page.url.searchParams;
    wanted = { any: q.get('any') === '1', people: q.getAll('person'), ids: (q.get('projects') || '').split(',').map(Number).filter(Boolean), open: Number(q.get('open')) || null };
  });

  $: if (!restored && wanted && rows.length) {
    picked = wanted.people;
    anyOf = wanted.any;
    labels = rows.filter(r => wanted.ids.includes(r.project.id)).map(r => label(r.project));
    openId = wanted.open;
    picking = !labels.length;
    restored = true;
  }

  // With nothing ticked the picker stays open, and the workbooks wait for Done.
  $: if (restored && !chosen.length) picking = true;

  $: if (restored) remember(picked, anyOf, chosen, current);

  function remember(who, any, list, open) {
    const q = new URLSearchParams({ view: 'workbooks' });
    who.forEach(k => q.append('person', k));
    if (any) q.set('any', '1');
    if (list.length) q.set('projects', list.map(p => p.id).join(','));
    if (open) q.set('open', String(open.id));
    if (`?${q}` !== window.location.search) goto(`?${q}`, { replaceState: true, noScroll: true, keepFocus: true });
  }

  // Changing the people or the tick box re-ticks the projects; the dropdown can then be adjusted by hand.
  function toggle(key) {
    picked = picked.includes(key) ? picked.filter(k => k !== key) : [...picked, key];
    tickProjects();
  }

  function tickProjects() {
    const onIt = r => (anyOf ? picked.some(k => r.team.has(k)) : picked.every(k => r.team.has(k)));
    labels = picked.length ? rows.filter(onIt).map(r => label(r.project)) : [];
  }
</script>

{#if picking || !chosen.length}
<div class="wv-pick">
  <div class="wv-chips" role="group" aria-label="People">
    {#each people as p (p.key)}
      <button type="button" class="wv-chip" class:on={picked.includes(p.key)} aria-pressed={picked.includes(p.key)} on:click={() => toggle(p.key)}>{p.name}</button>
    {/each}
  </div>
  {#if picked.length > 1}
    <label class="wv-any"><input type="checkbox" bind:checked={anyOf} on:change={tickProjects}> {anyOf ? 'Currently showing all their projects. Untick to show shared ones only.' : 'Currently showing shared projects only. Tick to show all their projects.'}</label>
  {/if}
  <div class="wv-projects">
    <span class="form-label">Projects</span>
    <MultiSelectDropdown {options} bind:selected={labels} placeholder="Pick people above, or tick projects here" />
  </div>
  {#if chosen.length}
    <div><button type="button" class="btn btn-primary btn-sm" on:click={() => (picking = false)}>Done</button></div>
  {/if}
</div>
{/if}

{#if chosen.length && !picking}
  <nav class="wv-tabs" aria-label="Projects">
    {#each chosen as p (p.id)}
      <button type="button" class:active={current?.id === p.id} aria-pressed={current?.id === p.id} on:click={() => (openId = p.id)}>{p.project_name}</button>
    {/each}
    <button type="button" class="wv-change" on:click={() => (picking = true)}>Change people</button>
  </nav>
  <!-- One workbook at a time: the table wording is shared, so each is loaded fresh when its tab is opened -->
  <div class="wv-book">
    {#key current.id}
      <WorkbookTab project={current} startTab="action" />
    {/key}
  </div>
{:else if !chosen.length}
  <p class="wv-empty">{picked.length > 1 ? 'No project has all of them on it. Remove a name, or tick projects.' : 'Pick one or more people to see their workbooks. With two or more, you get the projects they are all on.'}</p>
{/if}

<style>
  .wv-pick { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-lg); padding: var(--space-4); display: flex; flex-direction: column; gap: var(--space-3); }
  .wv-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .wv-chip { font: inherit; font-size: 0.8125rem; font-weight: 500; color: var(--color-slate-600); background: var(--color-white); border: 1px solid var(--color-slate-300); border-radius: var(--radius-pill); padding: 0.25rem 0.8rem; cursor: pointer; }
  .wv-chip.on { background: var(--color-primary-50); border-color: var(--color-primary-500); color: var(--color-primary-700); font-weight: 600; }
  .wv-any { display: flex; align-items: center; gap: var(--space-2); font-size: 0.8125rem; color: var(--color-slate-700); cursor: pointer; }
  .wv-projects { display: flex; flex-direction: column; max-width: 32rem; }
  .wv-tabs { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .wv-tabs button { font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--color-slate-700); background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); padding: 0.45rem 0.875rem; cursor: pointer; }
  .wv-tabs button.active { background: var(--color-primary-50); border-color: var(--color-primary-500); color: var(--color-primary-700); }
  .wv-tabs button.wv-change { font-size: 0.75rem; font-weight: 500; color: var(--color-primary-600); background: none; border: none; text-decoration: underline; padding: 0 var(--space-2); }
  .wv-book { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-lg); min-width: 0; }
  .wv-empty { margin: 0; font-size: 0.8125rem; color: var(--color-slate-500); }
</style>
