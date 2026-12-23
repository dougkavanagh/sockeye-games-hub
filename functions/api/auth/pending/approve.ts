import { getSession, json, nowIso } from "../../../lib/http";
import { pendingLoginExpired } from "../../../lib/pendingLogin";
import type { PagesFn } from "../../../lib/types";

type Body = { pendingId?: string };

export const onRequestPost: PagesFn = async (context) => {
	const { request, env } = context;
	const session = await getSession(env, request);
	if (!session) {
		return json(env, request, { error: "Unauthorized" }, { status: 401 });
	}

	let body: Body;
	try {
		body = (await request.json()) as Body;
	} catch {
		return json(env, request, { error: "Invalid JSON" }, { status: 400 });
	}

	const pendingId = body.pendingId?.trim();
	if (!pendingId) {
		return json(env, request, { error: "pendingId required" }, { status: 400 });
	}

	const pending = await env.DB.prepare(
		`SELECT id, approved_at, consumed_at, expires_at
     FROM pending_login WHERE id = ?`,
	)
		.bind(pendingId)
		.first<{
			id: string;
			approved_at: string | null;
			consumed_at: string | null;
			expires_at: string;
		}>();

	if (!pending || pending.consumed_at) {
		return json(
			env,
			request,
			{ error: "This sign-in request is no longer waiting" },
			{ status: 400 },
		);
	}
	if (pendingLoginExpired(pending.expires_at)) {
		return json(
			env,
			request,
			{ error: "This sign-in request expired" },
			{ status: 400 },
		);
	}
	if (!session.activeProfileId) {
		return json(
			env,
			request,
			{ error: "Select a kid profile first" },
			{ status: 400 },
		);
	}

	const updated = await env.DB.prepare(
		`UPDATE pending_login
     SET user_id = ?, active_profile_id = ?, approved_at = ?
     WHERE id = ? AND consumed_at IS NULL`,
	)
		.bind(session.userId, session.activeProfileId, nowIso(), pendingId)
		.run();
	if (!updated.meta.changes) {
		return json(
			env,
			request,
			{ error: "This sign-in request is no longer waiting" },
			{ status: 400 },
		);
	}

	return json(env, request, { ok: true });
};

export const onRequestOptions: PagesFn = async (context) => {
	const { request, env } = context;
	return json(env, request, null, { status: 204 });
};
