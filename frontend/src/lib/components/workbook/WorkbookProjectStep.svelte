<script>
  // One project's turn on the multi-project page: draft suggestions from its part of the transcript, review, apply,
  // and optionally write its summary. Every step stays mounted, so all projects draft at once and nothing is lost
  // when moving between them.
  import { onMount } from 'svelte';
  import '$lib/styles/workbook-advancement.css';
  import { getWorkbook, suggestWorkbookAdvancement } from '$lib/api/workbook.js';
  import WorkbookProposalReview from './WorkbookProposalReview.svelte';
  import WorkbookApplyFlow from './WorkbookApplyFlow.svelte';
  import WorkbookSummaryPanel from './WorkbookSummaryPanel.svelte';
  import { buildProposals } from './workbookProposals.js';
  import { termsFor, loadWorkbookMode } from './workbookTerms.js';
  import { computeRefs } from './workbookUtils.js';

  export let project;          // { id, name }
  export let text = '';        // this project's part of the transcript
  export let date;
  export let source;
  export let title = '';       // title for the saved note
  /** @type {(status: { state: string, count?: number }) => void} drafting | ready | applied | nothing | failed */
  export let onStatus = () => {};
  export let onNext = () => {};

  let gate = [], items = [], refs = {};
  let proposals = null;
  let summary = '';
  let drafting = false;
  let applying = false;
  let error = null;
  let showMissing = false;
  let appliedCount = null;   // set once applied
  let sum = null;
  let sumLoading = false;
  let sumPanel;
  let flow;

  const silent = text.trim().length < 20;
  $: ticked = proposals ? proposals.filter(p => p.on).length : 0;

  onMount(() => {
    if (silent) onStatus({ state: 'nothing' });
    else draft();
  });

  async function draft() {
    drafting = true;
    error = null;
    proposals = null;
    showMissing = false;
    onStatus({ state: 'drafting' });
    try {
      const wb = await getWorkbook(project.id);
      gate = wb.gate;
      items = wb.items;
      refs = computeRefs(items, gate[0]?.gate ?? 2);
      const raw = await suggestWorkbookAdvancement(project.id, { text, noteId: null, date, source });
      summary = raw.summary;
      proposals = buildProposals(raw, { gate, items, refs, gateWord: termsFor(loadWorkbookMode(project.id)).One });
      onStatus({ state: 'ready', count: proposals.length });
    } catch (err) {
      error = err.message;
      onStatus({ state: 'failed' });
    } finally {
      drafting = false;
    }
  }

  function applied(result, { wantSummary, lines }) {
    appliedCount = result.applied;
    onStatus({ state: 'applied', count: result.applied });
    if (wantSummary) sum = { noteId: result.note_id, title: title.trim() || `${source} ${date}`, date, applied: lines };
  }
</script>

<div class="ps">
  <div class="wa-head">
    <h2>{project.name}</h2>
    {#if sum}
      <button class="btn btn-secondary btn-sm" on:click={() => sumPanel?.close()} disabled={sumLoading}>Next</button>
    {:else}
      <button class="btn btn-secondary btn-sm" on:click={onNext} disabled={applying}>{appliedCount !== null || silent ? 'Next' : 'Skip for now'}</button>
    {/if}
  </div>

  {#if sum}
    <WorkbookSummaryPanel bind:this={sumPanel} bind:loading={sumLoading} note={sum} project={{ project_name: project.name }}
      onClose={() => { sum = null; onNext(); }} />
  {:else}
    <div class="wa-body">
      {#if !silent}
        <details class="ps-used"><summary>Transcript used for this project</summary><p>{text}</p></details>
      {/if}
      {#if silent}
        <div class="wa-empty">No part of the transcript is assigned to this project.</div>
      {:else if appliedCount !== null}
        <div class="wa-empty">Workbook updated ({appliedCount} change{appliedCount === 1 ? '' : 's'}). The transcript used is saved on this project's workbook.</div>
      {:else}
        {#if error}<div class="wa-error">{error}</div>{/if}
        {#if drafting}<div class="wa-note">Reading this project's part of the transcript…</div>{/if}
        <WorkbookProposalReview bind:proposals {summary} {items} {refs} {showMissing} />
      {/if}
    </div>

    {#if !silent && appliedCount === null}
      <div class="wa-foot">
        <button class="btn btn-secondary btn-sm" on:click={draft} disabled={drafting || applying}>{proposals ? 'Suggest again' : 'Try again'}</button>
        {#if proposals && proposals.length}
          <button class="btn btn-primary btn-sm" on:click={() => flow.apply()} disabled={applying || !ticked}>{applying ? 'Applying…' : `Apply ${ticked} selected`}</button>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<WorkbookApplyFlow bind:this={flow} bind:showMissing bind:applying projectId={project.id} {proposals} {summary}
  note={{ noteId: null, noteText: text, noteTitle: title, date, source, keepCopy: true }}
  onError={m => (error = m)} onApplied={applied} />

<style>
  .ps { background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-lg); }
  .ps-used { font-size: 0.8125rem; color: var(--color-slate-600); }
  .ps-used summary { cursor: pointer; font-weight: 600; }
  .ps-used p { white-space: pre-wrap; max-height: 14rem; overflow: auto; margin: var(--space-2) 0 0; line-height: 1.5; }
</style>
