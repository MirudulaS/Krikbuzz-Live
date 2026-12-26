import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useNotificationPreferences } from "../state/notificationPreferencesStore.js";
import { subscribeFavouriteNotifications } from "../state/notificationEvents.js";

export default function NotificationToast() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const preferences = useNotificationPreferences();
  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;

  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!userId) return undefined;

    return subscribeFavouriteNotifications(userId, (event) => {
      if (!prefsRef.current.inApp) return;
      setToast({
        message: event.message,
        eventType: event.eventType,
        key: event.notificationId,
      });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setToast(null), 4000);
    });
  }, [userId]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  if (!toast) return null;

  return (
    <div
      className={`notification-toast notification-toast--${toast.eventType}`}
      role="status"
      aria-live="polite"
    >
      <span className="notification-toast__dot" aria-hidden="true" />
      <span className="notification-toast__text">{toast.message}</span>
    </div>
  );
}
