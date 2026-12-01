// @ts-nocheck
// What the workbook Export popup offers. Kept apart from workbookExport.js so opening the popup does not load the
// PDF, Word and Excel code; it loads when Export is clicked. To add an option: add it here, with the formats it can
// be saved as, and add a builder for each format in workbookExport.js (EXPORT_BUILDERS).

export const EXPORT_FORMATS = {
  docx: 'Word',
  pdf: 'PDF',
  xlsx: 'Excel',
};

export const EXPORT_OPTIONS = [
  {
    id: 'action_summary',
    label: 'Internal action summary',
    description: 'Every action with its owner, target date, latest update and status. Open actions first, then completed. Internal use only.',
    formats: ['docx', 'pdf'],
  },
  {
    id: 'all_tables',
    label: 'All workbook tables',
    description: 'The stage gate (or subject), risks, actions, issues and decisions tables, each on its own sheet with the same columns as on screen.',
    formats: ['xlsx'],
  },
];
