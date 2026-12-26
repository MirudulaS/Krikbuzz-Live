import { useEffect, useRef, useState } from "react";
import Icon from "../../../shared/components/Icon.jsx";
import { useNotifications } from "../hooks/useNotifications.js";

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function NotificationBell({ matchId = null }) {
  const notifications = useNotifications(matchId);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const unread = notifications.unreadCount;

  return (
    <div className="notification-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`notification-bell${open ? " is-open" : ""}`}
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        aria-controls="notification-panel"
        title="Notifications"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="bell" />
        {unread > 0 ? (
          <span className="notification-bell__badge">{unread > 99 ? "99+" : unread}</span>
        ) : null}
      </button>

      {open ? (
        <div
          id="notification-panel"
          className="notification-panel"
          role="region"
          aria-label="Recent notifications"
        >
          <div className="notification-panel__head">
            <h2 className="notification-panel__title">Notifications</h2>
            {unread > 0 ? (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={notifications.markAllRead}
              >
                Mark all read
              </button>
            ) : null}
          </div>

          {notifications.loading && notifications.notifications.length === 0 ? (
            <p className="notification-panel__note">Loading notifications…</p>
          ) : notifications.error && notifications.notifications.length === 0 ? (
            <div className="notification-panel__note" role="alert">
              <p>{notifications.error}</p>
              <button
                type="button"
                className="btn btn--secondary btn--small"
                onClick={notifications.refresh}
              >
                Try again
              </button>
            </div>
          ) : notifications.notifications.length === 0 ? (
            <p className="notification-panel__note">
              No alerts yet. Follow a player to get live updates.
            </p>
          ) : (
            <ul className="notification-panel__list">
              {notifications.notifications.slice(0, 8).map((item) => (
                <li
                  key={item.notificationId || item.id}
                  className={`notification-panel__item${item.read ? "" : " is-unread"}`}
                >
                  <div className="notification-panel__meta">
                    <span>
                      {item.playerName || item.eventType.replace(/_/g, " ")}
                      {item.playerName ? (
                        <span className="notification-panel__type">
                          {" "}
                          · {item.eventType.replace(/_/g, " ")}
                        </span>
                      ) : null}
                    </span>
                    <time dateTime={item.timestamp}>{formatTime(item.timestamp)}</time>
                  </div>
                  <p className="notification-panel__message">{item.message}</p>
                  {!item.read ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => notifications.markRead(item.id)}
                    >
                      Mark read
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
