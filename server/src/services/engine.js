// Pure match logic. No database here: the state is always rebuilt from saved balls,
// which is what makes a restart resume exactly where it stopped.
import { isLegal } from "../utils/cricket.js";

export const SQUADS = [
  ["Arjun Rao", "Vikram Iyer", "Rohan Das", "Karan Mehta", "Aditya Sen", "Nikhil Nair",
    "Manoj Pillai", "Suresh Babu", "Imran Ali", "Deepak Joshi", "Harish Kumar"],
  ["Rahul Verma", "Sanjay Menon", "Ajay Kulkarni", "Varun Shetty", "Pranav Bhat", "Yash Gupta",
    "Ramesh Yadav", "Ashwin Raj", "Farhan Khan", "Gokul Krishnan", "Naveen Reddy"],
];

// The last five players of each side bowl, one over each in turn
const BOWLERS = SQUADS.map((squad) => squad.slice(6));

function newInnings(state, innings) {
  const squad = SQUADS[innings - 1];
  Object.assign(state, {
    innings,
    striker: squad[0],
    nonStriker: squad[1],
    nextBatter: 2,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
  });
  return state;
}

export function initialState(cycle = 1) {
  return newInnings({ cycle, firstInningsRuns: null, complete: false }, 1);
}

export const targetOf = (state) => (state.firstInningsRuns === null ? null : state.firstInningsRuns + 1);

const swapEnds = (state) => {
  [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
};

// Updates the state with one saved ball
export function applyBall(state, ball, oversPerInnings) {
  if (ball.innings !== state.innings) newInnings(state, ball.innings);

  const type = ball.extras?.type ?? "none";
  const extraRuns = ball.extras?.runs ?? 0;
  const batRuns = ball.runs ?? 0;
  const legal = isLegal(type);

  state.runs += batRuns + extraRuns;
  if (legal) state.legalBalls += 1;

  // Runs actually run by the batters. The first wide run is a penalty, not a run taken.
  let ran = batRuns;
  if (type === "bye" || type === "legbye") ran = extraRuns;
  if (type === "wide") ran = extraRuns - 1;
  if (ran % 2 === 1) swapEnds(state);

  if (ball.wicket?.kind) {
    state.wickets += 1;
    const incoming = SQUADS[state.innings - 1][state.nextBatter++];
    if (ball.wicket.playerOut === state.striker) state.striker = incoming;
    else state.nonStriker = incoming;
  }

  if (legal && state.legalBalls % 6 === 0) swapEnds(state);

  const target = targetOf(state);
  const inningsOver =
    state.wickets >= 10 ||
    state.legalBalls >= oversPerInnings * 6 ||
    (state.innings === 2 && state.runs >= target);

  if (inningsOver) {
    if (state.innings === 1) {
      state.firstInningsRuns = state.runs;
      newInnings(state, 2);
    } else {
      state.complete = true;
    }
  }
  return state;
}

// State after all saved balls of one cycle
export function replay(balls, oversPerInnings, cycle = 1) {
  const state = initialState(cycle);
  for (const ball of balls) applyBall(state, ball, oversPerInnings);
  return state;
}

// weights: [[value, weight], ...]
function pick(rng, weights) {
  let r = rng() * weights.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, weight] of weights) {
    r -= weight;
    if (r < 0) return value;
  }
  return weights.at(-1)[0];
}

const RUNS = [[0, 36], [1, 35], [2, 9], [3, 1], [4, 13], [6, 6]];
const SHORT_RUNS = [[1, 80], [2, 12], [4, 8]];

function randomDelivery(rng) {
  const type = pick(rng, [["none", 91], ["wide", 4], ["noball", 1.5], ["bye", 1.5], ["legbye", 2]]);
  let runs = 0;
  let extraRuns = 0;
  let kind = null;

  if (type === "none") {
    if (rng() < 0.05) {
      kind = pick(rng, [["caught", 55], ["bowled", 22], ["lbw", 13], ["runout", 7], ["stumped", 3]]);
    } else {
      runs = pick(rng, RUNS);
    }
  } else if (type === "wide") {
    extraRuns = 1;
    if (rng() < 0.03) kind = pick(rng, [["stumped", 1], ["runout", 1]]);
  } else if (type === "noball") {
    extraRuns = 1;
    if (rng() < 0.03) kind = "runout";
    else runs = pick(rng, RUNS);
  } else {
    extraRuns = pick(rng, SHORT_RUNS);
    if (extraRuns < 4 && rng() < 0.03) kind = "runout";
  }
  return { type, runs, extraRuns, kind };
}

// The next delivery, ready to save. "state" must not be complete.
export function nextDelivery(state, rng = Math.random) {
  const { type, runs, extraRuns, kind } = randomDelivery(rng);
  const legal = isLegal(type);
  const over = Math.floor(state.legalBalls / 6);
  const bowlers = BOWLERS[2 - state.innings]; // the fielding side

  const delivery = {
    cycle: state.cycle,
    innings: state.innings,
    over,
    ball: (state.legalBalls % 6) + (legal ? 1 : 0),
    batter: state.striker,
    bowler: bowlers[over % bowlers.length],
    runs,
    extras: { type, runs: extraRuns },
  };
  if (kind) {
    const playerOut = kind === "runout" && rng() < 0.4 ? state.nonStriker : state.striker;
    delivery.wicket = { kind, playerOut };
  }
  return delivery;
}
