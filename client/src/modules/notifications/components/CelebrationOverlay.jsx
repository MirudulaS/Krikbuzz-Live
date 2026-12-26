import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth/context/AuthContext.jsx";
import { useNotificationPreferences } from "../state/notificationPreferencesStore.js";
import { subscribeFavouriteNotifications } from "../state/notificationEvents.js";
import IdolCelebration from "../../idols/components/IdolCelebration.jsx";

export const CELEBRATION_EVENTS = {
  enters_batting: {
    label: "In to bat",
    duration: 1800,
    particles: 0,
    priority: 1,
    tone: "entrance",
  },
  starts_bowling: {
    label: "Into the attack",
    duration: 2000,
    particles: 4,
    priority: 2,
    tone: "bowling",
  },
  four: {
    label: "FOUR!",
    duration: 2200,
    particles: 10,
    priority: 3,
    tone: "four",
  },
  six: {
    label: "SIX!",
    duration: 2800,
    particles: 18,
    priority: 4,
    tone: "six",
  },
  fifty: {
    label: "Fifty!",
    duration: 3200,
    particles: 16,
    priority: 5,
    tone: "fifty",
  },
  hundred: {
    label: "Century!",
    duration: 4000,
    particles: 28,
    priority: 6,
    tone: "hundred",
  },
  dismissed: {
    label: "Out",
    duration: 2400,
    particles: 0,
    priority: 3,
    tone: "dismissed",
  },
  bowler_wicket: {
    label: "Wicket!",
    duration: 2600,
    particles: 8,
    priority: 4,
    tone: "wicket",
  },
};

const MAX_QUEUE = 3;
const MAX_REMEMBERED = 200;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function makeCelebration(event) {
  const style = CELEBRATION_EVENTS[event.eventType];
  if (!style) return null;
  return {
    notificationId: event.notificationId,
    eventType: event.eventType,
    label: style.label,
    message: event.message,
    playerName: event.playerName || "",
    playerRole: event.playerRole || "Batter",
    playerTeam: event.playerTeam || "",
    duration: style.duration,
    priority: style.priority,
    particles: style.particles,
    tone: style.tone,
  };
}

export default function CelebrationOverlay({ enabled }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const preferences = useNotificationPreferences();
  const active = enabled ?? preferences.celebrations;

  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const [current, setCurrent] = useState(null);
  const activeRef = useRef(null);
  const queueRef = useRef([]);
  const seenRef = useRef(new Set());

  const enqueue = useCallback((incoming) => {
    if (!incoming || typeof incoming.notificationId !== "string") return;
    if (seenRef.current.has(incoming.notificationId)) return;
    seenRef.current.add(incoming.notificationId);
    if (seenRef.current.size > MAX_REMEMBERED) {
      const oldest = seenRef.current.values().next().value;
      seenRef.current.delete(oldest);
    }

    if (!activeRef.current) {
      activeRef.current = incoming;
      setCurrent(incoming);
      return;
    }

    const queue = queueRef.current;
    if (queue.some((item) => item.notificationId === incoming.notificationId)) return;

    if (queue.length >= MAX_QUEUE) {
      // Keep the most important moments and drop the lowest-priority queued one.
      let lowestIndex = 0;
      for (let i = 1; i < queue.length; i += 1) {
        if (queue[i].priority < queue[lowestIndex].priority) lowestIndex = i;
      }
      if (incoming.priority > queue[lowestIndex].priority) {
        queue[lowestIndex] = incoming;
      }
      return;
    }
    queue.push(incoming);
  }, []);

  // Show one celebration at a time, then move to the next queued event.
  useEffect(() => {
    if (!current) return undefined;
    const timer = setTimeout(() => {
      const next = queueRef.current.shift() ?? null;
      activeRef.current = next;
      setCurrent(next);
    }, current.duration);
    return () => clearTimeout(timer);
  }, [current]);

  useEffect(() => {
    if (!userId || !active) return undefined;

    return subscribeFavouriteNotifications(userId, (event) => {
      if (event.type !== "notification") return;
      if (!preferencesRef.current.celebrations) return;
      if (prefersReducedMotion()) return;
      const celebration = makeCelebration(event);
      if (celebration) enqueue(celebration);
    });
  }, [userId, active, enqueue]);

  useEffect(
    () => () => {
      queueRef.current = [];
      activeRef.current = null;
    },
    [],
  );

  if (!current) return null;

  const particles = Array.from({ length: current.particles }, (_, index) => index);
  const ringCount =
    current.eventType === "hundred" ? 3 : current.eventType === "six" || current.eventType === "fifty" ? 2 : 1;

  return (
    <div
      key={current.notificationId}
      className={`celebration celebration--${current.tone}`}
      data-event={current.eventType}
      role="status"
      aria-live="polite"
      style={{ "--celebration-duration": `${current.duration}ms` }}
    >
      <div className="celebration__fx" aria-hidden="true">
        {Array.from({ length: ringCount }, (_, index) => (
          <span
            key={`ring-${index}`}
            className="celebration__ring"
            style={{ "--ring-index": index }}
          />
        ))}

        {current.eventType === "enters_batting" || current.eventType === "starts_bowling" ? (
          <span className="celebration__bat" />
        ) : null}

        {current.eventType === "starts_bowling" ? (
          <span className="celebration__ball celebration__ball--bowling" />
        ) : null}

        {current.eventType === "four" || current.eventType === "six" ? (
          <span className="celebration__ball celebration__ball--hit" />
        ) : null}

        {current.eventType === "dismissed" || current.eventType === "bowler_wicket" ? (
          <span className="celebration__stumps">
            <span />
            <span />
            <span />
          </span>
        ) : null}

        {current.eventType === "hundred" ? (
          <span className="celebration__crown" />
        ) : null}

        {particles.map((index) => (
          <span
            key={`particle-${index}`}
            className={`celebration__particle celebration__particle--${index % 3}`}
            style={{
              "--i": index,
              "--angle": `${(360 / current.particles) * index}deg`,
            }}
          />
        ))}
      </div>

      <div className="celebration__character">
        <IdolCelebration
          eventType={current.eventType}
          playerName={current.playerName || "Your idol"}
          playerRole={current.playerRole}
          playerTeam={current.playerTeam}
          size="md"
        />
      </div>

      <div className="celebration__content">
        <span className="celebration__label">{current.label}</span>
        <span className="celebration__message">{current.message}</span>
      </div>
    </div>
  );
}
