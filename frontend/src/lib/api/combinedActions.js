// @ts-nocheck
// Actions shown on the overview and profile pages: meeting actions and Project Workbook actions in one list.
// Workbook rows arrive already shaped like meeting actions, with source: 'workbook'.
import { getMeetingActions } from './meetingNotes.js';
import { getActionsForUser } from './userProfiles.js';
import { getWorkbookActions } from './workbook.js';

const byDueDate = (a, b) => String(a.due_date || '9999').slice(0, 10).localeCompare(String(b.due_date || '9999').slice(0, 10));

// A workbook failure leaves the meeting actions on screen rather than blanking the list.
const workbookRows = opts => getWorkbookActions(opts).catch(err => {
  console.error('Failed to load workbook actions:', err);
  return [];
});

// mineUserId: every action assigned to that person, on any project. Otherwise every action on `projects`.
// restrict: with mineUserId, keep only those on `projects` (the profile page's project selection).
export async function loadCombinedActions({ projects = [], mineUserId = null, restrict = false, status = null }) {
  const ids = projects.map(p => p.id);
  const names = new Map(projects.map(p => [p.id, p.project_name]));
  let rows;
  if (mineUserId) {
    const [meeting, workbook] = await Promise.all([
      getActionsForUser(mineUserId, status),
      workbookRows({ userId: mineUserId, status }),
    ]);
    rows = [...meeting, ...workbook];
    if (restrict) rows = rows.filter(r => names.has(r.project_id));
  } else {
    if (!ids.length) return [];
    const [meeting, workbook] = await Promise.all([
      Promise.all(projects.map(async p => (await getMeetingActions(p.id, status)).map(r => ({ ...r, project_name: p.project_name })))),
      workbookRows({ projectIds: ids, status }),
    ]);
    rows = [...meeting.flat(), ...workbook];
  }
  return rows.sort(byDueDate);
}
