import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIdolPerformance } from "../src/services/performance.js";

const match = {
  _id: "demo",
  title: "Demo Match",
  teams: ["Chennai Challengers", "Mumbai Mavericks"],
  oversPerInnings: 20,
  status: "live",
  updatedAt: new Date("2026-01-01T10:00:00.000Z"),
};

const arjun = {
  matchId: "demo",
  playerId: "arjun-rao-t0",
  name: "Arjun Rao",
  team: "Chennai Challengers",
  role: "Batter",
  playingStatus: "playing",
  active: true,
};
const manoj = {
  matchId: "demo",
  playerId: "manoj-pillai-t0",
  name: "Manoj Pillai",
  team: "Chennai Challengers",
  role: "Bowler",
  playingStatus: "playing",
  active: true,
};

let seq = 0;
function ball(overrides = {}) {
  seq += 1;
  return {
    matchId: "demo",
    seq,
    cycle: 1,
    innings: 1,
    over: 0,
    ball: 1,
    legal: true,
    batter: "Arjun Rao",
    bowler: "Ramesh Yadav",
    runs: 0,
    extras: { type: "none", runs: 0 },
    createdAt: new Date(2026, 0, 1, 10, 0, seq),
    ...overrides,
  };
}

test("batting statistics come from saved balls, exclude wides from balls faced and round strike rate", () => {
  const balls = [
    ball({ seq: 1, ball: 1, runs: 4 }),
    ball({ seq: 2, ball: 2, runs: 6 }),
    ball({ seq: 3, ball: 3, runs: 1 }),
    ball({ seq: 4, ball: 4, runs: 1 }),
    ball({
      seq: 5,
      ball: 4,
      legal: false,
      runs: 0,
      extras: { type: "wide", runs: 1 },
    }),
  ];
  const result = buildIdolPerformance({ match, players: [arjun], balls });
  const p = result.players[0];

  assert.equal(p.batting.runs, 12);
  assert.equal(p.batting.ballsFaced, 4);
  assert.equal(p.batting.fours, 1);
  assert.equal(p.batting.sixes, 1);
  assert.equal(p.batting.strikeRate, 300);
  assert.equal(p.batting.milestone, null);
  assert.equal(p.status, "Currently batting");
  assert.equal(p.battingStatus, "Currently batting");
  assert.equal(p.hasStats, true);
  assert.ok(p.recentEvents.length > 0);
  assert.equal(p.recentEvents[0].seq, 5);
});

test("a half-century milestone is detected from the persisted run total", () => {
  const balls = [];
  for (let i = 0; i < 8; i += 1) {
    balls.push(ball({ seq: i + 1, ball: i + 1, runs: 6 }));
  }
  balls.push(ball({ seq: 9, over: 1, ball: 1, runs: 4 }));
  const result = buildIdolPerformance({ match, players: [arjun], balls });
  const p = result.players[0];

  assert.equal(p.batting.runs, 52);
  assert.equal(p.batting.ballsFaced, 9);
  assert.equal(p.batting.fours, 1);
  assert.equal(p.batting.sixes, 8);
  assert.equal(p.batting.milestone, "Half-century");
});

test("bowling statistics count legal balls, penalties, maidens, economy and exclude run-outs", () => {
  const deliveries = [
    ball({ over: 0, ball: 1, batter: "Rahul Verma", bowler: "Manoj Pillai", runs: 0 }),
    ball({ over: 0, ball: 2, batter: "Rahul Verma", bowler: "Manoj Pillai", runs: 1 }),
    ball({
      over: 0,
      ball: 3,
      batter: "Rahul Verma",
      bowler: "Manoj Pillai",
      runs: 0,
      extras: { type: "legbye", runs: 2 },
    }),
    ball({ over: 0, ball: 4, batter: "Rahul Verma", bowler: "Manoj Pillai", runs: 0 }),
    ball({ over: 0, ball: 5, batter: "Rahul Verma", bowler: "Manoj Pillai", runs: 4 }),
    ball({
      over: 0,
      ball: 6,
      batter: "Rahul Verma",
      bowler: "Manoj Pillai",
      runs: 0,
      wicket: { kind: "caught", playerOut: "Rahul Verma" },
    }),
  ];
  for (let i = 1; i <= 6; i += 1) {
    deliveries.push(
      ball({ over: 1, ball: i, batter: "Rahul Verma", bowler: "Manoj Pillai", runs: 0 }),
    );
  }
  deliveries.push(
    ball({
      over: 2,
      ball: 1,
      batter: "Rahul Verma",
      bowler: "Manoj Pillai",
      runs: 0,
      wicket: { kind: "runout", playerOut: "Rahul Verma" },
    }),
  );

  // Give the deliveries matching sequence numbers.
  deliveries.forEach((delivery, index) => {
    delivery.seq = index + 1;
  });

  const result = buildIdolPerformance({ match, players: [manoj], balls: deliveries });
  const p = result.players[0];

  assert.equal(p.bowling.legalBalls, 13);
  assert.equal(p.bowling.overs, "2.1");
  assert.equal(p.bowling.runsConceded, 5);
  assert.equal(p.bowling.wickets, 1);
  assert.equal(p.bowling.maidens, 1);
  assert.equal(p.bowling.economy, 2.31);
  assert.equal(p.bowling.hasStats, true);
});

test("duplicate ball sequences are counted only once after a reconnect replay", () => {
  const balls = [
    ball({ seq: 1, ball: 1, runs: 4 }),
    ball({ seq: 1, ball: 1, runs: 4 }),
    ball({ seq: 2, ball: 2, runs: 1 }),
    ball({ seq: 2, ball: 2, runs: 1 }),
  ];
  const result = buildIdolPerformance({ match, players: [arjun], balls });
  const p = result.players[0];

  assert.equal(result.lastSeq, 2);
  assert.equal(p.batting.runs, 5);
  assert.equal(p.batting.ballsFaced, 2);
  assert.equal(p.batting.fours, 1);
  assert.equal(p.batting.strikeRate, 250);
});

test("the innings change and completed match keep each player's match statistics", () => {
  const balls = [ball({ seq: 1, over: 0, ball: 1, runs: 4 })];
  for (let i = 2; i <= 120; i += 1) {
    const legalIndex = i - 1;
    balls.push(
      ball({
        seq: i,
        over: Math.floor(legalIndex / 6),
        ball: (legalIndex % 6) + 1,
        batter: "Arjun Rao",
        bowler: "Ramesh Yadav",
        runs: 0,
      }),
    );
  }
  // Innings 2: Mumbai chase 5 and finish the match with a six.
  balls.push(
    ball({
      seq: 121,
      innings: 2,
      over: 0,
      ball: 1,
      batter: "Rahul Verma",
      bowler: "Manoj Pillai",
      runs: 6,
    }),
  );

  const result = buildIdolPerformance({ match, players: [arjun, manoj], balls });
  const batter = result.players[0];
  const bowler = result.players[1];

  assert.equal(result.innings, 2);
  assert.equal(result.complete, true);
  assert.equal(result.battingTeam, null);
  assert.equal(result.bowlingTeam, null);

  assert.equal(batter.batting.runs, 4);
  assert.equal(batter.batting.ballsFaced, 120);
  assert.equal(batter.status, "Match completed");
  assert.equal(batter.matchComplete, true);

  assert.equal(bowler.bowling.runsConceded, 6);
  assert.equal(bowler.bowling.legalBalls, 1);
  assert.equal(bowler.bowling.overs, "0.1");
  assert.equal(bowler.bowling.economy, 36);
  assert.equal(bowler.status, "Match completed");
});

test("players with no saved balls get safe zero statistics and an empty event list", () => {
  const result = buildIdolPerformance({ match, players: [arjun], balls: [] });
  const p = result.players[0];

  assert.equal(p.batting.runs, 0);
  assert.equal(p.batting.ballsFaced, 0);
  assert.equal(p.batting.strikeRate, 0);
  assert.equal(p.bowling.overs, "0.0");
  assert.equal(p.bowling.economy, 0);
  assert.equal(p.hasStats, false);
  assert.deepEqual(p.recentEvents, []);
  assert.equal(p.status, "Awaiting start");
});
