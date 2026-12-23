import { MAGIC_LINK_MINUTES } from "./http";

export const PENDING_LOGIN_MINUTES = MAGIC_LINK_MINUTES;

export function sanitizeOidcReturn(value: string | undefined): string | null {
	if (!value) return null;
	const safe = value.replace(/[^a-zA-Z0-9=&%+._~:/?#@!$'()*,-]/g, "");
	if (safe.length === 0 || safe.length > 2000) return null;
	return safe;
}

export function pendingLoginExpired(
	expiresAt: string,
	now = Date.now(),
): boolean {
	return new Date(expiresAt).getTime() < now;
}
