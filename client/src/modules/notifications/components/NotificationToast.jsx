import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useNotificationPreferences } from "../state/notificationPreferencesStore.js";
import { subscribeFavouriteNotifications } from "../state/notificationEvents.js";
import AnimatedNotification from "./AnimatedNotification.jsx";

const TOAST_DURATION = 4800;
const MAX_TOAST_QUEUE = 3;

export default function NotificationToast() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const preferences = useNotificationPreferences();
  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;

  const [toast, setToast] = useState(null);
  const queueRef = useRef([]);
  const seenRef = useRef(new Set());
  const timerRef = useRef(null);

  const scheduleDismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const next = queueRef.current.shift() ?? null;
      setToast(next);
      if (next) scheduleDismiss();
    }, TOAST_DURATION);
  }, []);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const next = queueRef.current.shift() ?? null;
    setToast(next);
    if (next) scheduleDismiss();
    else timerRef.current = null;
  }, [scheduleDismiss]);

  useEffect(() => {
    if (!userId) return undefined;

    return subscribeFavouriteNotifications(userId, (event) => {
      if (!prefsRef.current.inApp) return;
      if (event.type !== "notification") return;
      if (seenRef.current.has(event.notificationId)) return;
      seenRef.current.add(event.notificationId);
      if (seenRef.current.size > 200) {
        const oldest = seenRef.current.values().next().value;
        seenRef.current.delete(oldest);
      }

      const item = {
        eventType: event.eventType,
        title: event.title || "",
        message: event.message,
        playerName: event.playerName || "",
        playerRole: event.playerRole || "Batter",
        playerTeam: event.playerTeam || "",
        key: event.notificationId,
      };

      setToast((current) => {
        if (current) {
          const queue = queueRef.current;
          if (queue.length < MAX_TOAST_QUEUE) {
            queue.push(item);
          } else if (event.eventType === "hundred" || event.eventType === "six") {
            queue[queue.length - 1] = item;
          }
          return current;
        }
        scheduleDismiss();
        return item;
      });
    });
  }, [userId, scheduleDismiss]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      queueRef.current = [];
    },
    [],
  );

  if (!toast) return null;

  return (
    <div
      key={toast.key}
      className={`notification-toast notification-toast--${toast.eventType}`}
      role="status"
      aria-live="polite"
      data-event={toast.eventType}
    >
      <AnimatedNotification
        eventType={toast.eventType}
        title={toast.title}
        message={toast.message}
        playerName={toast.playerName}
        playerRole={toast.playerRole}
        playerTeam={toast.playerTeam}
        size="sm"
      />
      <button
        type="button"
        className="notification-toast__close"
        aria-label="Dismiss notification"
        onClick={dismiss}
      >
        ×
      </button>
    </div>
  );
}
