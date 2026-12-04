<script>
  // "Export actions" for a set of projects. The popup lets you untick projects, then reads each remaining workbook as
  // it is now and saves one internal action summary (Word or PDF) with a section per project. Projects with no actions
  // are left out and named. Laid out like the workbook's own Export popup: shared dialog styles (dialogs.css), with the same
  // option rows and format pickers.
  import { getWorkbook } from '$lib/api/workbook.js';

  export let projects = [];      // [{ id, name }]
  export let fileName = 'Projects';

  let open = false;
  let off = new Set();   // ids unticked in the popup
  let busy = false;
  let format = 'pdf';
  let message = '';
  let failed = false;

  $: chosen = projects.filter(p => !off.has(p.id));

  function show() {
    off = new Set();
    message = '';
    failed = false;
    open = true;
  }
  const close = () => { if (!busy) open = false; };
  function toggle(id) {
    off.has(id) ? off.delete(id) : off.add(id);
    off = off;
    message = '';
  }
  const setAll = on => { off = new Set(on ? [] : projects.map(p => p.id)); message = ''; };

  async function run() {
    busy = true;
    message = '';
    failed = false;
    try {
      const loaded = await Promise.all(chosen.map(async p => ({ name: p.name, items: (await getWorkbook(p.id)).items })));
      const withActions = loaded.filter(p => p.items.some(i => i.type === 'action'));
      const empty = loaded.filter(p => !withActions.includes(p)).map(p => p.name);
      if (!withActions.length) { message = 'There are no actions on these workbooks yet.'; return; }
      // Loaded only when needed: the PDF and Word code is large.
      const { exportGroupActionSummary } = await import('$lib/services/workbookExport.js');
      await exportGroupActionSummary({ format, name: fileName, sections: withActions.map(p => ({ project: { project_name: p.name }, items: p.items })) });
      // Stay open only when there is something to say.
      if (empty.length) message = `Exported. Left out, no actions: ${empty.join(', ')}.`;
      else open = false;
    } catch (err) {
      failed = true;
      message = err.message || 'The export failed.';
    } finally {
      busy = false;
    }
  }

  function onKey(e) { if (open && e.key === 'Escape') close(); }
</script>

<svelte:window on:keydown={onKey} />

<div>
  <button type="button" class="btn btn-secondary btn-sm" on:click={show} disabled={!projects.length}>Export actions</button>
</div>

{#if open}
  <div class="dialog-backdrop" on:click|self={close} role="presentation">
    <div class="dialog dialog-sm" role="dialog" aria-modal="true" aria-label="Export actions">
      <div class="dialog-header">
        <h3 class="dialog-title">Export actions</h3>
        <button class="dialog-close" type="button" aria-label="Close" on:click={close} disabled={!!busy}>&times;</button>
      </div>
      <div class="dialog-body">
        <fieldset class="ge-set">
          <legend class="form-label">Projects ({chosen.length} of {projects.length})</legend>
          <div class="ge-quick">
            <button type="button" class="ge-link" on:click={() => setAll(true)} disabled={busy}>Select all</button>
            <button type="button" class="ge-link" on:click={() => setAll(false)} disabled={busy}>Clear</button>
          </div>
          <div class="ge-list">
            {#each projects as p (p.id)}
              <label class="ge-option" class:on={!off.has(p.id)}>
                <input type="checkbox" checked={!off.has(p.id)} on:change={() => toggle(p.id)} disabled={busy}>
                <span>{p.name}</span>
              </label>
            {/each}
          </div>
        </fieldset>

        <fieldset class="ge-set">
          <legend class="form-label">Format</legend>
          <div class="ge-formats">
            <label class="ge-format" class:on={format === 'docx'}><input type="radio" value="docx" bind:group={format} disabled={busy}>Word</label>
            <label class="ge-format" class:on={format === 'pdf'}><input type="radio" value="pdf" bind:group={format} disabled={busy}>PDF</label>
          </div>
        </fieldset>

        {#if message}<div class="alert {failed ? 'alert-error' : 'alert-info'}" role="status">{message}</div>{/if}
      </div>
      <div class="dialog-footer">
        <span></span>
        <div class="dialog-actions">
          <button type="button" class="btn btn-secondary" on:click={close} disabled={busy}>Close</button>
          <button type="button" class="btn btn-primary" on:click={run} disabled={busy || !chosen.length}>{busy ? 'Exporting…' : 'Export'}</button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  /* The popup can sit inside a card or table, so text settings are set here rather than inherited from there. */
  .dialog { text-align: left; white-space: normal; }
  .dialog-title { font-size: var(--font-size-sm); }
  .form-label, .btn, .alert { font-size: var(--font-size-xs); }
  .ge-set { border: 0; margin: 0; padding: 0; min-width: 0; }
  .ge-set legend { padding: 0; margin-bottom: var(--space-2); }
  .ge-quick { display: flex; gap: var(--space-3); margin-bottom: var(--space-2); }
  .ge-link { background: none; border: none; padding: 0; font: inherit; font-size: var(--font-size-xs); color: var(--color-primary-700); text-decoration: underline; cursor: pointer; }
  .ge-list { display: flex; flex-direction: column; gap: var(--space-2); max-height: 16rem; overflow: auto; }
  .ge-option, .ge-format { display: flex; align-items: center; gap: var(--space-3); border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); cursor: pointer; font-size: var(--font-size-xs); font-weight: 400; color: var(--color-slate-700); margin: 0; }
  .ge-option { padding: var(--space-2) var(--space-3); }
  .ge-option input, .ge-format input { width: auto; margin: 0; flex: none; }
  .ge-option.on, .ge-format.on { border-color: var(--color-primary-600); background: var(--color-primary-50); }
  .ge-formats { display: flex; gap: var(--space-2); }
  .ge-format { gap: var(--space-2); padding: var(--space-2) var(--space-4); }
  .ge-format.on { color: var(--color-primary-700); font-weight: 600; }
</style>
