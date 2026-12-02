<script>
  // Status report popup: one report per reporting period, laid out like the Project Status Reports template.
  // Everything here is typed or chosen by a person. "Fill from RAID log" fills only empty boxes, from the workbook rows
  // and their progress notes: achieved (progress logged or action completed in the period), not achieved (outstanding
  // open actions, dated or not), and open issues. The AI rewords the achieved items into past-tense statements and writes
  // the management summary from the lists: it restates them and never rates anything. A box is refilled only when it is
  // empty or still holds what the last fill wrote; anything you edit is left alone. It never touches ratings, trends, next period, risks, dependencies
  // or decisions. "Fill from transcript" opens the transcript popup, so a meeting's notes update the workbook first and
  // can then be pulled in here. The report is kept as a draft in this browser for now; saving reports on the server
  // comes later.
  // Styling is the shared set (dialog, card, form-input / form-label / form-item, badge-*, alert, data-table, btn); only
  // the page layout and the RAG colouring of a select are local.
  import WorkbookStatusAgendaModal from './WorkbookStatusAgendaModal.svelte';
  import { isOpen, sortedLog, fmtShort, today } from './workbookUtils.js';
  import {
    draftStatusSummary, listStatusReports, getStatusReport, saveStatusReport, markStatusReportSent, deleteStatusReport,
  } from '$lib/api/workbook.js';

  export let project = null;
  export let items = [];
  export let blocked = false;                // true while another popup (Add advancement) is open on top
  export let onClose = () => {};
  export let onAddAdvancement = () => {};


  // Grows a textarea to fit its text, so no box needs scrolling. Pass the box's text so it refits when the text changes
  // (a fill, an opened report); typing and a window resize refit it too. The row's cards stretch to the tallest one.
  function autosize(node, _text) {
    // Measure the text's own height (not a stretched one), then set it. flex 'none' while measuring, so a card that was
    // stretched to match a taller neighbour can shrink again when its text is deleted.
    const fit = () => {
      node.style.flex = 'none';
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight + 2}px`;
      node.style.flex = '';
    };
    const onResize = () => fit();
    node.addEventListener('input', fit);
    window.addEventListener('resize', onResize);
    requestAnimationFrame(fit);
    return {
      update() { requestAnimationFrame(fit); },
      destroy() { node.removeEventListener('input', fit); window.removeEventListener('resize', onResize); },
    };
  }

  let agendaOpen = false;
  function onKey(e) {
    if (e.key !== 'Escape' || blocked || agendaOpen) return;
    if (exportMenu) exportMenu = false; else onClose();
  }

  $: projectId = project?.id;

  const RAGS = ['High', 'Medium', 'Low'];
  const TRENDS = ['Improving', 'Stable', 'Worsening'];
  const RATED = [['budget', 'Budget'], ['timescale', 'Timescale'], ['quality', 'Quality']];
  const CRITICAL = [['risks', 'Critical risks for review'], ['issues', 'Critical issues for review'], ['dependencies', 'Critical dependencies']];

  const addDays = (iso, n) => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const blankRated = () => ({ rag: '', trend: '', text: '' });
  const blank = () => ({
    periodStart: addDays(today(), -7), periodEnd: today(),
    ragCurrent: '', ragPrevious: '', summary: '',
    budget: { rag: '', trend: '' }, timescale: { rag: '', trend: '' }, quality: { rag: '', trend: '' },
    achieved: '', notAchieved: '', planned: '',
    risks: blankRated(), issues: blankRated(), dependencies: blankRated(),
    decisions: '', completedOn: '',
    savedId: null,   // the saved report this draft belongs to, once it has been saved
    prevRags: {},    // the last report's ratings (overall and each rated row), so a trend can be worked out when a RAG is picked
    auto: {},   // the text "Fill from RAID log" last wrote in each box, so a later fill can tell untouched text from your edits
  });

  const storeKey = id => `trp.workbook.statusreport.${id}`;
  // The last report's current rating is kept apart from the draft, so the next report always opens with it as "previous".
  const lastKey = id => `trp.workbook.statusreport.last.${id}`;
  const lastRating = id => { try { return localStorage.getItem(lastKey(id)) || ''; } catch { return ''; } };
  function readReport(id) {
    let r;
    try {
      const raw = localStorage.getItem(storeKey(id));
      r = raw ? { ...blank(), ...JSON.parse(raw) } : blank();
    } catch { r = blank(); }
    if (!r.ragPrevious) r.ragPrevious = lastRating(id);   // filled for you; you can still change it
    return r;
  }
  function writeReport(id, r) {
    try { localStorage.setItem(storeKey(id), JSON.stringify(r)); } catch { /* the draft just is not kept */ }
  }

  let report = blank();
  let loadedFor = null;
  $: if (projectId && projectId !== loadedFor) { report = readReport(projectId); loadedFor = projectId; savedSnap = ''; loadSaved(); }
  $: if (loadedFor && loadedFor === projectId) writeReport(projectId, report);

  const ragClass = v => (v === 'High' ? 'rag-high' : v === 'Medium' ? 'rag-med' : v === 'Low' ? 'rag-low' : '');

  // ── Fill from workbook ───────────────────────────────────────────────────────
  let note = '';
  let filling = false;
  async function fillFromWorkbook() {
    const { periodStart: s, periodEnd: e } = report;
    if (!s || !e) { note = 'Set the reporting period first.'; return; }
    const actions = items.filter(i => i.type === 'action');
    const line = (i, extra) => `${i.subject}${extra ? ` (${extra})` : ''}`;

    // Achieved: progress logged in the period, plus actions completed in it. Completing an action only changes its
    // status, so its "completed" date is the day the row last changed (an approximation: any later edit moves it).
    const completedInPeriod = actions.filter(i => i.status === 'completed' && i.updated && i.updated >= s && i.updated <= e);
    const achievedItems = actions.flatMap(i => {
      const inPeriod = sortedLog(i).filter(l => l.date >= s && l.date <= e);
      if (inPeriod.length) return [{ title: i.subject, status: i.status, update: inPeriod[0].text }];
      return completedInPeriod.includes(i) ? [{ title: i.subject, status: 'completed', update: '' }] : [];
    });
    // Plain wording, used only if the AI can't reword them. The AI turns each into a past-tense statement.
    const achieved = achievedItems.map(a => (a.update ? `${a.title}: ${a.update}` : `${a.title} (completed)`));
    // Outstanding tasks: every open action except those not due until after the period ends. Dated ones come first,
    // by date (due in the period, or overdue from before it); then the open actions with no target date.
    const outstandingActions = actions.filter(i => isOpen(i) && (!i.target || i.target <= e))
      .sort((a, b) => (a.target || '9999').localeCompare(b.target || '9999'));
    const outstandingTail = outstandingActions.map(i => [i.target ? `due ${fmtShort(i.target)}` : '', i.owner].filter(Boolean).join(', '));
    const notAchieved = outstandingActions.map((i, k) => line(i, outstandingTail[k]));
    const openIssues = items.filter(i => i.type === 'issue' && isOpen(i));
    const issues = openIssues.map(i => line(i, i.owner));

    // What happened to each box, so an empty result explains itself. A box is (re)filled only when it is empty or still
    // holds exactly what an earlier fill wrote, so text you have typed or edited is never overwritten.
    let filled = 0;
    const results = [];
    const auto = { ...(report.auto || {}) };
    const ours = (key, current, extra = []) => {
      const c = String(current || '').trim();
      return !c || c === String(auto[key] || '').trim() || extra.some(x => x && c === x.trim());
    };
    // Wording earlier versions wrote into the Achieved box, so those boxes count as untouched too.
    const earlierAchieved = [achievedItems.map(a => (a.update ? `${a.title}: ${a.update}` : `${a.title} completed`)).join('\n'), achieved.join('\n')];
    const put = (label, key, current, lines, extra = []) => {
      if (!ours(key, current, extra)) { results.push(`${label}: left alone, you have edited it`); return current; }
      if (!lines.length) { results.push(`${label}: nothing found`); return current; }
      filled++;
      results.push(`${label}: ${lines.length} added`);
      auto[key] = lines.join('\n\n');
      return auto[key];
    };
    // The AI writes the management summary and rewords every list so each line stands on its own. Achieved items go to the
    // past tense ("Share meeting transcript with X" becomes "Meeting transcript shared with X"), and anything that only
    // makes sense inside the meeting a task came from ("following this meeting") is dropped. It restates the lists and
    // never rates anything. It is only asked when a box it would fill is empty or untouched.
    const summaryOurs = ours('summary', report.summary);
    const achievedOurs = ours('achieved', report.achieved, earlierAchieved);
    const notAchievedOurs = ours('notAchieved', report.notAchieved, [notAchieved.join('\n')]);
    const issuesOurs = ours('issues', report.issues.text, [issues.join('\n')]);
    let ai = { summary: '', achieved: [], outstanding: [], issues: [] };
    let aiError = '';
    if ((summaryOurs || achievedOurs || notAchievedOurs || issuesOurs) && (achieved.length || notAchieved.length)) {
      filling = true;
      note = 'Rewording the lists and writing the summary…';
      try {
        const r = await draftStatusSummary(projectId, {
          periodStart: s, periodEnd: e, achieved: achievedItems,
          outstanding: outstandingActions.map(i => ({ title: i.subject })), issues: openIssues.map(i => ({ title: i.subject })),
        });
        ai = { summary: r.summary || '', achieved: r.achieved || [], outstanding: r.outstanding || [], issues: r.issues || [] };
      } catch (err) {
        aiError = err.message;
      } finally {
        filling = false;
      }
    }

    // Reworded lines get their due date or owner put back on. If the AI could not reword a list, its plain wording is used.
    const withTail = (lines, tails, plain) => (lines.length && lines.length === plain.length
      ? lines.map((t, k) => (tails[k] ? `${t} (${tails[k]})` : t))
      : plain);
    const achievedLines = ai.achieved.length && ai.achieved.length === achieved.length ? ai.achieved : achieved;
    const notAchievedLines = withTail(ai.outstanding, outstandingTail, notAchieved);
    const issueLines = withTail(ai.issues, openIssues.map(i => i.owner || ''), issues);

    // Only these four boxes are ever filled. Ratings, trends, next period, risks, dependencies and decisions are left alone.
    report = {
      ...report,
      achieved: put('Achieved', 'achieved', report.achieved, achievedLines, earlierAchieved),
      notAchieved: put('Not achieved', 'notAchieved', report.notAchieved, notAchievedLines, [notAchieved.join('\n')]),
      issues: { ...report.issues, text: put('Issues', 'issues', report.issues.text, issueLines, [issues.join('\n')]) },
    };
    if (!summaryOurs) results.push('Management summary: left alone, you have edited it');
    else if (!achieved.length && !notAchieved.length) results.push('Management summary: nothing achieved or outstanding to summarise');
    else if (aiError) results.push(`Management summary: could not be written (${aiError})`);
    else if (ai.summary) { report = { ...report, summary: ai.summary }; auto.summary = ai.summary; filled++; results.push('Management summary: written'); }
    else results.push('Management summary: nothing written');
    report = { ...report, auto };

    const openActions = actions.filter(isOpen);
    const undated = openActions.filter(i => !i.target).length;
    const completedAll = actions.filter(i => i.status === 'completed');
    const completedDated = completedAll.filter(i => i.updated);
    const latest = completedDated.map(i => i.updated).sort().pop();
    const looked = `Looked at ${actions.length} actions: ${openActions.length} open (${undated} with no target date) and ${completedAll.length} completed (${completedDated.length} with a date${latest ? `, latest ${fmtShort(latest)}` : ''}; ${completedInPeriod.length} in the period). ${issues.length} open ${issues.length === 1 ? 'issue' : 'issues'}. Period ${fmtShort(s)} to ${fmtShort(e)}.`;
    const hint = completedAll.length && !completedDated.length ? ' Completed actions have no date yet. Restart the backend so the page can see when they were completed.' : '';
    note = `${filled ? `Filled ${filled} ${filled === 1 ? 'box' : 'boxes'}. Check and edit them.` : 'Nothing was added.'} ${results.join('. ')}. ${looked}${hint}`;
  }

  // ── Start the next report ────────────────────────────────────────────────────
  let armed = false;
  function startNext() {
    if (!armed) { armed = true; setTimeout(() => (armed = false), 3000); return; }
    armed = false;
    const next = blank();
    next.prevRags = ratingsOf(report);
    next.ragPrevious = report.ragCurrent || report.ragPrevious;
    savedSnap = '';
    if (next.ragPrevious) { try { localStorage.setItem(lastKey(projectId), next.ragPrevious); } catch { /* not kept */ } }
    next.periodStart = report.periodEnd || next.periodStart;
    report = next;
    note = 'New report started. The current rating moved to previous.';
  }

  // ── Trends ───────────────────────────────────────────────────────────────────
  // When a RAG is picked and the last report rated the same row, the trend is filled in from the two ratings (a worse
  // rating than last time is Worsening). It is plain arithmetic, never a judgement, and the dropdown stays free to change.
  // A trend you chose yourself is never overwritten; one filled in here is refreshed if you pick a different RAG.
  const RANK = { Low: 0, Medium: 1, High: 2 };
  const RATED_KEYS = ['budget', 'timescale', 'quality', 'risks', 'issues', 'dependencies'];
  const ratingsOf = r => ({ overall: r.ragCurrent || r.ragPrevious || '', ...Object.fromEntries(RATED_KEYS.map(k => [k, r[k]?.rag || ''])) });
  function trendFor(prev, now) {
    if (!(prev in RANK) || !(now in RANK)) return '';
    return RANK[now] > RANK[prev] ? 'Worsening' : RANK[now] < RANK[prev] ? 'Improving' : 'Stable';
  }
  function rateChanged(k, rag) {
    const auto = { ...report.auto };
    const mark = `trend_${k}`;
    const suggested = trendFor(report.prevRags?.[k], rag);
    const mine = report[k].trend && report[k].trend !== auto[mark];   // a trend you picked yourself
    if (mine) return;
    report = { ...report, [k]: { ...report[k], trend: suggested }, auto: { ...auto, [mark]: suggested } };
  }

  // ── Save, saved reports, export ──────────────────────────────────────────────
  let tab = 'current';                 // 'current' | 'saved'
  let saved = [];                      // saved reports for this project: period, rating, last saved, last sent (no text)
  let savedLoading = false;
  let savedError = '';
  let saving = false;
  let savedSnap = '';                  // the report as last saved or opened, to tell unsaved changes from a clean draft
  let exportBusy = '';
  let exportMenu = false;

  const forSave = r => { const { auto, ...rest } = r; return rest; };
  const hasContent = r => !!(r.summary || r.achieved || r.notAchieved || r.planned || r.decisions || r.risks?.text || r.issues?.text || r.dependencies?.text);
  $: dirty = JSON.stringify(forSave(report)) !== savedSnap && (savedSnap !== '' || hasContent(report));
  $: current = saved.find(s => s.id === report.savedId) || null;
  $: lastSent = saved.filter(s => s.sent_at).sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at)))[0] || null;

  const when = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const periodText = s => [s.period_start, s.period_end].filter(Boolean).map(d => fmtShort(d)).join(' to ') || 'No period set';

  async function loadSaved() {
    if (!projectId) return;
    savedLoading = true; savedError = '';
    try { saved = (await listStatusReports(projectId)).reports || []; }
    catch (e) { savedError = e.message; }
    finally { savedLoading = false; }
  }

  async function save() {
    if (saving) return;
    saving = true;
    try {
      const row = await saveStatusReport(projectId, { id: report.savedId, data: forSave(report) });
      report = { ...report, savedId: row.id };
      savedSnap = JSON.stringify(forSave(report));
      await loadSaved();
      note = report.periodEnd ? `Saved. Reporting period ${fmtShort(report.periodStart)} to ${fmtShort(report.periodEnd)}. Find it on the Saved reports tab.` : 'Saved. Find it on the Saved reports tab.';
    } catch (e) { note = `Could not save: ${e.message}`; }
    finally { saving = false; }
  }

  let openArm = 0;                     // id of the saved report waiting for a second click, because it would replace unsaved changes
  async function openSaved(s) {
    if (dirty && s.id !== report.savedId && openArm !== s.id) {
      openArm = s.id; setTimeout(() => { if (openArm === s.id) openArm = 0; }, 3000); return;
    }
    openArm = 0;
    try {
      const row = await getStatusReport(s.id);
      report = { ...blank(), ...(row.data || {}), savedId: row.id, auto: {} };
      savedSnap = JSON.stringify(forSave(report));
      tab = 'current';
      note = `Opened the report for ${periodText(s)}.`;
    } catch (e) { savedError = e.message; }
  }

  let sendingId = 0, sentOn = '', sentTo = '';
  function startSend(s) { sendingId = s.id; sentOn = today(); sentTo = s.sent_to || ''; }
  async function confirmSend(s) {
    try { await markStatusReportSent(s.id, { sent: true, sentOn, sentTo }); sendingId = 0; await loadSaved(); }
    catch (e) { savedError = e.message; }
  }
  async function clearSent(s) {
    try { await markStatusReportSent(s.id, { sent: false }); await loadSaved(); }
    catch (e) { savedError = e.message; }
  }

  let deleteArm = 0;
  async function removeSaved(s) {
    if (deleteArm !== s.id) { deleteArm = s.id; setTimeout(() => { if (deleteArm === s.id) deleteArm = 0; }, 3000); return; }
    deleteArm = 0;
    try {
      await deleteStatusReport(s.id);
      if (report.savedId === s.id) { report = { ...report, savedId: null }; savedSnap = ''; }
      await loadSaved();
    } catch (e) { savedError = e.message; }
  }

  // The export builders (jsPDF, the Excel writer) load only when Export is clicked.
  async function runExport(format) {
    if (exportBusy) return;
    exportMenu = false;
    exportBusy = format;
    try {
      const { exportStatusReport } = await import('$lib/services/workbookStatusExport.js');
      await exportStatusReport({ format, project, report });
      note = `${format === 'pdf' ? 'PDF' : 'Excel'} downloaded.${dirty ? ' This export includes changes you have not saved yet.' : ''}`;
    } catch (e) { note = `Could not export: ${e.message}`; }
    finally { exportBusy = ''; }
  }
</script>

<svelte:window on:keydown={onKey} on:click={() => (exportMenu = false)} />

<div class="dialog-backdrop" on:click|self={onClose} role="presentation">
<div class="dialog sr-dialog" role="dialog" aria-modal="true" aria-label="Status report">
  <div class="dialog-header">
    <h3 class="dialog-title">Status report{#if project?.project_name}<span class="sr-proj">{project.project_name}</span>{/if}</h3>
    <button class="dialog-close" type="button" aria-label="Close" on:click={onClose}>&times;</button>
  </div>
  <nav class="sr-tabs" aria-label="Status report sections">
    <button class="sr-tab" class:active={tab === 'current'} type="button" on:click={() => (tab = 'current')}>This report{#if dirty}<span class="sr-dot" title="Unsaved changes"></span>{/if}</button>
    <button class="sr-tab" class:active={tab === 'saved'} type="button" on:click={() => { tab = 'saved'; loadSaved(); }}>Saved reports<span class="sr-n">{saved.length}</span></button>
  </nav>
<div class="dialog-body">
<div class="sr">
  {#if note}<p class="alert alert-info">{note}</p>{/if}

  {#if tab === 'current'}
  <div class="sr-bar">
    <div class="sr-period">
      <div class="form-item">
        <label class="form-label" for="sr-from">Reporting period from</label>
        <input id="sr-from" class="form-input" type="date" bind:value={report.periodStart}>
      </div>
      <div class="form-item">
        <label class="form-label" for="sr-to">to</label>
        <input id="sr-to" class="form-input" type="date" bind:value={report.periodEnd}>
      </div>
    </div>
    <div class="sr-tools">
      <div class="btn-group">
      <button class="btn btn-primary btn-sm" type="button" on:click={onAddAdvancement}>Fill from transcript</button>
      <button class="btn btn-secondary btn-sm" type="button" on:click={fillFromWorkbook} disabled={filling}>{filling ? 'Filling…' : 'Fill from RAID log'}</button>
      </div>
      <div class="btn-group sr-tools-end">
      <button class="btn btn-secondary btn-sm" type="button" on:click={() => (agendaOpen = true)}>Agenda</button>
      <button class="btn btn-secondary btn-sm" type="button" on:click={startNext}>{armed ? 'Sure? Starts a new report' : 'Start next report'}</button>
      </div>
    </div>
  </div>

  <div class="sr-overall">
    <section class="card sr-sec">
      <h2 class="sr-h">Management summary</h2>
      <div class="sr-sum">
        <div class="sr-pair">
          <div class="form-item">
            <label class="form-label" for="sr-cur">RAG current</label>
            <select id="sr-cur" class="form-input {ragClass(report.ragCurrent)}" bind:value={report.ragCurrent}><option value="">Select</option>{#each RAGS as r (r)}<option value={r}>{r}</option>{/each}</select>
          </div>
          <div class="form-item">
            <label class="form-label" for="sr-prev">RAG previous</label>
            <select id="sr-prev" class="form-input {ragClass(report.ragPrevious)}" bind:value={report.ragPrevious}><option value="">Select</option>{#each RAGS as r (r)}<option value={r}>{r}</option>{/each}</select>
          </div>
        </div>
        <div class="form-item">
          <label class="form-label" for="sr-summary">Management summary</label>
          <textarea id="sr-summary" class="form-input" rows="6" use:autosize={report.summary} bind:value={report.summary}></textarea>
        </div>
      </div>
    </section>
    <section class="card sr-sec">
      <h2 class="sr-h">Budget, timescale and quality</h2>
      <div class="sr-rated">
        {#each RATED as [k, label] (k)}
          <div class="sr-col">
            <span class="form-label sr-col-title">{label}</span>
            <div class="sr-pair">
              <div class="form-item">
                <label class="form-label" for="sr-{k}-rag">RAG</label>
                <select id="sr-{k}-rag" class="form-input {ragClass(report[k].rag)}" on:change={e => rateChanged(k, e.target.value)} bind:value={report[k].rag}><option value="">Select</option>{#each RAGS as r (r)}<option value={r}>{r}</option>{/each}</select>
              </div>
              <div class="form-item">
                <label class="form-label" for="sr-{k}-trend">Trend</label>
                <select id="sr-{k}-trend" class="form-input" bind:value={report[k].trend}><option value="">Select</option>{#each TRENDS as t (t)}<option value={t}>{t}</option>{/each}</select>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </section>
  </div>

  <section class="card sr-sec">
    <h2 class="sr-h">Key activities</h2>
    <div class="sr-three">
      <div class="form-item">
        <label class="form-label" for="sr-achieved">Achieved in reporting period</label>
        <textarea id="sr-achieved" class="form-input sr-lines" rows="9" use:autosize={report.achieved} bind:value={report.achieved}></textarea>
      </div>
      <div class="form-item">
        <label class="form-label" for="sr-notachieved">Planned but not achieved in reporting period</label>
        <textarea id="sr-notachieved" class="form-input sr-lines" rows="9" use:autosize={report.notAchieved} bind:value={report.notAchieved}></textarea>
      </div>
      <div class="form-item">
        <label class="form-label" for="sr-planned">Planned for the next reporting period</label>
        <textarea id="sr-planned" class="form-input sr-lines" rows="9" use:autosize={report.planned} bind:value={report.planned}></textarea>
      </div>
    </div>
  </section>

  <section class="card sr-sec">
    <h2 class="sr-h">Critical risks, issues and dependencies</h2>
    <div class="sr-three">
      {#each CRITICAL as [k, label] (k)}
        <div class="sr-col">
          <span class="form-label sr-col-title">{label}</span>
          <div class="sr-pair">
            <div class="form-item">
              <label class="form-label" for="sr-{k}-rag">RAG</label>
              <select id="sr-{k}-rag" class="form-input {ragClass(report[k].rag)}" on:change={e => rateChanged(k, e.target.value)} bind:value={report[k].rag}><option value="">Select</option>{#each RAGS as r (r)}<option value={r}>{r}</option>{/each}</select>
            </div>
            <div class="form-item">
              <label class="form-label" for="sr-{k}-trend">Trend</label>
              <select id="sr-{k}-trend" class="form-input" bind:value={report[k].trend}><option value="">Select</option>{#each TRENDS as t (t)}<option value={t}>{t}</option>{/each}</select>
            </div>
          </div>
          <textarea class="form-input" rows="7" aria-label={label} use:autosize={report[k].text} bind:value={report[k].text}></textarea>
        </div>
      {/each}
    </div>
  </section>

  <section class="card sr-sec">
    <h2 class="sr-h">Key decisions required / key information</h2>
    <textarea class="form-input" rows="5" aria-label="Key decisions required and key information" use:autosize={report.decisions} bind:value={report.decisions}></textarea>
    <div class="form-item sr-done">
      <label class="form-label" for="sr-completed">Status report completed</label>
      <input id="sr-completed" class="form-input" type="date" bind:value={report.completedOn}>
    </div>
  </section>

  {:else}
  <div class="sr-sent">
    {#if lastSent}
      <span>Last sent <strong>{when(lastSent.sent_at)}</strong>{#if lastSent.sent_to} to {lastSent.sent_to}{/if}, report for {periodText(lastSent)}.</span>
    {:else if saved.length}
      <span>No report has been marked as sent yet.</span>
    {/if}
  </div>
  {#if savedError}<p class="alert alert-error">{savedError}</p>{/if}
  {#if savedLoading && !saved.length}
    <p class="text-muted">Loading…</p>
  {:else if !saved.length}
    <p class="text-muted">No saved reports yet. Use Save report on the This report tab.</p>
  {:else}
    <div class="table-wrapper">
      <table class="data-table">
        <thead><tr><th class="no-sort">Reporting period</th><th class="no-sort">RAG</th><th class="no-sort">Last saved</th><th class="no-sort">Last sent</th><th class="no-sort"></th></tr></thead>
        <tbody>
          {#each saved as s (s.id)}
            <tr>
              <td class="text-bold">{periodText(s)}{#if s.id === report.savedId}<span class="badge badge-sm badge-info sr-open">Open</span>{/if}</td>
              <td>{#if s.rag_current}<span class="badge badge-sm {s.rag_current === 'High' ? 'badge-danger' : s.rag_current === 'Medium' ? 'badge-warning' : 'badge-success'}">{s.rag_current}</span>{:else}<span class="text-muted">Not set</span>{/if}</td>
              <td>{when(s.updated_at)}</td>
              <td>
                {#if sendingId === s.id}
                  <div class="sr-send">
                    <input class="form-input" type="date" aria-label="Date sent" bind:value={sentOn}>
                    <input class="form-input" type="text" placeholder="Sent to (optional)" aria-label="Sent to" bind:value={sentTo}>
                    <button class="btn btn-primary btn-sm" type="button" on:click={() => confirmSend(s)}>Save</button>
                    <button class="btn btn-secondary btn-sm" type="button" on:click={() => (sendingId = 0)}>Cancel</button>
                  </div>
                {:else if s.sent_at}
                  {when(s.sent_at)}{#if s.sent_to}<span class="text-muted"> to {s.sent_to}</span>{/if}
                {:else}
                  <span class="text-muted">Not sent</span>
                {/if}
              </td>
              <td class="sr-acts">
                <button class="btn btn-secondary btn-sm" type="button" on:click={() => openSaved(s)}>{openArm === s.id ? 'Replaces unsaved changes. Sure?' : 'Open'}</button>
                {#if sendingId !== s.id}<button class="btn btn-secondary btn-sm" type="button" on:click={() => startSend(s)}>{s.sent_at ? 'Edit sent' : 'Mark as sent'}</button>{/if}
                {#if s.sent_at && sendingId !== s.id}<button class="btn btn-ghost btn-sm" type="button" on:click={() => clearSent(s)}>Clear sent</button>{/if}
                <button class="btn btn-danger-ghost btn-sm" type="button" on:click={() => removeSaved(s)}>{deleteArm === s.id ? 'Sure? Deletes it' : 'Delete'}</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  {/if}

</div>
</div>
  <div class="dialog-footer">
    <span class="dialog-meta">{#if current}Saved {when(current.updated_at)}{#if current.sent_at}. Last sent {when(current.sent_at)}{#if current.sent_to} to {current.sent_to}{/if}{/if}{:else}Not saved yet.{/if}{#if dirty} You have unsaved changes.{/if} A draft is also kept in this browser.</span>
    <div class="dialog-actions">
        <div class="sr-menu">
          <button class="btn btn-secondary" type="button" aria-haspopup="menu" aria-expanded={exportMenu} on:click|stopPropagation={() => (exportMenu = !exportMenu)} disabled={!!exportBusy}>{exportBusy ? 'Exporting…' : 'Export'} <span aria-hidden="true">&#9662;</span></button>
          {#if exportMenu}
            <div class="sr-menu-list" role="menu">
              <button class="sr-menu-item" type="button" role="menuitem" on:click={() => runExport('pdf')}>PDF</button>
              <button class="sr-menu-item" type="button" role="menuitem" on:click={() => runExport('xlsx')}>Excel</button>
            </div>
          {/if}
        </div>
      <button class="btn btn-primary" type="button" on:click={save} disabled={saving}>{saving ? 'Saving…' : report.savedId ? 'Save changes' : 'Save report'}</button>
      <button class="btn btn-secondary" type="button" on:click={onClose}>Close</button>
    </div>
  </div>
</div>
</div>

{#if agendaOpen}<WorkbookStatusAgendaModal onClose={() => (agendaOpen = false)} />{/if}

<style>
  .dialog.sr-dialog { max-width: 72rem; height: 90vh; }   /* fixed height, so switching tabs never resizes the popup; the body scrolls */
  .sr-proj { font-weight: 400; color: var(--color-slate-500); }
  .sr-proj::before { content: '·'; margin: 0 var(--space-2); }
  .sr { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; }
  .sr-bar { display: flex; align-items: flex-end; gap: var(--space-4); flex-wrap: wrap; }
  .sr-period { display: flex; gap: var(--space-3); flex-wrap: wrap; }
  .sr-period .form-input { width: auto; }

  .sr-menu { position: relative; }
  .sr-menu-list { position: absolute; right: 0; bottom: calc(100% + var(--space-1)); z-index: 5; min-width: 8rem; display: flex; flex-direction: column; background: var(--color-white); border: 1px solid var(--color-slate-200); border-radius: var(--radius-md); box-shadow: var(--shadow-dropdown); padding: var(--space-1); }
  .sr-menu-item { background: none; border: none; text-align: left; font-family: inherit; font-size: var(--font-size-sm); color: var(--color-slate-700); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); cursor: pointer; }
  .sr-menu-item:hover { background: var(--color-slate-100); }
  .sr-tabs { display: flex; gap: var(--space-1); padding: 0 var(--space-6); border-bottom: 1px solid var(--color-slate-200); flex-shrink: 0; }
  .sr-tools { display: flex; align-items: flex-end; gap: var(--space-3); flex: 1; flex-wrap: wrap; }
  .sr-tools-end { margin-left: auto; }
  .sr-tab { background: none; border: none; border-bottom: 2px solid transparent; padding: var(--space-2) var(--space-3); font-family: inherit; font-size: var(--font-size-sm); font-weight: 600; color: var(--color-slate-500); cursor: pointer; display: inline-flex; align-items: center; gap: var(--space-2); }
  .sr-tab:hover { color: var(--color-slate-800); }
  .sr-tab.active { color: var(--color-primary-600); border-bottom-color: var(--color-primary-600); }
  .sr-n { font-size: var(--font-size-xs); font-weight: 500; color: var(--color-slate-400); }
  .sr-dot { width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--color-amber-500); }
  .sr-sent { font-size: var(--font-size-sm); color: var(--color-slate-600); }
  .sr-open { margin-left: var(--space-2); }
  .sr-send { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
  .sr-send .form-input { width: auto; }
  .sr-acts { white-space: nowrap; text-align: right; }
  .sr-acts .btn { margin-left: var(--space-1); }
  .sr-lines { line-height: 1.45; }
  .sr textarea.form-input { resize: none; overflow: hidden; }
  .sr-three > .form-item { display: flex; flex-direction: column; }
  .sr-sec > .sr-sum { flex: 1; }
  .sr-three > .form-item > textarea, .sr-col > textarea { flex: 1 0 auto; }   /* basis auto: the height the text needs; grow: fill a taller neighbour */
  .sr-sum > .form-item { flex: 1; display: flex; flex-direction: column; }
  .sr-sum > .form-item > textarea { flex: 1 0 auto; }

  .sr-sec { display: flex; flex-direction: column; gap: var(--space-3); }
  .sr-h { margin: 0; font-size: var(--font-size-base); font-weight: 600; color: var(--color-slate-800); }

  .sr-overall { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: var(--space-4); align-items: stretch; }
  .sr-rated { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  .sr-sum { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  .sr-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
  .sr-three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); }
  .sr-col { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; }
  .sr-col-title { margin-bottom: 0; }
  .sr-done { max-width: 14rem; }

  /* RAG colouring of a select, from the shared badge tokens. The word stays in the box, so it still reads in greyscale. */
  .form-input.rag-high { background: var(--color-badge-danger-bg); color: var(--color-badge-danger-fg); font-weight: 600; }
  .form-input.rag-med { background: var(--color-badge-warning-bg); color: var(--color-badge-warning-fg); font-weight: 600; }
  .form-input.rag-low { background: var(--color-badge-success-bg); color: var(--color-badge-success-fg); font-weight: 600; }

  @media (max-width: 900px) {
    .sr-overall, .sr-three { grid-template-columns: minmax(0, 1fr); }
  }
</style>
