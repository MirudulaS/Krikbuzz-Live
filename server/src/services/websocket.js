// Live delivery only. Clients can read; nothing they send can create or change match data.
import { WebSocketServer, WebSocket } from "ws";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";

const MAX_CLIENTS = 1000;
const MAX_PER_IP = 100;
const MAX_BUFFERED = 1024 * 1024; // drop clients that cannot keep up
const MAX_MESSAGES = 20; // from one client per 10 seconds
const BATCH = 500; // balls per replay step

export function createHub({ server, origins, trustProxy = 0 }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const rooms = new Map(); // matchId -> Set of sockets
  const perIp = new Map();

  const send = (ws, data) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_BUFFERED) return ws.terminate();
    ws.send(JSON.stringify(data));
  };

  const sendBall = (ws, ball, extra) => {
    const { _id, ...fields } = ball;
    send(ws, { ...fields, ...extra, type: "ball" });
    ws.lastSeq = ball.seq;
  };

  // Resolves when this message has been handed to the network
  const flushed = (ws, data) => new Promise((resolve) => ws.send(JSON.stringify(data), () => resolve()));

  // Sends every saved ball after ws.lastSeq, in order. Batches wait for the client to keep up.
  async function backfill(ws) {
    while (ws.readyState === WebSocket.OPEN) {
      const balls = await Ball.find({ matchId: ws.matchId, seq: { $gt: ws.lastSeq } })
        .sort({ seq: 1 })
        .limit(BATCH)
        .lean();
      if (!balls.length) return;
      for (const ball of balls.slice(0, -1)) sendBall(ws, ball);
      const { _id, ...last } = balls.at(-1);
      await flushed(ws, { ...last, type: "ball" });
      ws.lastSeq = last.seq;
      if (balls.length < BATCH) return;
    }
  }

  // All ball sends for one socket run one after another, so order is kept
  const queue = (ws, job) => {
    ws.chain = ws.chain.then(job).catch((err) => {
      console.error("WebSocket delivery:", err.message);
      ws.close(1011, "Please reconnect"); // reconnecting with "since" recovers anything missed
    });
  };

  async function replay(ws, since) {
    const last = await Ball.findOne({ matchId: ws.matchId }).sort({ seq: -1 }).lean();
    ws.lastSeq = Math.min(since, last?.seq ?? 0); // a "since" from the future would hide all balls
    await backfill(ws);
    send(ws, { type: "synced", matchId: ws.matchId, lastSeq: ws.lastSeq });
  }

  const parseSince = (value) =>
    /^\d{1,15}$/.test(String(value)) ? Number(value) : null;

  function clientIp(req) {
    // Only trust as many X-Forwarded-For entries as there are proxies in front of us
    const chain = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    return (trustProxy > 0 && chain.at(-trustProxy)) || req.socket.remoteAddress;
  }

  function reject(socket, status) {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }

  server.on("upgrade", async (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname !== "/ws") return reject(socket, "404 Not Found");

      // Browsers always send Origin; scripts and tests may not
      const origin = req.headers.origin;
      if (origin && !origins.includes(origin)) return reject(socket, "403 Forbidden");

      const matchId = url.searchParams.get("matchId") || "";
      const rawSince = url.searchParams.get("since");
      const since = rawSince === null ? null : parseSince(rawSince);
      if (!/^[a-z0-9-]{1,40}$/.test(matchId) || (rawSince !== null && since === null)) {
        return reject(socket, "400 Bad Request");
      }

      const ip = clientIp(req);
      if (wss.clients.size >= MAX_CLIENTS || (perIp.get(ip) ?? 0) >= MAX_PER_IP) {
        return reject(socket, "429 Too Many Requests");
      }
      if (!(await Match.exists({ _id: matchId }))) return reject(socket, "404 Not Found");

      wss.handleUpgrade(req, socket, head, (ws) => accept(ws, matchId, since, ip));
    } catch (err) {
      console.error("WebSocket upgrade:", err.message);
      reject(socket, "500 Internal Server Error");
    }
  });

  function accept(ws, matchId, since, ip) {
    Object.assign(ws, { matchId, lastSeq: null, chain: Promise.resolve(), alive: true, count: 0, windowStart: 0 });
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(ws);

    ws.on("error", () => ws.terminate());
    ws.on("pong", () => (ws.alive = true));
    ws.on("close", () => {
      rooms.get(matchId)?.delete(ws);
      const left = perIp.get(ip) - 1;
      if (left > 0) perIp.set(ip, left);
      else perIp.delete(ip);
    });
    ws.on("message", (raw) => {
      const now = Date.now();
      if (now - ws.windowStart > 10000) Object.assign(ws, { windowStart: now, count: 0 });
      if (++ws.count > MAX_MESSAGES) return ws.close(1008, "Too many messages");

      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return send(ws, { type: "error", error: "Invalid JSON" });
      }
      const from = parseSince(message?.since);
      if (message?.type === "ping") send(ws, { type: "pong" });
      else if (message?.type === "sync" && from !== null) queue(ws, () => replay(ws, from));
      else send(ws, { type: "error", error: "Unsupported message" });
    });

    if (since !== null) queue(ws, () => replay(ws, since));
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 30000);
  heartbeat.unref();

  return {
    // Called after a ball has been saved
    ball(ball, summary) {
      for (const ws of rooms.get(ball.matchId) ?? []) {
        queue(ws, async () => {
          if (ws.lastSeq !== null && ball.seq <= ws.lastSeq) return; // already replayed
          // A gap means something was missed: take it from the database
          if (ws.lastSeq !== null && ball.seq > ws.lastSeq + 1) return backfill(ws);
          sendBall(ws, ball, summary);
        });
      }
    },
    broadcast(matchId, data) {
      for (const ws of rooms.get(matchId) ?? []) send(ws, data);
    },
    watchers: (matchId) => rooms.get(matchId)?.size ?? 0,
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1001, "Server restarting");
      // Do not let an unresponsive client hold up the shutdown
      setTimeout(() => wss.clients.forEach((ws) => ws.terminate()), 2000).unref();
    },
  };
}