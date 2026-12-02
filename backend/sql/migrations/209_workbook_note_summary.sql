-- Project Workbook: an optional meeting summary kept on each saved workbook note.
-- Adds nullable columns only, so existing notes are unchanged. Safe to re-run.
--
--   summary_html   the summary as HTML (edited in the Add advancement popup), null until one is saved
--   summary_style  'brief' or 'detailed': the length it was last written at
--   summary_at     when the summary was last saved

ALTER TABLE public.workbook_notes ADD COLUMN IF NOT EXISTS summary_html TEXT;
ALTER TABLE public.workbook_notes ADD COLUMN IF NOT EXISTS summary_style TEXT;
ALTER TABLE public.workbook_notes ADD COLUMN IF NOT EXISTS summary_at TIMESTAMPTZ;
