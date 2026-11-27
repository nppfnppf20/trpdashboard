<script>
  // Suggested rolling agenda for project team meetings. Read-only reference, opened from the workbook header.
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

<div class="wg-backdrop" on:click|self={onClose} role="presentation">
  <div class="wg-modal" role="dialog" aria-modal="true" aria-label="Meeting agenda">
    <div class="wg-head">
      <h2>Suggested rolling agenda for project team meetings</h2>
      <button class="btn btn-secondary btn-sm" on:click={onClose}>Close</button>
    </div>
    <div class="wg-body">
      <table class="wg-table">
        <thead>
          <tr><th class="wg-item">Agenda item</th><th>What to cover</th><th>What to record in the Dashboard</th></tr>
        </thead>
        <tbody>
          {#each AGENDA as a, i (a.title)}
            <tr>
              <td class="wg-item">{i + 1}. {a.title}</td>
              <td>{a.cover}</td>
              <td>{a.record}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</div>

<style>
  .wg-backdrop { position: fixed; inset: 0; background: var(--overlay-bg); display: flex; align-items: center; justify-content: center; z-index: 2100; padding: 1rem; }
  .wg-modal { background: var(--color-white); border-radius: var(--radius-lg); width: min(64rem, 100%); max-height: 90vh; display: flex; flex-direction: column; box-shadow: var(--shadow-modal); overflow: hidden; }
  .wg-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1rem 1.5rem; border-bottom: 1px solid var(--color-slate-200); }
  .wg-head h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--color-slate-800); }
  .wg-body { padding: 0.5rem 1.5rem 1.25rem; overflow: auto; }
  .wg-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; color: var(--color-slate-700); }
  .wg-table th { text-align: left; padding: 0.625rem 0.75rem 0.625rem 0; font-size: 0.78rem; font-weight: 600; color: var(--color-slate-500); border-bottom: 2px solid var(--color-slate-200); }
  .wg-table td { padding: 0.75rem 0.75rem 0.75rem 0; vertical-align: top; line-height: 1.5; border-bottom: 1px solid var(--color-slate-100); }
  .wg-table .wg-item { width: 14rem; font-weight: 600; color: var(--color-slate-900); }
</style>
