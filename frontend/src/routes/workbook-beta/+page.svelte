<script>
  // Multi-project workbook (Beta). One meeting that covered several projects: add the transcript and, if you like, tick
  // the projects (otherwise they are suggested for you to confirm). It is split by project, every project's suggestions are drafted at once, and you review them in turn. The split
  // can be checked and corrected on the way. Nothing is saved until a project is applied.
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import '$lib/styles/workbook-advancement.css';
  import { getProjects } from '$lib/api/projects.js';
  import { splitWorkbookTranscript, findWorkbookProjects } from '$lib/api/workbook.js';
  import MultiSelectDropdown from '$lib/components/shared/MultiSelectDropdown.svelte';
  import WorkbookNoteInput from '$lib/components/workbook/WorkbookNoteInput.svelte';
  import WorkbookSplitReview from '$lib/components/workbook/WorkbookSplitReview.svelte';
  import WorkbookProjectStep from '$lib/components/workbook/WorkbookProjectStep.svelte';
  import WorkbookViewer from '$lib/components/workbook/WorkbookViewer.svelte';
  import GroupActionExport from '$lib/components/workbook/GroupActionExport.svelte';
  import { setWorkbookMode, loadWorkbookMode } from '$lib/components/workbook/workbookTerms.js';
  import { today, SOURCES } from '$lib/components/workbook/workbookUtils.js';

  let allProjects = [];
  // 'workbooks' (view several side by side, the default) | 'update' (from a meeting)
  let section = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'update' ? 'update' : 'workbooks';
  let chosenLabels = [];
  let agenda = '';
  let noteText = '';
  let mode = 'paste';
  let date = today();
  let source = 'Meeting notes';
  let title = '';
  let splitting = false;
  let error = null;
  let blocks = null;        // null = not split yet
  let splitProjects = [];   // the projects as they were when the split was made
  let view = 'input';       // 'input' | 'confirm' | 'check' | 'review' | 'done'
  let steps = [];           // [{ id, name, text, version }], one per project, made from the split
  let status = {};          // project id -> { state, count }
  let current = 0;

  const CHECK_KEY = 'trp.workbook.multi.alwaysCheck';
  let alwaysCheck = typeof localStorage !== 'undefined' && localStorage.getItem(CHECK_KEY) === 'yes';
  function setAlwaysCheck(on) {
    alwaysCheck = on;
    try { localStorage.setItem(CHECK_KEY, on ? 'yes' : 'no'); } catch { /* remembering is optional */ }
  }

  $: doubtful = blocks ? blocks.filter(b => !b.sure && !b.ignored).length : 0;
  // The wording ("gate" or "subject") follows whichever project is on screen.
  $: if (section === 'update' && view === 'review' && steps[current]) setWorkbookMode(loadWorkbookMode(steps[current].id));

  const textFor = id => blocks.filter(b => !b.ignored && b.projects.includes(id)).map(b => b.units.join('\n')).join('\n\n');
  const STATE_WORDS = { drafting: 'Drafting…', ready: 'Ready to review', applied: 'Updated', nothing: 'Nothing said', failed: 'Failed' };
  const stateWords = s => (!s ? '' : s.state === 'ready' ? `${s.count} suggestion${s.count === 1 ? '' : 's'}` : STATE_WORDS[s.state]);

  $: options = allProjects.map(p => ({ id: p.id, label: `${p.project_name} (#${p.id})` }));
  $: chosen = chosenLabels.map(l => options.find(o => o.label === l)).filter(Boolean)
    .map(o => ({ id: o.id, name: allProjects.find(p => p.id === o.id).project_name }));

  onMount(async () => {
    try { allProjects = await getProjects(); } catch (err) { error = err.message; }
  });

  function showSection(next) {
    section = next;
    // The address keeps the people and projects being viewed, so they are still there on coming back
    const q = new URLSearchParams(window.location.search);
    q.set('view', next);
    goto(`?${q}`, { replaceState: true, noScroll: true, keepFocus: true });
  }

  let finding = false;
  let found = [];          // suggested projects: [{ id, heard_as, sure, label, name }]

  // With projects ticked, split straight away. With none, suggest them first and wait for a yes.
  async function process() {
    if (noteText.trim().length < 20) { error = mode === 'upload' ? 'Choose a file first.' : 'Paste the transcript first.'; return; }
    error = null;
    if (chosen.length) { await split(); return; }
    finding = true;
    try {
      const res = await findWorkbookProjects({ text: noteText, agenda });
      found = res.projects.map(f => {
        const option = options.find(o => o.id === f.id);
        return option && { ...f, label: option.label, name: allProjects.find(p => p.id === f.id).project_name };
      }).filter(Boolean);
      chosenLabels = found.filter(f => f.sure).map(f => f.label);
      view = 'confirm';
    } catch (err) {
      error = err.message;
    } finally {
      finding = false;
    }
  }

  function toggleFound(label) {
    chosenLabels = chosenLabels.includes(label) ? chosenLabels.filter(l => l !== label) : [...chosenLabels, label];
  }

  async function split() {
    if (!chosen.length) { error = 'Tick at least one project.'; return; }
    splitting = true;
    error = null;
    try {
      const picked = chosen;
      const res = await splitWorkbookTranscript({ text: noteText, agenda, projectIds: picked.map(p => p.id) });
      splitProjects = picked;
      blocks = res.blocks.map((b, i) => ({ ...b, key: i, ignored: false }));
      steps = [];
      status = {};
      current = 0;
      await tick();
      if (alwaysCheck) view = 'check';
      else startReview();
    } catch (err) {
      error = err.message;
    } finally {
      splitting = false;
    }
  }

  // Make (or refresh) the per-project steps from the split. A project whose text changed is drafted again, after a
  // warning; one already applied is left as it is.
  function startReview() {
    const before = new Map(steps.map(s => [s.id, s]));
    const changed = splitProjects.filter(p => before.has(p.id) && before.get(p.id).text !== textFor(p.id));
    const redo = changed.filter(p => status[p.id]?.state !== 'applied');
    const done = changed.filter(p => status[p.id]?.state === 'applied');
    if (redo.length && !confirm(`Suggestions for ${redo.map(p => p.name).join(', ')} will be drafted again from the new split. Any edits you made to them will be lost.`)) return;
    if (done.length) alert(`${done.map(p => p.name).join(', ')} already updated, so the change to the split does not affect it.`);
    steps = splitProjects.map(p => {
      const old = before.get(p.id);
      if (!old) return { ...p, text: textFor(p.id), version: 0 };
      return redo.some(r => r.id === p.id) ? { ...old, text: textFor(p.id), version: old.version + 1 } : old;
    });
    view = 'review';
  }

  function setStatus(id, s) { status = { ...status, [id]: s }; }

  function next() {
    if (current < steps.length - 1) current += 1;
    else view = 'done';
  }

  function startAgain() {
    if (steps.some(s => status[s.id]?.state === 'ready') && !confirm('Start again? Suggestions you have not applied will be lost.')) return;
    blocks = null; found = []; steps = []; status = {}; current = 0; noteText = ''; agenda = ''; title = ''; chosenLabels = []; error = null;
    view = 'input';
  }
</script>

<svelte:head><title>Workbook (Beta)</title></svelte:head>

<div class="wm-page" class:wide={section === 'workbooks'}>
  <header>
    <div>
      <h1>Workbook <span class="wm-beta">Beta</span></h1>
      <p>{section === 'update' ? "For a meeting that covered several projects. Each project's workbook is only changed when you apply it." : 'Several workbooks side by side. Changes you make here are saved to the project.'}</p>
    </div>
    {#if section === 'update' && view !== 'input'}<button class="btn btn-secondary btn-sm" on:click={startAgain}>Start another meeting</button>{/if}
  </header>

  <nav class="wm-sections" aria-label="Workbook tools">
    <button type="button" class:active={section === 'workbooks'} aria-pressed={section === 'workbooks'} on:click={() => showSection('workbooks')}>View workbooks</button>
    <button type="button" class:active={section === 'update'} aria-pressed={section === 'update'} on:click={() => showSection('update')}>Update from a meeting</button>
  </nav>

  {#if section === 'workbooks'}
    <WorkbookViewer projects={allProjects} />
  {/if}

  <!-- Hidden rather than removed, so a review in progress is not lost while looking at the workbooks -->
  <div class="wm-update" style:display={section === 'update' ? 'flex' : 'none'}>

  {#if view === 'input'}
    <section class="wm-card">
      <label class="wm-field wm-date">
        <span class="form-label">Date</span>
        <input class="form-input" type="date" bind:value={date}>
      </label>
      <WorkbookNoteInput projectId={null} bind:noteText bind:mode bind:date bind:source showSaved={false} showKeep={false} showDetails={false}
        placeholder="Paste the meeting transcript or notes." onError={m => (error = m)} />
      <div class="wm-field">
        <span class="form-label">Projects covered (optional)</span>
        <MultiSelectDropdown {options} bind:selected={chosenLabels} placeholder="Leave empty to have them found in the transcript" />
        {#if chosen.length}<div class="wm-chips">{#each chosen as p (p.id)}<span>{p.name}</span>{/each}</div>{/if}
      </div>
      <details class="wm-more">
        <summary>More options</summary>
        <div class="wm-more-body">
          <label class="wm-field">
            <span class="form-label">Agenda</span>
            <textarea class="form-input" rows="3" bind:value={agenda} placeholder="Optional. List the projects in the order they were discussed, with any short names the team uses for them."></textarea>
          </label>
          <label class="wm-field">
            <span class="form-label">Title for the saved notes</span>
            <input class="form-input" bind:value={title} placeholder="Optional, e.g. Weekly team call">
          </label>
          <label class="wm-field">
            <span class="form-label">Source</span>
            <select class="form-input" bind:value={source}>{#each SOURCES as src (src)}<option value={src}>{src}</option>{/each}</select>
          </label>
          <label class="wm-check"><input type="checkbox" checked={alwaysCheck} on:change={e => setAlwaysCheck(e.currentTarget.checked)}> Show me the split before the review</label>
        </div>
      </details>
      {#if error}<div class="wa-error">{error}</div>{/if}
      {#if finding}<div class="wa-note">Finding which projects were discussed…</div>{/if}
      {#if splitting}<div class="wa-note">Splitting the transcript between {chosen.length} project{chosen.length === 1 ? '' : 's'}…</div>{/if}
      <div class="wm-actions">
        <button class="btn btn-primary btn-sm" on:click={process} disabled={splitting || finding}>Process</button>
      </div>
    </section>
  {/if}

  {#if view === 'confirm'}
    <section class="wm-card">
      <h2>{found.length ? 'Projects found in the transcript' : 'No project was recognised'}</h2>
      {#if found.length}
        <ul class="wm-found">
          {#each found as f (f.id)}
            <li>
              <label>
                <input type="checkbox" checked={chosenLabels.includes(f.label)} on:change={() => toggleFound(f.label)}>
                <strong>{f.name}</strong>
                {#if f.heard_as}<span>heard as “{f.heard_as}”</span>{/if}
                {#if !f.sure}<em>not certain</em>{/if}
              </label>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="wm-field">
        <span class="form-label">{found.length ? 'Add or remove projects' : 'Tick the projects yourself'}</span>
        <MultiSelectDropdown {options} bind:selected={chosenLabels} placeholder="Tick the projects" />
      </div>
      {#if error}<div class="wa-error">{error}</div>{/if}
      {#if splitting}<div class="wa-note">Splitting the transcript between {chosen.length} project{chosen.length === 1 ? '' : 's'}…</div>{/if}
      <div class="wm-actions">
        <button class="btn btn-secondary btn-sm" on:click={() => { view = 'input'; error = null; }} disabled={splitting}>Back</button>
        <button class="btn btn-primary btn-sm" on:click={split} disabled={splitting || !chosen.length}>Continue with {chosen.length} project{chosen.length === 1 ? '' : 's'}</button>
      </div>
    </section>
  {/if}

  {#if view === 'check'}
    <div class="wm-bar">
      <p>Check each part is tagged to the right project{doubtful ? `. ${doubtful} to check` : ''}.</p>
      <button class="btn btn-primary btn-sm" on:click={startReview}>Continue to review</button>
    </div>
    <WorkbookSplitReview bind:blocks projects={splitProjects} />
    <div class="wm-actions"><button class="btn btn-primary btn-sm" on:click={startReview}>Continue to review</button></div>
  {/if}

  {#if steps.length}
    {#if view === 'review' || view === 'done'}
      <nav class="wm-steps" aria-label="Projects">
        {#each steps as s, i (s.id)}
          <button type="button" class:active={view === 'review' && i === current} on:click={() => { current = i; view = 'review'; }}>
            <strong>{i + 1}. {s.name}</strong><span>{stateWords(status[s.id])}</span>
          </button>
        {/each}
        <button type="button" class="wm-link" on:click={() => (view = 'check')}>Check split{doubtful ? ` (${doubtful})` : ''}</button>
      </nav>
    {/if}

    <!-- Every step stays mounted (hidden when not current) so they all draft at once and keep their edits -->
    {#each steps as s, i (`${s.id}:${s.version}`)}
      <div style:display={view === 'review' && i === current ? 'block' : 'none'}>
        <WorkbookProjectStep project={s} text={s.text} {date} {source} {title} onStatus={v => setStatus(s.id, v)} onNext={next} />
      </div>
    {/each}
  {/if}

  {#if view === 'done'}
    <section class="wm-card">
      <h2>Finished</h2>
      <ul class="wm-done">
        {#each steps as s (s.id)}
          <li><strong>{s.name}</strong>: {status[s.id]?.state === 'applied' ? `updated, ${status[s.id].count} change${status[s.id].count === 1 ? '' : 's'}` : status[s.id]?.state === 'nothing' ? 'nothing said about it' : 'not applied'}</li>
        {/each}
      </ul>
      <GroupActionExport projects={steps.map(s => ({ id: s.id, name: s.name }))} fileName={title.trim() || 'Meeting projects'} />
    </section>
  {/if}
  </div>
</div>

<style>
  .wm-page { background: var(--color-slate-50); padding: var(--space-5) var(--space-6); display: flex; flex-direction: column; gap: var(--space-5); max-width: 72rem; }
  .wm-page.wide { max-width: none; }
  .wm-update { flex-direction: column; gap: var(--space-5); }
  .wm-sections { display: flex; gap: var(--space-1); border-bottom: 1px solid var(--color-slate-200); }
  .wm-sections button { font: inherit; font-size: 0.85rem; font-weight: 600; color: var(--color-slate-500); background: none; border: none; border-bottom: 2px solid transparent; padding: 0.5rem 0.75rem; cursor: pointer; }
  .wm-sections button.active { color: var(--color-primary-600); border-bottom-color: var(--color-primary-600); }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-4); }
  header h1 { margin: 0 0 var(--space-1); font-size: 1.2rem; font-weight: 700; color: var(--color-slate-900); display: flex; align-items: center; gap: var(--space-2); }
  header p { margin: 0; font-size: 0.8125rem; color: var(--color-slate-500); }
  .wm-beta { font-size: 0.6875rem; font-weight: 600; color: var(--color-primary-700); background: var(--color-primary-100); border-radius: var(--radius-pill); padding: 0.1rem 0.5rem; }
  .wm-card { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-lg); padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); }
  .wm-field { display: flex; flex-direction: column; }
  .wm-date { max-width: 12rem; }
  .wm-more summary { cursor: pointer; font-size: 0.8125rem; font-weight: 600; color: var(--color-slate-600); }
  .wm-more-body { display: flex; flex-direction: column; gap: var(--space-4); padding-top: var(--space-3); }
  .wm-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); }
  .wm-chips span { font-size: 0.75rem; background: var(--color-slate-100); border: 1px solid var(--color-slate-200); border-radius: var(--radius-pill); padding: 0.1rem 0.6rem; color: var(--color-slate-700); }
  .wm-actions { display: flex; justify-content: flex-end; gap: var(--space-2); }
  .wm-check { display: flex; align-items: center; gap: var(--space-2); font-size: 0.8125rem; color: var(--color-slate-700); cursor: pointer; }
  .wm-found { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
  .wm-found label { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); font-size: 0.875rem; color: var(--color-slate-800); cursor: pointer; }
  .wm-found span { font-size: 0.75rem; color: var(--color-slate-500); }
  .wm-found em { font-size: 0.6875rem; font-style: normal; font-weight: 600; background: var(--color-badge-warning-bg); color: var(--color-badge-warning-fg); border-radius: var(--radius-pill); padding: 0 0.5rem; }
  .wm-bar { display: flex; justify-content: space-between; align-items: center; gap: var(--space-4); }
  .wm-bar p { margin: 0; font-size: 0.875rem; color: var(--color-slate-700); }
  .wm-steps { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
  .wm-steps button { display: flex; flex-direction: column; align-items: flex-start; font: inherit; font-size: 0.8125rem; color: var(--color-slate-700); background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); padding: 0.4rem 0.875rem; cursor: pointer; }
  .wm-steps button span { font-size: 0.6875rem; color: var(--color-slate-500); }
  .wm-steps button.active { background: var(--color-primary-50); border-color: var(--color-primary-500); }
  .wm-steps button.wm-link { margin-left: auto; background: none; border: none; color: var(--color-primary-700); text-decoration: underline; }
  .wm-card h2 { margin: 0; font-size: 1rem; color: var(--color-slate-800); }
  .wm-done { margin: 0; padding-left: 1.25rem; font-size: 0.875rem; color: var(--color-slate-700); }
</style>
