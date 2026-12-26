
# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a real-time cricket engagement platform designed for fans who cannot follow every ball of a match.

The platform combines live match updates, personalised favourite-player tracking, event notifications, predictions, leaderboards and fan chat.

The application follows a client-server architecture. The React frontend communicates with the Express backend through REST APIs and WebSockets. MongoDB stores application data, match events and user activity.

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Real-time communication | WebSockets |
| Authentication | JWT, bcrypt |
| Live match processing | Match simulator, live event engine |
| Testing | Node.js test runner, Vitest |
| Deployment | Vercel, Render, MongoDB Atlas |

## 3. High-Level Architecture

```mermaid
flowchart TB
    U[Fan / Admin]
    FE[React Frontend]
    API[Express REST API]
    AUTH[Authentication and Authorization]
    DB[(MongoDB Atlas)]
    SIM[Match Simulator]
    LIVE[Live Match Engine]
    WS[WebSocket Hub]
    NOTIFY[Player Event Notifications]
    EXT[Optional Gemini Integration]

    U --> FE
    FE -->|HTTP requests| API
    FE <-->|WebSocket connection| WS
    API --> AUTH
    API <--> DB
    SIM --> LIVE
    LIVE --> DB
    LIVE --> WS
    WS --> FE
    LIVE --> NOTIFY
    NOTIFY --> DB
    API -.-> EXT
    LIVE -.-> EXT
```

## 4. Frontend Architecture

The frontend is built with React and organised into feature-based modules.

Main modules include:

- **Authentication:** Login, registration, session restoration and logout.
- **Matches:** Match listing, match centre and live scoreboard.
- **Live Engine:** WebSocket connection management, event sequencing, reconnection and recovery.
- **Favourite Players:** Selection and tracking of up to three favourite players per match.
- **Notifications:** Player-event notifications, notification history and visual celebrations.
- **Predictions:** Over-based predictions and points.
- **Leaderboard:** Match rankings and overall user rankings.
- **Chat:** Live fan discussions.
- **Admin:** Match administration, player management and simulator controls.

The frontend uses a shared authentication context and API services to manage authenticated requests.

## 5. Backend Architecture

The backend uses Node.js and Express.js. Responsibilities are separated into routes, middleware, models and services.

Main API areas:

| API area | Responsibility |
|---|---|
| `/api/auth` | Registration, login and current-user information |
| `/api/matches` | Match listing and match information |
| `/api/matches/:id/balls` | Ball-by-ball history and sequence recovery |
| `/api/matches/:id/simulate` | Match simulation controls |
| `/api/matches/:id/predictions` | Prediction submission and results |
| `/api/leaderboard` | Rankings and pagination |
| `/api/matches/:id/chat` | Match chat |
| `/api/matches/:id/ask` | Match-related questions |
| `/api/admin` | Administrative operations |
| `/api/idols` | Favourite-player and player-event functionality |
| `/api/notifications` | Notification retrieval and management |

Authentication middleware verifies JWTs and checks user permissions before protected operations are performed.

## 6. Real-Time Match Processing

The live match system uses a simulator, persistent ball records and a WebSocket hub.

The processing flow is:

1. The simulator generates a delivery.
2. The backend processes the delivery and calculates the updated match state.
3. The ball event is stored in MongoDB with a monotonically increasing sequence number.
4. The WebSocket hub distributes the event to connected clients.
5. The frontend processes incoming events and updates the scoreboard.
6. If a client disconnects or detects a sequence gap, it reconnects and requests missing ball records through the REST API.

This design allows clients to recover missed events instead of depending only on continuous WebSocket connectivity.

## 7. Personalised Favourite-Player Tracking

One of the main features of Krikbuzz Live is personalised cricket tracking.

1. A user selects up to three favourite players for a match.
2. The backend maintains the match-player information and performance data.
3. Match events are checked against the selected players.
4. Relevant events generate personalised notifications.
5. Users can view player performance and notification history.

Events include player entry, boundaries, wickets, dismissals and important milestones.

## 8. Predictions and Leaderboards

Users can submit predictions for upcoming overs.

The backend validates predictions, evaluates them against completed match results and awards points according to the implemented scoring rules.

Leaderboard services calculate match-level and overall rankings. Authenticated users can also retrieve their own ranking information.

## 9. Live Fan Chat

Fans can participate in match discussions.

Chat messages are submitted through authenticated API operations and distributed through the real-time communication layer. The backend applies message validation and moderation rules. Administrative users can manage inappropriate messages.

Chat state is kept separate from live scoreboard state.

## 10. Database Design

MongoDB stores the application's persistent data.

| Collection | Purpose |
|---|---|
| Users | Account details, password hashes and roles |
| Matches | Match information, teams and match status |
| Balls | Persisted ball-by-ball events and sequence numbers |
| Predictions | User predictions, outcomes and points |
| ChatMessages | Match chat messages and moderation status |
| MatchPlayers | Player information and match-specific performance |
| Notifications | Personalised notification records |

Important data constraints include unique user email addresses and unique match sequence numbers for ball records.

## 11. Security

The application includes the following security measures:

- Password hashing using bcrypt.
- JWT-based authentication.
- Role-based authorization for administrative operations.
- Server-side validation of user input.
- Protected API routes.
- Request rate limiting.
- Security headers and restricted CORS configuration.
- WebSocket connection origin checks.
- Environment variables for sensitive configuration.
- Restrictions on client-controlled role assignment.

The backend remains responsible for validating permissions and calculating authoritative match and prediction results.

## 12. Deployment Architecture

| Component | Hosting |
|---|---|
| React frontend | Vercel |
| Express backend | Render |
| Database | MongoDB Atlas |

The frontend communicates with the deployed backend through HTTPS REST requests and secure WebSocket connections.

Environment-specific configuration is maintained separately from application source code.

## 13. Design Decisions and Trade-offs

- **REST and WebSockets:** REST handles normal application operations and historical data retrieval. WebSockets deliver real-time events.
- **Persistent sequence numbers:** Increasing ball sequence numbers help clients identify missing events and recover them.
- **Database-backed recovery:** Clients can request missed ball events after reconnecting.
- **Server-side authority:** Match results, prediction scoring and permissions are validated by the backend.
- **Optional external services:** Gemini-powered functionality is optional; core application operations should not depend on its availability.
- **Simulator-based development:** The simulator enables live match functionality to be tested without an external cricket data provider.

## 14. Current Limitations and Future Improvements

The current application uses a match simulator rather than a production external cricket data feed.

Future improvements include:

1. Integrating a reliable live cricket data provider.
2. Adding shared event distribution and coordination for multiple backend instances.
3. Introducing Redis-based caching and pub/sub where required.
4. Improving database query performance and monitoring.
5. Strengthening reconnect handling under high concurrent traffic.
6. Expanding automated integration and load testing.

These improvements will help the platform support larger numbers of concurrent fans and production live match data.