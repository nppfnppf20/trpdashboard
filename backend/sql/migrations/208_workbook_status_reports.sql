-- Project Workbook: saved status reports (one row per saved report, any number per project).
-- Adds one new table only; nothing existing is altered. Safe to re-run.
--
-- data holds the whole report as the status report popup edits it (summary, ratings, trends, the three key-activity
-- boxes, critical risks / issues / dependencies, decisions). period_start / period_end and rag_current are copied out of
-- it so the saved list can show and sort them without opening each report.
-- sent_at / sent_to record when a report was last sent to the client and who it went to; both stay empty until
-- someone marks the report as sent.

CREATE TABLE IF NOT EXISTS public.workbook_status_reports (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  period_start DATE,
  period_end DATE,
  rag_current TEXT NOT NULL DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ,
  sent_to TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workbook_status_reports_project ON public.workbook_status_reports (project_id, period_end DESC, id DESC);

-- Reached through the backend's own database connection; row level security with no policies keeps it closed to
-- the public Supabase API.
ALTER TABLE public.workbook_status_reports ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.workbook_status_reports IS 'Project Workbook: saved client status reports (one per reporting period), with when each was last sent and to whom.';
