-- Add the interview workflow without changing existing CV rubrics or scorecards.
CREATE TABLE IF NOT EXISTS interview_rubrics (
  id SERIAL PRIMARY KEY,
  job_id VARCHAR(60) NOT NULL REFERENCES jobs(id),
  version INTEGER NOT NULL CHECK (version > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(job_id, version)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_interview_rubric_per_job
  ON interview_rubrics(job_id) WHERE is_active;
CREATE TABLE IF NOT EXISTS interview_rubric_criteria (
  id SERIAL PRIMARY KEY,
  rubric_id INTEGER NOT NULL REFERENCES interview_rubrics(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_points INTEGER NOT NULL CHECK (max_points BETWEEN 1 AND 100),
  position INTEGER NOT NULL
);
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS interview_rubric_id INTEGER REFERENCES interview_rubrics(id);
ALTER TABLE interviews ALTER COLUMN scheduled_at DROP NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conrelid='applications'::regclass AND conname='applications_status_check'
    AND pg_get_constraintdef(oid) LIKE '%decision_pending%') THEN
    ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
    ALTER TABLE applications ADD CONSTRAINT applications_status_check
      CHECK (status IN ('applied','screened','shortlisted','interview','decision_pending','offer','hired','rejected'));
  END IF;
END; $$;
