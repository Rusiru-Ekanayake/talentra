-- =============================================================================
-- TALENTRA DATABASE SCHEMA (PostgreSQL 16)
-- Runs automatically the first time the "db" container starts (docker-entrypoint-initdb.d).
-- Design rules:
--   * Every table has a primary key and created_at timestamp.
--   * Foreign keys keep records connected (an application must belong to a real job).
--   * CHECK constraints stop invalid values (e.g. a status that doesn't exist).
--   * Personal data (name, email, original CV) lives apart from the anonymised screening data.
-- =============================================================================

-- ---------- 1. USERS & ROLES (RBAC) ----------
-- One table for every person who can sign in. "role" decides what the backend lets them do.
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(160) UNIQUE,
  password_hash TEXT         NOT NULL,              -- bcrypt hash, never the real password
  role          VARCHAR(20)  NOT NULL
                CHECK (role IN ('candidate','hr','interviewer','hiring_manager','management','admin')),
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------- 2. JOBS (VACANCIES) ----------
-- id is a readable slug ("software-engineer") because the frontend already uses these ids.
CREATE TABLE jobs (
  id           VARCHAR(60)  PRIMARY KEY,
  title        VARCHAR(120) NOT NULL,
  department   VARCHAR(80)  NOT NULL,
  location     VARCHAR(80)  NOT NULL DEFAULT 'Colombo, Sri Lanka',
  type         VARCHAR(30)  NOT NULL DEFAULT 'Full-time',
  description  TEXT         NOT NULL DEFAULT '',
  status       VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','draft')),
  created_by   INTEGER      REFERENCES users(id),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------- 3. RUBRICS (VERSIONED) ----------
-- A job can have many rubric versions; only one is active. Old versions are kept so every
-- screening can say exactly which rubric version produced its score (auditability).
CREATE TABLE rubrics (
  id          SERIAL PRIMARY KEY,
  job_id      VARCHAR(60) NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  version     VARCHAR(20) NOT NULL,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  is_published BOOLEAN    NOT NULL DEFAULT TRUE,     -- FALSE = HR withdrew it, AI screening blocked
  created_by  INTEGER     REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (job_id, version)
);
-- Only ONE active rubric per job, enforced by the database itself.
CREATE UNIQUE INDEX one_active_rubric_per_job ON rubrics (job_id) WHERE is_active;

CREATE TABLE rubric_criteria (
  id          SERIAL PRIMARY KEY,
  rubric_id   INTEGER      NOT NULL REFERENCES rubrics(id) ON DELETE CASCADE,
  name        VARCHAR(160) NOT NULL,
  description TEXT         NOT NULL DEFAULT '',     -- what "good evidence" looks like
  max_points  INTEGER      NOT NULL CHECK (max_points > 0),
  position    INTEGER      NOT NULL DEFAULT 0
);

-- ---------- 4. APPLICATIONS ----------
-- candidate_code (CAND-2026-001) is the ONLY identifier shown during blind screening.
CREATE TABLE applications (
  id                SERIAL PRIMARY KEY,
  app_code          VARCHAR(20)  NOT NULL UNIQUE,   -- APP-001
  candidate_code    VARCHAR(20)  NOT NULL UNIQUE,   -- CAND-2026-001
  candidate_user_id INTEGER      REFERENCES users(id), -- legacy candidate accounts
  candidate_email   VARCHAR(160),                     -- private guest contact
  candidate_name    VARCHAR(120),                     -- optional name for CV redaction
  tracking_code_hash CHAR(64),                        -- SHA-256 of private guest receipt
  job_id            VARCHAR(60)  NOT NULL REFERENCES jobs(id),
  cv_file_name      VARCHAR(200),
  cv_file_path      TEXT,                           -- original file on disk, HR-only access
  cv_text           TEXT         NOT NULL DEFAULT '',-- extracted text (untrusted input!)
  status            VARCHAR(20)  NOT NULL DEFAULT 'applied'
                    CHECK (status IN ('applied','screened','shortlisted','interview','decision_pending','offer','hired','rejected')),
  status_updated_at TIMESTAMPTZ,
  applied_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX applications_job_idx ON applications (job_id);
CREATE UNIQUE INDEX unique_guest_email_per_job ON applications (job_id, lower(candidate_email)) WHERE candidate_email IS NOT NULL;

-- Private HR notes on an application (never shown to the candidate).
CREATE TABLE hr_notes (
  id              SERIAL PRIMARY KEY,
  application_id  INTEGER     NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  author_id       INTEGER     NOT NULL REFERENCES users(id),
  text            TEXT        NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- 5. AI SCREENINGS ----------
-- One row per AI screening run. Stores which rubric version and which engine were used.
CREATE TABLE screenings (
  id                SERIAL PRIMARY KEY,
  application_id    INTEGER     NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  rubric_id         INTEGER     NOT NULL REFERENCES rubrics(id),
  engine            VARCHAR(80) NOT NULL,           -- e.g. "Ollama (qwen3:4b)" or "Keyword fallback"
  anonymised_text   TEXT        NOT NULL,
  summary           TEXT        NOT NULL DEFAULT '',
  skills            JSONB       NOT NULL DEFAULT '[]',
  total_awarded     INTEGER     NOT NULL,           -- calculated by backend code, NOT by the AI
  total_max         INTEGER     NOT NULL,
  flags             JSONB       NOT NULL DEFAULT '[]', -- e.g. ["possible_prompt_injection"]
  created_by        INTEGER     REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Per-criterion result: the AI supplies evidence + a rating; the backend turns that into points.
CREATE TABLE screening_criteria (
  id              SERIAL PRIMARY KEY,
  screening_id    INTEGER      NOT NULL REFERENCES screenings(id) ON DELETE CASCADE,
  criterion_id    INTEGER      NOT NULL REFERENCES rubric_criteria(id),
  evidence_status VARCHAR(20)  NOT NULL CHECK (evidence_status IN ('verified','needs_review','not_found')),
  evidence_quote  TEXT         NOT NULL DEFAULT '',
  rating          INTEGER      NOT NULL CHECK (rating BETWEEN 0 AND 4), -- AI's 0-4 strength level
  awarded         INTEGER      NOT NULL,
  max_points      INTEGER      NOT NULL,
  hr_override     INTEGER,                          -- HR may correct the mark (recorded in audit log)
  CHECK (awarded BETWEEN 0 AND max_points)
);

-- ---------- 6. INTERVIEWS, SCORECARDS & DECISIONS (interview_workflow.sql adds interview rubrics) ----------
CREATE TABLE interviews (
  id              SERIAL PRIMARY KEY,
  application_id  INTEGER     NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  interviewer_id  INTEGER     NOT NULL REFERENCES users(id),
  scheduled_at    TIMESTAMPTZ,
  rubric_id       INTEGER REFERENCES rubrics(id), -- CV rubric for question evidence, not interview marks
  status          VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE interview_candidate_questions (
  interview_id INTEGER PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE,
  questions JSONB NOT NULL,
  approved_by INTEGER NOT NULL REFERENCES users(id),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE scorecards (
  id              SERIAL PRIMARY KEY,
  interview_id    INTEGER     NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  ratings         JSONB       NOT NULL,             -- [{criterionId, points}]
  recommendation  VARCHAR(20) NOT NULL CHECK (recommendation IN ('strong_yes','yes','no','strong_no')),
  comments        TEXT        NOT NULL DEFAULT '',
  submitted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Final decisions are ALWAYS made by a human: decided_by is required.
CREATE TABLE decisions (
  id              SERIAL PRIMARY KEY,
  application_id  INTEGER     NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  decision        VARCHAR(20) NOT NULL CHECK (decision IN ('shortlist','reject','offer','hire')),
  reason          TEXT        NOT NULL DEFAULT '',
  decided_by      INTEGER     NOT NULL REFERENCES users(id),
  decided_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- 7. NOTIFICATIONS ----------
CREATE TABLE notifications (
  id              SERIAL PRIMARY KEY,
  application_id  INTEGER     REFERENCES applications(id) ON DELETE CASCADE,
  template        VARCHAR(40) NOT NULL,             -- approved template key, e.g. 'stage_shortlisted'
  message         TEXT        NOT NULL,
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- 8. AUDIT LOG ----------
-- Append-only record of who did what and when. The API never offers update/delete on this table.
CREATE TABLE audit_logs (
  id           BIGSERIAL PRIMARY KEY,
  actor_id     INTEGER     REFERENCES users(id),
  action       VARCHAR(60) NOT NULL,                -- e.g. 'application.status_changed'
  entity_type  VARCHAR(40) NOT NULL,
  entity_id    VARCHAR(60) NOT NULL,
  details      JSONB       NOT NULL DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id);
