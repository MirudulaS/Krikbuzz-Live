# Krikbuzz Live 🏏

**Don't follow every ball. Follow the moments that matter to you.**

Krikbuzz Live is a real-time, personalised cricket engagement platform built for fans who want to stay connected to a match even when they cannot watch it continuously.

Instead of focusing only on the scoreboard, Krikbuzz Live helps fans follow their favourite players, receive important match-event notifications, make predictions, track rankings, and interact with other cricket fans.

The platform combines live match updates, personalised player tracking, predictions, leaderboards, fan discussions, and interactive cricket animations in one place.

---

## 🚀 Live Application

- **Frontend:** https://client-eight-theta-50.vercel.app/
- **Backend API:** https://krikbuzz-live-ulhe.onrender.com
- **GitHub Repository:** https://github.com/MirudulaS/Krikbuzz-Live

---

## 💡 Problem Statement

Cricket fans cannot always watch every delivery of a live match. Traditional score platforms mainly display match progress, but fans may be more interested in particular players, important moments, and participating in the match experience.

Krikbuzz Live addresses this by providing a personalised experience where users can follow selected players, receive notifications about important events, participate in predictions, and interact with other fans.

## ✨ Key Features

### 1. Authentication and User Accounts
- User registration and login.
- Secure password hashing.
- JWT-based authentication.
- Role-based access for fans and administrators.

### 2. Live Match Centre
- Live cricket scoreboard.
- Real-time match updates.
- Ball-by-ball information.
- Connection status and recovery handling.
- Automatic live-update synchronisation.

### 3. Favourite Player Tracking
- Select favourite players for a match.
- Follow up to three players per match.
- Receive notifications for important player events.
- View player performance information.

### 4. Personalised Notifications
- Notifications based on favourite-player events.
- Notification history.
- Animated notifications and celebrations.
- Event-specific updates during live matches.

### 5. Predictions and Leaderboards
- Participate in match predictions.
- Earn points based on prediction results.
- View match and overall rankings.
- Track leaderboard positions.

### 6. Fan Chat
- Participate in match discussions.
- Send messages during live matches.
- Real-time message updates.
- Message moderation and administrator controls.

### 7. Administrator Dashboard
- Access administrator features.
- Manage match-related player information.
- Monitor and manage platform activity.
- Control relevant administrative operations.

### 8. Interactive Cricket Animations
- Animated cricket characters.
- Player performance celebrations.
- Interactive performance cards and modals.
- Animated notification experiences.

---

## 📊 Feature Status

| Feature | Status |
|---|---|
| User registration and login | Completed |
| Role-based authentication | Completed |
| Live match scoreboard | Completed |
| Real-time WebSocket updates | Completed |
| Favourite player tracking | Completed |
| Player performance information | Completed |
| Personalised notifications | Completed |
| Match predictions | Completed |
| Match and overall leaderboards | Completed |
| Live fan chat | Completed |
| Administrator dashboard | Completed |
| Match player management | Completed |
| Interactive cricket animations | Completed |

*Status reflects the implemented project features. Availability of individual features should also be verified against the deployed application.*

---

## 🛠️ Technology Stack

### Frontend
- React
- Vite
- JavaScript
- CSS
- React Router

### Backend
- Node.js
- Express.js
- REST API
- WebSocket

### Database
- MongoDB
- Mongoose

### Authentication and Security
- JSON Web Tokens (JWT)
- bcryptjs
- Helmet
- CORS
- Role-based access control

### Testing
- Node.js test runner
- Vitest
- React Testing Library

### Deployment
- Vercel – Frontend
- Render – Backend
- MongoDB Atlas – Database

---

## 🏗️ System Architecture

Krikbuzz Live follows a client-server architecture.

1. The React frontend communicates with the backend through REST APIs.
2. The backend handles authentication, match operations, predictions, chat, and notifications.
3. MongoDB stores application data.
4. The live-update service distributes match events through WebSocket connections.
5. The frontend processes incoming events and updates the match interface.
6. Favourite-player events trigger personalised notifications.

For the detailed architecture, data flow, and design decisions, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 🔄 Live Match Update Flow

The live match update process works as follows:

1. The match simulator generates ball events.
2. The backend processes and stores match updates.
3. The live-update service broadcasts events to connected clients.
4. The frontend receives and processes incoming events.
5. The match scoreboard and relevant components update.
6. Favourite-player events generate personalised notifications.

The application also handles connection interruptions and attempts to recover missed updates.

---

## 🔐 Security

Security measures implemented in the application include:

- Password hashing using bcryptjs.
- JWT-based authentication.
- Role-based authorization.
- Protected API routes.
- Request validation and error handling.
- Helmet security headers.
- CORS configuration.
- Rate limiting for signup.
- WebSocket connection origin validation.
- Environment variables for sensitive configuration.

**Never commit real passwords, database connection strings, JWT secrets, or API keys to the repository.**

---

## 📁 Project Structure

```text
Krikbuzz-Live/
│
├── client/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── admin/
│   │   │   ├── auth/
│   │   │   ├── idols/
│   │   │   ├── live-engine/
│   │   │   ├── matches/
│   │   │   ├── notifications/
│   │   │   ├── predictions/
│   │   │   └── chat/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── tests/
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── modules/
│   ├── tests/
│   └── package.json
│
├── ARCHITECTURE.md
└── README.md
```

---

## ⚙️ Installation and Setup

### Prerequisites

Install the following:

- Node.js
- npm
- MongoDB Atlas account or a local MongoDB instance
- Git

### 1. Clone the repository

```bash
git clone https://github.com/MirudulaS/Krikbuzz-Live.git
cd Krikbuzz-Live
```

### 2. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file using the `.env.example` template.

**PowerShell:**

```powershell
Copy-Item .env.example .env
```

Configure the backend environment variables:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
ADMIN_EMAIL=your_admin_email
ADMIN_PASSWORD=your_admin_password
CLIENT_URL=http://localhost:5173
SIGNUP_LIMIT=50
TRUST_PROXY=0
KEEP_CYCLES=20
```

`GEMINI_API_KEY` may be added if the optional Gemini-powered functionality is enabled.

Replace all example values with your own local configuration. Do not commit `.env`.

Start the backend:

```bash
npm run dev
```

### 3. Frontend Setup

Open another terminal:

```bash
cd client
npm install
```

Create the frontend environment file from `.env.example`:

```powershell
Copy-Item .env.example .env
```

Configure:

```env
VITE_API_URL=http://localhost:5000
VITE_WS_URL=ws://localhost:5000/ws
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

### 4. Environment Example Files

The repository should contain these templates:

**`server/.env.example`**

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
ADMIN_EMAIL=
ADMIN_PASSWORD=
CLIENT_URL=http://localhost:5173
SIGNUP_LIMIT=50
TRUST_PROXY=0
KEEP_CYCLES=20
GEMINI_API_KEY=
```

**`client/.env.example`**

```env
VITE_API_URL=http://localhost:5000
VITE_WS_URL=ws://localhost:5000/ws
```

These files contain configuration examples, not real credentials. Keep the actual `.env` files private.

---

## 🧪 Testing

The project includes backend and frontend automated tests.

### Backend Tests

From the `server` directory:

```bash
npm test
```

**Latest reported result:**
- 169 tests passed.
- 0 tests failed.

### Frontend Tests

From the `client` directory:

```bash
npm test
```

**Latest reported result:**
- 14 test files passed.
- 154 tests passed.

### Production Build

From the `client` directory:

```bash
npm run build
```

**Latest reported result:** Production build completed successfully.

These results reflect the latest local test run, not a continuous production monitoring report.

---

## 🔑 Demo Login Credentials

Use the following dedicated demo accounts to evaluate the application.

| Account | Email | Password |
|---|---|---|
| Fan | `david@gmail.com` | `12345678` |
| Administrator | `admin@example.com` | `Miru@946` |

Replace these placeholders with verified demo-account credentials before submission.

Use dedicated demonstration accounts with limited permissions. Never publish personal account credentials or production secrets.

---

## 🤖 AI Usage Log

AI-assisted tools were used as development support during the project.

They helped with:

- Understanding technical concepts and implementation approaches.
- Debugging errors and investigating unexpected behaviour.
- Reviewing code and identifying possible improvements.
- Exploring test cases and edge cases.
- Improving documentation and README clarity.

AI-generated suggestions were reviewed before being used. I made the final implementation decisions, tested the application, and worked through the code to understand its functionality, architecture, and behaviour.

I take responsibility for the final implementation and project behaviour.

---

## 🔮 Future Improvements

- Browser push notifications.
- Integration with external live cricket data providers.
- Additional prediction categories.
- More detailed player statistics.
- Further accessibility improvements.
- Additional match insights and fan engagement features.

---

## 👩‍💻 Developer

**Developed as an individual full-stack project.**

GitHub: [MirudulaS](https://github.com/MirudulaS)

---

**Krikbuzz Live — Don't follow every ball. Follow the moments that matter to you.**