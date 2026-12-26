import { useNotifications } from "../hooks/useNotifications.js";
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from "../../../shared/components/StateViews.jsx";

export default function NotificationHistory({ matchId = null }) {
  const data = useNotifications(matchId);

  if (data.loading && data.notifications.length === 0 && !data.error) {
    return (
      <section className="card notifications" aria-busy="true">
        <span className="sr-only">Loading notifications</span>
        <SkeletonBlock className="skeleton--title" />
        <SkeletonBlock className="skeleton--row" />
        <SkeletonBlock className="skeleton--row" />
      </section>
    );
  }

  if (data.error && data.notifications.length === 0) {
    return (
      <section className="card notifications">
        <ErrorState
          title="Could not load notifications"
          message={data.error}
          onRetry={data.refresh}
        />
      </section>
    );
  }

  return (
    <section className="card notifications" aria-labelledby="notifications-title">
      <header className="notifications__head">
        <p className="eyebrow">Alerts</p>
        <h2 id="notifications-title" className="card-title">
          Notification history
        </h2>
        <p className="card-subtitle">
          Missed moments are saved here for review. Old alerts stay in your history.
        </p>
      </header>

      {data.unreadCount > 0 ? (
        <div className="notifications__toolbar">
          <span className="notifications__count">{data.unreadCount} unread</span>
          <button type="button" className="btn btn--ghost btn--small" onClick={data.markAllRead}>
            Mark all read
          </button>
        </div>
      ) : null}

      {data.error ? (
        <p className="notifications__inline-error" role="alert">
          {data.error}
        </p>
      ) : null}

      {data.notifications.length === 0 ? (
        <EmptyState
          title="No alerts yet"
          message="Alerts for your favourite players will appear here."
        />
      ) : (
        <ul className="notifications__list">
          {data.notifications.map((n) => (
            <li
              key={n.notificationId || n.id}
              className={`notifications__item${n.read ? "" : " is-unread"}`}
            >
              <div className="notifications__meta">
                <span className="notifications__type">
                  {n.playerName ? `${n.playerName} · ` : ""}
                  {n.eventType.replace(/_/g, " ")}
                </span>
                <time dateTime={n.timestamp}>
                  {new Date(n.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </div>
              <p className="notifications__message">{n.message}</p>
              {!n.read ? (
                <div className="notifications__item-actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => data.markRead(n.id)}
                  >
                    Mark read
                  </button>
                </div>
              ) : (
                <span className="notifications__read-tag">Read</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="notifications__prefs">
        <p className="notifications__prefs-title">Alert settings</p>
        <label className="notifications__pref">
          <input
            type="checkbox"
            checked={Boolean(data.preferences?.inApp)}
            onChange={(e) => data.updatePrefs({ inApp: e.target.checked })}
          />
          <span>In-app alerts</span>
        </label>
        <label className="notifications__pref">
          <input
            type="checkbox"
            checked={Boolean(data.preferences?.celebrations)}
            onChange={(e) => data.updatePrefs({ celebrations: e.target.checked })}
          />
          <span>Celebration effects</span>
        </label>
        <label className="notifications__pref">
          <input
            type="checkbox"
            checked={Boolean(data.preferences?.browser)}
            onChange={(e) => data.updatePrefs({ browser: e.target.checked })}
          />
          <span>Browser notifications</span>
        </label>
        <p className="notifications__prefs-note">
          Browser notifications ask for permission only when you turn them on.
        </p>
      </div>
    </section>
  );
}
