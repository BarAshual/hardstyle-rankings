import { Link } from "react-router-dom";

export function SeasonNavigation({
  seasonId,
  current,
  seasonName,
  seasonState,
}: {
  seasonId: string;
  current: "rating" | "picks" | "admin";
  seasonName?: string;
  seasonState?: "SETUP" | "VOTING" | "LOCKED" | "REVEAL";
}) {
  const rating = current !== "rating";
  return (
    <nav className="season-navigation" aria-label="Season navigation">
      <Link to={`/seasons/${seasonId}`}>← Home</Link>
      {seasonName && (
        <p className="eyebrow season-navigation-season">{seasonName}</p>
      )}
      {(current === "rating" || seasonState !== "LOCKED") && <Link
        className="season-navigation-next"
        to={seasonState === "REVEAL" && rating ? `/seasons/${seasonId}/results` : `/seasons/${seasonId}/${rating ? "rate" : "my-picks"}`}
      >
        {seasonState === "REVEAL" && rating ? "Explore Results →" : rating ? "Rate tracks →" : "My Picks →"}
      </Link>}
    </nav>
  );
}
