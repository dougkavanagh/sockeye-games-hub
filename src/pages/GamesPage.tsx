import { GameCard } from "@/components/GameCard";
import { GAMES } from "@/data/site";

export function GamesPage() {
	return (
		<div className="mx-auto max-w-5xl px-5 py-14">
			<h1 className="font-display text-4xl text-ice-50 sm:text-5xl">Games</h1>
			<p className="mt-3 max-w-2xl text-ice-200/80">
				Pick a game and play on the web —{" "}
				<a
					href="https://apps.apple.com/ca/app/doctor-you/id6813692744"
					target="_blank"
					rel="noreferrer"
					className="text-sea-300 underline decoration-sea-300/40 underline-offset-2 hover:text-ice-50"
				>
					Doctor You
				</a>{" "}
				and{" "}
				<a
					href="https://apps.apple.com/ca/app/immunitd/id6826665889"
					target="_blank"
					rel="noreferrer"
					className="text-sea-300 underline decoration-sea-300/40 underline-offset-2 hover:text-ice-50"
				>
					ImmuniTD
				</a>{" "}
				are also on the App Store. Accounts are optional.
			</p>
			<div className="mt-10 grid gap-4 md:grid-cols-2">
				{GAMES.map((game) => (
					<GameCard key={game.id} game={game} />
				))}
			</div>
		</div>
	);
}
