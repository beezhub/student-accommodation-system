-- #584: the privacy policy says an account nobody has signed in to for 5 years is deleted, and
-- nothing recorded sign-ins. Set on every successful sign-in. Null until then: an account that has
-- never signed in since this change counts from created_at.
ALTER TABLE app_user ADD COLUMN last_login_at TIMESTAMP;

COMMENT ON COLUMN app_user.last_login_at IS
    'Last successful sign-in; InactiveAccountRetentionJob deletes long-inactive student accounts (#584)';
