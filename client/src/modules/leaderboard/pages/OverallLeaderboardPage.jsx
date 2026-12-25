import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useDocumentTitle } from "../../../shared/hooks/useDocumentTitle.js";
import { useLeaderboard } from "../hooks/useLeaderboard.js";
import CurrentUserRankCard from "../components/CurrentUserRankCard.jsx";
import LeaderboardContent from "../components/LeaderboardContent.jsx";

function readPage(value) {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

export default function OverallLeaderboardPage() {
  useDocumentTitle("Leaderboard");
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = readPage(searchParams.get("page"));
  const leaderboard = useLeaderboard({ page });

  const setPage = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) params.delete("page");
    else params.set("page", String(next));
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="page leaderboard-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Leaderboard</p>
          <h1 className="page-title">Overall leaderboard</h1>
          <p className="page-subtitle">
            Top fans across all matches. Points and ranks come from scored predictions.
          </p>
        </div>
      </header>

      <CurrentUserRankCard
        entry={leaderboard.me.entry}
        loaded={leaderboard.me.loaded}
        loading={leaderboard.me.loading}
        error={leaderboard.me.error}
        onRetry={leaderboard.refresh}
        scopeLabel="overall"
      />

      <section className="card leaderboard-card" aria-labelledby="overall-leaderboard-title">
        <header className="leaderboard-card__head">
          <h2 id="overall-leaderboard-title" className="card-title">
            Top fans
          </h2>
          <p className="card-subtitle">
            Ranked by points, then exact picks. Fans with equal values share a rank.
          </p>
        </header>

        <LeaderboardContent
          entries={leaderboard.entries}
          pagination={leaderboard.pagination}
          loading={leaderboard.loading}
          error={leaderboard.error}
          onRetry={leaderboard.refresh}
          onPageChange={setPage}
          meUserId={user?.id}
          emptyTitle="No ranked fans yet"
          emptyMessage="Rankings appear after the first over is scored."
          caption="Overall leaderboard table"
        />
      </section>
    </div>
  );
}
