<script>
  // The split transcript, for checking. Each block is tagged to one or more projects, left unassigned or ignored.
  // A block can be cut at any line or joined to the one above. Filtering by a project shows exactly its text.
  export let blocks = [];     // [{ key, units, projects, topic, sure, ignored }]
  export let projects = [];   // [{ id, name }]

  let filter = 'all';         // 'all' | 'unassigned' | 'check' | project id
  let cutting = null;         // key of the block whose lines are showing "Split here"
  let nextKey = 0;
  $: nextKey = Math.max(nextKey, ...blocks.map(b => b.key + 1), 0);

  const unassigned = b => !b.ignored && !b.projects.length;
  const words = list => list.reduce((n, b) => n + b.units.join(' ').split(/\s+/).filter(Boolean).length, 0);
  const nameOf = id => projects.find(p => p.id === id)?.name || '';
  // A fixed set of badge colours, in the order the projects were ticked.
  const TONES = ['info', 'success', 'purple', 'orange', 'indigo', 'warning'];
  const tone = id => TONES[Math.max(projects.findIndex(p => p.id === id), 0) % TONES.length];

  $: totals = projects.map(p => ({ ...p, words: words(blocks.filter(b => !b.ignored && b.projects.includes(p.id))) }));
  $: unassignedCount = blocks.filter(unassigned).length;
  $: checkCount = blocks.filter(b => !b.sure && !b.ignored).length;
  $: shown = blocks.filter(b =>
    filter === 'all' ? true
      : filter === 'unassigned' ? unassigned(b)
        : filter === 'check' ? !b.sure && !b.ignored
          : !b.ignored && b.projects.includes(filter));

  // Any change by hand settles the doubt on that block.
  function change(key, patch) {
    blocks = blocks.map(b => (b.key === key ? { ...b, ...patch, sure: true } : b));
  }
  const toggle = (b, id) => change(b.key, { ignored: false, projects: b.projects.includes(id) ? b.projects.filter(x => x !== id) : [...b.projects, id] });
  const ignore = b => change(b.key, { ignored: !b.ignored });

  function splitAt(b, line) {
    const i = blocks.findIndex(x => x.key === b.key);
    blocks = [...blocks.slice(0, i), { ...b, units: b.units.slice(0, line) }, { ...b, key: nextKey, units: b.units.slice(line), topic: '' }, ...blocks.slice(i + 1)];
    cutting = null;
  }
  function joinUp(b) {
    const i = blocks.findIndex(x => x.key === b.key);
    if (i < 1) return;
    const above = blocks[i - 1];
    blocks = [...blocks.slice(0, i - 1), { ...above, units: [...above.units, ...b.units], sure: above.sure && b.sure }, ...blocks.slice(i + 1)];
  }
</script>

<section class="ws">
  <div class="ws-filters" role="group" aria-label="Show blocks">
    <button type="button" class:active={filter === 'all'} on:click={() => (filter = 'all')}>All <span>{blocks.length}</span></button>
    {#each totals as p (p.id)}
      <button type="button" class:active={filter === p.id} on:click={() => (filter = p.id)}>{p.name} <span>{p.words.toLocaleString()} words</span></button>
    {/each}
    <button type="button" class:active={filter === 'unassigned'} on:click={() => (filter = 'unassigned')}>Unassigned <span>{unassignedCount}</span></button>
    <button type="button" class:active={filter === 'check'} on:click={() => (filter = 'check')}>To check <span>{checkCount}</span></button>
  </div>

  {#each shown as b (b.key)}
    <article class="ws-block" class:ignored={b.ignored} class:unsure={!b.sure && !b.ignored}>
      <div class="ws-top">
        <strong>{b.topic || 'Untitled block'}</strong>
        {#if !b.sure && !b.ignored}<span class="ws-flag">Please check</span>{/if}
        <span class="ws-tools">
          {#if b.units.length > 1}<button type="button" on:click={() => (cutting = cutting === b.key ? null : b.key)}>{cutting === b.key ? 'Cancel split' : 'Split block'}</button>{/if}
          {#if filter === 'all' && b.key !== blocks[0]?.key}<button type="button" on:click={() => joinUp(b)}>Join to above</button>{/if}
        </span>
      </div>
      <div class="ws-tags">
        {#each projects as p (p.id)}
          <button type="button" class="ws-tag {!b.ignored && b.projects.includes(p.id) ? 'on ' + tone(p.id) : ''}" aria-pressed={!b.ignored && b.projects.includes(p.id)} on:click={() => toggle(b, p.id)}>{nameOf(p.id)}</button>
        {/each}
        <button type="button" class="ws-tag" class:on={b.ignored} aria-pressed={b.ignored} on:click={() => ignore(b)}>Ignore</button>
        {#if unassigned(b)}<span class="ws-none">Not assigned to a project</span>{/if}
      </div>
      <div class="ws-text">
        {#each b.units as line, i (i)}
          {#if cutting === b.key && i > 0}<button type="button" class="ws-cut" on:click={() => splitAt(b, i)}>Split here</button>{/if}
          <p>{line}</p>
        {/each}
      </div>
    </article>
  {:else}
    <p class="ws-empty">No blocks to show here.</p>
  {/each}
</section>

<style>
  .ws { display: flex; flex-direction: column; gap: var(--space-3); }
  .ws-filters { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .ws-filters button { font: inherit; font-size: 0.78rem; font-weight: 500; color: var(--color-slate-600); background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-pill); padding: 0.25rem 0.75rem; cursor: pointer; }
  .ws-filters button.active { background: var(--color-primary-50); border-color: var(--color-primary-200); color: var(--color-primary-700); font-weight: 600; }
  .ws-filters span { margin-left: var(--space-1); color: var(--color-slate-400); font-weight: 400; }
  .ws-block { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); padding: var(--space-3) var(--space-4); display: flex; flex-direction: column; gap: var(--space-2); }
  .ws-block.unsure { border-color: var(--color-amber-600); }
  .ws-block.ignored { opacity: 0.55; }
  .ws-top { display: flex; align-items: center; gap: var(--space-3); font-size: 0.875rem; color: var(--color-slate-800); }
  .ws-flag { font-size: 0.6875rem; font-weight: 600; background: var(--color-badge-warning-bg); color: var(--color-badge-warning-fg); border-radius: var(--radius-pill); padding: 0 0.5rem; }
  .ws-tools { margin-left: auto; display: flex; gap: var(--space-3); }
  .ws-tools button { background: none; border: none; padding: 0; font: inherit; font-size: 0.75rem; color: var(--color-slate-500); text-decoration: underline; cursor: pointer; }
  .ws-tags { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
  .ws-tag { font: inherit; font-size: 0.75rem; color: var(--color-slate-500); background: var(--color-white); border: 1px dashed var(--color-slate-300); border-radius: var(--radius-pill); padding: 0.1rem 0.65rem; cursor: pointer; }
  .ws-tag.on { border-style: solid; font-weight: 600; background: var(--color-slate-200); color: var(--color-slate-800); }
  .ws-tag.on.info { background: var(--color-badge-info-bg); color: var(--color-badge-info-fg); }
  .ws-tag.on.success { background: var(--color-badge-success-bg); color: var(--color-badge-success-fg); }
  .ws-tag.on.purple { background: var(--color-badge-purple-bg); color: var(--color-badge-purple-fg); }
  .ws-tag.on.orange { background: var(--color-badge-orange-bg); color: var(--color-badge-orange-fg); }
  .ws-tag.on.indigo { background: var(--color-badge-indigo-bg); color: var(--color-badge-indigo-fg); }
  .ws-tag.on.warning { background: var(--color-badge-warning-bg); color: var(--color-badge-warning-fg); }
  .ws-none { font-size: 0.75rem; color: var(--color-slate-500); font-style: italic; }
  .ws-text { max-height: 14rem; overflow: auto; font-size: 0.8125rem; line-height: 1.5; color: var(--color-slate-700); border-top: 1px solid var(--color-slate-100); padding-top: var(--space-2); }
  .ws-text p { margin: 0 0 var(--space-1); }
  .ws-cut { display: block; width: 100%; font: inherit; font-size: 0.6875rem; color: var(--color-primary-700); background: var(--color-primary-50); border: 1px dashed var(--color-primary-200); border-radius: var(--radius-sm); margin: var(--space-1) 0; cursor: pointer; }
  .ws-empty { margin: 0; font-size: 0.8125rem; color: var(--color-slate-500); }
</style>
