import Ball from "../models/Ball.js";
import { replay, targetOf } from "./engine.js";
import { isLegal } from "../utils/cricket.js";

const round2 = (value) => Number((Number.isFinite(value) ? value : 0).toFixed(2));

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function dedupeCycleBalls(balls, cycle) {
  const bySeq = new Map();
  for (const ball of balls ?? []) {
    if (!ball || ball.cycle !== cycle) continue;
    bySeq.set(ball.seq, ball);
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

function bowlingRunsConceded(ball) {
  const extraType = ball.extras?.type ?? "none";
  const extras = ball.extras?.runs ?? 0;
  const extraConceded = extraType === "bye" || extraType === "legbye" ? 0 : extras;
  return (ball.runs ?? 0) + extraConceded;
}

function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function battingStatusFor(player, { state, battingTeam, batBalls, dismissed }) {
  if (state.complete) return "Match completed";
  if (state.striker === player.name) return "Currently batting";
  if (state.nonStriker === player.name) return "At the crease";
  if (dismissed) return "Dismissed";
  if (battingTeam === player.team) {
    return batBalls.length ? "Not on strike" : "Yet to bat";
  }
  return batBalls.length ? "Innings complete" : "Did not bat";
}

function bowlingStatusFor(player, { state, bowlingTeam, bowlBalls, lastBall }) {
  if (state.complete) return "Match completed";
  if (bowlingTeam !== player.team) {
    return bowlBalls.length ? "Bowling spell complete" : "Not bowling";
  }
  const isCurrent =
    lastBall &&
    lastBall.innings === state.innings &&
    lastBall.bowler === player.name;
  if (isCurrent) return "Currently bowling";
  if (bowlBalls.length) return "In the field";
  if (player.role === "Batter" || player.role === "Wicketkeeper") return "In the field";
  return "Yet to bowl";
}

function recentEventsFor(player, balls) {
  const events = [];
  for (const ball of balls) {
    const batter = ball.batter === player.name;
    const bowler = ball.bowler === player.name;
    const out = ball.wicket?.playerOut === player.name;
    if (!batter && !bowler && !out) continue;

    let event = null;
    if (batter) {
      const runs = ball.runs ?? 0;
      if (out) {
        event = { eventType: "dismissed", label: "Dismissed", message: `${player.name} was dismissed.` };
      } else if (runs === 4) {
        event = { eventType: "four", label: "FOUR!", message: `${player.name} hit a FOUR!` };
      } else if (runs === 6) {
        event = { eventType: "six", label: "SIX!", message: `${player.name} hit a SIX!` };
      } else if (runs > 0) {
        event = {
          eventType: "runs",
          label: `${runs} run${runs === 1 ? "" : "s"}`,
          message: `${player.name} scored ${runs} run${runs === 1 ? "" : "s"}.`,
        };
      } else {
        event = { eventType: "dot", label: "Dot ball", message: `${player.name} faced a dot ball.` };
      }
    } else if (out) {
      event = { eventType: "dismissed", label: "Dismissed", message: `${player.name} was dismissed.` };
    } else if (bowler) {
      if (ball.wicket?.kind && ball.wicket.kind !== "runout") {
        event = {
          eventType: "bowler_wicket",
          label: "Wicket!",
          message: `${player.name} took a WICKET!`,
        };
      } else {
        const conceded = bowlingRunsConceded(ball);
        if (conceded === 0) {
          event = { eventType: "dot", label: "Dot ball", message: `${player.name} bowled a dot ball.` };
        } else {
          event = {
            eventType: "runs",
            label: `${conceded} run${conceded === 1 ? "" : "s"} conceded`,
            message: `${player.name} conceded ${conceded} run${conceded === 1 ? "" : "s"}.`,
          };
        }
      }
    }

    if (event) {
      events.push({
        seq: ball.seq,
        innings: ball.innings,
        ...event,
        timestamp: toIso(ball.createdAt),
      });
    }
  }
  return events.slice(-5).reverse();
}

function buildPlayerPerformance(player, balls, context) {
  const { state, match, latestUpdateAt } = context;
  const name = player.name;

  const batBalls = balls.filter((ball) => ball.batter === name);
  const runs = batBalls.reduce((sum, ball) => sum + (ball.runs ?? 0), 0);
  const ballsFaced = batBalls.filter((ball) => (ball.extras?.type ?? "none") !== "wide").length;
  const fours = batBalls.filter((ball) => ball.runs === 4).length;
  const sixes = batBalls.filter((ball) => ball.runs === 6).length;
  const strikeRate = ballsFaced ? round2((runs / ballsFaced) * 100) : 0;
  const dismissed = balls.some(
    (ball) => ball.wicket?.kind && ball.wicket.playerOut === name
  );
  const milestone = runs >= 100 ? "Century" : runs >= 50 ? "Half-century" : null;
  const battingStatus = battingStatusFor(player, {
    state,
    battingTeam: context.battingTeam,
    batBalls,
    dismissed,
  });

  const bowlBalls = balls.filter((ball) => ball.bowler === name);
  const legalBowlBalls = bowlBalls.filter(
    (ball) => ball.legal ?? isLegal(ball.extras?.type)
  );
  const ballsBowled = legalBowlBalls.length;
  const runsConceded = bowlBalls.reduce(
    (sum, ball) => sum + bowlingRunsConceded(ball),
    0
  );
  const wickets = bowlBalls.filter(
    (ball) => ball.wicket?.kind && ball.wicket.kind !== "runout"
  ).length;
  const economy = ballsBowled ? round2((runsConceded * 6) / ballsBowled) : 0;

  const overGroups = new Map();
  for (const ball of bowlBalls) {
    const key = `${ball.innings}:${ball.over}`;
    const group = overGroups.get(key) ?? {
      legal: 0,
      conceded: 0,
    };
    if (ball.legal ?? isLegal(ball.extras?.type)) group.legal += 1;
    group.conceded += bowlingRunsConceded(ball);
    overGroups.set(key, group);
  }
  const maidens = [...overGroups.values()].filter(
    (group) => group.legal >= 6 && group.conceded === 0
  ).length;

  const bowlingStatus = bowlingStatusFor(player, {
    state,
    bowlingTeam: context.bowlingTeam,
    bowlBalls,
    lastBall: context.lastBall,
  });

  let status;
  if (!context.hasBalls) {
    status = "Awaiting start";
  } else if (state.complete) {
    status = "Match completed";
  } else if (state.striker === name) {
    status = "Currently batting";
  } else if (state.nonStriker === name) {
    status = "At the crease";
  } else if (
    !state.complete &&
    context.bowlingTeam === player.team &&
    context.lastBall &&
    context.lastBall.innings === state.innings &&
    context.lastBall.bowler === name
  ) {
    status = "Currently bowling";
  } else if (dismissed) {
    status = "Dismissed";
  } else if (context.bowlingTeam === player.team) {
    status = "In the field";
  } else if (context.battingTeam === player.team) {
    status = batBalls.length ? "Not on strike" : "Yet to bat";
  } else if (batBalls.length || bowlBalls.length) {
    status = "Innings complete";
  } else {
    status = "Not playing yet";
  }

  const recentEvents = recentEventsFor(player, balls);
  const playerBalls = balls.filter(
    (ball) =>
      ball.batter === name ||
      ball.bowler === name ||
      ball.wicket?.playerOut === name
  );
  const playerLatest = toIso(playerBalls.at(-1)?.createdAt) ?? latestUpdateAt;
  const isCurrentBatter =
    context.hasBalls &&
    !state.complete &&
    (state.striker === name || state.nonStriker === name);
  const isCurrentBowler =
    context.hasBalls &&
    !state.complete &&
    context.bowlingTeam === player.team &&
    context.lastBall?.innings === state.innings &&
    context.lastBall?.bowler === name;

  const hasBattingStats = batBalls.length > 0 || isCurrentBatter;
  const hasBowlingStats = bowlBalls.length > 0 || isCurrentBowler;

  return {
    player: {
      id: player.playerId,
      name: player.name,
      team: player.team,
      role: player.role,
      playingStatus: player.playingStatus,
      active: player.active !== false,
      imageUrl: player.imageUrl ?? "",
    },
    status,
    battingStatus,
    bowlingStatus,
    batting: {
      runs,
      ballsFaced,
      fours,
      sixes,
      strikeRate,
      dismissed,
      milestone,
      hasStats: hasBattingStats,
    },
    bowling: {
      overs: formatOvers(ballsBowled),
      legalBalls: ballsBowled,
      maidens,
      runsConceded,
      wickets,
      economy,
      hasStats: hasBowlingStats,
    },
    recentEvents,
    latestUpdateAt: playerLatest,
    matchComplete: state.complete,
    currentInnings: state.innings,
    hasStats: playerBalls.length > 0 || isCurrentBatter || isCurrentBowler,
  };
}

// Pure summary builder. Saved balls are the only source of statistics.
export function buildIdolPerformance({ match, players = [], balls = [], cycle } = {}) {
  const matchTeams = Array.isArray(match?.teams) ? match.teams : [];
  const latestBall = [...(balls ?? [])]
    .filter(Boolean)
    .sort((a, b) => a.seq - b.seq)
    .at(-1);
  const activeCycle = Number.isInteger(cycle)
    ? cycle
    : Number.isInteger(latestBall?.cycle)
      ? latestBall.cycle
      : 1;
  const uniqueBalls = dedupeCycleBalls(balls, activeCycle);
  const oversPerInnings = match?.oversPerInnings ?? 20;
  const state = replay(uniqueBalls, oversPerInnings, activeCycle);
  const battingTeam = state.complete ? null : matchTeams[state.innings - 1] ?? null;
  const bowlingTeam = state.complete ? null : matchTeams[2 - state.innings] ?? null;
  const latestUpdateAt =
    toIso(uniqueBalls.at(-1)?.createdAt) ?? toIso(match?.updatedAt) ?? null;

  const context = {
    match,
    state,
    battingTeam,
    bowlingTeam,
    lastBall: uniqueBalls.at(-1) ?? null,
    latestUpdateAt,
    hasBalls: uniqueBalls.length > 0,
  };

  return {
    matchId: match?._id ?? match?.id ?? null,
    generatedAt: new Date().toISOString(),
    cycle: activeCycle,
    innings: state.innings,
    complete: state.complete,
    battingTeam,
    bowlingTeam,
    striker: state.striker ?? null,
    nonStriker: state.nonStriker ?? null,
    target: targetOf(state),
    lastSeq: uniqueBalls.at(-1)?.seq ?? 0,
    latestUpdateAt,
    match: match
      ? {
          id: match._id ?? match.id ?? null,
          title: match.title ?? "",
          teams: matchTeams,
          oversPerInnings,
          status: match.status ?? null,
        }
      : null,
    players: (players ?? []).map((player) => buildPlayerPerformance(player, uniqueBalls, context)),
  };
}

export async function loadIdolPerformance(match, players = []) {
  const last = await Ball.findOne({ matchId: match._id }).sort({ seq: -1 }).lean();
  const balls = last
    ? await Ball.find({ matchId: match._id, cycle: last.cycle }).sort({ seq: 1 }).lean()
    : [];
  return buildIdolPerformance({
    match,
    players,
    balls,
    cycle: last?.cycle ?? 1,
  });
}
