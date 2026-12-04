// Add advancement's suggestions as data: building them from the AI's reply, grouping them, and turning the ticked
// ones into the operations the apply endpoint takes. No UI here.
import { STATUSES } from './workbookUtils.js';

export const itemLabel = (i, refs) => `${refs[i.id] || ''} · ${i.subject}`.trim();

// A new risk, action or issue needs a priority from the person applying. Decisions have none.
export const needsPriority = p => p.kind === 'new' && p.data.type !== 'decision';
export const hasPriority = p => [1, 2, 3].includes(Number(p.edit.priority));

// Each proposal keeps an `edit` object with the values that will be applied, starting from what the AI suggested
// (or the row's current value where it suggested nothing), plus `sugg` flags for what the AI actually proposed.
export function buildProposals(raw, { gate, items, refs, gateWord }) {
  const out = [];
  for (const u of raw.updates) {
    if (u.kind === 'gate') {
      const g = gate.find(x => x.id === u.gate_id);
      if (g) out.push({ kind: 'gate', g, label: `${gateWord} ${g.ref} ·${g.question.length > 70 ? g.question.slice(0, 70) + '…' : g.question}`, edit: { note: u.note || '', score: g.score }, sugg: {}, reason: u.reason, quote: u.quote, on: true });
    } else {
      const it = items.find(x => x.id === u.item_id);
      if (it) out.push({
        kind: 'item', it, label: itemLabel(it, refs),
        edit: { note: u.note || '', status: u.status ?? it.status, target: u.target ?? it.target ?? '', owner: u.owner ?? it.owner ?? '' },
        sugg: { status: !!u.status, target: !!u.target, owner: !!u.owner }, targetBasis: u.target_basis,
        reason: u.reason, quote: u.quote, on: true,
      });
    }
  }
  for (const n of raw.new) {
    out.push({
      kind: 'new', data: n,
      edit: {
        subject: n.subject, text: n.text || '', owner: n.owner || '', priority: '', target: n.target || '',
        parent_id: n.parent_id ? String(n.parent_id) : '', gate_refs: (n.gate_refs || []).join(', '),
      },
      sugg: { target: !!n.target }, targetBasis: n.target_basis, reason: n.reason, quote: n.quote, on: true,
    });
  }
  for (const l of raw.links) {
    const it = items.find(x => x.id === l.item_id);
    if (it) out.push({ kind: 'link', it, label: itemLabel(it, refs), patch: l.patch, edit: {}, sugg: {}, reason: l.reason, quote: l.quote, on: true });
  }
  for (const d of raw.key_dates || []) {
    out.push({ kind: 'date', data: d, edit: { title: d.title, date: d.date }, sugg: {}, reason: d.reason, quote: d.quote, on: true });
  }
  return out;
}

// Grouped by the kind of row each suggestion is about; within a group, updates come first, then new rows, then links.
const KIND_RANK = { gate: 0, item: 0, new: 1, link: 2, date: 0 };
const typeOf = p => (p.kind === 'date' ? 'date' : p.kind === 'gate' ? 'gate' : p.kind === 'new' ? p.data.type : p.it.type);

export function groupProposals(proposals, gateTitle) {
  if (!proposals) return [];
  const titles = [['gate', gateTitle], ['risk', 'Risks and opportunities'], ['action', 'Actions'], ['issue', 'Issues'], ['decision', 'Decisions'], ['date', 'Project key dates']];
  return titles.map(([type, title]) => ({
    type,
    title,
    rows: proposals.map((p, i) => ({ p, i })).filter(x => typeOf(x.p) === type).sort((a, b) => KIND_RANK[a.p.kind] - KIND_RANK[b.p.kind] || a.i - b.i),
  })).filter(g => g.rows.length);
}

// "3.8, 4.1" or "G2 3.8" typed in the Gate ref box: split on spaces, commas and semicolons, dropping a leading G2.
const parseRefs = s => String(s || '').split(/[\s,;]+/).map(r => r.replace(/^G\d\s*/i, '')).filter(Boolean);

// The operation to send for a ticked proposal, or null when there is nothing to change.
function opFor(p) {
  const e = p.edit;
  if (p.kind === 'date') return (e.title || '').trim() && e.date ? { op: 'key_date', title: e.title.trim(), date: e.date } : null;
  if (p.kind === 'item') {
    const note = (e.note || '').trim();
    const status = p.it.type !== 'decision' && STATUSES.includes(e.status) && e.status !== p.it.status ? e.status : undefined;
    const target = p.it.type !== 'decision' && e.target && e.target !== (p.it.target || '') ? e.target : undefined;
    const owner = (e.owner || '').trim() && (e.owner || '').trim() !== (p.it.owner || '') ? e.owner.trim() : undefined;
    if (!note && !status && !target && !owner) return null;
    return { op: 'item_update', item_id: p.it.id, note, status, target, owner };
  }
  if (p.kind === 'gate') {
    const note = (e.note || '').trim();
    const score = Number(e.score) !== p.g.score ? Number(e.score) : undefined;
    if (!note && score === undefined) return null;
    return { op: 'gate_update', gate_id: p.g.id, note, score };
  }
  if (p.kind === 'new') {
    if (!(e.subject || '').trim()) return null;
    return { op: 'new_item', data: { type: p.data.type, subject: e.subject.trim(), text: (e.text || '').trim(), owner: (e.owner || '').trim(), priority: Number(e.priority), target: e.target || '', gate_refs: parseRefs(e.gate_refs), parent_id: e.parent_id ? parseInt(e.parent_id, 10) : null } };
  }
  return { op: 'link', item_id: p.it.id, patch: p.patch };
}

// One line per applied change, so the summary agrees with what was recorded in the workbook.
function describe(p) {
  const e = p.edit;
  if (p.kind === 'new') return `New ${p.data.type}: ${e.subject}${(e.owner || '').trim() ? ` (owner ${e.owner.trim()})` : ''}${e.target ? `, target ${e.target}` : ''}`;
  if (p.kind === 'item') return `Updated ${p.it.type} ${p.label}${(e.note || '').trim() ? `: ${e.note.trim()}` : ''}${e.status !== p.it.status ? ` (now ${e.status})` : ''}`;
  if (p.kind === 'date') return `Key date added: ${e.title} on ${e.date}`;
  if (p.kind === 'gate') return `${p.label}${(e.note || '').trim() ? `: ${e.note.trim()}` : ''}`;
  return '';
}

// Names of the ticked new rows that still have no priority.
export const missingPriorities = proposals =>
  proposals.filter(p => p.on && needsPriority(p) && !hasPriority(p)).map(p => `${p.edit.subject || p.data.subject} (${p.data.type})`);

// What applying the ticked suggestions would send, with unset priorities saved as 2 (Medium), plus one line per change.
export function applyPlan(proposals) {
  const chosen = proposals.filter(p => p.on).map(p => ({ p, op: opFor(p) })).filter(x => x.op);
  for (const { op } of chosen) {
    if (op.op === 'new_item' && op.data.type !== 'decision' && ![1, 2, 3].includes(Number(op.data.priority))) op.data.priority = 2;
  }
  return { ops: chosen.map(x => x.op), lines: chosen.map(x => describe(x.p)).filter(Boolean) };
}
