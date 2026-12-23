# Architecture

## Current

```
client (not built yet) --HTTP--> Express API --Mongoose--> MongoDB Atlas
                                 Simulator  --save, then emit "ball"--> (WebSocket hub, scoring, commentary)
client <--WebSocket-- hub            API, commentary --> Gemini (optional)
```

## Data model

| Collection | Main fields | Unique key |
| --- | --- | --- |
| users | name, email, passwordHash, role | email |
| matches | _id (readable, e.g. demo), title, teams, oversPerInnings, status | _id |
| balls | matchId, seq, cycle, innings, over, ball, runs, extras, wicket | matchId + seq |
| predictions | userId, matchId, cycle, innings, over, bucket, status, points | userId + matchId + cycle + innings + over |
| chatmessages | matchId, userId, name, text, deleted | |

## Trade-offs

- The user is loaded on every authenticated request, so role changes apply at once, at the cost of one database read.
- `seq` only increases, so a reconnecting client can ask for every ball after the last one it saw.
- Wides and no-balls add runs but do not count as legal balls.
- The simulator rebuilds its state from the saved balls before every delivery, so restarts and failed writes need no special recovery. It costs two reads per ball.
- A finished match starts a new `cycle`; `seq` carries on.
- Ball history: the last `KEEP_CYCLES` cycles are kept (default 100, about 17 hours). A ball is about 300 bytes before indexes, so keeping every ball until 31 January would outgrow a 512 MB free database. Predictions and chat are kept.
- One server instance should run the simulator. The unique `matchId + seq` index rejects duplicates if two overlap.
- Each socket sends balls one after another and fills any gap from the database, so order holds across replay and live delivery.
- Commentary starts as a template saved with the ball. Gemini rewrites only wickets and boundaries, capped per day, so quota or outages never delay the feed.
- Ask the Match: rules (or Gemini) choose a tool, and code computes the answer. The model never states a number.
- Rate limits, sockets and the simulator live in one process.

## What breaks first with many fans

One process holds at most 1,000 sockets (set in `services/websocket.js`). Beyond that it needs several instances, Redis pub/sub for ball and chat events, one simulator leader and a shared rate-limit store. Mass reconnects would also load the database, so recent balls should be cached.