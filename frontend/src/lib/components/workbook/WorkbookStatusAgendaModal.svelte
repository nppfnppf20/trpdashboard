<script>
  // Suggested agenda for the meeting a status report is written from. Read-only reference, opened from the status report
  // popup. Each row says what to cover and which part of the report it fills in. Same look as the workbook agenda.
  export let onClose = () => {};

  const AGENDA = [
    {
      title: 'Reporting period',
      cover: 'Confirm the dates this report covers and the date of the last report.',
      fills: 'Reporting period dates.',
    },
    {
      title: 'Achieved this period',
      cover: 'Go through what was done since the last report. Name each task or deliverable and say that it was finished, or how far it got.',
      fills: 'Achieved in reporting period.',
    },
    {
      title: 'Planned but not achieved',
      cover: 'What was due this period and did not happen? For each, say the reason in a few words, who has it and the new date.',
      fills: 'Planned but not achieved in reporting period.',
    },
    {
      title: 'Planned for next period',
      cover: 'What will be done before the next report? Name each task, who owns it and when it is due.',
      fills: 'Planned for the next reporting period.',
    },
    {
      title: 'Critical risks',
      cover: 'Which risks could move the programme or budget, and what is being done about each? Say the rating (High, Medium or Low) and whether it is improving, stable or worsening.',
      fills: 'Critical risks: text, RAG and trend.',
    },
    {
      title: 'Critical issues',
      cover: 'Which problems have already happened and need attention? Say who owns each, what the impact is and the rating and trend.',
      fills: 'Critical issues: text, RAG and trend.',
    },
    {
      title: 'Critical dependencies',
      cover: 'What are we waiting on, and from whom (client, landowner, consultees, other consultants)? Say when it is needed by, and the rating and trend.',
      fills: 'Critical dependencies: text, RAG and trend.',
    },
    {
      title: 'Budget, timescale and quality',
      cover: 'How is each one tracking against plan? Has a milestone been missed or a fee impact come up? Say each rating and its trend since the last report.',
      fills: 'Budget, timescale and quality: RAG and trend for each.',
    },
    {
      title: 'Overall rating and summary',
      cover: 'Agree the overall rating (High, Medium or Low) and how it compares with last time. Agree in a sentence or two what the client should be told.',
      fills: 'Overall RAG (current) and the management summary.',
    },
    {
      title: 'Decisions and key information',
      cover: 'What does the client need to decide, by when? Anything else they need to know?',
      fills: 'Key decisions required / key information.',
    },
  ];

  function onKey(e) { if (e.key === 'Escape') onClose(); }
</script>

<svelte:window on:keydown={onKey} />

<div class="dialog-backdrop" on:click|self={onClose} role="presentation">
  <div class="dialog agenda-full" role="dialog" aria-modal="true" aria-label="Status report agenda">
    <div class="dialog-header">
      <h3 class="dialog-title">Agenda for a status report meeting</h3>
      <button class="dialog-close" type="button" aria-label="Close" on:click={onClose}>&times;</button>
    </div>
    <div class="dialog-body">
      <p class="agenda-note">Say every rating and trend out loud. The dashboard never works one out for you, so a rating that is not said is left blank.</p>
      <div class="table-wrapper">
        <table class="data-table agenda">
          <thead>
            <tr><th class="no-sort">Agenda item</th><th class="no-sort">What to cover</th><th class="no-sort">What it fills in on the status report</th></tr>
          </thead>
          <tbody>
            {#each AGENDA as a, i (a.title)}
              <tr>
                <td class="text-bold">{i + 1}. {a.title}</td>
                <td>{a.cover}</td>
                <td>{a.fills}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<style>
  /* the same size as the status report popup it opens from */
  .dialog.agenda-full { max-width: 72rem; height: 90vh; }
  .agenda-note { margin: 0; font-size: var(--font-size-sm); color: var(--color-slate-600); }
  .agenda th { white-space: normal; }
  .agenda td { vertical-align: top; line-height: 1.5; }
  .agenda td:first-child { min-width: 11rem; }
</style>
