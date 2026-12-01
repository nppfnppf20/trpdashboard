<script>
  // Export from the workbook: choose what to export and the format it is saved in. More options can be added in
  // workbookExportOptions.js and they appear here, each with the formats it supports.
  // Uses the shared dialog styles (dialogs.css); the option and format pickers are the only local styling.
  import { EXPORT_OPTIONS, EXPORT_FORMATS } from '$lib/services/workbookExportOptions.js';

  export let project = null;
  export let gate = [];
  export let items = [];
  export let refs = {};
  export let onClose = () => {};
  export let onDone = () => {};   // (message)

  let option = EXPORT_OPTIONS[0].id;
  let format = EXPORT_OPTIONS[0].formats[0];
  let busy = false;
  let error = null;

  $: current = EXPORT_OPTIONS.find(o => o.id === option) || EXPORT_OPTIONS[0];
  // Keep the format valid for the chosen option: switching to one that can't be saved as the current format picks its first.
  $: if (!current.formats.includes(format)) format = current.formats[0];

  async function run() {
    busy = true;
    error = null;
    try {
      // Loaded only when needed: the PDF, Word and Excel code is large.
      const { runWorkbookExport } = await import('$lib/services/workbookExport.js');
      await runWorkbookExport({ option, format, project, gate, items, refs });
      onDone(`${current.label} exported as ${EXPORT_FORMATS[format]}.`);
      onClose();
    } catch (err) {
      error = err.message || 'The export failed.';
      busy = false;
    }
  }

  function onKey(e) { if (e.key === 'Escape' && !busy) onClose(); }
</script>

<svelte:window on:keydown={onKey} />

<div class="dialog-backdrop" on:click|self={() => !busy && onClose()} role="presentation">
  <div class="dialog dialog-sm" role="dialog" aria-modal="true" aria-label="Export">
    <div class="dialog-header">
      <h3 class="dialog-title">Export</h3>
      <button class="dialog-close" type="button" aria-label="Close" on:click={onClose} disabled={busy}>&times;</button>
    </div>

    <div class="dialog-body">
      <fieldset class="we-set">
        <legend class="form-label">What to export</legend>
        {#each EXPORT_OPTIONS as o (o.id)}
          <label class="we-option" class:on={option === o.id}>
            <input type="radio" name="export-option" value={o.id} bind:group={option}>
            <span><strong>{o.label}</strong><span class="we-desc">{o.description}</span></span>
          </label>
        {/each}
      </fieldset>

      <fieldset class="we-set">
        <legend class="form-label">Format</legend>
        <div class="we-formats">
          {#each current.formats as f (f)}
            <label class="we-format" class:on={format === f}>
              <input type="radio" name="export-format" value={f} bind:group={format}>{EXPORT_FORMATS[f]}
            </label>
          {/each}
        </div>
      </fieldset>

      {#if error}<div class="alert alert-error">{error}</div>{/if}
    </div>

    <div class="dialog-footer">
      <span></span>
      <div class="dialog-actions">
        <button class="btn btn-primary" type="button" on:click={run} disabled={busy}>{busy ? 'Exporting…' : 'Export'}</button>
      </div>
    </div>
  </div>
</div>

<style>
  .we-set { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; }
  .we-set legend { padding: 0; margin-bottom: var(--space-2); }
  .we-option, .we-format { display: flex; gap: var(--space-3); align-items: flex-start; border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); cursor: pointer; font-size: var(--font-size-sm); color: var(--color-slate-700); }
  .we-option { padding: var(--space-3); }
  .we-format { align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-4); }
  .we-option.on, .we-format.on { border-color: var(--color-primary-600); background: var(--color-primary-50); }
  .we-format.on { color: var(--color-primary-700); font-weight: 600; }
  .we-option strong { display: block; color: var(--color-slate-900); }
  .we-desc { display: block; margin-top: 0.125rem; font-size: var(--font-size-xs); color: var(--color-slate-500); line-height: 1.4; }
  .we-formats { display: flex; gap: var(--space-2); }
</style>
