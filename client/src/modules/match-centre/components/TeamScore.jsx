import { teamAbbrev } from "../utils/format.js";

export default function TeamScore({ team, card, active = false, batting = false }) {
  const score = card ? `${card.runs}/${card.wickets}` : "—";
  const sub = card ? `${card.overs} overs` : active ? "Yet to score" : "Yet to bat";

  return (
    <div className={`team-score${active ? " team-score--active" : ""}`}>
      <div className="team-score__identity">
        <span className="team-mark" aria-hidden="true">
          {teamAbbrev(team)}
        </span>
        <div className="team-score__name-wrap">
          <h3 className="team-score__name">{team}</h3>
          {batting && <span className="badge badge--soft">Batting</span>}
        </div>
      </div>
      <div className="team-score__numbers">
        <p className="team-score__runs tabular" aria-label={`${team}: ${card ? `${card.runs} for ${card.wickets}` : "no score"}`}>
          {score}
        </p>
        <p className="team-score__overs">{sub}</p>
      </div>
    </div>
  );
}
