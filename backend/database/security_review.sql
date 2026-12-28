-- Additive Sprint 2 migration. Existing applications, screenings and decisions stay intact.
CREATE TABLE IF NOT EXISTS cv_security_flags (
  id SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  cv_fingerprint CHAR(64) NOT NULL,
  reasons JSONB NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(24) NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review','cleared','confirmed_concern')),
  UNIQUE(application_id, cv_fingerprint)
);
CREATE INDEX IF NOT EXISTS cv_security_flags_application_idx ON cv_security_flags(application_id, status);

CREATE TABLE IF NOT EXISTS cv_security_reviews (
  id SERIAL PRIMARY KEY,
  flag_id INTEGER NOT NULL REFERENCES cv_security_flags(id) ON DELETE CASCADE,
  reviewer_id INTEGER NOT NULL REFERENCES users(id),
  previous_status VARCHAR(24) NOT NULL CHECK (previous_status IN ('pending_review','cleared','confirmed_concern')),
  outcome VARCHAR(24) NOT NULL CHECK (outcome IN ('cleared','confirmed_concern')),
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cv_security_reviews_flag_idx ON cv_security_reviews(flag_id, reviewed_at);
