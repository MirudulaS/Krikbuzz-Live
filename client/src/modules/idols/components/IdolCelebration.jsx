import IdolCharacter from "./IdolCharacter.jsx";

// Reusable character reaction used by the celebration overlay and animated notifications.
export default function IdolCelebration({
  eventType,
  playerName = "Your idol",
  playerRole = "Batter",
  playerTeam = "",
  size = "md",
}) {
  return (
    <div
      className={`idol-celebration${eventType ? ` idol-celebration--${eventType}` : ""}`}
      data-event={eventType || undefined}
    >
      <span className="idol-celebration__glow" aria-hidden="true" />
      <IdolCharacter
        name={playerName}
        role={playerRole}
        team={playerTeam}
        animation={eventType}
        size={size}
        className="idol-celebration__character"
      />
    </div>
  );
}
