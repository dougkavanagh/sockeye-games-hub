# Sockeye Games — OIDC Save Integration Guide

This guide explains how a Sockeye game integrates with the hub for authenticated game saves.

## Overview

The hub (`https://sockeyegames.org`) is the OIDC Identity Provider (IDP). Your game is a pre-registered public client. The flow is:

1. Your game initiates sign-in by redirecting the user to the hub's authorize endpoint.
2. The parent signs in on the hub (magic-link email). The child's device can wait while the parent opens that email on another phone; after the parent approves, the waiting device receives the session and continues.
3. The hub redirects back to your game with an authorization code.
4. Your game exchanges the code for an access token.
5. Your game calls the save endpoint with the access token.

## Your Client ID

Each game's `client_id` is its game ID (the `id` field in `src/data/site.ts` on the hub):

| Game | client_id |
|------|-----------|
| Final Quest | `final-quest` |
| Pizza Perfection | `pizza-perfection` |
| Pharoah's Tomb | `pharoahs-tomb` |
| ImmuniTD | `immunitd` |
| Peptidy | `peptidy` |
| Doctor You | `dryou` |
| Temple of the Morning Star | `temple-of-the-morning-star` |
| Zombie Canyon | `zombie-canyon` |
| Mathblaster | `mathblaster` |
| MoneyTimes | `moneytimes` |
| Graphical | `graphical` |

## Endpoints

| Endpoint | URL |
|----------|-----|
| OIDC Discovery | `https://sockeyegames.org/.well-known/openid-configuration` |
| Authorization | `https://sockeyegames.org/api/oidc/authorize` |
| Token | `https://sockeyegames.org/api/oidc/token` |
| UserInfo | `https://sockeyegames.org/api/oidc/userinfo` |
| Save (GET) | `https://sockeyegames.org/api/progress/{your-game-id}` |
| Save (PUT) | `https://sockeyegames.org/api/progress/{your-game-id}` |
| Tickets (GET/POST) | `https://sockeyegames.org/api/tickets` |
| Account delete (DELETE) | `https://sockeyegames.org/api/account` |
| UGC report (POST) | `https://sockeyegames.org/api/moderation/report` |
| UGC blocks (GET/POST) | `https://sockeyegames.org/api/moderation/blocks` |

## Authorization Code Flow with PKCE

### Step 1 — Generate PKCE parameters

```typescript
// Generate a random code_verifier (43-128 chars, URL-safe)
function generateCodeVerifier(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// Compute code_challenge = BASE64URL(SHA256(code_verifier))
async function computeCodeChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
```

### Step 2 — Redirect to authorize

```typescript
async function startSignIn(redirectUri: string) {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await computeCodeChallenge(codeVerifier);
  const state = crypto.randomUUID();

  // Persist these for the callback. Use localStorage as well as
  // sessionStorage: a Capacitor authorize step may leave the WebView, and
  // sessionStorage is gone on return.
  sessionStorage.setItem("oidc_code_verifier", codeVerifier);
  sessionStorage.setItem("oidc_state", state);
  localStorage.setItem("oidc_code_verifier", codeVerifier);
  localStorage.setItem("oidc_state", state);

  const params = new URLSearchParams({
    client_id: "your-game-id",        // ← replace with your game's client_id
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile offline_access",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  window.location.href = `https://sockeyegames.org/api/oidc/authorize?${params}`;
}
```

### Step 3 — Handle the callback

Your `redirect_uri` page receives `?code=...&state=...`:

```typescript
async function handleCallback(): Promise<string | null> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");

  const savedState =
    sessionStorage.getItem("oidc_state") ?? localStorage.getItem("oidc_state");
  const codeVerifier =
    sessionStorage.getItem("oidc_code_verifier") ??
    localStorage.getItem("oidc_code_verifier");
  sessionStorage.removeItem("oidc_state");
  sessionStorage.removeItem("oidc_code_verifier");
  localStorage.removeItem("oidc_state");
  localStorage.removeItem("oidc_code_verifier");

  if (!code || state !== savedState || !codeVerifier) return null;

  const res = await fetch("https://sockeyegames.org/api/oidc/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: "your-game-id",     // ← replace with your game's client_id
      code,
      redirect_uri: window.location.origin + "/callback",  // must match what you used in step 2
      code_verifier: codeVerifier,
    }),
  });

  if (!res.ok) return null;
  const data = await res.json() as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
  // Persist both. Access tokens last 1 hour; refresh tokens last 30 days and
  // are rotated on every successful refresh_token grant.
  storeTokens(data.access_token, data.refresh_token ?? null, data.expires_in);
  return data.access_token;
}
```

### Step 4 — Save and load game progress

Use `Authorization: Bearer <access_token>` on all progress API calls.

```typescript
const HUB = "https://sockeyegames.org";
const GAME_ID = "your-game-id"; // ← replace with your game's client_id

async function loadProgress(token: string): Promise<unknown | null> {
  const res = await fetch(`${HUB}/api/progress/${GAME_ID}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json() as { blob: unknown };
  return data.blob;
}

async function saveProgress(token: string, blob: unknown): Promise<boolean> {
  const res = await fetch(`${HUB}/api/progress/${GAME_ID}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ blob }),
  });
  return res.ok;
}
```

## When to Show Sign-In UI

On game load, check if you have a stored access token and it's not expired. If not:
- Show a "Save progress" button or banner — **do not** auto-redirect.
- When the user clicks it, call `startSignIn()`.
- After the callback and token exchange, store the token (e.g. `localStorage`).

**Token expiry:** access tokens are valid for 1 hour. Include `offline_access` in
`scope` so the token response also carries a refresh token (30 days). Refresh
silently with `grant_type=refresh_token` before the access token ages out; only
fall back to a full authorize when the refresh token is gone. Silent re-authorize
via the shared cookie jar still works on device, but refresh is the reliable path
for long play sessions without bouncing through Safari.

```typescript
function storeTokens(
  accessToken: string,
  refreshToken: string | null,
  expiresIn: number,
) {
  localStorage.setItem("sockeye_token", accessToken);
  localStorage.setItem("sockeye_token_exp", String(Date.now() + expiresIn * 1000));
  if (refreshToken) localStorage.setItem("sockeye_refresh", refreshToken);
}

async function getAccessToken(): Promise<string | null> {
  const token = localStorage.getItem("sockeye_token");
  const exp = Number(localStorage.getItem("sockeye_token_exp") ?? 0);
  if (token && exp > Date.now() + 60_000) return token;

  const refresh = localStorage.getItem("sockeye_refresh");
  if (!refresh) return null;

  const res = await fetch("https://sockeyegames.org/api/oidc/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: "your-game-id",
      refresh_token: refresh,
    }),
  });
  if (!res.ok) {
    localStorage.removeItem("sockeye_token");
    localStorage.removeItem("sockeye_token_exp");
    localStorage.removeItem("sockeye_refresh");
    return null;
  }
  const data = await res.json() as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
  // Always replace the refresh token — the hub rotates on every use.
  storeTokens(data.access_token, data.refresh_token ?? null, data.expires_in);
  return data.access_token;
}
```

## Error Cases

- `400 { error: "Select a kid profile first" }` — The parent hasn't selected a kid profile on the hub. Show a message: "Please visit [sockeyegames.org](https://sockeyegames.org) to set up a kid profile, then try again."
- `401 { error: "Unauthorized" }` — Token is missing or expired. Re-authorize.
- `413 { error: "blob too large" }` — Save data exceeds 500KB. Compress or reduce save data.

## Leaderboards and the public name

Leaderboard rows are public, so they are published under a **public name** the
player chooses, never under anything derived from their email. The name lives on
the account and is shared by every Sockeye game.

| Method | URL | Purpose |
| --- | --- | --- |
| `GET` | `/api/public-name` | `{ publicName, minLength, maxLength }` — `publicName` is `null` until the player picks one |
| `PUT` | `/api/public-name` | `{ publicName }` → saves it and renames the player's existing board rows |
| `GET` | `/api/leaderboard/<gameId>/<scenarioId>?physicianMode=0` | Top 100, no auth needed |
| `POST` | `/api/leaderboard/<gameId>/<scenarioId>` | Post a personal best |

Both auth styles work (session cookie or `Authorization: Bearer`).

Posting a score without a public name set returns
`409 { error: "Public name required", code: "public_name_required" }` and writes
nothing. That is the consent gate: ask the player for a name, `PUT` it, then
retry the score. A player who declines simply stays off the boards.

Names are normalized (whitespace collapsed) and vetted: 2-20 characters,
letters/digits/space and `. ' _ -`, must start with a letter or digit, and may
not contain `@`. A rejected name comes back as `400 { error: "<reason>" }`,
worded for display.

A public ranking name is user-generated content. Games must offer **Report**
and **Block** on a board row (Apple 1.2). Report may be unauthenticated.
Block is local-first; when signed in, also `POST /api/moderation/blocks` so
the hub hides that name on later fetches.

## Account deletion (Apple 5.1.1(v))

If the game shows Sign in, it must also show **Delete account** while signed
in. That call is initiated in the app, not only on the hub Account page.

```typescript
async function deleteAccount(token: string): Promise<boolean> {
  const res = await fetch("https://sockeyegames.org/api/account", {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  return res.ok;
}
```

The hub removes the user, profiles, sessions, refresh tokens, synced saves,
and leaderboard rows. The game then drops its Keychain/local tokens. Device
saves that never synced stay on the device.

## App Review demo login

Apple asks for static credentials. The hub Account page also accepts a
password when `APP_REVIEW_EMAIL` and `APP_REVIEW_PASSWORD` are set
(`POST /api/auth/password`). That path creates the user if needed and a
kid profile named Review so progress sync is not stuck on "select a
profile". Ordinary players still use the magic-link email.

## Filing GitHub tickets (trusted reporters)

Trusted Sockeye accounts (allowlisted emails on the hub) can open GitHub issues
from the hub Account page, or from a signed-in game via the same API.

| Endpoint | URL |
|----------|-----|
| Eligibility (GET) | `https://sockeyegames.org/api/tickets` |
| Create issue (POST) | `https://sockeyegames.org/api/tickets` |

Auth: session cookie **or** `Authorization: Bearer <access_token>` (same as
progress). Non-allowlisted users get `403`. The form on Account only renders
when `GET /api/me` returns `canFileTickets: true`.

`gameId` selects the target repo (same ids as OIDC `client_id`). Omit or use
`hub` for `dougkavanagh/sockeye-games-hub`.

```typescript
async function canFileTickets(token: string): Promise<boolean> {
  const res = await fetch("https://sockeyegames.org/api/tickets", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { canFileTickets: boolean };
  return data.canFileTickets;
}

async function fileTicket(
  token: string,
  input: { title: string; body: string; gameId?: string; context?: string },
): Promise<{ url: string | null; number: number | null } | null> {
  const res = await fetch("https://sockeyegames.org/api/tickets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: input.title,
      body: input.body,
      gameId: input.gameId ?? "your-game-id", // ← replace; omit for hub repo
      context: input.context,
    }),
  });
  if (res.status === 403) return null; // not a trusted reporter — hide UI
  if (!res.ok) return null;
  const data = (await res.json()) as {
    url: string | null;
    number: number | null;
  };
  return { url: data.url, number: data.number };
}
```

UI guidance for games: only show “Report issue” after sign-in, and only when
`canFileTickets` is true (or after a successful eligibility GET). Never embed a
GitHub token in the game.

## Local Development

For local development of a game (typically on `http://localhost:5177`; ImmuniTD uses `http://localhost:5190`; Peptidy uses `http://localhost:5192`):

1. Run the hub locally: `bun run dev:pages` (in the sockeye-games-hub directory) — API runs on `http://localhost:8788`.
2. Set `redirect_uri` to `{origin}/callback` (e.g. `http://localhost:5190/callback`). Those localhost ports are in the allowed list.
3. Point your OIDC calls at `http://localhost:8788` instead of `https://sockeyegames.org` (e.g. `VITE_SOCKEYE_HUB_URL`).
4. The hub in dev mode returns `devVerifyUrl` in the magic-link response — no email needed, just open the URL.

## Native (Capacitor / iOS)

Games wrapping in Capacitor run at `capacitor://localhost` (iOS) or `http://localhost` (Android). Session cookies on `sockeyegames.org` cannot be sent from those origins, so native **must** use this OIDC Bearer flow. Do not call `/api/progress` with `credentials: "include"` from a native shell.

- **Use a per-app redirect scheme**: `org.sockeyegames.{your-game-id}://callback`. Every client also allows `capacitor://localhost`, but that string is identical for every Capacitor app — routing a callback to it means registering `capacitor` in `Info.plist`, and two Sockeye games installed side by side would both claim it. Prefer the per-app scheme.
- **Open the authorize URL with `ASWebAuthenticationSession`**, not `@capacitor/browser`. Two reasons: it intercepts its `callbackURLScheme` without any `Info.plist` registration, and it shares Safari's cookie jar — which is what makes the hub's silent re-authorize work when the access token expires. `SFSafariViewController` (what `@capacitor/browser` opens) shares no cookies, so every expiry becomes another magic-link email.
- Do **not** set `prefersEphemeralWebBrowserSession`. It throws away the cookie that makes re-authorize silent.
- Persist PKCE `code_verifier` and `state` in `localStorage` or `@capacitor/preferences`, not sessionStorage alone: the authorize step may outlive the WebView's session storage.
- **Access and refresh tokens belong in the Keychain**, not `localStorage` and not `@capacitor/preferences` (which is `UserDefaults`, unencrypted). Store both; refresh is how a long session survives without another Safari bounce.
- Token and progress calls stay `Authorization: Bearer`. CORS already allows `capacitor://localhost` and `http://localhost`.
- When Capacitor is not present, `location.assign` plus the web callback is enough.

### Reference implementation

Two games ship this today, and the files are vendored copies of each other —
copy them rather than writing a third version, and keep the copies in step:

| Piece | Doctor You | Final Quest |
| --- | --- | --- |
| Platform seam | `src/game/authPlatform.ts` | `src/auth/authPlatform.ts` |
| PKCE client | `src/game/account.ts` | `src/auth/account.ts` |
| Native half | `src/game/nativeAuth.ts` | `src/auth/nativeAuth.ts` |
| Swift plugin | `ios/App/App/NativeAuthPlugin.swift` | same path |
| Plugin registration | `ios/App/App/MainViewController.swift` | same path |

Only three things are game specific: the callback scheme, the storage-key
prefix, and the client id / save endpoint defaults. Everything else is
identical.

Two details that are easy to get wrong:

- **The plugin is registered by hand.** `capacitor.config.json` is generated by
  `cap sync` from installed npm plugins, and this one lives in the app target,
  so `MainViewController` calls `bridge?.registerPluginInstance(...)` in
  `capacitorDidLoad()`. `Main.storyboard` must point at `MainViewController`
  (custom module `App`), not `CAPBridgeViewController`.
- **The callback scheme is not the bundle id.** A bundle id may not contain a
  hyphen, so a game whose id has one — `final-quest` — has
  `appId: "org.sockeyegames.finalquest"` and
  `callbackURLScheme: "org.sockeyegames.final-quest"`. `callbackURLScheme` is a
  plain string matched literally, and the hyphenated form is what this hub
  allow-lists. Do not "fix" the mismatch.

### Switching kid profiles on native

`PUT /api/profiles` updates the **session row**, and a Bearer client has no session. The active profile is a claim baked into the access token at authorize time, so on native, switching profiles means running the authorize flow again rather than calling that endpoint. `GET /api/oidc/userinfo` returns `profile_id`, `profile_name`, and the full `profiles` list, so a game can still show who is signed in and who else exists.

**Re-authorizing on its own does not switch profiles.** `/api/oidc/authorize` reads `session.activeProfileId` from the hub session, there is no `prompt` parameter, and the shared Safari cookie jar makes the second authorize silent — so it hands back the same profile. The parent has to change who is playing **on the hub** first; the game's re-authorize then picks up the new claim.

So an in-app profile switcher does not belong on a Bearer session. Ask `canSwitchProfile()` rather than sniffing the platform (a web player who signs in through PKCE is in the same position), and when it is false, show who is playing and point at the hub. Both shipped games do exactly this.

## No-Auth Fallback

Games are not required to use OIDC. Local saves (e.g. `localStorage`) are always acceptable as a fallback when the user is not signed in. Show sign-in as an optional feature, not a gate.
