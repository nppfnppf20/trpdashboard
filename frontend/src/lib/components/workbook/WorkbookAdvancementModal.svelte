<script>
  // Add advancement: read a note against the workbook, review the suggested changes, apply the ticked ones, then
  // optionally write a meeting summary. Nothing is saved until Apply. This file only runs the sequence; the note
  // box, the review list and the summary are their own components so other pages can use them.
  import '$lib/styles/workbook-advancement.css';
  import { getWorkbookNote, suggestWorkbookAdvancement, applyWorkbookAdvancement } from '$lib/api/workbook.js';
  import WorkbookNoteInput from './WorkbookNoteInput.svelte';
  import WorkbookProposalReview from './WorkbookProposalReview.svelte';
  import WorkbookSummaryPanel from './WorkbookSummaryPanel.svelte';
  import { buildProposals, missingPriorities, applyPlan } from './workbookProposals.js';
  import { summaryStyle, setSummaryStyle } from './workbookSummaryStyle.js';
  import { today, fmtLong } from './workbookUtils.js';
  import { terms } from './workbookTerms.js';

  export let projectId;
  export let project = null;          // only used to name the exported Word file
  export let gate = [];
  export let items = [];
  export let refs = {};
  export let onClose = () => {};
  /** @type {(result: any, opts?: { keepOpen?: boolean }) => void} the refreshed { gate, items }; keepOpen when a summary step follows */
  export let onApplied = () => {};

  // The note, as filled in by WorkbookNoteInput
  let noteId = null;
  let noteText = '';
  let date = today();
  let source = 'Meeting notes';
  let mode = 'paste';
  let keepCopy = true;
  let noteTitle = '';

  let drafting = false;
  let applying = false;
  let error = null;
  let summary = '';
  let proposals = null;     // null = not drafted yet
  let showMissing = false;  // highlight new rows that still have no priority
  let priorityWarning = null;  // names of the new rows that still need one, shown in a popup
  let defaultsOk = false;      // the person chose to save unset priorities as 2 (Medium)
  let askSummary = false;      // the "also write a meeting summary?" popup

  let sum = null;           // the note being summarised, while the summary step is showing
  let sumLoading = false;
  let sumPanel;
  let noteInput;

  $: ticked = proposals ? proposals.filter(p => p.on).length : 0;

  async function draft() {
    if (mode === 'upload' && !noteText.trim()) { error = 'Choose a file first.'; return; }
    if (noteText.trim().length < 20) { error = 'Add some notes first.'; return; }
    drafting = true;
    error = null;
    proposals = null;
    showMissing = false;
    try {
      const raw = await suggestWorkbookAdvancement(projectId, { text: noteText, noteId, date, source });
      summary = raw.summary;
      proposals = buildProposals(raw, { gate, items, refs, gateWord: $terms.One });
    } catch (err) {
      error = err.message;
    } finally {
      drafting = false;
    }
  }

  // Apply is two questions before anything is saved: priorities that are still unset (they default to 2, Medium, if the
  // person carries on), then whether to also write a meeting summary. doApply does the saving.
  function apply() {
    const missing = missingPriorities(proposals);
    if (missing.length && !defaultsOk) {
      showMissing = true;
      priorityWarning = missing;
      return;
    }
    priorityWarning = null;
    if (!applyPlan(proposals).ops.length) { error = 'Nothing to apply. Tick a suggestion, or change a value.'; return; }
    error = null;
    askSummary = true;
  }

  async function doApply(wantSummary) {
    askSummary = false;
    const { ops, lines } = applyPlan(proposals);
    if (!ops.length) { error = 'Nothing to apply. Tick a suggestion, or change a value.'; return; }
    applying = true;
    error = null;
    try {
      // A summary lives on the saved note, so the note is kept whenever one is wanted.
      const result = await applyWorkbookAdvancement(projectId, { ops, date, source, summary, noteId, saveNote: !noteId && (keepCopy || wantSummary), noteText, noteTitle });
      if (!wantSummary || !result.note_id) { onApplied(result); return; }
      onApplied(result, { keepOpen: true });
      applying = false;
      sum = { noteId: result.note_id, title: noteTitle.trim() || `${source} ${date}`, date, applied: lines };
    } catch (err) {
      error = err.message;
      applying = false;
    }
  }

  // From the saved notes list: show the stored summary, or write one if the note has none yet.
  async function openSummary(n) {
    error = null;
    try {
      const full = await getWorkbookNote(n.id);
      if (full.summary_html) setSummaryStyle(full.summary_style);
      sum = { noteId: full.id, title: full.title, date: full.note_date, html: full.summary_html, fromSaved: true };
    } catch (err) {
      error = err.message;
    }
  }

  // Back to the note when the summary was opened from the saved list; otherwise the work is done, so close.
  function summaryClosed() {
    if (sum.fromSaved) sum = null;
    else onClose();
  }

  function onKey(e) {
    if (e.key !== 'Escape') return;
    if (sum) { sumPanel?.close(); return; }
    if (!drafting && !applying) onClose();
  }
</script>

<svelte:window on:keydown={onKey} />

<div class="wa-backdrop" on:click|self={() => (sum ? sumPanel?.close() : !drafting && !applying && onClose())} role="presentation">
  <div class="wa-modal" role="dialog" aria-modal="true" aria-label={sum ? 'Meeting summary' : 'Add advancement'}>
    <div class="wa-head">
      <div>
        <div class="wa-eyebrow">Project Workbook</div>
        <h2>{sum ? 'Meeting summary' : 'Add advancement'}</h2>
      </div>
      {#if sum}
        <button class="btn btn-secondary btn-sm" on:click={() => sumPanel?.close()} disabled={sumLoading}>{sum.fromSaved ? 'Back' : 'Close'}</button>
      {:else}
        <button class="btn btn-secondary btn-sm" on:click={onClose} disabled={drafting || applying}>Close</button>
      {/if}
    </div>

    {#if sum}
      <WorkbookSummaryPanel bind:this={sumPanel} bind:loading={sumLoading} note={sum} {project} onClose={summaryClosed} onSaved={id => noteInput?.markSummary(id)} />
    {/if}

    <!-- Hidden, not removed, while a summary is showing, so Back returns to the note as it was left -->
    <div style:display={sum ? 'none' : 'contents'}>
      <div class="wa-body">
        <WorkbookNoteInput bind:this={noteInput} {projectId}
          bind:noteText bind:noteId bind:date bind:source bind:mode bind:keepCopy bind:noteTitle
          onChanged={() => (proposals = null)} onError={m => (error = m)} onOpenSummary={openSummary} />

        {#if error}<div class="wa-error">{error}</div>{/if}
        {#if drafting}<div class="wa-note">Reading the notes against {items.length} rows and {gate.length} {$terms.many}…</div>{/if}

        <WorkbookProposalReview bind:proposals {summary} {items} {refs} {showMissing} />
      </div>

      <div class="wa-foot">
        <button class="btn btn-secondary btn-sm" on:click={draft} disabled={drafting || applying}>{proposals ? 'Suggest again' : 'Suggest updates'}</button>
        {#if proposals && proposals.length}
          <button class="btn btn-primary btn-sm" on:click={apply} disabled={applying || !ticked}>{applying ? 'Applying…' : `Apply ${ticked} selected`}</button>
        {/if}
      </div>
    </div>
  </div>
</div>

{#if priorityWarning}
  <div class="wa-alert-backdrop" on:click|self={() => (priorityWarning = null)} role="presentation">
    <div class="wa-alert" role="alertdialog" aria-modal="true" aria-label="Priority not set">
      <h3>Priority not set</h3>
      <p>These new rows have no priority:</p>
      <ul>{#each priorityWarning as name (name)}<li>{name}</li>{/each}</ul>
      <p>If you don't pick one, each of them is saved as priority 2 (Medium). Do you want to continue and save, or go back and set them?</p>
      <div class="wa-alert-foot">
        <button class="btn btn-secondary btn-sm" on:click={() => (priorityWarning = null)}>Go back and set them</button>
        <button class="btn btn-primary btn-sm" on:click={() => { defaultsOk = true; apply(); }}>Save with Medium (2)</button>
      </div>
    </div>
  </div>
{/if}

{#if askSummary}
  <div class="wa-alert-backdrop" on:click|self={() => (askSummary = false)} role="presentation">
    <div class="wa-alert" role="alertdialog" aria-modal="true" aria-label="Meeting summary">
      <h3>Also write a meeting summary?</h3>
      <p>The workbook is updated either way. A summary is written from these notes after that, and you can edit it, save it and export it to Word.</p>
      <label class="wa-field wa-ask-style"><span class="form-label">Length</span>
        <select class="form-input" value={$summaryStyle} on:change={e => setSummaryStyle(e.target.value)}>
          <option value="brief">Brief</option><option value="detailed">Detailed</option>
        </select>
      </label>
      <div class="wa-alert-foot">
        <button class="btn btn-secondary btn-sm" on:click={() => (askSummary = false)}>Cancel</button>
        <button class="btn btn-secondary btn-sm" on:click={() => doApply(false)}>Update workbook only</button>
        <button class="btn btn-primary btn-sm" on:click={() => doApply(true)}>Update and write summary</button>
      </div>
    </div>
  </div>
{/if}
