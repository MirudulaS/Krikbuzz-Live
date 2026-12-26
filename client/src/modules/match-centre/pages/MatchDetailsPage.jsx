import { useParams } from "react-router-dom";
import { useLiveMatch } from "../../live-engine/hooks/useLiveMatch.js";
import { useLiveSelector } from "../../live-engine/hooks/useLiveConnection.js";
import Scoreboard from "../components/Scoreboard.jsx";
import MatchInfoPanel from "../components/MatchInfoPanel.jsx";
import CommentaryFeed from "../components/CommentaryFeed.jsx";
import PredictionsPanel from "../../predictions/components/PredictionsPanel.jsx";
import MatchLeaderboard from "../../leaderboard/components/MatchLeaderboard.jsx";
import ChatPanel from "../../chat/components/ChatPanel.jsx";
import IdolsPanel from "../../idols/components/IdolsPanel.jsx";
import NotificationHistory from "../../notifications/components/NotificationHistory.jsx";
import ConnectionStatus from "../../live-engine/components/ConnectionStatus.jsx";
import { ErrorState, SkeletonBlock } from "../../../shared/components/StateViews.jsx";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";

function MatchDetailsSkeleton() {
  return (
    <div className="match-page" aria-hidden="true">
      <div className="match-page__main">
        <div className="card match-skeleton">
          <SkeletonBlock className="skeleton--title" />
          <SkeletonBlock className="skeleton--score" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
        <div className="card match-skeleton">
          <SkeletonBlock className="skeleton--title" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
      </div>
    </div>
  );
}

function MatchView({ matchId }) {
  const { retry } = useLiveMatch(matchId);
  const storeMatchId = useLiveSelector((state) => state.matchId);
  const loading = useLiveSelector((state) => state.loading);
  const error = useLiveSelector((state) => state.error);
  const match = useLiveSelector((state) => state.match);
  const title = useLiveSelector((state) => state.match?.title ?? "");

  useDocumentTitle(title || "Match");

  if (storeMatchId !== matchId) return <MatchDetailsSkeleton />;
  if (loading && !match) return <MatchDetailsSkeleton />;
  if (error && !match) {
    return (
      <div className="page">
        <ErrorState title="Could not load this match" message={error} onRetry={retry} />
      </div>
    );
  }
  if (!match) return null;

  return (
    <div className="match-page">
      <div className="match-page__main">
        <div className="match-page__status">
          <ConnectionStatus />
        </div>
        <Scoreboard />
        <PredictionsPanel matchId={matchId} />
        <MatchLeaderboard matchId={matchId} />
        <ChatPanel matchId={matchId} />
        <IdolsPanel matchId={matchId} />
        <NotificationHistory matchId={matchId} />
        <CommentaryFeed />
      </div>
      <aside className="match-page__context" aria-label="Match summary">
        <MatchInfoPanel />
      </aside>
    </div>
  );
}

export default function MatchDetailsPage() {
  const { matchId = "" } = useParams();
  // Remount when the route changes so the old match state is cleared at once.
  return <MatchView key={matchId} matchId={matchId} />;
}
