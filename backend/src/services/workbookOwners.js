// Who a workbook owner means. The owner is free text ("Josh Rogers", "Josh", "Josh / Sam", "All TRP", a client's
// name), so it is matched to accounts when read: a full name, or a first name only one account has. Anything else,
// including a first name two people share, is left unmatched.
// "All team" means the people on that project (Director, Lead, Manager); "All TRP" means everyone.
const clean = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const PROJECT_TEAM_WORDS = ['all team', 'team', 'whole team', 'project team', 'all project team', 'all', 'everyone'];

// The accounts on a project: the linked account for each role, or the typed name where no account is linked.
export function projectTeamIds(project, users) {
  return ['project_director', 'project_lead', 'project_manager'].flatMap(role => {
    if (project[`${role}_user_id`]) return [String(project[`${role}_user_id`])];
    return users.filter(u => clean(project[role]) && clean(u.display_name) === clean(project[role])).map(u => String(u.id));
  });
}

export function ownerUserIds(owner, users, teamIds = []) {
  const ids = new Set();
  for (const part of String(owner || '').split(/\/|,|&|\+|\band\b/i).map(clean).filter(Boolean)) {
    if (part === 'all trp') {
      users.forEach(u => ids.add(String(u.id)));
      continue;
    }
    if (PROJECT_TEAM_WORDS.includes(part)) {
      teamIds.forEach(id => ids.add(id));
      continue;
    }
    let found = users.filter(u => clean(u.display_name) === part);
    if (!found.length) found = users.filter(u => clean(u.display_name).split(' ')[0] === part);
    if (found.length === 1) ids.add(String(found[0].id));
  }
  return [...ids];
}
