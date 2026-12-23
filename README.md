# Krikbuzz Live

Live cricket web app: Express and MongoDB backend, React frontend.

## Run the backend

Needs Node 20.19 or newer.

```bash
cd server
npm install
cp .env.example .env    # then fill it in. Skip if you already have .env
npm test
npm run create-admin
npm run seed
npm run dev
```

With the server running, use a second terminal for `npm run smoke`.

## Render settings

| Setting | Value |
| --- | --- |
| Root directory | `server` |
| Build command | `npm install` |
| Start command | `npm start` |

Environment variables: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, `CLIENT_URL` (the frontend URL).

## Simulator

The `demo` match starts with the server, one ball every 2.5 seconds, unless an admin stopped it.

| Request | Who | Result |
| --- | --- | --- |
| `GET /api/matches/:id/simulate` | Anyone | Running state, score and target |
| `POST /api/matches/:id/simulate` with `{"action":"start"}` or `{"action":"stop"}` | Admin | `{"running": true}` or `false` |

## Test logins

To be added after deployment: a fan and an admin account made only for review.

## Feature status

| Feature | Status |
| --- | --- |
| Signup, login, fan and admin roles | Done |
| Match list and ball history API | Done |
| Ball model, cricket rules, scorecard | Done |
| Match simulator (saves every ball, resumes after restart) | Done |
| WebSocket live feed and reconnect replay | Not started |
| Predictions and leaderboard | Not started |
| Chat, rate limit, moderation | Not started |
| AI commentary and Ask the match | Not started |
| React frontend | Not started |

## AI usage log

- Claude helped draft the backend (auth, models, APIs, simulator, tests) and fix the match routes.
