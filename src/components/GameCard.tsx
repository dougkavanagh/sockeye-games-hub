import type React from "react";
import type { GameListing } from "@/data/site";

type Props = {
	game: GameListing;
};

const STATUS_LABEL = {
	live: "Play free",
	preview: "Early preview",
	soon: "Soon",
} as const;

const STATUS_CLASS = {
	live: "bg-kelp-500/25 text-sea-300",
	preview: "bg-salmon-300/20 text-salmon-300",
	soon: "bg-ice-100/10 text-ice-200/70",
} as const;

export function GameCard({ game }: Props) {
	const clickable = Boolean(
		game.href && (game.status === "live" || game.status === "preview"),
	);

	const className =
		"group relative block overflow-hidden rounded-2xl border border-ice-200/15 bg-depth-900/80 text-left shadow-[0_16px_40px_rgba(7,42,50,0.35)] transition duration-300 hover:bg-depth-800 hover:[border-color:var(--accent)] hover:[box-shadow:0_18px_46px_var(--accent-glow)]";

	// Tint the card's hover state with the accent sampled from its own art.
	const accentVars = {
		"--accent": `${game.accent}80`,
		"--accent-glow": `${game.accent}40`,
	} as React.CSSProperties;

	return (
		<div
			style={accentVars}
			className={clickable ? className : `${className} opacity-80`}
		>
			{clickable && (
				<a
					href={game.href}
					target="_blank"
					rel="noreferrer"
					className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sea-300"
				>
					<span className="sr-only">Play {game.title}</span>
				</a>
			)}
			<div className="relative aspect-[2/1] overflow-hidden bg-depth-950">
				<img
					src={game.art}
					alt=""
					loading="lazy"
					className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
				/>
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 bg-gradient-to-t from-depth-900 via-depth-900/35 to-transparent"
				/>
				<div
					aria-hidden
					style={{ backgroundColor: game.accent }}
					className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-50"
				/>
				<div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
					<h3 className="m-0 font-display text-2xl leading-tight text-ice-50 drop-shadow-[0_2px_8px_rgba(7,42,50,0.9)]">
						{game.title}
					</h3>
					<span
						className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider backdrop-blur-sm ${STATUS_CLASS[game.status]}`}
					>
						{STATUS_LABEL[game.status]}
					</span>
				</div>
			</div>
			<div className="p-6 pt-4">
				<p className="mb-4 text-sm leading-relaxed text-ice-200/75">
					{game.tagline}
				</p>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<p
						style={{ color: game.accent }}
						className="text-xs uppercase tracking-[0.14em] opacity-70"
					>
						{game.skills}
					</p>
					{game.appStoreHref && (
						<a
							href={game.appStoreHref}
							target="_blank"
							rel="noreferrer"
							className="relative z-20 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ice-200/20 bg-depth-950/80 px-2.5 py-1 text-[11px] font-semibold text-ice-100 transition hover:border-sea-300/60 hover:bg-sea-400/15"
						>
							<svg
								viewBox="0 0 14 17"
								width="11"
								height="13"
								aria-hidden="true"
								className="fill-current"
							>
								<title>App Store</title>
								<path d="M11.6 9.03c-.02-2.06 1.68-3.05 1.76-3.1-.96-1.4-2.45-1.59-2.98-1.61-1.26-.13-2.47.75-3.11.75-.65 0-1.64-.73-2.7-.71-1.38.02-2.66.81-3.37 2.05-1.45 2.51-.37 6.22 1.03 8.26.69 1 1.51 2.12 2.59 2.08 1.04-.04 1.44-.67 2.7-.67 1.25 0 1.61.67 2.7.65 1.12-.02 1.82-1.01 2.5-2.02.8-1.16 1.12-2.29 1.14-2.35-.03-.01-2.14-.82-2.16-3.33zM9.55 2.98c.57-.69.96-1.65.85-2.61-.82.03-1.83.55-2.42 1.24-.53.61-.99 1.6-.87 2.54.92.07 1.87-.47 2.44-1.17z" />
							</svg>
							App Store
						</a>
					)}
				</div>
			</div>
		</div>
	);
}
