// Lets routes publish live events without knowing about sockets (and work when there are none)
let hub = null;

export const setHub = (value) => (hub = value);
export const publishBall = (ball, summary) => hub?.ball(ball, summary);
export const publish = (matchId, data) => hub?.broadcast(matchId, data);
export const watchers = (matchId) => hub?.watchers(matchId) ?? 0;
