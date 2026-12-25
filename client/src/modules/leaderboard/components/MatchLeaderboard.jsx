import { useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useLeaderboard } from "../hooks/useLeaderboard.js";
import CurrentUserRankCard from "./CurrentUserRankCard.jsx";
import LeaderboardContent from "./LeaderboardContent.jsx";

// Match-specific leaderboard. It uses the match page WebSocket through the
// shared feature-event channel and reloads when prediction results settle.
export default function MatchLeaderboard({ matchId }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const leaderboard = useLeaderboard({ matchId, page });

  return (
    <section className="card leaderboard-card" aria-labelledby="match-leaderboard-title">
      <header className="leaderboard-card__head">
        <p className="eyebrow">Ranking</p>
        <h2 id="match-leaderboard-title" className="card-title">
          Match leaderboard
        </h2>
        <p className="card-subtitle">
          Ranked by points, then exact picks. Fans with equal values share a rank.
        </p>
      </header>

      <CurrentUserRankCard
        entry={leaderboard.me.entry}
        loaded={leaderboard.me.loaded}
        loading={leaderboard.me.loading}
        error={leaderboard.me.error}
        onRetry={leaderboard.refresh}
        scopeLabel="match"
      />

      <LeaderboardContent
        entries={leaderboard.entries}
        pagination={leaderboard.pagination}
        loading={leaderboard.loading}
        error={leaderboard.error}
        onRetry={leaderboard.refresh}
        onPageChange={setPage}
        meUserId={user?.id}
        emptyTitle="No ranked fans in this match yet"
        emptyMessage="Rankings appear here after the first over is scored."
        caption="Match leaderboard table"
      />
    </section>
  );
}
