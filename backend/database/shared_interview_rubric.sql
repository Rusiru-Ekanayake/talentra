-- Reuse the pinned HR rubric for interview assessment. The derived rows keep
-- existing scorecard foreign keys and historical versions compatible; there is
-- no independent interview rubric to publish or maintain.
ALTER TABLE interview_rubrics ADD COLUMN IF NOT EXISTS source_cv_rubric_id INTEGER REFERENCES rubrics(id);
ALTER TABLE interview_rubric_criteria ADD COLUMN IF NOT EXISTS source_cv_criterion_id INTEGER REFERENCES rubric_criteria(id);
CREATE UNIQUE INDEX IF NOT EXISTS unique_interview_source_rubric ON interview_rubrics(source_cv_rubric_id) WHERE source_cv_rubric_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_interview_source_criterion ON interview_rubric_criteria(rubric_id,source_cv_criterion_id) WHERE source_cv_criterion_id IS NOT NULL;

-- Keep submitted results and genuinely in-progress legacy drafts intact.
-- An old candidate without a draft can reuse their original questions after
-- review and automatic reassociation with their CV skills.
UPDATE interviews i SET rubric_id=(
  SELECT s.rubric_id FROM screenings s WHERE s.application_id=i.application_id AND s.total_max>0 ORDER BY s.created_at DESC,s.id DESC LIMIT 1
) WHERE i.status='scheduled' AND i.rubric_id IS NULL
AND NOT EXISTS(SELECT 1 FROM scorecards s WHERE s.interview_id=i.id)
AND NOT EXISTS(SELECT 1 FROM interview_assessment_drafts d WHERE d.interview_id=i.id);

WITH sources AS (
  SELECT DISTINCT r.id,r.job_id,r.created_by
  FROM interviews i JOIN rubrics r ON r.id=i.rubric_id
  WHERE i.status='scheduled' AND NOT EXISTS(SELECT 1 FROM interview_rubrics ir WHERE ir.source_cv_rubric_id=r.id)
  AND EXISTS(SELECT 1 FROM rubric_criteria c WHERE c.rubric_id=r.id)
  AND NOT EXISTS(SELECT 1 FROM scorecards s WHERE s.interview_id=i.id)
  AND NOT EXISTS(SELECT 1 FROM interview_assessment_drafts d JOIN interview_candidate_questions q ON q.interview_id=d.interview_id
    WHERE d.interview_id=i.id AND d.rubric_id=i.interview_rubric_id AND d.question_revision=q.revision AND q.assessment_rubric_id=d.rubric_id)
), numbered AS (
  SELECT s.*,COALESCE((SELECT MAX(ir.version) FROM interview_rubrics ir WHERE ir.job_id=s.job_id),0)
    + ROW_NUMBER() OVER(PARTITION BY s.job_id ORDER BY s.id) AS next_version FROM sources s
)
INSERT INTO interview_rubrics(job_id,version,is_active,created_by,source_cv_rubric_id)
SELECT job_id,next_version,FALSE,created_by,id FROM numbered
ON CONFLICT DO NOTHING;

INSERT INTO interview_rubric_criteria(rubric_id,name,description,max_points,position,source_cv_criterion_id)
SELECT ir.id,c.name,c.description,c.max_points,c.position,c.id FROM interview_rubrics ir
JOIN rubric_criteria c ON c.rubric_id=ir.source_cv_rubric_id
WHERE NOT EXISTS(SELECT 1 FROM interview_rubric_criteria ic WHERE ic.rubric_id=ir.id AND ic.source_cv_criterion_id=c.id)
ON CONFLICT DO NOTHING;

WITH pending AS (
  SELECT i.id,i.interview_rubric_id AS old_rubric_id,ir.id AS new_rubric_id,i.rubric_id AS cv_rubric_id
  FROM interviews i JOIN interview_rubrics ir ON ir.source_cv_rubric_id=i.rubric_id
  WHERE i.status='scheduled' AND i.interview_rubric_id IS DISTINCT FROM ir.id
  AND NOT EXISTS(SELECT 1 FROM scorecards s WHERE s.interview_id=i.id)
  AND NOT EXISTS(SELECT 1 FROM interview_assessment_drafts d JOIN interview_candidate_questions q ON q.interview_id=d.interview_id
    WHERE d.interview_id=i.id AND d.rubric_id=i.interview_rubric_id AND d.question_revision=q.revision AND q.assessment_rubric_id=d.rubric_id)
), moved AS (
  UPDATE interviews i SET interview_rubric_id=p.new_rubric_id FROM pending p
  WHERE i.id=p.id RETURNING i.id,p.old_rubric_id,p.new_rubric_id,p.cv_rubric_id
)
INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details)
SELECT NULL,'interview.shared_rubric_assigned','interview',id::text,
  jsonb_build_object('previousRubricId',old_rubric_id,'assessmentRubricId',new_rubric_id,'cvRubricId',cv_rubric_id)
FROM moved;
