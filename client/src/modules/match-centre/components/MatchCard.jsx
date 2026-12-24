import { Link } from "react-router-dom";
import { oversLine, phaseLabel, scoreLine, teamAbbrev } from "../utils/format.js";
import { matchPath } from "../../../shared/constants/routes.js";

export default function MatchCard({ match }) {
  const [teamA, teamB] = match.teams;
  const showScore = match.score !== null && match.score !== undefined;

  let meta = "Not started yet";
  if (match.phase === "live") {
    meta = showScore
      ? `${match.batting} ${scoreLine(match.score)} · ${oversLine(match.score)}`
      : "Awaiting the first delivery";
    if (match.running === false) meta += " · Simulator paused";
  } else if (match.phase === "completed") {
    meta = match.result || "Match completed";
  }

  const teamRow = (team) => {
    const isBatting = team === match.batting;
    const score = isBatting && showScore ? `${match.score.runs}/${match.score.wickets}` : "—";
    return (
      <li className="match-card__team">
        <span className="team-mark" aria-hidden="true">
          {teamAbbrev(team)}
        </span>
        <span className="match-card__team-name">{team}</span>
        <span className="match-card__team-score tabular" aria-label={`${team} score ${isBatting && showScore ? score : "not available"}`}>
          {score}
        </span>
      </li>
    );
  };

  return (
    <article className="card match-card" aria-labelledby={`match-${match.id}-title`}>
      <header className="match-card__head">
        <h2 id={`match-${match.id}-title`} className="match-card__title">
          {match.title}
        </h2>
        <span className={`status-pill status-pill--${match.phase}`}>{phaseLabel(match.phase)}</span>
      </header>
      <ul className="match-card__teams">
        {teamRow(teamA)}
        {teamRow(teamB)}
      </ul>
      <p className="match-card__meta">
        {match.phase === "live" && showScore && (
          <span className="tabular">
            {match.score.overs} overs · RR {match.score.runRate.toFixed(2)}
          </span>
        )}
        {match.phase === "live" && showScore ? ` · ${meta}` : meta}
      </p>
      <footer className="match-card__foot">
        <span className="match-card__format">{match.oversPerInnings} overs per side</span>
        <Link className="btn btn--primary btn--small" to={matchPath(match.id)}>
          View match
        </Link>
      </footer>
    </article>
  );
}
