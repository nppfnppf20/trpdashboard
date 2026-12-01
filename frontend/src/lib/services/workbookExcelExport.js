// @ts-nocheck
// Project Workbook to Excel: one sheet per tab (Stage gate, Risks and opps, Actions, Issues, Decisions), with the same
// columns as the on-screen tables. Built as a plain .xlsx with PizZip (already used for the Word templates), so no
// spreadsheet library is needed. Dates are real Excel dates, so they sort and filter properly.

import PizZip from 'pizzip';
import fileSaver from 'file-saver';
import { buildExportFilename } from './exportFilename.js';
import { get } from 'svelte/store';
import { isOpen, sortedLog, linkCounts } from '../components/workbook/workbookUtils.js';
import { terms } from '../components/workbook/workbookTerms.js';

const { saveAs } = fileSaver;

const esc = s => String(s ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')   // control characters are not allowed in XML
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const colName = n => { let s = ''; for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

// Cell kinds. A plain string or number is written as is; { date } is an Excel date; { mid } is centred.
const isoToSerial = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null;
};

// Style ids from STYLES_XML below: 0 text, 1 header, 2 date, 3 centred.
function cellXml(ref, v, style) {
  if (v && typeof v === 'object' && 'date' in v) {
    const n = isoToSerial(v.date);
    return n == null ? `<c r="${ref}" s="2"/>` : `<c r="${ref}" s="2"><v>${n}</v></c>`;
  }
  if (typeof v === 'number') return `<c r="${ref}" s="${style}"><v>${v}</v></c>`;
  const text = String(v ?? '');
  if (!text) return `<c r="${ref}" s="${style}"/>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
}

// sheet = { name, columns: [{ title, width, kind? }], rows: [[...cells]] }
function sheetXml(sheet) {
  const lastCol = colName(sheet.columns.length - 1);
  const lastRow = sheet.rows.length + 1;
  const cols = sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('');
  const head = `<row r="1" ht="22" customHeight="1">${sheet.columns.map((c, i) => cellXml(`${colName(i)}1`, c.title, 1)).join('')}</row>`;
  const body = sheet.rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, ci) => cellXml(`${colName(ci)}${ri + 2}`, v, sheet.columns[ci].kind === 'mid' ? 3 : 0)).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${head}${body}</sheetData><autoFilter ref="A1:${lastCol}${lastRow}"/></worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="d mmm yy"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ── Sheet contents ───────────────────────────────────────────────────────────

const links = (gate, items, kind, id) => linkCounts(gate, items, kind, id).map(c => c.label).join(', ');
const gateRefs = i => (i.gate_refs || []).join(', ');
const statusText = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

// Open rows first, then completed, each in the workbook's own order (as on screen).
function ordered(items, type) {
  const all = items.filter(i => i.type === type).sort((a, b) => a.seq - b.seq);
  return type === 'decision' ? all : [...all.filter(isOpen), ...all.filter(i => !isOpen(i))];
}

function sheetsFor(gate, items, refs) {
  const W = get(terms);   // "Stage gate" or "Subject", as chosen on the workbook page
  const parentOf = i => { const p = items.find(x => x.id === i.parent_id); return p ? `${refs[p.id] || ''} ${p.subject}`.trim() : ''; };
  const progress = i => sortedLog(i).map(e => `${e.date}: ${e.text}`).join('\n');

  const gateSheet = {
    name: W.tab,
    columns: [
      { title: 'Ref', width: 8 }, { title: 'Section', width: 26 }, { title: W.One, width: 60 }, { title: 'Responsible', width: 16 },
      { title: 'Score (0 to 5)', width: 10, kind: 'mid' }, { title: 'Comments / evidence', width: 60 }, { title: 'Linked with', width: 28 },
    ],
    rows: gate.slice().sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      .map(g => [g.ref, `${g.section}. ${g.section_title}`, g.question, g.owner, g.score, g.comment, links(gate, items, 'gate', g.id)]),
  };

  const itemSheet = (name, type, labels, extra) => ({
    name,
    columns: [
      { title: 'Ref', width: 11 }, { title: 'Subject', width: 30 }, { title: labels.text, width: 50 },
      { title: type === 'decision' ? 'Decision date' : 'Raised', width: 12 },
      ...(type !== 'decision' ? [{ title: 'Target', width: 12 }] : []),
      { title: type === 'decision' ? 'Taken by' : 'Owner', width: 16 },
      ...(type !== 'decision' ? [{ title: 'Pri', width: 6, kind: 'mid' }, { title: 'Status', width: 13 }] : []),
      { title: labels.update, width: 60 }, { title: W.ref, width: 10 },
      ...(extra ? [{ title: extra.title, width: 36 }] : []),
      { title: 'Linked with', width: 28 },
    ],
    rows: ordered(items, type).map(i => [
      refs[i.id] || '', i.subject, i.text, { date: i.raised },
      ...(type !== 'decision' ? [{ date: i.target }] : []),
      i.owner,
      ...(type !== 'decision' ? [i.priority ?? '', statusText(i.status)] : []),
      type === 'action' ? progress(i) : i.update, gateRefs(i),
      ...(extra ? [parentOf(i)] : []),
      links(gate, items, 'item', i.id),
    ]),
  });

  return [
    gateSheet,
    itemSheet('Risks and opps', 'risk', { text: 'Risk or opportunity', update: 'Update' }),
    itemSheet('Actions', 'action', { text: 'Action', update: 'Progress' }, { title: 'Under risk' }),
    itemSheet('Issues', 'issue', { text: 'Problem and impact', update: 'Update' }, { title: 'Arising from' }),
    itemSheet('Decisions', 'decision', { text: 'Decision', update: 'Why' }),
  ];
}

// ── Package ──────────────────────────────────────────────────────────────────

export function buildWorkbookExcelZip({ gate, items, refs }) {
  const sheets = sheetsFor(gate || [], items || [], refs || {});
  const zip = new PizZip();

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);

  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);

  const filters = sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${s.name}'!$A$1:$${colName(s.columns.length - 1)}$${s.rows.length + 1}</definedName>`).join('');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${filters}</definedNames></workbook>`);

  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);

  zip.file('xl/styles.xml', STYLES_XML);
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)));
  return zip;
}

export function exportWorkbookExcel({ project, gate, items, refs }) {
  const blob = buildWorkbookExcelZip({ gate, items, refs })
    .generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE' });
  saveAs(blob, `${buildExportFilename(project, 'Workbook')}.xlsx`);
}
