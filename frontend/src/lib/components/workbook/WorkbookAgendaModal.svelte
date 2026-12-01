<script>
  // Suggested rolling agenda for project team meetings. Read-only reference, opened from the workbook header.
  // Uses the shared dialog and table styles (dialogs.css, tables.css).
  export let onClose = () => {};

  const AGENDA = [
    {
      title: 'Open actions',
      cover: 'Review actions from previous meetings, starting with overdue, blocked or due-soon items. Confirm what has been completed.',
      record: 'Close completed actions. For outstanding actions, confirm the owner, due date and any support needed. Keep the original due date visible if it changes.',
    },
    {
      title: 'Key priorities',
      cover: 'Agree the most important work before the next meeting. Confirm what the team needs from the client, specialists or others.',
      record: 'Record the agreed priorities, owners, deadlines and dependencies.',
    },
    {
      title: 'Key risks, issues and decisions',
      cover: 'Review material changes and anything that needs action or escalation. Confirm decisions made and decisions needed, including the impact of any delay.',
      record: 'Update the RAID log. For pending decisions, record who needs to decide and by when.',
    },
    {
      title: 'Budget and timeline check-in',
      cover: 'Check time and costs against the Scoro budget and consider the work still to do. Review upcoming milestones, any change to forecast dates and whether scope changes affect fees or programme. In client meetings, cover agreed fees, variations and milestone dates.',
      record: 'Record any material variance, its impact, and the action or approval needed. Update forecast milestone dates and link to Scoro for the financial detail.',
    },
    {
      title: 'Confirm and AOB',
      cover: 'Read back new actions and decisions. Confirm what needs escalating, what goes in the weekly client Status Report and the date of the next meeting. Any other business.',
      record: 'Confirm owners and dates, flag items for the Status Report, and carry forward anything still open.',
    },
  ];

  function onKey(e) { if (e.key === 'Escape') onClose(); }
</script>

<svelte:window on:keydown={onKey} />

<div class="dialog-backdrop" on:click|self={onClose} role="presentation">
  <div class="dialog dialog-lg" role="dialog" aria-modal="true" aria-label="Meeting agenda">
    <div class="dialog-header">
      <h3 class="dialog-title">Suggested rolling agenda for project team meetings</h3>
      <button class="dialog-close" type="button" aria-label="Close" on:click={onClose}>&times;</button>
    </div>
    <div class="dialog-body">
      <div class="table-wrapper">
        <table class="data-table agenda">
          <thead>
            <tr><th class="no-sort">Agenda item</th><th class="no-sort">What to cover</th><th class="no-sort">What to record in the Dashboard</th></tr>
          </thead>
          <tbody>
            {#each AGENDA as a, i (a.title)}
              <tr>
                <td class="text-bold">{i + 1}. {a.title}</td>
                <td>{a.cover}</td>
                <td>{a.record}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<style>
  .agenda th { white-space: normal; }
  .agenda td { vertical-align: top; line-height: 1.5; }
  .agenda td:first-child { min-width: 11rem; }
</style>
