import { expect, test } from "bun:test";
import {
	pendingLoginExpired,
	sanitizeOidcReturn,
} from "../functions/lib/pendingLogin";

test("sanitizeOidcReturn keeps a normal authorize query", () => {
	expect(
		sanitizeOidcReturn(
			"client_id=final-quest&redirect_uri=org.sockeyegames.final-quest://callback",
		),
	).toBe(
		"client_id=final-quest&redirect_uri=org.sockeyegames.final-quest://callback",
	);
});

test("sanitizeOidcReturn drops empty or oversized values", () => {
	expect(sanitizeOidcReturn("")).toBeNull();
	expect(sanitizeOidcReturn("<<<>>>")).toBeNull();
	expect(sanitizeOidcReturn("a".repeat(2001))).toBeNull();
});

test("pendingLoginExpired compares against the given clock", () => {
	expect(
		pendingLoginExpired(
			"2026-01-01T00:00:00.000Z",
			Date.parse("2026-01-01T00:00:01.000Z"),
		),
	).toBe(true);
	expect(
		pendingLoginExpired(
			"2026-01-01T00:00:02.000Z",
			Date.parse("2026-01-01T00:00:01.000Z"),
		),
	).toBe(false);
});
