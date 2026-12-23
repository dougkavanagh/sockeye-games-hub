import {
	isoInDays,
	json,
	newId,
	nowIso,
	SESSION_DAYS,
	setSessionCookie,
	sha256Hex,
} from "../../../lib/http";
import { pendingLoginExpired } from "../../../lib/pendingLogin";
import type { PagesFn } from "../../../lib/types";

type Body = { pollToken?: string };

export const onRequestPost: PagesFn = async (context) => {
	const { request, env } = context;
	let body: Body;
	try {
		body = (await request.json()) as Body;
	} catch {
		return json(env, request, { error: "Invalid JSON" }, { status: 400 });
	}

	const pollToken = body.pollToken?.trim();
	if (!pollToken) {
		return json(env, request, { error: "pollToken required" }, { status: 400 });
	}

	const pollTokenHash = await sha256Hex(pollToken);
	const pending = await env.DB.prepare(
		`SELECT id, oidc_return, user_id, active_profile_id, approved_at, consumed_at, expires_at
     FROM pending_login WHERE poll_token_hash = ?`,
	)
		.bind(pollTokenHash)
		.first<{
			id: string;
			oidc_return: string | null;
			user_id: string | null;
			active_profile_id: string | null;
			approved_at: string | null;
			consumed_at: string | null;
			expires_at: string;
		}>();

	if (!pending) {
		return json(
			env,
			request,
			{ error: "Unknown sign-in request" },
			{ status: 400 },
		);
	}
	if (pending.consumed_at) {
		return json(env, request, { status: "consumed" });
	}
	if (pendingLoginExpired(pending.expires_at)) {
		return json(env, request, { status: "expired" });
	}
	if (!pending.approved_at || !pending.user_id) {
		return json(env, request, { status: "pending" });
	}

	const user = await env.DB.prepare(`SELECT email FROM user WHERE id = ?`)
		.bind(pending.user_id)
		.first<{ email: string }>();
	if (!user) {
		return json(env, request, { error: "Account missing" }, { status: 400 });
	}

	const claimed = await env.DB.prepare(
		`UPDATE pending_login
     SET consumed_at = ?
     WHERE id = ? AND consumed_at IS NULL AND approved_at IS NOT NULL`,
	)
		.bind(nowIso(), pending.id)
		.run();
	if (!claimed.meta.changes) {
		return json(env, request, { status: "consumed" });
	}

	const sessionId = newId();
	const expiresAt = isoInDays(SESSION_DAYS);
	await env.DB.prepare(
		`INSERT INTO session (id, user_id, active_profile_id, expires_at)
     VALUES (?, ?, ?, ?)`,
	)
		.bind(sessionId, pending.user_id, pending.active_profile_id, expiresAt)
		.run();

	const headers = new Headers();
	headers.append(
		"Set-Cookie",
		setSessionCookie(request, sessionId, SESSION_DAYS * 86_400),
	);

	return json(
		env,
		request,
		{
			status: "approved",
			email: user.email,
			oidcReturn: pending.oidc_return,
		},
		{ headers },
	);
};

export const onRequestOptions: PagesFn = async (context) => {
	const { request, env } = context;
	return json(env, request, null, { status: 204 });
};
