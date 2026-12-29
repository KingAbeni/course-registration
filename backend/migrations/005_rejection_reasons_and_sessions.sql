-- =============================================================
-- UCRP Migration 005
-- 1. Keeps the reason an advisor gives when rejecting a request.
-- 2. Lets a password reset end the sessions opened before it.
-- =============================================================

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- Every sign-in token carries the version it was issued under. A password reset
-- raises the version, so older tokens stop working.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
