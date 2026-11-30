-- #559: signup asks students to accept the privacy policy, and the tick was never recorded. Store
-- when it was accepted and which version (the policy's "Last updated" date, PrivacyPolicy.VERSION).
-- Nullable: accounts created before this change, and accounts an admin created, have no record.
ALTER TABLE app_user ADD COLUMN privacy_policy_accepted_at TIMESTAMP;
ALTER TABLE app_user ADD COLUMN privacy_policy_version VARCHAR(20);

COMMENT ON COLUMN app_user.privacy_policy_accepted_at IS
    'When the user accepted the privacy policy at signup (#559)';
COMMENT ON COLUMN app_user.privacy_policy_version IS
    'Version (Last updated date) of the privacy policy accepted at signup (#559)';
