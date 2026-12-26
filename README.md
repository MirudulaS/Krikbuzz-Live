# Krikbuzz Live 🏏

**Don't follow every ball. Follow the moments that matter to you.**

Krikbuzz Live is a real-time cricket platform that brings live match updates, favourite player tracking, predictions and fan discussions together in one place.

I built this platform for cricket fans who cannot watch a match all the time. It helps them stay updated about the match and their favourite players through live scores and personal notifications.

---

## 💡 The Problem I Address

Cricket matches can last several hours. Fans who are busy with work, college or other activities may not be able to follow every ball.

However, even when they cannot watch the match, they still want to know:

- When their favourite player enters the game.
- When their favourite batter hits a four or six.
- When their favourite bowler takes a wicket.
- When a player reaches an important milestone.
- How their predictions compare with other fans.

Opening a live score application again and again just to check these events can interrupt their daily activities. Also, fans may only be interested in updates about a few selected players rather than every event in the match.

## 🚀 My Innovation – Personalised Cricket Experience

I wanted to make following cricket easier for fans who cannot watch every ball.

So, I added a feature that allows fans to select their favourite players and receive updates whenever something important happens to those players.

Instead of checking the entire scoreboard again and again, fans can focus on the players and match moments they care about.

### What Makes My Project Different?

**1. Favourite Player Selection**

Users can choose up to three favourite players for each match and follow their performance throughout the game.

**2. Player Notifications**

Users receive notifications when their selected players enter the game, hit a four or six, reach important milestones, take wickets or get dismissed.

**3. Individual Player Performance**

Users can view each player's batting and bowling details, such as runs, balls faced, strike rate, fours, sixes, wickets, economy and recent match events.

**4. Match Predictions**

Users can predict the score of upcoming overs, earn points based on the actual results and compete with other users through leaderboards.

**5. Live Fan Chat**

Users can discuss the match with other fans through a chat section while following live match updates.

**6. Admin Dashboard**

I also built a separate admin dashboard where administrators can monitor matches, manage player details and control match simulation.

**7. Interactive Cricket Animations**

I am adding cute animated cricket characters to make the application more enjoyable and interactive.

The characters can react to important match events, such as boundaries and wickets, and provide small visual celebrations.

Users can turn animations off whenever they prefer a simpler experience. The application should also respect the device's reduced-motion setting.

---

## 🎯 My Goal

My goal is to make following cricket easier and more enjoyable by helping fans stay connected to their favourite players and important match moments, even when they are busy with other activities.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| User Authentication | Secure signup, login and role-based access. |
| Live Scoreboard | Follow match scores and ball-by-ball updates. |
| Live Match Updates | Receive updates through WebSocket connections. |
| Favourite Players | Select and track up to three players per match. |
| Player Notifications | Get updates about important events involving selected players. |
| Player Statistics | View individual batting and bowling performance. |
| Predictions | Predict upcoming over scores and earn points. |
| Leaderboard | Compare prediction scores with other participants. |
| Live Chat | Discuss ongoing matches with other fans. |
| Admin Dashboard | Monitor matches and manage match-related operations. |
| Match Simulation | Run and control the demo match simulator. |
| Interactive Animations | Enjoy optional animated cricket characters and event celebrations. |

---

## 🛠️ Technology Stack

### Frontend
- React
- Vite
- JavaScript
- HTML5
- CSS3
- React Router

### Backend
- Node.js
- Express.js
- JavaScript (ES Modules)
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
- API rate limiting
- Input validation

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

```text
                  USER
                   |
                   v
          React Frontend (Vite)
                   |
          +--------+--------+
          |                 |
          v                 v
       REST API         WebSocket
          |                 |
          +--------+--------+
                   |
                   v
             Express Server
                   |
       +-----------+-----------+
       |           |           |
       v           v           v
 Authentication  Match       Live Match
                 Services    Services
       |           |           |
       +-----------+-----------+
                   |
                   v
              MongoDB
                   |
                   v
          Saved Match Data
```

The frontend communicates with the backend through REST APIs for normal requests and WebSockets for live match updates.

MongoDB stores user accounts, match information, ball records, predictions, chat messages and notifications.

---

## 🔄 How Live Match Updates Work

1. The match simulator generates ball-by-ball updates.
2. The backend processes each delivery and updates the match state.
3. Match information is saved in MongoDB.
4. The backend sends live updates through WebSocket connections.
5. The frontend receives the updates and refreshes the scoreboard.
6. The system checks whether an important event involves a user's selected player.
7. Relevant notifications are sent to the user.

The backend acts as the main source of match information so that users receive consistent updates.

---

## 🔐 Security

I have included security measures to protect user accounts and application data.

- Passwords are hashed before being stored.
- JWT is used to authenticate users.
- Role-based access control separates normal users and administrators.
- Public signup does not allow users to create administrator accounts.
- Protected API routes check user permissions.
- API rate limiting helps prevent repeated unwanted requests.
- CORS restricts requests to allowed origins.
- Helmet adds important HTTP security headers.
- Users can only access or manage their own personal data where ownership checks are required.

---

## 📁 Project Structure

```text
Krikbuzz-Live/
│
├── client/
│   ├── public/
│   └── src/
│       ├── app/
│       ├── layouts/
│       ├── modules/
│       │   ├── admin/
│       │   ├── auth/
│       │   ├── chat/
│       │   ├── idols/
│       │   ├── leaderboard/
│       │   ├── live-engine/
│       │   ├── match-centre/
│       │   ├── notifications/
│       │   └── predictions/
│       ├── styles/
│       └── tests/
│
├── server/
│   ├── scripts/
│   ├── src/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── app.js
│   └── tests/
│
└── README.md
```

---

## ⚙️ Installation and Setup

### Prerequisites

Make sure the following are installed:

- Node.js
- npm
- MongoDB Atlas account or a local MongoDB instance
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/MirudulaS/Krikbuzz-Live.git
```

```bash
cd Krikbuzz-Live
```

### 2. Install Backend Dependencies

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory.

Add the required environment variables:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_secret
CLIENT_URL=http://localhost:5173
ADMIN_EMAIL=your_admin_email
ADMIN_PASSWORD=your_admin_password
TRUST_PROXY=0
```

Use your own MongoDB connection string and strong secret values. Never upload your `.env` file to GitHub.

### 3. Start the Backend

```bash
npm run dev
```

If your project uses a different development script, use the script defined in `server/package.json`.

### 4. Create an Administrator Account

From the server directory, run:

```bash
npm run create-admin
```

Use the administrator credentials configured in your environment variables.

### 5. Install Frontend Dependencies

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` directory if required.

For local development, configure the API and WebSocket URLs according to your Vite proxy setup.

### 6. Start the Frontend

```bash
npm run dev
```

Open the local URL shown by Vite, usually:

```text
http://localhost:5173
```

---

## 🧪 Testing

I use automated tests to check the backend and frontend functionality.

### Backend Tests

From the `server` directory:

```bash
npm test
```

### Frontend Tests

From the `client` directory:

```bash
npm test
```

### Frontend Production Build

```bash
npm run build
```

The production build checks whether the frontend can be compiled for deployment.

---

## 🌐 Live Application

- **Frontend:** https://client-eight-theta-50.vercel.app/
- **Backend:** https://krikbuzz-live-ulhe.onrender.com
- **GitHub Repository:** https://github.com/MirudulaS/Krikbuzz-Live

---

## 🔮 Future Improvements

- Browser push notifications for important player events.
- More detailed player statistics and match insights.
- Additional prediction types and scoring options.
- Improved match data integration.
- More interactive cricket character animations.
- Additional accessibility and animation preferences.

---

## 👩‍💻 Developer

**Individual Project**

Developed independently by me as a full-stack cricket engagement application.

**GitHub:** [MirudulaS](https://github.com/MirudulaS)