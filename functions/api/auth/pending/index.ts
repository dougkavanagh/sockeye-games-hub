import { isoInMinutes, json, newId, sha256Hex } from "../../../lib/http";
import {
	PENDING_LOGIN_MINUTES,
	sanitizeOidcReturn,
} from "../../../lib/pendingLogin";
import type { PagesFn } from "../../../lib/types";

type Body = { oidcReturn?: string };

export const onRequestPost: PagesFn = async (context) => {
	const { request, env } = context;
	let body: Body = {};
	try {
		const text = await request.text();
		if (text) body = JSON.parse(text) as Body;
	} catch {
		return json(env, request, { error: "Invalid JSON" }, { status: 400 });
	}

	const id = newId();
	const pollToken = newId() + newId().replace(/-/g, "");
	const pollTokenHash = await sha256Hex(pollToken);
	const expiresAt = isoInMinutes(PENDING_LOGIN_MINUTES);
	const oidcReturn = sanitizeOidcReturn(body.oidcReturn);

	await env.DB.prepare(
		`INSERT INTO pending_login (id, poll_token_hash, oidc_return, expires_at)
     VALUES (?, ?, ?, ?)`,
	)
		.bind(id, pollTokenHash, oidcReturn, expiresAt)
		.run();

	return json(env, request, {
		ok: true,
		pendingId: id,
		pollToken,
		expiresAt,
	});
};

export const onRequestOptions: PagesFn = async (context) => {
	const { request, env } = context;
	return json(env, request, null, { status: 204 });
};
