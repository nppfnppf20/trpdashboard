<script>
  // The note a workbook update is read from: date, source, pasted or uploaded text, whether to keep a copy, and the
  // project's saved notes. Reading a file or loading a note saves nothing.
  import { onMount } from 'svelte';
  import '$lib/styles/workbook-advancement.css';
  import { listWorkbookNotes, getWorkbookNote, deleteWorkbookNote, parseWorkbookFile } from '$lib/api/workbook.js';
  import { SOURCES, today, fmtLong, fmtShort } from './workbookUtils.js';

  export let projectId;
  export let noteText = '';
  export let noteId = null;          // set when the text came from a saved note
  export let date = today();
  export let source = 'Meeting notes';
  export let mode = 'paste';         // 'paste' | 'upload'
  export let keepCopy = true;        // keep a copy of the notes on the workbook (stored when Apply is clicked)
  export let noteTitle = '';
  export let showSaved = true;       // the saved notes dropdown and list (they belong to one project)
  export let showKeep = true;        // the "keep a copy of these notes" line
  export let showDetails = true;     // the date / source / saved note row; off when the page places those itself
  export let placeholder = 'Paste meeting notes, an email or a transcript. Claude suggests updates to existing rows and any new actions, risks, issues or decisions. Nothing is saved until you apply it.';
  export let onChanged = () => {};   // different text was loaded, so earlier suggestions no longer apply
  /** @type {(message: string | null) => void} */
  export let onError = () => {};
  /** @type {(note: any) => void} */
  export let onOpenSummary = () => {};

  let savedNotes = [];
  let fileName = '';
  let parsing = false;
  let dragOver = false;
  let fileInput;
  let savedOpen = false;
  let armedNoteId = null;

  onMount(async () => {
    if (!showSaved) return;
    try { savedNotes = (await listWorkbookNotes(projectId)).notes; } catch { /* the picker is optional */ }
  });

  export function markSummary(id) {
    savedNotes = savedNotes.map(n => (n.id === id ? { ...n, has_summary: true } : n));
  }

  async function loadSaved(e) {
    const id = parseInt(e.target.value, 10);
    if (!id) { noteId = null; return; }
    try {
      const n = await getWorkbookNote(id);
      noteId = n.id; noteText = n.body; date = n.note_date; source = n.source;
      onChanged();
    } catch (err) {
      onError(err.message);
    }
  }

  // Reading a file only fills the box below so it can be checked and edited. Nothing is saved.
  async function pickFile(file) {
    if (!file) return;
    parsing = true;
    onError(null);
    try {
      const res = await parseWorkbookFile(projectId, file);
      noteText = res.text;
      fileName = res.file_name;
      noteId = null;
      onChanged();
      if (!noteTitle.trim()) noteTitle = res.file_name.replace(/\.[^.]+$/, '');
    } catch (err) {
      onError(err.message);
    } finally {
      parsing = false;
    }
  }
  function onDrop(e) {
    e.preventDefault();
    dragOver = false;
    mode = 'upload';
    pickFile(e.dataTransfer.files[0]);
  }
  function armDelete(id) {
    if (armedNoteId === id) { armedNoteId = null; removeNote(id); return; }
    armedNoteId = id;
    setTimeout(() => { if (armedNoteId === id) armedNoteId = null; }, 3000);
  }
  async function removeNote(id) {
    try {
      await deleteWorkbookNote(id);
      savedNotes = savedNotes.filter(n => n.id !== id);
      if (noteId === id) noteId = null;
    } catch (err) {
      onError(err.message);
    }
  }
  async function useSaved(id) {
    try {
      const n = await getWorkbookNote(id);
      noteId = n.id; noteText = n.body; date = n.note_date; source = n.source; fileName = '';
      onChanged();
    } catch (err) {
      onError(err.message);
    }
  }
</script>

{#if showDetails}
<div class="wa-three">
  <label class="wa-field"><span class="form-label">Date</span><input class="form-input" type="date" bind:value={date}></label>
  <label class="wa-field"><span class="form-label">Source</span>
    <select class="form-input" bind:value={source}>{#each SOURCES as s (s)}<option value={s}>{s}</option>{/each}</select>
  </label>
  {#if showSaved}
  <label class="wa-field"><span class="form-label">Saved note</span>
    <select class="form-input" value={noteId ?? ''} on:change={loadSaved}>
      <option value="">Pasted text</option>
      {#each savedNotes as n (n.id)}<option value={n.id}>{n.title} · {fmtShort(n.note_date)}</option>{/each}
    </select>
  </label>
  {/if}
</div>
{/if}

<div class="wa-tabs">
  <button type="button" class="wa-tab" class:active={mode === 'paste'} on:click={() => (mode = 'paste')}>Paste text</button>
  <button type="button" class="wa-tab" class:active={mode === 'upload'} on:click={() => (mode = 'upload')}>Upload a file</button>
</div>

{#if mode === 'upload'}
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="wa-drop" class:over={dragOver} on:dragover|preventDefault={() => (dragOver = true)} on:dragleave={() => (dragOver = false)} on:drop={onDrop}>
    {#if parsing}
      Reading the file…
    {:else if fileName}
      <strong>{fileName}</strong> read ({noteText.length.toLocaleString()} characters).
      <button type="button" class="btn btn-secondary btn-sm" on:click={() => fileInput.click()}>Choose another</button>
    {:else}
      Drop a .docx, .pdf, .txt or .md file here, or
      <button type="button" class="btn btn-secondary btn-sm" on:click={() => fileInput.click()}>choose a file</button>
    {/if}
    <input bind:this={fileInput} type="file" accept=".pdf,.docx,.txt,.md" on:change={e => pickFile(e.target.files[0])} hidden>
  </div>
{/if}

{#if mode === 'paste'}
  <label class="wa-field">
    <span class="form-label">Notes or transcript</span>
    <textarea class="form-input wa-text" rows="7" bind:value={noteText} on:input={() => { noteId = null; }} {placeholder}></textarea>
  </label>
{/if}

{#if showKeep}
<div class="wa-keep">
  {#if noteId}
    <span class="wa-keep-note">These notes are already saved on the workbook.</span>
  {:else}
    <label class="wa-keep-check"><input type="checkbox" bind:checked={keepCopy}> Keep a copy of these notes on the workbook</label>
    {#if keepCopy}
      <input class="form-input wa-keep-title" bind:value={noteTitle} placeholder="Title, e.g. Client call (optional)">
    {/if}
    <span class="wa-keep-note">{keepCopy ? 'Saved when you click Apply, not before.' : 'Nothing is kept. The changes are still applied.'}</span>
  {/if}
</div>
{/if}

{#if showSaved}
<div class="wa-saved">
  <button type="button" class="wa-saved-toggle" on:click={() => (savedOpen = !savedOpen)} aria-expanded={savedOpen}>
    <i class="las {savedOpen ? 'la-angle-down' : 'la-angle-right'}"></i> Saved notes ({savedNotes.length})
  </button>
  {#if savedOpen}
    {#each savedNotes as n (n.id)}
      <div class="wa-saved-row">
        <div class="wa-saved-main"><strong>{n.title}</strong><span>{fmtLong(n.note_date)} · {n.source}</span></div>
        <button type="button" class="btn btn-secondary btn-sm" on:click={() => useSaved(n.id)}>Use</button>
        <button type="button" class="btn btn-secondary btn-sm" on:click={() => onOpenSummary(n)}>{n.has_summary ? 'Summary' : 'Write summary'}</button>
        <button type="button" class="wa-saved-del" class:armed={armedNoteId === n.id} on:click={() => armDelete(n.id)}>{armedNoteId === n.id ? 'Sure?' : 'Delete'}</button>
      </div>
    {:else}
      <div class="wa-saved-empty">No notes saved on this workbook yet.</div>
    {/each}
  {/if}
</div>
{/if}
