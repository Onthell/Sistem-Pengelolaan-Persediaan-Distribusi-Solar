-- Enforce 1 email = 1 akun (case-insensitive, ignore null/empty)
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
ON users (lower(trim(email)))
WHERE email IS NOT NULL AND trim(email) <> '';
