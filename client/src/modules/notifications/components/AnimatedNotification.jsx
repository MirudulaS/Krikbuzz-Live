import IdolCharacter from "../../idols/components/IdolCharacter.jsx";

const EVENT_TITLES = {
  enters_batting: "In to bat",
  starts_bowling: "Into the attack",
  four: "FOUR!",
  six: "SIX!",
  fifty: "HALF-CENTURY!",
  hundred: "CENTURY!",
  dismissed: "Dismissed",
  bowler_wicket: "WICKET!",
};

// Notification body with the correct idol character reacting to the event.
export default function AnimatedNotification({
  eventType = "",
  title = "",
  message = "",
  playerName = "",
  playerRole = "Batter",
  playerTeam = "",
  size = "sm",
}) {
  const heading = title || EVENT_TITLES[eventType] || "Idol update";
  return (
    <div
      className={`animated-notification animated-notification--${eventType || "update"}`}
      data-event={eventType || undefined}
    >
      <div className="animated-notification__character">
        <IdolCharacter
          name={playerName || "Your idol"}
          role={playerRole}
          team={playerTeam}
          animation={eventType || null}
          size={size}
        />
      </div>
      <div className="animated-notification__body">
        <p className="animated-notification__title">{heading}</p>
        <p className="animated-notification__message">{message}</p>
        {playerName ? (
          <p className="animated-notification__player">{playerName}</p>
        ) : null}
      </div>
    </div>
  );
}
