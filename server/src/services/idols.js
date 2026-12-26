import Ball from "../models/Ball.js";
import MatchPlayer from "../models/MatchPlayer.js";
import Favourite from "../models/Favourite.js";
import Notification from "../models/Notification.js";
import { replay } from "./engine.js";
import { publish } from "./hub.js";

const MAX_FAVOURITES = 3;

function rosterMap(players) {
  const byName = new Map();
  for (const p of players) {
    byName.set(p.name, p.playerId);
  }
  return { byName };
}

async function loadCycleBalls(matchId, cycle, beforeSeq) {
  const filter = { matchId, cycle };
  if (beforeSeq !== undefined) filter.seq = { $lt: beforeSeq };
  return Ball.find(filter).sort({ seq: 1 }).lean();
}

// Runs off the bat in this innings up to and including this delivery.
async function batterRunsInInnings(matchId, cycle, innings, batter, seq) {
  const balls = await Ball.find({
    matchId,
    cycle,
    innings,
    batter,
    seq: { $lte: seq },
  }).lean();
  return balls.reduce((sum, b) => sum + (b.runs ?? 0), 0);
}

export async function processBall(ball, match) {
  if (!ball || !match) return;
  const matchId = ball.matchId;
  const oversPerInnings = match.oversPerInnings ?? 20;

  const players = await MatchPlayer.find({ matchId }).lean();
  const { byName } = rosterMap(players);
  if (players.length === 0) return;

  const prevBalls = await loadCycleBalls(matchId, ball.cycle, ball.seq);
  const prevState = replay(prevBalls, oversPerInnings, ball.cycle);

  const allBalls = [...prevBalls, ball];
  const newState = replay(allBalls, oversPerInnings, ball.cycle);

  // Previous deliveries of the same innings only.
  const prevInningsBalls = prevBalls.filter((b) => b.innings === ball.innings);
  const firstBallOfInnings = prevInningsBalls.length === 0;

  const events = []; // { playerId, eventType, message }
  const push = (playerId, eventType, message) => {
    if (playerId) events.push({ playerId, eventType, message });
  };

  const batterId = byName.get(ball.batter);
  const bowlerId = byName.get(ball.bowler);

  // Batting events. ball.runs is runs off the bat only (extras are separate),
  // so a wide, bye or leg bye can never create a boundary or milestone here.
  if (batterId) {
    if (ball.runs === 4) {
      push(batterId, "four", "Your favourite player smashed a FOUR!");
    } else if (ball.runs === 6) {
      push(batterId, "six", "Your favourite player smashed a SIX!");
    }

    const after = await batterRunsInInnings(
      matchId,
      ball.cycle,
      ball.innings,
      ball.batter,
      ball.seq
    );
    const before = after - (ball.runs ?? 0);
    if (before < 50 && after >= 50) {
      push(batterId, "fifty", "Your idol just reached 50 runs!");
    }
    if (before < 100 && after >= 100) {
      push(batterId, "hundred", "Your idol just reached 100 runs!");
    }
  }

  // Dismissal of the batter who is out (including run-outs).
  if (ball.wicket?.kind && ball.wicket.playerOut) {
    const outId = byName.get(ball.wicket.playerOut);
    push(outId, "dismissed", "Your favourite player has been dismissed.");
  }

  // Bowler wicket: run-outs are not credited to the bowler.
  if (ball.wicket?.kind && ball.wicket.kind !== "runout" && bowlerId) {
    push(bowlerId, "bowler_wicket", "Your favourite bowler has taken a wicket!");
  }

  // Enters batting lineup: openers on the first delivery of an innings.
  let openingPair = null;
  if (firstBallOfInnings) {
    // Use the engine with no wicket on this ball to read the two openers.
    const openingState = replay(
      [...prevBalls, { ...ball, wicket: undefined }],
      oversPerInnings,
      ball.cycle
    );
    openingPair = [openingState.striker, openingState.nonStriker];
    for (const name of openingPair) {
      if (name) push(byName.get(name), "enters_batting", `${name} is coming in to bat!`);
    }
  }

  // Incoming batter after a wicket (not the start of the innings, and not an
  // innings-ending wicket that already moves the engine to the next innings).
  if (
    ball.wicket?.kind &&
    newState.innings === ball.innings &&
    !newState.complete
  ) {
    const previousPair = firstBallOfInnings
      ? openingPair ?? []
      : [prevState.striker, prevState.nonStriker];
    const newcomer = [newState.striker, newState.nonStriker].find(
      (name) => name && !previousPair.includes(name)
    );
    if (newcomer) {
      push(byName.get(newcomer), "enters_batting", `${newcomer} is coming in to bat!`);
    }
  }

  // Starts bowling: first delivery of an innings or a change of bowler.
  const prevBowler = prevInningsBalls.length
    ? prevInningsBalls[prevInningsBalls.length - 1].bowler
    : null;
  if (bowlerId && prevBowler !== ball.bowler) {
    push(bowlerId, "starts_bowling", "Your favourite player is entering the attack!");
  }

  // De-duplicate identical events in this ball.
  const unique = [];
  const seen = new Set();
  for (const e of events) {
    const key = `${e.playerId}:${e.eventType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(e);
  }

  const timestamp = ball.createdAt ? new Date(ball.createdAt) : new Date();

  for (const e of unique) {
    // Current selections only: future events follow the user's latest idols.
    const followers = await Favourite.find({ matchId, playerId: e.playerId }).lean();
    if (!followers.length) continue;

    const notificationId = `${matchId}:${ball.seq}:${e.playerId}:${e.eventType}`;
    let created = 0;

    for (const f of followers) {
      try {
        const result = await Notification.updateOne(
          { userId: f.userId, notificationId },
          {
            $setOnInsert: {
              notificationId,
              userId: f.userId,
              matchId,
              playerId: e.playerId,
              eventType: e.eventType,
              seq: ball.seq,
              timestamp,
              message: e.message,
              read: false,
            },
          },
          { upsert: true }
        );
        if (result?.upsertedCount) created += 1;
      } catch (err) {
        if (err.code !== 11000) console.error("Notification save:", err.message);
      }
    }

    // Publish only when this event created at least one new notification.
    if (created > 0) {
      publish(matchId, {
        type: "notification",
        matchId,
        playerId: e.playerId,
        eventType: e.eventType,
        seq: ball.seq,
        timestamp: timestamp.toISOString(),
        message: e.message,
        notificationId,
      });
    }
  }
}

export { MAX_FAVOURITES };
