<script>
  // Applying a reviewed set of suggestions: two questions first (unset priorities, then whether to write a meeting
  // summary), then the save. Shared by the Add advancement popup and the multi-project page. The parent shows the
  // Apply button and calls apply().
  import '$lib/styles/workbook-advancement.css';
  import { applyWorkbookAdvancement } from '$lib/api/workbook.js';
  import { missingPriorities, applyPlan } from './workbookProposals.js';
  import { bumpKeyDatesVersion } from '$lib/stores/keyDates.js';
  import { summaryStyle, setSummaryStyle } from './workbookSummaryStyle.js';

  export let projectId;
  export let proposals = null;
  export let summary = '';            // the AI's one-line account of what the note changed
  export let note;                    // { noteId, noteText, noteTitle, date, source, keepCopy }
  export let showMissing = false;     // bind: highlight new rows that still have no priority
  export let applying = false;        // bind
  /** @type {(message: string | null) => void} */
  export let onError = () => {};
  /** @type {(result: any, info: { wantSummary: boolean, lines: string[] }) => void} */
  export let onApplied = () => {};

  let priorityWarning = null;  // names of the new rows that still need one, shown in a popup
  let defaultsOk = false;      // the person chose to save unset priorities as 2 (Medium)
  let askSummary = false;      // the "also write a meeting summary?" popup

  export function apply() {
    const missing = missingPriorities(proposals);
    if (missing.length && !defaultsOk) {
      showMissing = true;
      priorityWarning = missing;
      return;
    }
    priorityWarning = null;
    if (!applyPlan(proposals).ops.length) { onError('Nothing to apply. Tick a suggestion, or change a value.'); return; }
    onError(null);
    askSummary = true;
  }

  async function doApply(wantSummary) {
    askSummary = false;
    const { ops, lines } = applyPlan(proposals);
    if (!ops.length) { onError('Nothing to apply. Tick a suggestion, or change a value.'); return; }
    applying = true;
    onError(null);
    const { noteId, noteText, noteTitle, date, source, keepCopy } = note;
    try {
      // A summary lives on the saved note, so the note is kept whenever one is wanted.
      const result = await applyWorkbookAdvancement(projectId, { ops, date, source, summary, noteId, saveNote: !noteId && (keepCopy || wantSummary), noteText, noteTitle });
      applying = false;
      if (ops.some(o => o.op === 'key_date')) bumpKeyDatesVersion();   // refresh any key dates already on screen
      onApplied(result, { wantSummary: wantSummary && !!result.note_id, lines });
    } catch (err) {
      onError(err.message);
      applying = false;
    }
  }
</script>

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
