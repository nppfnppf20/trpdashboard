import { callClaude, noEmDash } from './llm.shared.js';

// ─────────────────────────────────────────────────────────────────────────────
// Multi-project workbook: split one meeting transcript by project.
//
// The transcript is cut into numbered units here, and the model only answers with
// ranges of unit numbers. The text of each block is then rebuilt from the units,
// so it is always the exact original wording and nothing can be lost or invented.
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_SPLIT_CHARS = 200000;
const LONG_LINE = 600;
const CHUNK = 350;

// One unit per line. A very long line (a transcript pasted as one block) is cut between sentences.
export function toUnits(text) {
  const units = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length <= LONG_LINE) { units.push(line); continue; }
    let buf = '';
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      if (buf && buf.length + sentence.length > CHUNK) { units.push(buf); buf = ''; }
      buf = buf ? `${buf} ${sentence}` : sentence;
    }
    if (buf) units.push(buf);
  }
  return units;
}

const SPLIT_PROMPT = `You split the transcript or notes of one meeting at a UK planning consultancy by project. The team often covers several projects in one meeting.

You get the projects to look for (with details that help recognise them), an agenda if one was given, and the transcript as numbered lines.

Rules:
- Return consecutive ranges of line numbers that cover the whole transcript, in order, with no gaps and no overlaps.
- Start a new range wherever the project being discussed changes.
- "projects" lists the project ids the range is about. Use more than one id only when what is said genuinely applies to each of them, for example one task covering two sites.
- Use an empty "projects" list for general talk that belongs to none of the listed projects: greetings, other work, team admin.
- A project is usually named out loud when the team moves on to it. Follow the conversation: lines after that stay with it until the subject changes, even when it is not named again.
- The team tries to take one project at a time, but they can jump back to an earlier one, sometimes for only a line or two.
- If a short remark does not name a project and could belong to another one, set "sure" to false for it.
- If you cannot tell which project a range is about, do not guess. Give an empty "projects" list and set "sure" to false.
- Set "sure" to false for any range where you had real doubt.
- "topic" is a few words saying what the range is about. No em dashes.

Reply with only JSON, no commentary:
{"segments":[{"from":1,"to":14,"projects":[12],"topic":"Access route","sure":true}]}`;

function extractJson(raw) {
  const text = String(raw || '').trim();
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first === -1 || last <= first) return null;
  try { return JSON.parse(text.slice(first, last + 1)); } catch { return null; }
}

const DETECT_PROMPT = `You find which of a UK planning consultancy's projects were talked about in one meeting.

You get the full project list (one per line, with details that help recognise each), an agenda if one was given, and the transcript or notes.

Rules:
- Return only projects from the list that were actually discussed, in the order first discussed. Never invent a project or an id.
- People often use a short name, a place, a client or the technology instead of the full project name. Match on those only when they point to one project.
- A client or council name alone is not enough if several projects share it. In that case include each likely one with "sure" false.
- "heard_as" is the few words from the transcript or agenda that point to the project, copied exactly.
- Set "sure" to false whenever you had real doubt, including a project mentioned only in passing.

Reply with only JSON, no commentary:
{"projects":[{"id":12,"heard_as":"the Meadow Lane solar site","sure":true}]}`;

// Which of the listed projects the meeting covered. Ids that are not on the list are dropped.
export async function detectProjects({ text, agenda, projects }) {
  const content = `PROJECT LIST:
${projects.map(p => JSON.stringify(p)).join('\n')}

AGENDA:
${String(agenda || '').slice(0, 5000) || 'none given'}

TRANSCRIPT:
${String(text || '')}`;

  const raw = await callClaude(DETECT_PROMPT, content, undefined, 3000);
  const parsed = extractJson(raw);
  if (!parsed || !Array.isArray(parsed.projects)) throw new Error('Could not work out the projects. Tick them yourself, or try again.');
  const known = new Set(projects.map(p => p.id));
  const seen = new Set();
  return parsed.projects
    .map(p => ({ id: Number(p.id), heard_as: String(p.heard_as || '').slice(0, 160), sure: p.sure !== false }))
    .filter(p => known.has(p.id) && !seen.has(p.id) && seen.add(p.id));
}

// Turn the model's ranges into blocks that cover every unit exactly once. Overlaps go to the earlier range, gaps
// become unassigned blocks marked unsure, and project ids that were not offered are dropped.
export function toBlocks(units, segments, projectIds) {
  const known = new Set(projectIds);
  const sorted = (Array.isArray(segments) ? segments : [])
    .map(s => ({ ...s, from: parseInt(s.from, 10), to: parseInt(s.to, 10) }))
    .filter(s => Number.isInteger(s.from) && Number.isInteger(s.to) && s.to >= s.from)
    .sort((a, b) => a.from - b.from);

  const blocks = [];
  let next = 1;
  const add = (from, to, projects, topic, sure) => blocks.push({ units: units.slice(from - 1, to), projects, topic, sure });
  for (const s of sorted) {
    const from = Math.max(s.from, next);
    const to = Math.min(s.to, units.length);
    if (to < from) continue;
    if (from > next) add(next, from - 1, [], '', false);
    const projects = [...new Set((Array.isArray(s.projects) ? s.projects : []).map(Number))].filter(id => known.has(id));
    add(from, to, projects, noEmDash(String(s.topic || '').slice(0, 120)), s.sure !== false);
    next = to + 1;
  }
  if (next <= units.length) add(next, units.length, [], '', false);
  return blocks;
}

export async function splitTranscript({ text, agenda, projects }) {
  const units = toUnits(text);
  const list = projects.map(p => JSON.stringify(p)).join('\n');
  const content = `PROJECTS:
${list}

AGENDA:
${String(agenda || '').slice(0, 5000) || 'none given'}

TRANSCRIPT (${units.length} lines):
${units.map((u, i) => `[${i + 1}] ${u}`).join('\n')}`;

  const raw = await callClaude(SPLIT_PROMPT, content, undefined, 8000);
  const parsed = extractJson(raw);
  if (!parsed || !Array.isArray(parsed.segments)) throw new Error('Could not read the split. Try again, or use a shorter transcript.');
  return toBlocks(units, parsed.segments, projects.map(p => p.id));
}
