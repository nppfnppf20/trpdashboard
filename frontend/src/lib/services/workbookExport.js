// @ts-nocheck
// Project Workbook exports. Each export option builds a document from the workbook's rows and saves it as Word or PDF.
// Only the internal action summary exists so far; add further options to workbookExportOptions.js and EXPORT_BUILDERS below.
//
// The "Target / closed" column: the workbook has no closed date, so a completed action shows the date of its last
// progress entry (or its target date when it has none).

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Header, Footer,
  AlignmentType, WidthType, ShadingType, BorderStyle, PageOrientation, TabStopType, PageNumber,
} from 'docx';
import fileSaver from 'file-saver';
import { buildExportFilename, projectNameFor } from './exportFilename.js';
import { isOpen, sortedLog } from '../components/workbook/workbookUtils.js';

const { saveAs } = fileSaver;

const ADDRESS = 'Third Revolution Projects Build Studios, 203 Westminster Bridge Road London, SE1 7FR';
const REG_NO = 'Registered No.: 10204013';
const LETTERHEAD = '/trp-letterhead.png';
const LETTERHEAD_RATIO = 2301 / 930;

// Brand colours, as RGB for the PDF and hex for Word.
const NAVY = { rgb: [31, 78, 120], hex: '1F4E78' };
const GREY = { rgb: [68, 84, 106], hex: '44546A' };
const RULE = { rgb: [201, 214, 228], hex: 'C9D6E4' };
const BAND = { rgb: [245, 248, 251], hex: 'F5F8FB' };
const DIVIDER = { rgb: [220, 229, 239], hex: 'DCE5EF' };

// Status colours: grey, blue and green on purpose, so they are not mistaken for RAG ratings.
const STATUS_STYLE = {
  'not started': { label: 'Not started', fill: [232, 236, 241], text: [68, 84, 106], line: [169, 180, 194], hexFill: 'E8ECF1', hexText: '44546A' },
  'in progress': { label: 'In progress', fill: [214, 230, 245], text: [31, 78, 120], line: [111, 155, 200], hexFill: 'D6E6F5', hexText: '1F4E78' },
  completed: { label: 'Completed', fill: [205, 235, 211], text: [20, 80, 42], line: [76, 154, 99], hexFill: 'CDEBD3', hexText: '14502A' },
};
const statusStyle = s => STATUS_STYLE[s] || STATUS_STYLE['not started'];

const COLUMNS = ['Subject', 'Raised', 'Action', 'Target / closed', 'Resp', 'Update', 'Status'];

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return isNaN(d) ? String(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
}

const fmtToday = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function closedOn(item) {
  return (sortedLog(item)[0] || {}).date || item.target || '';
}

// Open actions by target date (undated last), then completed actions, newest first.
export function buildActionSummaryRows(items) {
  const actions = (items || []).filter(i => i.type === 'action');
  const rowFor = (i, closed) => {
    const last = sortedLog(i)[0];
    return {
      subject: i.subject || '',
      raised: fmtDate(i.raised),
      action: i.text || '',
      target: fmtDate(closed ? closedOn(i) : i.target),
      resp: i.owner || '',
      update: last ? `${fmtDate(last.date)}: ${last.text}` : '',
      status: i.status,
    };
  };
  const open = actions.filter(isOpen)
    .sort((a, b) => (a.target || '9999').localeCompare(b.target || '9999') || a.seq - b.seq)
    .map(i => rowFor(i, false));
  const done = actions.filter(i => !isOpen(i))
    .sort((a, b) => closedOn(b).localeCompare(closedOn(a)))
    .map(i => rowFor(i, true));
  return { open, done };
}

async function loadLetterhead() {
  const res = await fetch(LETTERHEAD);
  if (!res.ok) throw new Error('Could not load the letterhead image.');
  return res.blob();
}
const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('Could not read the letterhead image.'));
  r.readAsDataURL(blob);
});

// ── PDF ──────────────────────────────────────────────────────────────────────

// sections: [{ project, items }]. One project gives the normal summary; several give one file with a section each.
async function actionSummaryPdf(sections, fileName) {
  const logo = await blobToDataUrl(await loadLetterhead());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const totalPagesExp = '{total_pages_count_string}';

  const drawSection = ({ project, items }) => {
  const { open, done } = buildActionSummaryRows(items);
  const projectName = projectNameFor(project);
  const body = [];
  const addRow = r => body.push([r.subject, r.raised, r.action, r.target, r.resp, r.update, { content: statusStyle(r.status).label, raw: r.status }]);
  open.forEach(addRow);
  if (done.length) {
    body.push([{ content: `Completed (${done.length})`, colSpan: 7, styles: { fillColor: DIVIDER.rgb, textColor: NAVY.rgb, fontStyle: 'bold' } }]);
    done.forEach(addRow);
  }
  if (!open.length && !done.length) body.push([{ content: 'No actions on this workbook yet.', colSpan: 7 }]);

  const drawFirstPageHeader = () => {
    const logoH = 14;
    doc.addImage(logo, 'PNG', margin, 8, logoH * LETTERHEAD_RATIO, logoH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...NAVY.rgb);
    doc.text('Internal action summary', pageWidth - margin, 13, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY.rgb);
    doc.text(`Exported ${fmtToday()}`, pageWidth - margin, 18, { align: 'right' });
    doc.setDrawColor(...NAVY.rgb);
    doc.setLineWidth(0.3);
    doc.line(margin, 25, pageWidth - margin, 25);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(...NAVY.rgb);
    doc.text(`${projectName} actions`, margin, 35);
  };

  autoTable(doc, {
    head: [COLUMNS],
    body,
    startY: 41,
    margin: { left: margin, right: margin, top: 14, bottom: 14 },
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, textColor: [0, 0, 0], valign: 'top', overflow: 'linebreak', lineColor: RULE.rgb, lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: NAVY.rgb, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, lineWidth: 0 },
    alternateRowStyles: { fillColor: BAND.rgb },
    columnStyles: {
      0: { cellWidth: 30, fontStyle: 'bold', textColor: NAVY.rgb },
      1: { cellWidth: 19 },
      2: { cellWidth: 62 },
      3: { cellWidth: 24, fontStyle: 'bold' },
      4: { cellWidth: 17 },
      5: { cellWidth: 91 },
      6: { cellWidth: 26 },
    },
    // The status cell is drawn as a rounded pill over the plain text autoTable has already placed.
    didDrawCell: data => {
      if (data.section !== 'body' || data.column.index !== 6 || !data.cell.raw || !data.cell.raw.raw) return;
      const st = statusStyle(data.cell.raw.raw);
      const x = data.cell.x + 1.5, y = data.cell.y + 1.2, h = 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      const w = doc.getTextWidth(st.label) + 6;
      doc.setFillColor(...st.fill);
      doc.setDrawColor(...st.line);
      doc.setLineWidth(0.2);
      doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');
      doc.setTextColor(...st.text);
      doc.text(st.label, x + w / 2, y + 3.5, { align: 'center' });
    },
    didDrawPage: data => {
      const page = doc.internal.getCurrentPageInfo().pageNumber;
      if (data.pageNumber === 1) drawFirstPageHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...GREY.rgb);
      doc.setDrawColor(...NAVY.rgb);
      doc.setLineWidth(0.3);
      doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
      doc.text(ADDRESS, margin, pageHeight - 5.5);
      doc.text(`${REG_NO}    Page ${page} of ${totalPagesExp}`, pageWidth - margin, pageHeight - 5.5, { align: 'right' });
    },
  });
  };

  sections.forEach((section, i) => {
    if (i) doc.addPage();
    drawSection(section);
  });

  if (typeof doc.putTotalPages === 'function') doc.putTotalPages(totalPagesExp);
  doc.save(`${fileName}.pdf`);
}

// ── Word ─────────────────────────────────────────────────────────────────────

const FONT = 'Calibri';
const CONTENT_WIDTH = 15398;   // A4 landscape in twips, less 0.5 inch margins
const COL_WIDTHS = [1900, 1000, 3600, 1250, 900, 5000, 1748];
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: RULE.hex };
const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

const run = (text, opts = {}) => new TextRun({ text, font: FONT, size: 18, ...opts });

function cell(text, i, { fill, color, bold, span, size } = {}) {
  return new TableCell({
    width: { size: span ? CONTENT_WIDTH : COL_WIDTHS[i], type: WidthType.DXA },
    columnSpan: span,
    shading: fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: { top: noBorder, left: noBorder, right: noBorder, bottom: cellBorder },
    children: [new Paragraph({ spacing: { after: 0 }, children: [run(text, { bold, color, size })] })],
  });
}

async function actionSummaryDocx(sections, fileName, title) {
  const logoBytes = new Uint8Array(await (await loadLetterhead()).arrayBuffer());

  const sectionChildren = ({ project, items }, i) => {
  const { open, done } = buildActionSummaryRows(items);
  const projectName = projectNameFor(project);

  const headRow = new TableRow({
    tableHeader: true,
    children: COLUMNS.map((c, i) => cell(c, i, { fill: NAVY.hex, color: 'FFFFFF', bold: true, size: 19 })),
  });

  const dataRow = (r, n) => {
    const fill = n % 2 ? BAND.hex : undefined;
    const st = statusStyle(r.status);
    return new TableRow({
      cantSplit: true,
      children: [
        cell(r.subject, 0, { fill, bold: true, color: NAVY.hex }),
        cell(r.raised, 1, { fill }),
        cell(r.action, 2, { fill }),
        cell(r.target, 3, { fill, bold: true }),
        cell(r.resp, 4, { fill }),
        cell(r.update, 5, { fill }),
        cell(st.label, 6, { fill: st.hexFill, color: st.hexText, bold: true }),
      ],
    });
  };

  const rows = [headRow, ...open.map(dataRow)];
  if (done.length) {
    rows.push(new TableRow({ children: [cell(`Completed (${done.length})`, 0, { fill: DIVIDER.hex, color: NAVY.hex, bold: true, span: 7 })] }));
    rows.push(...done.map(dataRow));
  }
  if (!open.length && !done.length) rows.push(new TableRow({ children: [cell('No actions on this workbook yet.', 0, { span: 7 })] }));

  return [
    new Paragraph({
      pageBreakBefore: i > 0,
      spacing: { before: 200, after: 60 },
      children: [run(`${projectName} actions`, { bold: true, size: 36, color: NAVY.hex })],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [run(`Exported ${fmtToday()}`, { color: GREY.hex })],
    }),
    new Table({ width: { size: CONTENT_WIDTH, type: WidthType.DXA }, columnWidths: COL_WIDTHS, rows }),
  ];
  };

  const letterhead = new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_WIDTH }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY.hex, space: 4 } },
    children: [
      new ImageRun({ data: logoBytes, type: 'png', transformation: { width: Math.round(52 * LETTERHEAD_RATIO), height: 52 } }),
      run('\t'),
      run('Internal action summary', { bold: true, size: 24, color: NAVY.hex }),
    ],
  });

  const footer = new Footer({
    children: [new Paragraph({
      tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_WIDTH }],
      border: { top: { style: BorderStyle.SINGLE, size: 6, color: NAVY.hex, space: 4 } },
      children: [
        run(ADDRESS, { size: 16, color: GREY.hex }),
        run(`\t${REG_NO}    Page `, { size: 16, color: GREY.hex }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY.hex }),
        run(' of ', { size: 16, color: GREY.hex }),
        new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: GREY.hex }),
      ],
    })],
  });

  const doc = new Document({
    creator: 'Third Revolution Projects',
    title,
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [{
      properties: {
        page: {
          size: { orientation: PageOrientation.LANDSCAPE, width: 11906, height: 16838 },
          margin: { top: 720, bottom: 900, left: 720, right: 720, header: 400, footer: 400 },
        },
      },
      headers: { default: new Header({ children: [letterhead] }) },
      footers: { default: footer },
      children: sections.flatMap(sectionChildren),
    }],
  });

  saveAs(await Packer.toBlob(doc), `${fileName}.docx`);
}

// ── Entry point ──────────────────────────────────────────────────────────────

// Each builder takes { project, gate, items, refs }.
const EXPORT_BUILDERS = {
  action_summary: {
    pdf: a => actionSummaryPdf([a], buildExportFilename(a.project, 'Internal Action Summary')),
    docx: a => actionSummaryDocx([a], buildExportFilename(a.project, 'Internal Action Summary'), `${projectNameFor(a.project)} internal action summary`),
  },
  all_tables: {
    xlsx: async a => (await import('./workbookExcelExport.js')).exportWorkbookExcel(a),
  },
};

/** The internal action summary for several projects in one file ('docx' or 'pdf'). name goes in the file name. */
export async function exportGroupActionSummary({ format, sections, name }) {
  const fileName = buildExportFilename(name, 'Internal Action Summary');
  if (format === 'pdf') await actionSummaryPdf(sections, fileName);
  else await actionSummaryDocx(sections, fileName, `${name} internal action summary`);
}

/** Build one export option in one format ('docx', 'pdf' or 'xlsx') and save it. Throws a readable Error when it can't. */
export async function runWorkbookExport({ option, format, project, gate, items, refs }) {
  const build = EXPORT_BUILDERS[option]?.[format];
  if (!build) throw new Error('That export is not available yet.');
  await build({ project, gate, items, refs });
}
