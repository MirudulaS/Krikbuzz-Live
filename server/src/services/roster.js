import MatchPlayer from "../models/MatchPlayer.js";
import { SQUADS } from "./engine.js";

// Roles are derived from squad position: the first six bat, the last five bowl.
function roleFor(index) {
  return index < 6 ? "Batter" : "Bowler";
}

export function slugifyPlayerName(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// A player can be chosen as an idol only while active and available in the XI.
export function isPlayerAvailable(player) {
  return Boolean(player) && player.active !== false && player.playingStatus !== "not_playing";
}

// A clearly identified demo roster. IDs are stable across restarts.
export function demoRoster(matchId = "demo") {
  const teams = ["Chennai Challengers", "Mumbai Mavericks"];
  const rows = [];
  for (let teamIndex = 0; teamIndex < SQUADS.length; teamIndex++) {
    const squad = SQUADS[teamIndex];
    const team = teams[teamIndex] ?? `Team ${teamIndex + 1}`;
    squad.forEach((name, index) => {
      rows.push({
        matchId,
        playerId: `${slugifyPlayerName(name)}-t${teamIndex}`,
        name,
        team,
        role: roleFor(index),
        playingStatus: "playing",
        imageUrl: "",
        active: true,
      });
    });
  }
  return rows;
}

// Idempotent: only inserts players that do not already exist.
export async function ensureRoster(matchId, roster = demoRoster(matchId)) {
  if (!Array.isArray(roster) || roster.length === 0) return 0;
  let inserted = 0;
  for (const player of roster) {
    const result = await MatchPlayer.updateOne(
      { matchId: player.matchId, playerId: player.playerId },
      { $setOnInsert: player },
      { upsert: true }
    );
    if (result.upsertedCount) inserted += 1;
  }
  return inserted;
}

export async function ensureDemoRoster() {
  return ensureRoster("demo", demoRoster("demo"));
}
