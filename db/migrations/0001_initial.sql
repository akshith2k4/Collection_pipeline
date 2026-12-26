CREATE TABLE IF NOT EXISTS transcriptions (
  s3_key TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  language_code TEXT,
  transcript TEXT,
  provider_job_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS transcriptions_updated_at_idx
  ON transcriptions (updated_at DESC);
