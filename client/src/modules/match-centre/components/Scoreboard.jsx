import MatchHeader from "./MatchHeader.jsx";
import TeamScore from "./TeamScore.jsx";
import MatchStatus from "./MatchStatus.jsx";
import RunRateSummary from "./RunRateSummary.jsx";
import TargetSummary from "./TargetSummary.jsx";
import InningsSummary from "./InningsSummary.jsx";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import { deliveryKind } from "../../live-engine/utils/delivery.js";
import { matchPhase } from "../utils/format.js";

// One scoreboard built from one shared live state.
export default function Scoreboard() {
  const match = useLiveSelector((state) => state.match);
  const scores = useLiveSelector((state) => state.scores);
  const innings = useLiveSelector((state) => state.innings);
  const complete = useLiveSelector((state) => state.complete);
  const balls = useLiveSelector((state) => state.balls);
  const lastBallSeq = useLiveSelector((state) => state.lastBallSeq);

  if (!match) return null;
  const [teamA, teamB] = match.teams;
  // A batting innings is only active while the match itself is live.
  const isLive = matchPhase(match, complete) === "live";
  const lastBall = lastBallSeq ? balls.find((ball) => ball.seq === lastBallSeq) : null;
  const kind = lastBall ? deliveryKind(lastBall) : null;

  // Announced only for important moments, not every delivery.
  let announcement = "";
  if (complete) announcement = "Match completed.";
  else if (lastBall && kind === "wicket") {
    announcement = `Wicket. ${lastBall.wicket?.playerOut ?? "Batter"} is out.`;
  } else if (lastBall && kind === "six") announcement = "Six runs.";
  else if (lastBall && kind === "four") announcement = "Four runs.";

  return (
    <section className="card scoreboard" aria-labelledby="scoreboard-heading">
      <MatchHeader />
      <div className="scoreboard__teams">
        <TeamScore team={teamA} card={scores[1]} active={isLive && innings === 1} batting={isLive && innings === 1} />
        <span className="scoreboard__vs" aria-hidden="true">
          vs
        </span>
        <TeamScore team={teamB} card={scores[2]} active={isLive && innings === 2} batting={isLive && innings === 2} />
      </div>
      <MatchStatus />
      <div className="scoreboard__stats">
        <RunRateSummary />
        <TargetSummary />
      </div>
      <InningsSummary />
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
