import { type FormEvent, useEffect, useState } from "react";
import { TicketForm } from "@/components/TicketForm";
import type { PageId } from "@/data/site";
import {
	approvePendingLogin,
	createPendingLogin,
	createProfile,
	deleteAccount,
	fetchMe,
	type KidProfile,
	logout,
	type MeResponse,
	passwordLogin,
	pollPendingLogin,
	savePublicName,
	selectProfile,
	sendMagicLink,
	verifyMagicLink,
} from "@/lib/api";
import {
	accountTokenFromUrl,
	oidcReturnFromUrl,
	pendingIdFromUrl,
} from "@/lib/routing";

const PENDING_POLL_KEY = "sockeye.pending.poll";
const PENDING_ID_KEY = "sockeye.pending.id";

function readPendingWait(): { pendingId: string; pollToken: string } | null {
	try {
		const pendingId = sessionStorage.getItem(PENDING_ID_KEY);
		const pollToken = sessionStorage.getItem(PENDING_POLL_KEY);
		if (pendingId && pollToken) return { pendingId, pollToken };
	} catch {
		// Private mode can block sessionStorage; the parent can still open the link here.
	}
	return null;
}

function writePendingWait(pendingId: string, pollToken: string): void {
	try {
		sessionStorage.setItem(PENDING_ID_KEY, pendingId);
		sessionStorage.setItem(PENDING_POLL_KEY, pollToken);
	} catch {
		// Waiting still works if the parent opens the link on this device.
	}
}

function clearPendingWait(): void {
	try {
		sessionStorage.removeItem(PENDING_ID_KEY);
		sessionStorage.removeItem(PENDING_POLL_KEY);
	} catch {
		// Ignore.
	}
}

function replaceAccountHash(pendingId?: string | null): void {
	const params = new URLSearchParams();
	const oidcReturn = oidcReturnFromUrl();
	if (oidcReturn) params.set("oidc_return", oidcReturn);
	if (pendingId) params.set("pending", pendingId);
	const query = params.toString();
	window.location.hash = query ? `#/account?${query}` : "#/account";
}

function isParentApproveDevice(pendingId: string | null): boolean {
	if (!pendingId) return false;
	return readPendingWait()?.pendingId !== pendingId;
}

type Props = {
	onNavigate: (page: PageId) => void;
};

export function AccountPage({ onNavigate }: Props) {
	const [me, setMe] = useState<MeResponse | null>(null);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [status, setStatus] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [displayName, setDisplayName] = useState("");
	const [publicName, setPublicName] = useState("");
	const [justSignedIn, setJustSignedIn] = useState(false);
	const [deleteArmed, setDeleteArmed] = useState(false);
	const [waitingForParent, setWaitingForParent] = useState(
		() => readPendingWait() !== null,
	);
	const [handoffApproved, setHandoffApproved] = useState(false);

	const refresh = async () => {
		const next = await fetchMe();
		setMe(next);
	};

	useEffect(() => {
		void fetchMe()
			.then(setMe)
			.catch((err: Error) => setError(err.message));
	}, []);

	useEffect(() => {
		const verifyFromHash = () => {
			const token = accountTokenFromUrl();
			if (!token) return;
			const pendingId = pendingIdFromUrl();
			setBusy(true);
			verifyMagicLink(token)
				.then(async () => {
					if (isParentApproveDevice(pendingId)) {
						// Parent opened the link on their own device. Keep this page
						// signed in so they can approve, and leave the child's device waiting.
						replaceAccountHash(pendingId);
						setStatus(
							"Signed in. Choose who is playing, then approve the child's device.",
						);
						setMe(await fetchMe());
						return;
					}
					if (pendingId) {
						try {
							await approvePendingLogin(pendingId);
						} catch {
							// Profile may still need selecting; the signed-in page can approve.
						}
					}
					const oidcReturn = oidcReturnFromUrl();
					if (oidcReturn) {
						window.location.href = `/api/oidc/authorize?${oidcReturn}`;
						return;
					}
					window.location.hash = "#/account";
					setStatus("Signed in.");
					setJustSignedIn(true);
					setMe(await fetchMe());
				})
				.catch((err: Error) => setError(err.message))
				.finally(() => setBusy(false));
		};
		verifyFromHash();
		window.addEventListener("hashchange", verifyFromHash);
		return () => window.removeEventListener("hashchange", verifyFromHash);
	}, []);

	useEffect(() => {
		if (!waitingForParent) return;
		const waiter = readPendingWait();
		if (!waiter) {
			setWaitingForParent(false);
			return;
		}
		let cancelled = false;
		const tick = async () => {
			try {
				const result = await pollPendingLogin(waiter.pollToken);
				if (cancelled) return;
				if (result.status === "approved") {
					clearPendingWait();
					setWaitingForParent(false);
					const oidcReturn = result.oidcReturn ?? oidcReturnFromUrl();
					if (oidcReturn) {
						window.location.href = `/api/oidc/authorize?${oidcReturn}`;
						return;
					}
					window.location.hash = "#/account";
					setStatus("Signed in.");
					setJustSignedIn(true);
					setMe(await fetchMe());
					return;
				}
				if (result.status === "expired" || result.status === "consumed") {
					clearPendingWait();
					setWaitingForParent(false);
					setError("That sign-in request expired. Send a new link.");
				}
			} catch {
				// Keep waiting; a transient poll failure should not cancel the handoff.
			}
		};
		void tick();
		const timer = window.setInterval(() => {
			void tick();
		}, 2000);
		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [waitingForParent]);

	const onSend = async (e: FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setError(null);
		setStatus(null);
		try {
			const oidcReturn = oidcReturnFromUrl();
			const pending = await createPendingLogin(oidcReturn ?? undefined);
			writePendingWait(pending.pendingId, pending.pollToken);
			const res = await sendMagicLink(
				email,
				oidcReturn ?? undefined,
				pending.pendingId,
			);
			setWaitingForParent(true);
			if (res.devVerifyUrl) {
				setStatus(
					`Dev mode: magic link ready — open ${res.devVerifyUrl} (also logged on the server). This screen will continue after the link is approved.`,
				);
			} else {
				setStatus(
					"Check the parent email. Open the link on this device or on the parent's phone. This screen continues once the sign-in is approved.",
				);
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : "Something went wrong");
		} finally {
			setBusy(false);
		}
	};

	const finishSignIn = async (oidcReturn = oidcReturnFromUrl()) => {
		const pendingId = pendingIdFromUrl();
		if (isParentApproveDevice(pendingId)) {
			replaceAccountHash(pendingId);
			setStatus(
				"Signed in. Choose who is playing, then approve the child's device.",
			);
			setMe(await fetchMe());
			return;
		}
		if (oidcReturn) {
			window.location.href = `/api/oidc/authorize?${oidcReturn}`;
			return;
		}
		window.location.hash = "#/account";
		setStatus("Signed in.");
		setJustSignedIn(true);
		setMe(await fetchMe());
	};

	const onApproveHandoff = async () => {
		const pendingId = pendingIdFromUrl();
		if (!pendingId) return;
		setBusy(true);
		setError(null);
		try {
			await approvePendingLogin(pendingId);
			setHandoffApproved(true);
			setStatus(
				"Approved. The child's device should continue on its own. You can close this page.",
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not approve");
		} finally {
			setBusy(false);
		}
	};

	const onPassword = async (e: FormEvent) => {
		e.preventDefault();
		if (!email.trim()) {
			setError("Enter the email above, then the password.");
			return;
		}
		setBusy(true);
		setError(null);
		setStatus(null);
		try {
			await passwordLogin(email, password);
			await finishSignIn();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Sign-in failed");
		} finally {
			setBusy(false);
		}
	};

	const onLogout = async () => {
		setBusy(true);
		try {
			await logout();
			setMe({ authenticated: false });
			setStatus("Signed out.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Logout failed");
		} finally {
			setBusy(false);
		}
	};

	const onDeleteAccount = async () => {
		setBusy(true);
		setError(null);
		try {
			await deleteAccount();
			setMe({ authenticated: false });
			setDeleteArmed(false);
			setStatus("Account deleted.");
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not delete the account",
			);
		} finally {
			setBusy(false);
		}
	};

	const onSavePublicName = async (e: FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setError(null);
		try {
			await savePublicName(publicName);
			await refresh();
			setStatus("Public name saved.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save that name");
		} finally {
			setBusy(false);
		}
	};

	const onCreateProfile = async (e: FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setError(null);
		try {
			await createProfile({ displayName });
			setDisplayName("");
			await refresh();
			setStatus("Profile created.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not create profile");
		} finally {
			setBusy(false);
		}
	};

	const onSelect = async (profile: KidProfile) => {
		setBusy(true);
		setError(null);
		try {
			await selectProfile(profile.id);
			await refresh();
			setStatus(`Playing as ${profile.displayName}.`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not select profile");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="mx-auto max-w-lg px-5 py-14">
			<h1 className="font-display text-4xl text-ice-50 sm:text-5xl">Account</h1>
			<p className="mt-3 text-ice-200/75">
				Parent sign-in with a magic link. Optional: kids can keep playing
				offline with local saves. If the child started sign-in on another
				device, open the email here, choose who is playing, and approve.
			</p>

			{error && (
				<p className="mt-6 rounded-lg border border-salmon-500/40 bg-salmon-500/10 px-4 py-3 text-sm text-salmon-400">
					{error}
				</p>
			)}
			{status && (
				<p className="mt-6 rounded-lg border border-ice-200/15 bg-ice-100/5 px-4 py-3 text-sm text-ice-100">
					{status}
				</p>
			)}

			{!me && <p className="mt-8 text-sm text-ice-200/50">Loading session…</p>}

			{me && !me.authenticated && waitingForParent && (
				<p className="mt-6 text-sm text-ice-200/70">
					Waiting for a parent to open the email and approve this device.
				</p>
			)}

			{me && !me.authenticated && (
				<div className="mt-8 space-y-8">
					<form onSubmit={onSend} className="space-y-4">
						<label className="block text-sm text-ice-200/80">
							Parent email
							<input
								type="email"
								required
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								className="mt-2 w-full rounded-lg border border-ice-200/15 bg-depth-900 px-3 py-2.5 text-ice-50 outline-none ring-sea-400/40 focus:ring-2"
								placeholder="you@example.com"
								autoComplete="email"
							/>
						</label>
						<button
							type="submit"
							disabled={busy}
							className="rounded-lg bg-salmon-500 px-5 py-2.5 text-sm font-semibold text-ice-50 transition hover:bg-salmon-400 disabled:opacity-60"
						>
							Email me a sign-in link
						</button>
					</form>
					<form onSubmit={onPassword} className="space-y-4">
						<p className="text-sm text-ice-200/60">
							Or sign in with a password, if you have one.
						</p>
						<label className="block text-sm text-ice-200/80">
							Password
							<input
								type="password"
								required
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								className="mt-2 w-full rounded-lg border border-ice-200/15 bg-depth-900 px-3 py-2.5 text-ice-50 outline-none ring-sea-400/40 focus:ring-2"
								autoComplete="current-password"
							/>
						</label>
						<button
							type="submit"
							disabled={busy}
							className="rounded-lg border border-ice-200/20 px-5 py-2.5 text-sm font-medium text-ice-100 hover:bg-ice-100/5 disabled:opacity-60"
						>
							Sign in with password
						</button>
					</form>
				</div>
			)}

			{me?.authenticated && justSignedIn && (
				<div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sea-400/30 bg-sea-400/10 p-5">
					<p className="text-ice-50">You&apos;re signed in — ready to play?</p>
					<button
						type="button"
						onClick={() => onNavigate("games")}
						className="shrink-0 rounded-lg bg-salmon-500 px-5 py-2.5 text-sm font-semibold text-ice-50 transition hover:bg-salmon-400"
					>
						Play now
					</button>
				</div>
			)}

			{me?.authenticated && pendingIdFromUrl() && !handoffApproved && (
				<div className="mt-6 rounded-2xl border border-sea-400/30 bg-sea-400/10 p-5">
					<p className="text-ice-50">
						A child&apos;s device is waiting for this sign-in.
					</p>
					<p className="mt-2 text-sm text-ice-200/70">
						Choose who is playing below, then approve. The child&apos;s device
						will continue on its own.
					</p>
					<button
						type="button"
						disabled={busy || !me.activeProfileId}
						onClick={() => {
							void onApproveHandoff();
						}}
						className="mt-4 rounded-lg bg-salmon-500 px-5 py-2.5 text-sm font-semibold text-ice-50 transition hover:bg-salmon-400 disabled:opacity-60"
					>
						{me.activeProfileId
							? "Approve child's device"
							: "Select a kid profile first"}
					</button>
				</div>
			)}

			{me?.authenticated && (
				<div className="mt-8 space-y-8">
					<div className="rounded-2xl border border-ice-200/10 bg-depth-900/70 p-5">
						<p className="text-xs uppercase tracking-[0.14em] text-ice-200/45">
							Signed in as
						</p>
						<p className="mt-1 text-ice-50">{me.email}</p>
						<div className="mt-4 flex items-center gap-4">
							<button
								type="button"
								onClick={() => onNavigate("games")}
								className="text-sm font-semibold text-sea-300 hover:text-sea-200"
							>
								Play games
							</button>
							<button
								type="button"
								onClick={onLogout}
								disabled={busy}
								className="text-sm text-ice-200/60 hover:text-ice-50"
							>
								Sign out
							</button>
						</div>
					</div>

					<section>
						<h2 className="font-display text-2xl text-ice-50">Public name</h2>
						<p className="mt-1 text-sm text-ice-200/60">
							The name games show on shared leaderboards. It is the only thing
							other players see. Leave it blank and your scores stay off the
							boards entirely.
						</p>
						<form
							onSubmit={onSavePublicName}
							className="mt-4 flex flex-wrap items-end gap-3"
						>
							<label className="text-xs uppercase tracking-[0.14em] text-ice-200/45">
								Name on leaderboards
								<input
									type="text"
									value={publicName}
									onChange={(e) => setPublicName(e.target.value)}
									maxLength={20}
									placeholder={me.publicName ?? "Not set"}
									className="mt-1 block w-56 rounded-lg border border-ice-200/15 bg-depth-900/70 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-200/30"
								/>
							</label>
							<button
								type="submit"
								disabled={busy || publicName.trim().length < 2}
								className="rounded-lg bg-sea-600 px-4 py-2 text-sm font-semibold text-ice-50 transition hover:bg-sea-500 disabled:opacity-50"
							>
								Save
							</button>
						</form>
					</section>

					<section>
						<h2 className="font-display text-2xl text-ice-50">Kid profiles</h2>
						<p className="mt-1 text-sm text-ice-200/60">
							Active profile is used when games sync progress.
						</p>
						<ul className="mt-4 space-y-2">
							{me.profiles.map((profile) => {
								const active = me.activeProfileId === profile.id;
								return (
									<li key={profile.id}>
										<button
											type="button"
											onClick={() => onSelect(profile)}
											disabled={busy}
											className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
												active
													? "border-sea-400/50 bg-sea-400/10"
													: "border-ice-200/10 bg-depth-900/50 hover:border-ice-200/25"
											}`}
										>
											<span className="text-ice-50">{profile.displayName}</span>
											{active && (
												<span className="text-xs font-semibold uppercase tracking-wider text-sea-300">
													Active
												</span>
											)}
										</button>
									</li>
								);
							})}
							{me.profiles.length === 0 && (
								<p className="text-sm text-ice-200/50">No profiles yet.</p>
							)}
						</ul>

						<form onSubmit={onCreateProfile} className="mt-4 flex gap-2">
							<input
								value={displayName}
								onChange={(e) => setDisplayName(e.target.value)}
								required
								maxLength={40}
								placeholder="Display name"
								className="min-w-0 flex-1 rounded-lg border border-ice-200/15 bg-depth-900 px-3 py-2.5 text-ice-50 outline-none ring-sea-400/40 focus:ring-2"
							/>
							<button
								type="submit"
								disabled={busy}
								className="shrink-0 rounded-lg border border-ice-200/20 px-4 py-2.5 text-sm font-medium text-ice-100 hover:bg-ice-100/5 disabled:opacity-60"
							>
								Add
							</button>
						</form>
					</section>

					{me.canFileTickets && <TicketForm disabled={busy} />}

					<section className="rounded-2xl border border-salmon-500/25 bg-salmon-500/5 p-5">
						<h2 className="font-display text-2xl text-ice-50">
							Delete account
						</h2>
						<p className="mt-1 text-sm text-ice-200/60">
							Removes this Sockeye Games account, kid profiles, synced saves,
							and leaderboard names. Games on a device keep local progress. This
							cannot be undone.
						</p>
						{!deleteArmed ? (
							<button
								type="button"
								onClick={() => setDeleteArmed(true)}
								disabled={busy}
								className="mt-4 text-sm font-semibold text-salmon-400 hover:text-salmon-300 disabled:opacity-60"
							>
								Delete account
							</button>
						) : (
							<div className="mt-4 flex flex-wrap gap-3">
								<button
									type="button"
									onClick={() => void onDeleteAccount()}
									disabled={busy}
									className="rounded-lg bg-salmon-500 px-4 py-2 text-sm font-semibold text-ice-50 hover:bg-salmon-400 disabled:opacity-60"
								>
									Yes, delete my account
								</button>
								<button
									type="button"
									onClick={() => setDeleteArmed(false)}
									disabled={busy}
									className="text-sm text-ice-200/60 hover:text-ice-50"
								>
									Cancel
								</button>
							</div>
						)}
					</section>
				</div>
			)}
		</div>
	);
}
