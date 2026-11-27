<script>
  // Export from the workbook: choose what to export and the format it is saved in. More options can be added in
  // workbookExportOptions.js and they appear here, each with the formats it supports.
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

<div class="we-backdrop" on:click|self={() => !busy && onClose()} role="presentation">
  <div class="we-modal" role="dialog" aria-modal="true" aria-label="Export">
    <div class="we-head">
      <h2>Export</h2>
      <button class="btn btn-secondary btn-sm" on:click={onClose} disabled={busy}>Close</button>
    </div>

    <div class="we-body">
      <fieldset class="we-set">
        <legend>What to export</legend>
        {#each EXPORT_OPTIONS as o (o.id)}
          <label class="we-option" class:on={option === o.id}>
            <input type="radio" name="export-option" value={o.id} bind:group={option}>
            <span><strong>{o.label}</strong><span class="we-desc">{o.description}</span></span>
          </label>
        {/each}
      </fieldset>

      <fieldset class="we-set">
        <legend>Format</legend>
        <div class="we-formats">
          {#each current.formats as f (f)}
            <label class="we-format" class:on={format === f}>
              <input type="radio" name="export-format" value={f} bind:group={format}>{EXPORT_FORMATS[f]}
            </label>
          {/each}
        </div>
      </fieldset>

      {#if error}<div class="we-error">{error}</div>{/if}
    </div>

    <div class="we-foot">
      <button class="btn btn-primary btn-sm" on:click={run} disabled={busy}>{busy ? 'Exporting…' : 'Export'}</button>
    </div>
  </div>
</div>

<style>
  .we-backdrop { position: fixed; inset: 0; background: var(--overlay-bg); display: flex; align-items: center; justify-content: center; z-index: 2100; padding: 1rem; }
  .we-modal { background: var(--color-white); border-radius: var(--radius-lg); width: min(32rem, 100%); max-height: 90vh; display: flex; flex-direction: column; box-shadow: var(--shadow-modal); overflow: hidden; }
  .we-head { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.5rem; border-bottom: 1px solid var(--color-slate-200); }
  .we-head h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--color-slate-800); }
  .we-body { padding: 1.25rem 1.5rem; display: flex; flex-direction: column; gap: 1.25rem; overflow: auto; }
  .we-set { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
  .we-set legend { padding: 0; margin-bottom: 0.5rem; font-size: 0.78rem; font-weight: 600; color: var(--color-slate-500); }
  .we-option { display: flex; gap: 0.625rem; align-items: flex-start; padding: 0.75rem 0.875rem; border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); cursor: pointer; font-size: 0.875rem; color: var(--color-slate-700); }
  .we-option.on { border-color: var(--color-primary-600); background: var(--color-primary-50); }
  .we-option strong { display: block; color: var(--color-slate-900); }
  .we-desc { display: block; margin-top: 0.125rem; font-size: 0.8rem; color: var(--color-slate-500); line-height: 1.4; }
  .we-formats { display: flex; gap: 0.5rem; }
  .we-format { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem 1rem; border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); cursor: pointer; font-size: 0.875rem; color: var(--color-slate-700); }
  .we-format.on { border-color: var(--color-primary-600); background: var(--color-primary-50); color: var(--color-primary-700); font-weight: 600; }
  .we-error { font-size: 0.8rem; color: var(--color-red-600); background: var(--color-red-50); border: 1px solid var(--color-red-200); border-radius: var(--radius-sm); padding: 0.5rem 0.75rem; }
  .we-foot { display: flex; justify-content: flex-end; padding: 0.875rem 1.5rem; border-top: 1px solid var(--color-slate-200); }
</style>
