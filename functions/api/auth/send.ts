import {
	hubOrigin,
	isoInMinutes,
	json,
	MAGIC_LINK_MINUTES,
	newId,
	sha256Hex,
} from "../../lib/http";
import {
	pendingLoginExpired,
	sanitizeOidcReturn,
} from "../../lib/pendingLogin";
import type { PagesFn } from "../../lib/types";

type Body = { email?: string; oidcReturn?: string; pendingId?: string };

export const onRequestPost: PagesFn = async (context) => {
	const { request, env } = context;
	let body: Body;
	try {
		body = (await request.json()) as Body;
	} catch {
		return json(env, request, { error: "Invalid JSON" }, { status: 400 });
	}

	const email = body.email?.trim().toLowerCase();
	if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		return json(
			env,
			request,
			{ error: "Valid email required" },
			{ status: 400 },
		);
	}

	const pendingId = body.pendingId?.trim();
	if (pendingId) {
		const pending = await env.DB.prepare(
			`SELECT id, consumed_at, expires_at FROM pending_login WHERE id = ?`,
		)
			.bind(pendingId)
			.first<{
				id: string;
				consumed_at: string | null;
				expires_at: string;
			}>();
		if (
			!pending ||
			pending.consumed_at ||
			pendingLoginExpired(pending.expires_at)
		) {
			return json(
				env,
				request,
				{ error: "This sign-in request is no longer waiting" },
				{ status: 400 },
			);
		}
	}

	const token = newId() + newId().replace(/-/g, "");
	const tokenHash = await sha256Hex(token);
	const expiresAt = isoInMinutes(MAGIC_LINK_MINUTES);

	await env.DB.prepare(
		`INSERT INTO magic_link (token_hash, email, expires_at) VALUES (?, ?, ?)`,
	)
		.bind(tokenHash, email, expiresAt)
		.run();

	let verifyUrl = `${hubOrigin(env, request)}/#/account?token=${encodeURIComponent(token)}`;
	const oidcReturn = sanitizeOidcReturn(body.oidcReturn);
	if (oidcReturn) {
		verifyUrl += `&oidc_return=${encodeURIComponent(oidcReturn)}`;
	}
	if (pendingId) {
		verifyUrl += `&pending=${encodeURIComponent(pendingId)}`;
	}

	let emailed = false;
	if (env.RESEND_API_KEY) {
		const from = env.MAGIC_LINK_FROM ?? "Sockeye Games <onboarding@resend.dev>";
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${env.RESEND_API_KEY}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from,
				to: [email],
				subject: "Sign in to Sockeye Games",
				text: `Sign in to Sockeye Games:\n\n${verifyUrl}\n\nThis link expires in ${MAGIC_LINK_MINUTES} minutes. If a child's device is waiting, open this link on your phone, sign in, choose who is playing, and approve. The child's device will continue on its own.\n\nIf you did not request it, ignore this email.`,
			}),
		});
		emailed = res.ok;
		if (!res.ok) {
			const detail = await res.text();
			console.error("Resend failed", detail);
		}
	} else {
		console.log("[magic-link]", verifyUrl);
	}

	return json(env, request, {
		ok: true,
		emailed,
		// Dev convenience when Resend is not configured
		...(emailed ? {} : { devVerifyUrl: verifyUrl }),
	});
};
