// @ts-nocheck
import { authFetch } from './client.js';

async function json(res, fallback) {
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error || fallback);
  }
  return res.json();
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Whole workbook: { gate: [...], items: [...] } (each item carries its progress `log`)
export async function getWorkbook(projectId) {
  return json(await authFetch(`/api/workbook/projects/${projectId}`), 'Failed to load the workbook');
}

export async function updateGateQuestion(id, fields) {
  return json(await authFetch(`/api/workbook/gate-questions/${id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(fields) }), 'Failed to save');
}

// Add a gate question. Resolves with the whole refreshed list (later questions shift down to make room): { gate: [...] }
export async function createGateQuestion(projectId, question) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/gate-questions`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(question) }), 'Failed to add the gate question');
}

// Remove a gate question. Resolves with the refreshed workbook ({ gate, items }): rows linked to it lose that gate ref.
export async function deleteGateQuestion(id) {
  return json(await authFetch(`/api/workbook/gate-questions/${id}`, { method: 'DELETE' }), 'Failed to delete the gate question');
}

export async function createWorkbookItem(projectId, item) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/items`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(item) }), 'Failed to add');
}

export async function updateWorkbookItem(id, fields) {
  return json(await authFetch(`/api/workbook/items/${id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(fields) }), 'Failed to save');
}

export async function deleteWorkbookItem(id) {
  return json(await authFetch(`/api/workbook/items/${id}`, { method: 'DELETE' }), 'Failed to delete');
}

export async function addWorkbookProgress(itemId, entry) {
  return json(await authFetch(`/api/workbook/items/${itemId}/progress`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(entry) }), 'Failed to add progress');
}

export async function updateWorkbookProgress(id, fields) {
  return json(await authFetch(`/api/workbook/progress/${id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(fields) }), 'Failed to save progress');
}

export async function deleteWorkbookProgress(id) {
  return json(await authFetch(`/api/workbook/progress/${id}`, { method: 'DELETE' }), 'Failed to delete progress');
}

// Open and completed workbook actions, shaped like meeting actions. Give projectIds, or userId for every action that
// person owns on any project. status: 'pending' | 'complete' | null for both.
export async function getWorkbookActions({ projectIds, userId, status } = {}) {
  const qs = new URLSearchParams();
  if (userId) qs.set('user_id', userId);
  else qs.set('project_ids', (projectIds || []).join(','));
  if (status) qs.set('status', status);
  return json(await authFetch(`/api/workbook/actions?${qs}`), 'Failed to load workbook actions');
}

// Notes kept on the workbook page (separate from the main Meeting Notes feature)
export async function listWorkbookNotes(projectId) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/notes`), 'Failed to load notes');
}

export async function getWorkbookNote(id) {
  return json(await authFetch(`/api/workbook/notes/${id}`), 'Failed to load the note');
}

// Read an uploaded file (.docx, .pdf, .txt, .md) into plain text. Nothing is saved.
export async function parseWorkbookFile(projectId, file) {
  const form = new FormData();
  form.append('file', file);
  const url = projectId ? `/api/workbook/projects/${projectId}/notes/parse` : '/api/workbook/notes/parse';
  return json(await authFetch(url, { method: 'POST', body: form }), 'Could not read that file');
}

export async function deleteWorkbookNote(id) {
  return json(await authFetch(`/api/workbook/notes/${id}`, { method: 'DELETE' }), 'Failed to delete the note');
}

// Meeting summary on a saved note. draft writes one (nothing is stored); save keeps the edited HTML on the note.
// style is 'brief' or 'detailed'; applied is the list of changes just recorded, so the summary agrees with them.
export async function draftWorkbookNoteSummary(noteId, { style, applied }) {
  return json(await authFetch(`/api/workbook/notes/${noteId}/summary`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ style, applied: applied || [] }),
  }), 'Failed to write the summary');
}

export async function saveWorkbookNoteSummary(noteId, { html, style }) {
  return json(await authFetch(`/api/workbook/notes/${noteId}/summary`, {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ html, style }),
  }), 'Failed to save the summary');
}

// Multi-project, nothing ticked: which projects were talked about. Resolves { projects: [{ id, heard_as, sure }] }.
export async function findWorkbookProjects({ text, agenda }) {
  return json(await authFetch('/api/workbook/split/projects', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ text, agenda }),
  }), 'Failed to find the projects');
}

// Multi-project: split a transcript into blocks by project. Resolves { blocks: [{ units, projects, topic, sure }] }.
export async function splitWorkbookTranscript({ text, agenda, projectIds }) {
  return json(await authFetch('/api/workbook/split', {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ text, agenda, project_ids: projectIds }),
  }), 'Failed to split the transcript');
}

// Add advancement: draft proposals from a note (nothing is saved), then apply the ticked ones.
export async function suggestWorkbookAdvancement(projectId, { text, noteId, date, source }) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/advancements/suggest`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ text, note_id: noteId || null, date, source }),
  }), 'Failed to draft suggestions');
}

// Status report: the AI writes the management summary and rewords the achieved items from the lists worked out on the
// page. `achieved` is [{ title, status, update }]; `outstanding` and `issues` are [{ title }]. Resolves
// { summary, achieved, outstanding, issues }, each list reworded one line per item, or [] to keep the page's own wording.
export async function draftStatusSummary(projectId, { periodStart, periodEnd, achieved, outstanding, issues }) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/status-summary`, {
    method: 'POST', headers: JSON_HEADERS,
    body: JSON.stringify({ period_start: periodStart, period_end: periodEnd, achieved, outstanding, issues }),
  }), 'Failed to write the summary');
}

// saveNote: keep a copy of the notes on the workbook, stored now that the changes are applied (never when only drafting).
export async function applyWorkbookAdvancement(projectId, { ops, date, source, summary, noteId, saveNote, noteText, noteTitle }) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/advancements/apply`, {
    method: 'POST', headers: JSON_HEADERS,
    body: JSON.stringify({ ops, date, source, summary, note_id: noteId || null, save_note: !!saveNote, note_text: saveNote ? noteText : undefined, note_title: saveNote ? noteTitle : undefined }),
  }), 'Failed to apply');
}

// Saved status reports. The list carries no report text (just period, rating, last saved and last sent); getStatusReport
// returns one with its `data`. saveStatusReport creates a report, or updates it when `id` is given.
export async function listStatusReports(projectId) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/status-reports`), 'Failed to load the saved reports');
}

export async function getStatusReport(id) {
  return json(await authFetch(`/api/workbook/status-reports/${id}`), 'Failed to load the report');
}

export async function saveStatusReport(projectId, { id, data }) {
  return json(await authFetch(`/api/workbook/projects/${projectId}/status-reports`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ id: id || null, data }),
  }), 'Failed to save the report');
}

// Record that a report was sent (sentOn as YYYY-MM-DD, default now) and to whom, or pass sent: false to clear it.
export async function markStatusReportSent(id, opts) {
  const { sent = true, sentOn, sentTo } = opts || {};
  return json(await authFetch(`/api/workbook/status-reports/${id}/sent`, {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ sent, sent_on: sentOn || null, sent_to: sentTo || '' }),
  }), 'Failed to update the report');
}

export async function deleteStatusReport(id) {
  return json(await authFetch(`/api/workbook/status-reports/${id}`, { method: 'DELETE' }), 'Failed to delete the report');
}
