# Architecture

## Current

```
client (not built yet) --HTTP--> Express API --Mongoose--> MongoDB Atlas
                                 Simulator  --save, then emit "ball"--> (live feed, next)
```

## Data model

| Collection | Main fields | Unique key |
| --- | --- | --- |
| users | name, email, passwordHash, role | email |
| matches | _id (readable, e.g. demo), title, teams, oversPerInnings, status | _id |
| balls | matchId, seq, cycle, innings, over, ball, runs, extras, wicket | matchId + seq |

## Trade-offs

- The user is loaded on every authenticated request, so role changes apply at once, at the cost of one database read.
- `seq` only increases, so a reconnecting client can ask for every ball after the last one it saw.
- Wides and no-balls add runs but do not count as legal balls.
- The simulator rebuilds its state from the saved balls before every delivery, so restarts and failed writes need no special recovery. It costs two reads per ball.
- A finished match starts a new `cycle`; `seq` carries on.
- Only the last `KEEP_CYCLES` cycles (default 20, about 3.5 hours) are kept, so older balls are no longer in the history.
- One server instance should run the simulator. The unique `matchId + seq` index rejects duplicates if two overlap.
