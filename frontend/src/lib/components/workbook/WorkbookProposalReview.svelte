<script>
  // The suggested changes from one note: grouped, editable, each one tickable or removable. The parent owns the
  // `proposals` array (see workbookProposals.js) so it can apply them.
  import '$lib/styles/workbook-advancement.css';
  import { STATUSES, fmtLong, parentOptions } from './workbookUtils.js';
  import { itemLabel, hasPriority, groupProposals } from './workbookProposals.js';
  import { terms } from './workbookTerms.js';

  export let proposals = null;      // null = nothing drafted yet
  export let summary = '';
  export let items = [];
  export let refs = {};
  export let showMissing = false;   // highlight new rows that still have no priority

  const firstLine = t => String(t || '').split('\n')[0];
  const newest = it => [...(it.log || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id - a.id)[0];
  function parentLabel(id) {
    const x = items.find(i => i.id === id);
    return x ? itemLabel(x, refs) : 'None';
  }
  function toggle(i) {
    proposals = proposals.map((p, idx) => (idx === i ? { ...p, on: !p.on } : p));
  }
  function removeProposal(i) {
    proposals = proposals.filter((_, idx) => idx !== i);
  }
  function setEdit(i, patch) {
    proposals = proposals.map((p, idx) => (idx === i ? { ...p, edit: { ...p.edit, ...patch } } : p));
  }

  $: groups = groupProposals(proposals, $terms.tab);
</script>

{#if proposals}
  {#if summary}<p class="wa-summary">{summary}</p>{/if}
  {#if proposals.length}<p class="wa-hint">Change anything below before applying. The AI never suggests a score or a priority; you set those yourself, and every new risk, action or issue needs a priority.</p>{/if}
  {#if !proposals.length}
    <div class="wa-empty">No changes suggested from these notes.</div>
  {/if}
  {#each groups as g (g.title)}
    <section class="wa-group">
      <div class="wa-gh"><span>{g.title}</span><span class="wa-count">{g.rows.length}</span></div>
      {#each g.rows as { p, i } (i)}
        <div class="wa-prop" class:off={!p.on}>
          <div class="wa-prop-bar">
          <label class="wa-prop-head">
            <input type="checkbox" checked={p.on} on:change={() => toggle(i)}>
            {#if p.kind === 'date'}<span class="wa-tag wa-new">New key date</span><span class="wa-title">{p.edit.title || p.data.title}</span>
            {:else if p.kind === 'new'}<span class="wa-tag wa-new">New {p.data.type}</span><span class="wa-title">{p.edit.subject || p.data.subject}</span>
            {:else if p.kind === 'link'}<span class="wa-tag wa-link">Link</span><span class="wa-title">{p.label}</span>
            {:else}<span class="wa-tag wa-upd">Update</span><span class="wa-title">{p.label}</span>{/if}
          </label>
          <button type="button" class="wa-remove" on:click={() => removeProposal(i)}>Remove</button>
          </div>

          <dl class="wa-grid">
            <dt>Suggested</dt>
            <dd class="wa-edit">
              {#if p.kind === 'date'}
                <label class="wa-ef wa-wide">
                  <span class="wa-lab">Title</span>
                  <input class="form-input wa-ai" value={p.edit.title} on:input={e => setEdit(i, { title: e.target.value })}>
                </label>
                <label class="wa-ef">
                  <span class="wa-lab">Date</span>
                  <input class="form-input wa-ai" type="date" value={p.edit.date} on:change={e => setEdit(i, { date: e.target.value })}>
                  {#if p.data.basis}<span class="wa-basis">from “{p.data.basis}”</span>{/if}
                </label>
                <div class="wa-ef wa-wide"><span class="wa-prev">Added to the project's key dates and programme.</span></div>

              {:else if p.kind === 'item'}
                <label class="wa-ef wa-wide">
                  <span class="wa-lh"><span class="wa-lab">{p.it.type === 'action' ? 'New progress entry' : 'Update added'}</span><span class="wa-prev">Previous {p.it.type === 'action' ? 'entry' : 'update'}: {p.it.type === 'action' ? (newest(p.it) ? `${fmtLong(newest(p.it).date)}: ${newest(p.it).text}` : 'none') : (firstLine(p.it.update) || 'none')}</span></span>
                  <textarea class="form-input" class:wa-ai={!!p.edit.note} rows="2" value={p.edit.note} on:input={e => setEdit(i, { note: e.target.value })} placeholder="Nothing suggested. Type one if you want to add it."></textarea>
                </label>
                {#if p.it.type !== 'decision'}
                  <label class="wa-ef">
                    <span class="wa-lh"><span class="wa-lab">Status</span>{#if p.edit.status !== p.it.status}<span class="wa-prev">Previous: {p.it.status}</span>{/if}</span>
                    <select class="form-input" class:wa-ai={p.sugg.status} value={p.edit.status} on:change={e => setEdit(i, { status: e.target.value })}>
                      {#each STATUSES as s (s)}<option value={s}>{s}</option>{/each}
                    </select>
                  </label>
                  <label class="wa-ef">
                    <span class="wa-lh"><span class="wa-lab">Target date</span>{#if (p.edit.target || '') !== (p.it.target || '')}<span class="wa-prev">Previous: {p.it.target ? fmtLong(p.it.target) : 'none'}</span>{/if}</span>
                    <input class="form-input" class:wa-ai={p.sugg.target} class:wa-empty={!p.edit.target} type="date" value={p.edit.target} on:change={e => setEdit(i, { target: e.target.value })}>
                    {#if p.sugg.target && p.targetBasis}<span class="wa-basis">from “{p.targetBasis}”</span>{/if}
                  </label>
                {/if}
                <label class="wa-ef">
                  <span class="wa-lh"><span class="wa-lab">Owner</span>{#if (p.edit.owner || '') !== (p.it.owner || '')}<span class="wa-prev">Previous: {p.it.owner || 'none'}</span>{/if}</span>
                  <input class="form-input" class:wa-ai={p.sugg.owner} value={p.edit.owner} on:input={e => setEdit(i, { owner: e.target.value })}>
                </label>

              {:else if p.kind === 'gate'}
                <label class="wa-ef wa-wide">
                  <span class="wa-lh"><span class="wa-lab">Comment added</span><span class="wa-prev">Previous comment: {firstLine(p.g.comment) || 'none'}</span></span>
                  <textarea class="form-input" class:wa-ai={!!p.edit.note} rows="2" value={p.edit.note} on:input={e => setEdit(i, { note: e.target.value })} placeholder="Nothing suggested."></textarea>
                </label>
                <label class="wa-ef">
                  <span class="wa-lh"><span class="wa-lab">Score (0 to 5)</span>{#if Number(p.edit.score) !== p.g.score}<span class="wa-prev">Previous: {p.g.score}</span>{/if}</span>
                  <select class="form-input" value={p.edit.score} on:change={e => setEdit(i, { score: parseInt(e.target.value, 10) })}>
                    {#each [0, 1, 2, 3, 4, 5] as n (n)}<option value={n}>{n}</option>{/each}
                  </select>
                </label>

              {:else if p.kind === 'new'}
                <label class="wa-ef wa-wide">
                  <span class="wa-lab">Subject</span>
                  <input class="form-input wa-ai" value={p.edit.subject} on:input={e => setEdit(i, { subject: e.target.value })}>
                </label>
                <label class="wa-ef wa-wide">
                  <span class="wa-lab">Details</span>
                  <textarea class="form-input wa-ai" rows="2" value={p.edit.text} on:input={e => setEdit(i, { text: e.target.value })}></textarea>
                </label>
                <label class="wa-ef">
                  <span class="wa-lab">Owner</span>
                  <input class="form-input" class:wa-ai={!!p.data.owner} value={p.edit.owner} on:input={e => setEdit(i, { owner: e.target.value })}>
                </label>
                {#if p.data.type !== 'decision'}
                  <label class="wa-ef">
                    <span class="wa-lab">Priority</span>
                    <select class="form-input" class:wa-missing={showMissing && !hasPriority(p)} value={p.edit.priority} on:change={e => setEdit(i, { priority: e.target.value ? parseInt(e.target.value, 10) : '' })}>
                      <option value="">Select a priority</option>
                      <option value={1}>1 · High</option><option value={2}>2 · Medium</option><option value={3}>3 · Low</option>
                    </select>
                  </label>
                  <label class="wa-ef">
                    <span class="wa-lab">Target date</span>
                    <input class="form-input" class:wa-ai={p.sugg.target} class:wa-empty={!p.edit.target} type="date" value={p.edit.target} on:change={e => setEdit(i, { target: e.target.value })}>
                    {#if p.sugg.target && p.targetBasis}<span class="wa-basis">from “{p.targetBasis}”</span>{/if}
                  </label>
                {/if}
                {#if p.data.type === 'action' || p.data.type === 'issue'}
                  <label class="wa-ef wa-wide">
                    <span class="wa-lab">{p.data.type === 'action' ? 'Under risk' : 'Arising from'}</span>
                    <select class="form-input" class:wa-ai={!!p.data.parent_id} value={p.edit.parent_id} on:change={e => setEdit(i, { parent_id: e.target.value })}>
                      {#each parentOptions(p.data.type, items, refs) as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
                    </select>
                  </label>
                {/if}
                <label class="wa-ef">
                  <span class="wa-lab">{$terms.ref}</span>
                  <input class="form-input" class:wa-ai={p.data.gate_refs.length > 0} value={p.edit.gate_refs} placeholder="e.g. 3.8" on:input={e => setEdit(i, { gate_refs: e.target.value })}>
                </label>

              {:else}
                {#if 'parent_id' in p.patch}<div><span class="wa-lab">Parent</span> <span class="wa-sugg">{parentLabel(p.patch.parent_id)}</span> <span class="wa-prev">Previous: {parentLabel(p.it.parent_id)}</span></div>{/if}
                {#if 'gate_refs' in p.patch}<div><span class="wa-lab">{$terms.ref}</span> <span class="wa-sugg">{p.patch.gate_refs.join(', ')}</span> <span class="wa-prev">Previous: {(p.it.gate_refs || []).join(', ') || 'none'}</span></div>{/if}
              {/if}
            </dd>

            {#if p.reason}<dt>Why</dt><dd>{p.reason}</dd>{/if}
            {#if p.quote}<dt>Quote</dt><dd class="wa-quote">“{p.quote}”</dd>{/if}
          </dl>
        </div>
      {/each}
    </section>
  {/each}
{/if}
