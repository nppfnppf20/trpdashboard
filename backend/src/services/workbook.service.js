import { callClaude, ANTI_AI_SLOP_BLOCK, noEmDash } from './llm.shared.js';

// ─────────────────────────────────────────────────────────────────────────────
// Project Workbook: suggest updates to the workbook from pasted notes.
//
// The model is given the workbook's current rows and one set of notes, and
// returns proposals only: nothing is written here. The controller checks every
// id against the project's own rows before anything reaches the client, and
// the client applies the ticked proposals through the apply endpoint.
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You maintain a project-management workbook for a UK planning consultancy. It holds stage-gate questions (each has a score that only the team sets), risks, actions, issues and decisions for one planning project.

You are given the workbook's current state as JSON, then notes from a meeting, email, call or site visit. Propose changes to the workbook that the notes clearly support.

Rules:
- Never invent facts, dates, owners or scores. Leave a field out if the notes do not say.
- Prefer updating an existing row over creating a new one. Only create a row for something genuinely not covered by an existing row.
- "note" is one or two plain sentences saying what happened or was agreed, written in the team's own voice, with no date (the date is added for you). No em dashes.
- Use an existing owner name where one fits.
- Look for decisions as a separate pass over the whole notes, after you have dealt with actions and updates. A decision is something the people in the notes settled: a choice made between options, an approach agreed, an approval or sign-off given, or something confirmed ("we'll go with", "agreed", "let's do it that way", "the client confirmed", "happy to proceed", "we've decided"). Propose each one as a new row with type "decision", the choice itself as the subject (for example "Use the revised access route"), and in "text" who agreed it or why only if the notes say. A decision usually has an action after it: propose both, never one in place of the other. Do not file a decision as an update to an existing row, unless an existing decision row already records the same decision. A suggestion nobody accepted, an open question, or "we should consider" is not a decision.
- Decisions are things agreed or decided in the notes. Issues are problems that have already happened. Risks are things that might happen. Actions are tasks someone must do.
- Never propose a score for a gate question. For gate questions you may only add a short "note" for the comments column.
- Only propose a link when the notes make the relationship clear: "parent_id" puts an action under a risk, or an issue under an action or risk. "add_gate_refs" attaches an item to gate questions.
- "quote" is a short phrase copied from the notes that supports the proposal.
- Dates are YYYY-MM-DD.
- Never propose a priority for a new row. Leave "priority" out entirely; the person reviewing sets it.
- Only set a "target" date when the notes mention a date or time for that specific item. It can be exact ("22 October") or relative ("next week", "by Friday", "end of the month"); work out the real YYYY-MM-DD from the note date given. Never guess a date, never take it from the date of the next meeting or anything not tied to that item, and never move a date just because other things moved.
- Whenever you set a "target", also return "target_basis": the exact words copied from the notes that gave the date, for example "by next Friday". If the notes give no date for the item, leave out both "target" and "target_basis". An item with no date mentioned keeps the date it already has.
- "key_dates" are dates that matter to the project as a whole and go on its programme: for example a report expected by a date, planning committee, a target submission, the end of a consultation, a determination date or a site visit. They are separate from the target date of an action: if the date is only when someone must finish a task, put it on that action and not here. Only include a specific date that is still to come, with "basis" set to the exact words copied from the notes that gave it. Never guess from vague wording ("in a few weeks"). Do not repeat a date already listed under EXISTING KEY DATES unless the notes say it has moved. Keep "title" short, for example "Planning committee" or "Ecology report expected".
- If the notes contain nothing relevant, return empty arrays.

Reply with only JSON of this shape, no commentary:
{"summary":"one sentence on what the notes changed",
 "updates":[
   {"kind":"item","id":<item id>,"note":"...","status":"not started|in progress|completed","target":"YYYY-MM-DD","target_basis":"words from the notes","owner":"...","reason":"short why","quote":"..."},
   {"kind":"gate","gate_ref":"3.8","note":"...","reason":"...","quote":"..."}],
 "new":[{"type":"action|risk|issue|decision","subject":"short title","text":"full wording","owner":"","target":"","target_basis":"","gate_refs":["3.8"],"parent_id":<existing risk id for an action, existing action or risk id for an issue, or null>,"reason":"...","quote":"..."}],
 "links":[{"item_id":<item id>,"parent_id":<id or null>,"add_gate_refs":["3.7"],"reason":"...","quote":"..."}],
 "key_dates":[{"title":"...","date":"YYYY-MM-DD","basis":"words from the notes","reason":"short why","quote":"..."}]}
Omit optional keys you are not changing.`;

// ─────────────────────────────────────────────────────────────────────────────
// Status report: the management summary paragraph.
//
// The model only restates the lists it is given. It never rates anything: RAG ratings, trends and risk judgements
// are the team's, so the prompt forbids them.
// ─────────────────────────────────────────────────────────────────────────────

const SUMMARY_PROMPT = `You write parts of a client project status report for a UK planning consultancy. You get, for one reporting period: the activities achieved, the tasks still outstanding, and the open issues. You return a management summary paragraph and each of the three lists reworded so it reads properly in a report.

Use common sense about who reads this. The report goes to the client and others who were NOT in the meeting or conversation a task came from, and it is read later. Task and issue titles are written by the team for themselves and often lean on that context: "following this meeting", "after the call", "as discussed", "today", "tomorrow", "next week", "see above", "we", "our", "this". Remove or reword anything that only makes sense inside that conversation, so every line stands on its own. Never guess what such a reference meant, and never put in a meeting name, person or date that was not given. Example: "Review dashboard structure with critical eye following this meeting" becomes "Dashboard structure reviewed" when it is achieved, and "Review dashboard structure critically" when it is outstanding.

The input is JSON. "achieved" items are {"title","status","update"}; "outstanding" and "issues" items are {"title"}. A title is a task or problem name written as an instruction or a note, for example "Share meeting transcript with Josh Rogers". "update" is the latest progress note, if any.

Reword each list. Return exactly one line per input item, in the same order and the same count:
- "achieved": past tense, saying what happened, with the thing that was done first where it reads naturally. "Share meeting transcript with Josh Rogers" (completed) becomes "Meeting transcript shared with Josh Rogers". "Draft site comparison" becomes "Site comparison drafted". Never tack "completed" onto the end. If status is "completed", say it was done. If it is not completed, say only the progress the update states and never say it was finished. If the update gives the outcome, fold it into the one line.
- "outstanding": still to do. Keep it as a task, an instruction or a plain noun phrase, cleaned up as above. Not past tense.
- "issues": a plain statement of the problem, cleaned up as above.
- Keep names of people, sites, documents and places exactly as written. Sentence case, no trailing full stop. Do not add dates, owners or any fact that is not in the item.

The management summary (the "summary" string):
- One short paragraph, three to five sentences, telling the client what has happened and what is still outstanding. It must make sense to someone who was not in any of the meetings.
- Outstanding tasks are written as instructions. Refer to them in natural wording as still to do.
- Use only the facts given. Never invent activities, dates, names, causes, reasons or progress.
- Do not rate or judge. No red, amber or green, no "on track", "at risk", "delayed" or "behind", no forecasts and no reassurance.
- Do not mention risks or budget. Mention an issue only if one is listed, in plain words.
- Group related items rather than reading the lists back one by one. Plain English, no bullet points, no headings, no em dashes. If a list is empty, say nothing about it.

Reply with only JSON: {"summary":"...","achieved":["..."],"outstanding":["..."],"issues":["..."]}`;

export async function writeStatusSummary({ periodStart, periodEnd, achieved, outstanding, issues }) {
  const content = `REPORTING PERIOD: ${periodStart || 'not given'} to ${periodEnd || 'not given'}

${JSON.stringify({ achieved, outstanding, issues })}`;

  const raw = await callClaude(SUMMARY_PROMPT + ANTI_AI_SLOP_BLOCK, content, undefined, 2500);
  const parsed = extractJson(raw);
  const summary = noEmDash(String(parsed?.summary || '').trim());
  if (!summary) throw new Error('The summary came back empty. Try again.');
  // A reworded list is only used when it has exactly one line per input item; otherwise the page keeps its own wording.
  const same = (got, sent) => {
    if (!Array.isArray(got) || got.length !== sent.length) return [];
    const lines = got.map(x => noEmDash(String(x || '').trim()));
    return lines.every(Boolean) ? lines : [];
  };
  return {
    summary,
    achieved: same(parsed.achieved, achieved),
    outstanding: same(parsed.outstanding, outstanding),
    issues: same(parsed.issues, issues),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Meeting summary: written after Add advancement has been applied, from the saved note.
// Only restates what the notes say. It never rates or judges the project.
// ─────────────────────────────────────────────────────────────────────────────

const MEETING_SUMMARY_PROMPT = `You write a meeting summary for a UK planning consultancy's project file. You get the notes or transcript of one meeting, call or email, and sometimes a list of the changes the team has already recorded from it.

Rules:
- Use only what is in the notes. Never invent attendees, dates, names, figures, decisions or reasons. If something is unclear, leave it out.
- Write it so that someone who was not there can follow it later. Plain English, no em dashes, no filler. Say what was discussed and agreed, not who said what when.
- Group by topic, not in the order people spoke. Merge anything repeated.
- Finish with a "Decisions" section and an "Actions" section, each only if the notes contain any. List an action with its owner and date only where the notes give them. If a list of recorded changes is given, keep the summary consistent with it. Do not mention that changes were recorded or that a workbook exists.
- Do not rate or judge the project: no red, amber or green, no "on track" or "at risk".

Output an HTML fragment only: no code fences, no <html> or <body>, no title at the top. Use only <h2>, <h3>, <p>, <ul>, <li> and <strong>.`;

export async function writeMeetingSummary({ noteText, noteDate, source, style, applied }) {
  const detailed = style === 'detailed';
  const length = detailed
    ? 'LENGTH: Detailed, two to three pages. Give each topic its full context.'
    : 'LENGTH: Brief, about one page. A two or three sentence overview, then short bullet points under topic headings.';
  const recorded = Array.isArray(applied) && applied.length
    ? `\n\nCHANGES ALREADY RECORDED FROM THESE NOTES:\n${applied.map(a => `- ${a}`).join('\n')}`
    : '';
  const content = `${length}\n\nNOTE DATE: ${noteDate || 'not given'}\nSOURCE: ${source || 'Meeting notes'}${recorded}\n\nNOTES:\n${String(noteText || '').slice(0, 80000)}`;

  const raw = await callClaude(MEETING_SUMMARY_PROMPT + ANTI_AI_SLOP_BLOCK, content, undefined, detailed ? 6000 : 3000);
  let html = String(raw || '').trim().replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  html = noEmDash(html);
  if (!html) throw new Error('The summary came back empty. Try again.');
  return html;
}

function extractJson(raw) {
  const text = String(raw || '').trim();
  try { return JSON.parse(text); } catch { /* fall through */ }
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* fall through */ } }
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) { try { return JSON.parse(text.slice(first, last + 1)); } catch { /* fall through */ } }
  return null;
}

export async function suggestWorkbookUpdates({ noteText, noteDate, source, gate, items, owners, keyDates = [] }) {
  const state = {
    gate: gate.map(g => ({ gate_ref: g.ref, question: g.question, owner: g.owner, score: g.score, comment: (g.comment || '').slice(0, 150) })),
    items: items.map(i => ({
      id: i.id, type: i.type, subject: i.subject, text: (i.text || '').slice(0, 220), owner: i.owner, status: i.status,
      target: i.target, priority: i.priority, gate_refs: i.gate_refs, parent_id: i.parent_id,
      progress: (i.log || []).slice(-3).map(e => `${e.date}: ${e.text}`.slice(0, 200)),
    })),
  };

  const content = `TODAY'S DATE: ${new Date().toISOString().slice(0, 10)}
EXISTING OWNER NAMES: ${owners.join(', ') || 'none yet'}

EXISTING KEY DATES: ${keyDates.map(d => `${d.date} ${d.title}`).join('; ') || 'none yet'}

CURRENT WORKBOOK STATE:
${JSON.stringify(state)}

NEW ${String(source || 'notes').toUpperCase()} DATED ${noteDate}:
${String(noteText || '').slice(0, 80000)}`;

  const raw = await callClaude(SYSTEM_PROMPT + ANTI_AI_SLOP_BLOCK, content, undefined, 8000);
  const parsed = extractJson(raw);
  if (!parsed || typeof parsed !== 'object') throw new Error('Could not read the suggestions. Try again, or paste less text.');

  const clean = v => (typeof v === 'string' ? noEmDash(v) : v);
  const arr = v => (Array.isArray(v) ? v : []);
  return {
    summary: clean(String(parsed.summary || '')),
    updates: arr(parsed.updates).map(u => ({ ...u, note: clean(u.note), reason: clean(u.reason) })),
    new: arr(parsed.new).map(n => ({ ...n, subject: clean(n.subject), text: clean(n.text), reason: clean(n.reason) })),
    links: arr(parsed.links).map(l => ({ ...l, reason: clean(l.reason) })),
    key_dates: arr(parsed.key_dates).map(d => ({ ...d, title: clean(d.title), reason: clean(d.reason) })),
  };
}
