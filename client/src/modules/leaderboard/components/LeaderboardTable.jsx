import { accuracyLabel, hasSharedRank, isCurrentUser } from "../utils/leaderboard.js";

export default function LeaderboardTable({ entries, meUserId, caption }) {
  return (
    <div className="leaderboard-table-wrap">
      <table className="leaderboard-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Fan</th>
            <th scope="col">Points</th>
            <th scope="col">Correct</th>
            <th scope="col">Evaluated</th>
            <th scope="col">Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => {
            const me = isCurrentUser(entry, meUserId);
            const tied = hasSharedRank(entries, index);

            return (
              <tr
                key={entry.userId}
                className={`leaderboard-row${me ? " leaderboard-row--me" : ""}`}
                data-current={me ? "true" : undefined}
                aria-current={me ? "true" : undefined}
              >
                <td data-label="Rank">
                  <span className="leaderboard-rank tabular">#{entry.rank}</span>
                  {tied ? (
                    <span className="leaderboard-rank__shared">Tied</span>
                  ) : null}
                </td>
                <td data-label="Fan">
                  <span className="leaderboard-name">{entry.name}</span>
                  {me ? <span className="badge badge--soft leaderboard-name__you">You</span> : null}
                </td>
                <td data-label="Points" className="tabular leaderboard-points">
                  {entry.points}
                </td>
                <td data-label="Correct" className="tabular">
                  {entry.correct}
                </td>
                <td data-label="Evaluated" className="tabular">
                  {entry.total}
                </td>
                <td data-label="Accuracy" className="tabular">
                  {accuracyLabel(entry)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
