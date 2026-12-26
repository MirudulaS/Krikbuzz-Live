export default function AdminStats({ dashboard }) {
  const totalUsers = dashboard?.totalUsers ?? dashboard?.users?.total ?? 0;
  const totalMatches = dashboard?.totalMatches ?? dashboard?.matches?.total ?? 0;

  return (
    <section className="card" aria-labelledby="admin-stats-title">
      <h2 className="card-title" id="admin-stats-title">Platform overview</h2>
      <div className="admin-stats">
        <div className="admin-stat">
          <span className="admin-stat__label">Registered users</span>
          <span className="admin-stat__value">{totalUsers}</span>
        </div>
        <div className="admin-stat">
          <span className="admin-stat__label">Total matches</span>
          <span className="admin-stat__value">{totalMatches}</span>
        </div>
      </div>
    </section>
  );
}
