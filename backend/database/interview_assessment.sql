-- Additive Sprint 2 migration: keep all existing question packs and scorecards.
-- Legacy packs have no assessment mapping; they must be mapped and reapproved
-- before a NEW assessment is submitted. Completed legacy scorecards stay read-only.
ALTER TABLE interview_candidate_questions ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE interview_candidate_questions ADD COLUMN IF NOT EXISTS assessment_rubric_id INTEGER REFERENCES interview_rubrics(id);
ALTER TABLE interview_candidate_questions ADD COLUMN IF NOT EXISTS screening_id INTEGER REFERENCES screenings(id);
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS question_ratings JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS criterion_observations JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS structured_feedback JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS question_snapshot JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS cv_snapshot JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS ai_summary JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS submitted_by INTEGER REFERENCES users(id);
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS assessment_rubric_id INTEGER REFERENCES interview_rubrics(id);
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS question_revision INTEGER;
CREATE TABLE IF NOT EXISTS interview_assessment_drafts (
  interview_id INTEGER PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE,
  rubric_id INTEGER NOT NULL REFERENCES interview_rubrics(id),
  question_revision INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  payload JSONB NOT NULL,
  ai_summary JSONB,
  saved_by INTEGER NOT NULL REFERENCES users(id),
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE interview_assessment_drafts ADD COLUMN IF NOT EXISTS summary_error TEXT;
ALTER TABLE interview_assessment_drafts ADD COLUMN IF NOT EXISTS feedback_relevance JSONB;
ALTER TABLE scorecards ADD COLUMN IF NOT EXISTS feedback_relevance JSONB;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='scorecards'::regclass
      AND conname='scorecards_recommendation_check' AND pg_get_constraintdef(oid) NOT LIKE '%reservations%') THEN
    ALTER TABLE scorecards DROP CONSTRAINT scorecards_recommendation_check;
    ALTER TABLE scorecards ADD CONSTRAINT scorecards_recommendation_check
      CHECK (recommendation IN ('strong_yes','yes','reservations','no','strong_no'));
  END IF;
END; $$;
