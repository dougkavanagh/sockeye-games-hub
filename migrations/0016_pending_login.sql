-- Cross-device parent sign-in: the child's device waits while the parent
-- opens the magic link on their own phone and approves.

CREATE TABLE pending_login (
	id TEXT PRIMARY KEY NOT NULL,
	poll_token_hash TEXT NOT NULL UNIQUE,
	oidc_return TEXT,
	user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
	active_profile_id TEXT REFERENCES kid_profile(id) ON DELETE SET NULL,
	approved_at TEXT,
	consumed_at TEXT,
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_pending_login_expires ON pending_login(expires_at);
