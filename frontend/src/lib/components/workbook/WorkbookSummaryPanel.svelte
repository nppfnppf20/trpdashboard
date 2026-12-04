<script>
  // Meeting summary for one saved note: written from the note, edited here, stored only on Save summary, exportable
  // to Word. Renders the popup body and footer; the parent supplies the header and calls close().
  import { onMount } from 'svelte';
  import '$lib/styles/workbook-advancement.css';
  import { draftWorkbookNoteSummary, saveWorkbookNoteSummary } from '$lib/api/workbook.js';
  import RichTextEditor from '$lib/components/planning/RichTextEditor.svelte';
  import { fmtLong } from './workbookUtils.js';
  import { summaryStyle, setSummaryStyle } from './workbookSummaryStyle.js';

  /** @type {{ noteId: number, title: string, date: string, html?: string, applied?: string[], fromSaved?: boolean }} */
  export let note;
  /** @type {any} only used to name the exported Word file */
  export let project = null;
  export let loading = false;         // bind to disable the parent's close button while writing
  export let onClose = () => {};
  /** @type {(noteId: number) => void} */
  export let onSaved = () => {};

  // A note opened with its stored summary starts as saved; otherwise one is written straight away.
  let sum = { applied: [], fromSaved: false, ...note, html: note.html || '', loading: false, error: null, saved: !!note.html, key: 0 };
  let sumEditor;
  $: loading = sum.loading;

  onMount(() => { if (!sum.html) runSummary(); });

  async function runSummary() {
    sum = { ...sum, loading: true, error: null };
    try {
      const r = await draftWorkbookNoteSummary(sum.noteId, { style: $summaryStyle, applied: sum.applied });
      sum = { ...sum, html: r.html, loading: false, saved: false, key: sum.key + 1 };
    } catch (err) {
      sum = { ...sum, loading: false, error: err.message };
    }
  }

  async function saveSummary() {
    const html = sumEditor?.getHTML() ?? sum.html;
    sum = { ...sum, error: null };
    try {
      await saveWorkbookNoteSummary(sum.noteId, { html, style: $summaryStyle });
      sum = { ...sum, html, saved: true };
      onSaved(sum.noteId);
    } catch (err) {
      sum = { ...sum, error: err.message };
    }
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  async function exportSummary() {
    try {
      const [{ exportHtmlToWord }, { buildExportFilename }] = await Promise.all([
        import('$lib/services/planningDeliverablesExport.js'),
        import('$lib/services/exportFilename.js'),
      ]);
      const body = sumEditor?.getHTML() ?? sum.html;
      const html = `<h1>${esc(sum.title)}</h1>${sum.date ? `<p>${esc(fmtLong(sum.date))}</p>` : ''}${body}`;
      const custom = sum.title && !/ \d{4}-\d{2}-\d{2}$/.test(sum.title);
      await exportHtmlToWord(html, buildExportFilename(project || 'Project', custom ? `${sum.title} summary` : 'Meeting summary'), '/basicdocument.docx');
    } catch (err) {
      sum = { ...sum, error: err.message };
    }
  }

  export function close() {
    if (sum.loading) return;
    if (!sum.saved && sum.html && !confirm('Close without saving the summary?')) return;
    onClose();
  }
</script>

<div class="wa-body">
  <p class="wa-summary"><strong>{sum.title}</strong>{#if sum.date} · {fmtLong(sum.date)}{/if}</p>
  {#if !sum.fromSaved}<p class="wa-hint">The workbook has been updated. This summary is only stored when you click Save summary.</p>{/if}
  <div class="wa-sumbar">
    <label class="wa-field"><span class="form-label">Length</span>
      <select class="form-input" value={$summaryStyle} on:change={e => setSummaryStyle(e.target.value)} disabled={sum.loading}>
        <option value="brief">Brief</option><option value="detailed">Detailed</option>
      </select>
    </label>
    <button class="btn btn-secondary btn-sm" on:click={runSummary} disabled={sum.loading}>{sum.html || sum.error ? 'Write it again' : 'Write summary'}</button>
  </div>
  {#if sum.error}<div class="wa-error">{sum.error}</div>{/if}
  {#if sum.loading}
    <div class="wa-note">Writing the summary…</div>
  {:else if sum.html}
    {#key sum.key}
      <div class="wa-editor"><RichTextEditor bind:this={sumEditor} content={sum.html} placeholder="Meeting summary…" fullHeight={false} on:change={() => { if (sum.saved) sum = { ...sum, saved: false }; }} /></div>
    {/key}
  {/if}
</div>
<div class="wa-foot">
  <button class="btn btn-secondary btn-sm" on:click={exportSummary} disabled={sum.loading || !sum.html}>Export to Word</button>
  <button class="btn btn-primary btn-sm" on:click={saveSummary} disabled={sum.loading || !sum.html || sum.saved}>{sum.saved ? 'Saved' : 'Save summary'}</button>
</div>
