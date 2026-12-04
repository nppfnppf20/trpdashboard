// @ts-nocheck
// Who is on what, from each project's Director, Lead and Manager. Used by the Projects page's People view and the
// workbook viewer. People are matched by name, so a project saved with the account link and one with only the typed
// name still count as the same person.
const ROLES = [['Director', 'project_director'], ['Lead', 'project_lead'], ['Manager', 'project_manager']];
// Dummy-data projects left out so their made-up people do not appear. Matched on the project name.
const HIDDEN_PROJECTS = ['kirkby moor solar farm'];
const TONES = ['info', 'success', 'purple', 'orange', 'indigo', 'warning'];

export const nameKey = name => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();

// Resolves { people: [{ key, name, tone, initials }], rows: [{ project, team: Map(key -> [roles]) }] }, both sorted.
export function buildProjectPeople(list) {
  const people = new Map();
  const rows = list.filter(p => !HIDDEN_PROJECTS.includes(nameKey(p.project_name))).map(project => {
    const team = new Map();
    for (const [role, field] of ROLES) {
      const name = String(project[field] || '').trim();
      if (!name) continue;
      const key = nameKey(name);
      if (!people.has(key)) people.set(key, { key, name });
      team.set(key, [...(team.get(key) || []), role]);
    }
    return { project, team };
  });
  const sorted = [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
    .map((p, i) => ({ ...p, tone: TONES[i % TONES.length], initials: p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() }));
  rows.sort((a, b) => String(a.project.project_name).localeCompare(String(b.project.project_name)));
  return { people: sorted, rows };
}
