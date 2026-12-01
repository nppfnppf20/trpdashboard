// @ts-nocheck
// Status report export. One report (the popup's own object) becomes a landscape A4 PDF, or an Excel sheet laid out like
// docs/Project_Status Reports_Template.xlsx. Ratings and trends are only ever what a person chose in the popup.
// Loaded on demand (the popup imports it when Export is clicked) so jsPDF stays out of the page until needed.

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import PizZip from 'pizzip';
import fileSaver from 'file-saver';
import { buildExportFilename, projectNameFor } from './exportFilename.js';

const { saveAs } = fileSaver;

const ADDRESS = 'Third Revolution Projects Build Studios, 203 Westminster Bridge Road London, SE1 7FR';
const REG_NO = 'Registered No.: 10204013';
const LETTERHEAD = '/trp-letterhead.png';
const LETTERHEAD_RATIO = 2301 / 930;

const NAVY = [31, 78, 120];
const GREY = [68, 84, 106];
const RULE = [203, 214, 226];
const RAG = {
  High: { fill: [250, 212, 208], text: [122, 31, 23], hex: 'FAD4D0' },
  Medium: { fill: [251, 232, 184], text: [107, 74, 7], hex: 'FBE8B8' },
  Low: { fill: [205, 235, 211], text: [20, 80, 42], hex: 'CDEBD3' },
};

const RATED = [['budget', 'Budget'], ['timescale', 'Timescale'], ['quality', 'Quality']];

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return isNaN(d) ? String(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
const period = r => [fmtDate(r.periodStart), fmtDate(r.periodEnd)].filter(Boolean).join(' to ');
const blankMark = '';
const ratingLine = (label, x) => `${label}: ${[x?.rag, x?.trend && x.trend.toLowerCase()].filter(Boolean).join(', ') || '-'}`;

// Normalises whatever the popup holds, so a half-filled or older saved report still exports.
function view(report) {
  const r = report || {};
  const rated = k => ({ rag: r[k]?.rag || '', trend: r[k]?.trend || '', text: r[k]?.text || '' });
  return {
    periodStart: r.periodStart || '', periodEnd: r.periodEnd || '',
    ragCurrent: r.ragCurrent || '', ragPrevious: r.ragPrevious || '', summary: r.summary || '',
    budget: rated('budget'), timescale: rated('timescale'), quality: rated('quality'),
    achieved: r.achieved || '', notAchieved: r.notAchieved || '', planned: r.planned || '',
    risks: rated('risks'), issues: rated('issues'), dependencies: rated('dependencies'),
    decisions: r.decisions || '', completedOn: r.completedOn || '',
  };
}

// ── PDF ──────────────────────────────────────────────────────────────────────

async function letterheadDataUrl() {
  const res = await fetch(LETTERHEAD);
  if (!res.ok) throw new Error('Could not load the letterhead image.');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Could not read the letterhead image.'));
    fr.readAsDataURL(blob);
  });
}

// A small rounded rating tag; returns its width so the next one can follow it.
function pill(doc, x, y, rag, size = 7.5) {
  const st = RAG[rag];
  if (!st) return 0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size);
  const w = doc.getTextWidth(rag) + 6;
  doc.setFillColor(...st.fill);
  doc.roundedRect(x, y, w, 4.6, 2.3, 2.3, 'F');
  doc.setTextColor(...st.text);
  doc.text(rag, x + w / 2, y + 3.3, { align: 'center' });
  return w;
}

async function statusReportPdf(project, report) {
  const r = view(report);
  const logo = await letterheadDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const inner = pageW - margin * 2;

  // header
  doc.addImage(logo, 'PNG', margin, 8, 14 * LETTERHEAD_RATIO, 14);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...NAVY);
  doc.text('Project status report', pageW - margin, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY);
  doc.text(`Reporting period ${period(r) || 'not set'}`, pageW - margin, 18, { align: 'right' });
  doc.setDrawColor(...NAVY); doc.setLineWidth(0.3); doc.line(margin, 25, pageW - margin, 25);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...NAVY);
  doc.text(`${projectNameFor(project)} status report`, margin, 34);

  const base = {
    theme: 'plain',
    margin: { left: margin, right: margin, top: 14, bottom: 14 },
    tableWidth: inner,
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 }, textColor: [27, 27, 27], valign: 'top', overflow: 'linebreak', lineColor: RULE, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9, lineColor: NAVY, lineWidth: 0.2, cellPadding: { top: 2, bottom: 2, left: 3, right: 3 }, minCellHeight: 7.5 },
  };
  const gap = 4;
  let y = 40;
  // tables never split a row across pages, so a panel moves whole to the next page when it does not fit
  const run = opts => { autoTable(doc, { ...base, startY: y, rowPageBreak: 'avoid', ...opts }); y = doc.lastAutoTable.finalY + gap; };
  const three = [inner / 3, inner / 3, inner / 3];
  const cs = w => w.reduce((o, v, i) => ({ ...o, [i]: { cellWidth: v } }), {});

  // Management summary beside budget, timescale, quality
  const ratings = RATED.map(([k, label]) => ratingLine(label, r[k])).join('\n\n');
  run({
    head: [[{ content: 'Management summary' }, { content: 'Budget, timescale and quality' }]],
    body: [[{ content: r.summary || blankMark, styles: { fontSize: 9.5, minCellHeight: 22 } }, { content: ratings }]],
    columnStyles: cs([(inner / 3) * 2, inner / 3]),
    didDrawCell: d => {
      if (d.section !== 'head' || d.column.index !== 0) return;
      // "Previous [tag]  Current [tag]" follows the title
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      let x = d.cell.x + 3 + doc.getTextWidth('Management summary') + 10;
      const ty = d.cell.y + 5;
      const tag = (label, rag) => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(255, 255, 255);
        doc.text(label, x, ty); x += doc.getTextWidth(label) + 2;
        x += (rag ? pill(doc, x, d.cell.y + 1.5, rag) : 0) + (rag ? 6 : 0);
        if (!rag) { doc.text('not set', x, ty); x += doc.getTextWidth('not set') + 6; }
      };
      tag('Previous', r.ragPrevious);
      tag('Current', r.ragCurrent);
    },
  });

  run({
    head: [['Achieved in reporting period', 'Planned but not achieved', 'Planned for the next period']],
    body: [[{ content: r.achieved, styles: { minCellHeight: 30 } }, r.notAchieved, r.planned]],
    columnStyles: cs(three),
  });

  // risks / issues / dependencies: the rating sits on the right of each heading bar
  const crit = [['risks', 'Critical risks, for review'], ['issues', 'Critical issues, for review'], ['dependencies', 'Critical dependencies']];
  run({
    head: [crit.map(([, t]) => t)],
    body: [crit.map(([k]) => ({ content: r[k].text, styles: { minCellHeight: 16 } }))],
    columnStyles: cs(three),
    didDrawCell: d => {
      if (d.section !== 'head') return;
      const x = r[crit[d.column.index][0]];
      if (!x.rag && !x.trend) return;
      let right = d.cell.x + d.cell.width - 3;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(255, 255, 255);
      if (x.trend) { doc.text(x.trend, right, d.cell.y + 5, { align: 'right' }); right -= doc.getTextWidth(x.trend) + 3; }
      if (x.rag) { doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); const w = doc.getTextWidth(x.rag) + 6; pill(doc, right - w, d.cell.y + 1.5, x.rag); }
    },
  });

  run({
    head: [['Key decisions required / key information', 'Status report completed']],
    body: [[{ content: r.decisions, styles: { minCellHeight: 14 } }, r.completedOn ? fmtDate(r.completedOn) : '']],
    columnStyles: cs([(inner / 3) * 2, inner / 3]),
  });

  // footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GREY);
    doc.setDrawColor(...NAVY); doc.setLineWidth(0.3); doc.line(margin, pageH - 10, pageW - margin, pageH - 10);
    doc.text(ADDRESS, margin, pageH - 5.5);
    doc.text(`${REG_NO}    Page ${p} of ${pages}`, pageW - margin, pageH - 5.5, { align: 'right' });
  }
  doc.save(`${buildExportFilename(project, 'Status Report')}.pdf`);
}

// ── Excel (the template's layout) ────────────────────────────────────────────

const esc = s => String(s ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = n => { let s = ''; for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

// Styles are registered as they are used, so each distinct look becomes one cellXfs entry.
// font: n normal | b bold | w white bold | h navy bold; fill: none | navy | lblue | red | amber | green
const FONTS = { n: '<font><sz val="11"/><name val="Calibri"/></font>', b: '<font><b/><sz val="11"/><name val="Calibri"/></font>',
  w: '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>', h: '<font><b/><sz val="11"/><color rgb="FF1F4E78"/><name val="Calibri"/></font>',
  t: '<font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' };
const FILLS = { none: null, navy: 'FF1F4E78', lblue: 'FFDCE5EF', red: 'FFFAD4D0', amber: 'FFFBE8B8', green: 'FFCDEBD3' };
const fontKeys = Object.keys(FONTS);
const fillKeys = Object.keys(FILLS);

function makeStyles() {
  const list = [];
  const index = new Map();
  const get = (font = 'n', fill = 'none', align = 'left', valign = 'top') => {
    const key = `${font}|${fill}|${align}|${valign}`;
    if (!index.has(key)) { index.set(key, list.length); list.push({ font, fill, align, valign }); }
    return index.get(key);
  };
  get();   // style 0 is the plain one
  const xml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fontKeys.length}">${fontKeys.map(k => FONTS[k]).join('')}</fonts>
<fills count="${fillKeys.length + 1}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fillKeys.filter(k => FILLS[k]).map(k => `<fill><patternFill patternType="solid"><fgColor rgb="${FILLS[k]}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCBD6E2"/></left><right style="thin"><color rgb="FFCBD6E2"/></right><top style="thin"><color rgb="FFCBD6E2"/></top><bottom style="thin"><color rgb="FFCBD6E2"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${list.length}">${list.map(s => {
    const fillId = s.fill === 'none' ? 0 : 2 + fillKeys.filter(k => FILLS[k]).indexOf(s.fill);
    return `<xf numFmtId="0" fontId="${fontKeys.indexOf(s.font)}" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.align}" vertical="${s.valign}" wrapText="1"/></xf>`;
  }).join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  return { get, xml };
}

// Columns B to O as in the template (A is a narrow margin column).
const WIDTHS = [4, 20, 13, 13, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 14];

function statusReportSheet(r, project) {
  const styles = makeStyles();
  const cells = new Map();      // "row,col" -> { v, s }
  const merges = [];
  const heights = {};
  const colIdx = c => c.charCodeAt(0) - 65;
  // put(range, value, style): range like "B3:F3" or "B4"; every cell in a merge carries the style so borders draw
  const put = (range, v, s) => {
    const [a, b] = range.split(':');
    const m = x => ({ c: colIdx(x[0]), r: parseInt(x.slice(1), 10) });
    const p = m(a), q = m(b || a);
    for (let rr = p.r; rr <= q.r; rr++) for (let cc = p.c; cc <= q.c; cc++) cells.set(`${rr},${cc}`, { v: rr === p.r && cc === p.c ? v : '', s });
    if (b) merges.push(range);
  };
  // text height: roughly the wrapped line count at this width (in characters), 15pt a line
  const fit = (row, text, widthChars) => {
    const lines = String(text || '').split('\n').reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / (widthChars * 1.05))), 0);
    heights[row] = Math.max(heights[row] || 0, lines * 15 + 6);
  };
  const wsum = (a, b) => WIDTHS.slice(colIdx(a), colIdx(b) + 1).reduce((x, y) => x + y, 0);
  const ragStyle = rag => styles.get('b', { High: 'red', Medium: 'amber', Low: 'green' }[rag] || 'none', 'center', 'center');
  const head = styles.get('w', 'navy', 'left', 'center');
  const label = styles.get('h', 'lblue', 'left', 'center');
  const body = styles.get('n', 'none', 'left', 'top');
  const mid = styles.get('n', 'none', 'center', 'center');

  put('B1:O1', `${projectNameFor(project)}: project status report`, styles.get('t', 'navy', 'left', 'center'));
  heights[1] = 30;
  put('B3:O3', `Project name: ${projectNameFor(project)}\nReporting period: ${period(r) || 'not set'}`, label);
  heights[3] = 36;

  put('B4', '', head); put('C4', 'RAG Current', head); put('D4', 'RAG Previous', head); put('E4:K4', 'Management Summary', head);
  put('L4', 'Trend', head); put('M4', 'RAG', head); put('N4:O4', '', head);
  heights[4] = 22;

  put('B5:B7', 'Overall Summary', label);
  put('C5:C7', r.ragCurrent, ragStyle(r.ragCurrent));
  put('D5:D7', r.ragPrevious, ragStyle(r.ragPrevious));
  put('E5:K7', r.summary, body);
  RATED.forEach(([k, name], i) => {
    const row = 5 + i;
    put(`L${row}`, r[k].trend, mid); put(`M${row}`, r[k].rag, ragStyle(r[k].rag)); put(`N${row}:O${row}`, name, label);
  });
  // the summary spans three rows, so it needs a third of its height on each
  const sumLines = String(r.summary || '').split('\n').reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / (wsum('E', 'K') * 1.05))), 0);
  const perRow = Math.max(20, Math.ceil((sumLines * 15 + 6) / 3));
  [5, 6, 7].forEach(row => { heights[row] = perRow; });

  put('B8:F8', 'Key Activities Achieved in reporting period', head);
  put('G8:J8', 'Key Activities Planned but Not Achieved in reporting period', head);
  put('K8:O8', 'Key Activities Planned for the next reporting period', head);
  heights[8] = 26;
  put('B9:F9', r.achieved, body); put('G9:J9', r.notAchieved, body); put('K9:O9', r.planned, body);
  fit(9, r.achieved, wsum('B', 'F')); fit(9, r.notAchieved, wsum('G', 'J')); fit(9, r.planned, wsum('K', 'O'));
  heights[9] = Math.max(heights[9] || 0, 90);

  put('B10:D10', 'Critical Risks, for review', head); put('E10', r.risks.rag, ragStyle(r.risks.rag)); put('F10', r.risks.trend, mid);
  put('G10:H10', 'Critical Issues, for review', head); put('I10', r.issues.rag, ragStyle(r.issues.rag)); put('J10', r.issues.trend, mid);
  put('K10:M10', 'Critical Dependencies', head); put('N10', r.dependencies.rag, ragStyle(r.dependencies.rag)); put('O10', r.dependencies.trend, mid);
  heights[10] = 28;
  put('B11:F11', r.risks.text, body); put('G11:J11', r.issues.text, body); put('K11:O11', r.dependencies.text, body);
  fit(11, r.risks.text, wsum('B', 'F')); fit(11, r.issues.text, wsum('G', 'J')); fit(11, r.dependencies.text, wsum('K', 'O'));
  heights[11] = Math.max(heights[11] || 0, 60);

  put('B12:J12', 'Key Decisions Required / Key Information', head); put('K12:O12', 'Status Report Completed', head);
  heights[12] = 22;
  put('B13:J13', r.decisions, body); put('K13:O13', r.completedOn ? fmtDate(r.completedOn) : '', body);
  fit(13, r.decisions, wsum('B', 'J'));
  heights[13] = Math.max(heights[13] || 0, 50);

  const rows = [...new Set([...cells.keys()].map(k => parseInt(k, 10)))].sort((a, b) => a - b);
  const rowXml = rows.map(rr => {
    const cs = [...cells.entries()].filter(([k]) => parseInt(k, 10) === rr).sort((a, b) => parseInt(a[0].split(',')[1], 10) - parseInt(b[0].split(',')[1], 10));
    return `<row r="${rr}"${heights[rr] ? ` ht="${heights[rr]}" customHeight="1"` : ''}>${cs.map(([k, c]) => {
      const ref = `${colName(parseInt(k.split(',')[1], 10))}${rr}`;
      return c.v ? `<c r="${ref}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>` : `<c r="${ref}" s="${c.s}"/>`;
    }).join('')}</row>`;
  }).join('');

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rowXml}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  return { sheet, stylesXml: styles.xml() };
}

function statusReportExcel(project, report) {
  const r = view(report);
  const { sheet, stylesXml } = statusReportSheet(r, project);
  const name = (period(r) || 'Status report').replace(/[\\/?*[\]:]/g, '-').slice(0, 31);
  const zip = new PizZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', sheet);
  const blob = zip.generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE' });
  saveAs(blob, `${buildExportFilename(project, 'Status Report')}.xlsx`);
}

export const STATUS_EXPORT_FORMATS = { pdf: 'PDF', xlsx: 'Excel' };

export async function exportStatusReport({ format, project, report }) {
  if (format === 'pdf') return statusReportPdf(project, report);
  if (format === 'xlsx') return statusReportExcel(project, report);
  throw new Error('That format is not available for a status report.');
}
