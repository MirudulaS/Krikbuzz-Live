// Usage: node scripts/loadtest.js [baseUrl] [clients] [seconds]
import WebSocket from "ws";

const base = (process.argv[2] || "http://localhost:5000").replace(/^http/, "ws");
const count = Number(process.argv[3] || 50);
const seconds = Number(process.argv[4] || 30);

const seen = [];
const delays = [];
let problems = 0;

const clients = Array.from({ length: count }, (_, i) => {
  const ws = new WebSocket(`${base}/ws?matchId=demo`);
  seen[i] = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw);
    if (msg.type !== "ball") return;
    seen[i].push(msg.seq);
    delays.push(Date.now() - Date.parse(msg.createdAt));
  });
  ws.on("error", (err) => {
    problems++;
    console.log(`client ${i}: ${err.message}`);
  });
  return ws;
});

setTimeout(() => {
  clients.forEach((ws) => ws.close());
  const max = Math.max(0, ...seen.flat());
  const gaps = seen.filter((s) => s.some((seq, i) => i && seq !== s[i - 1] + 1)).length;
  const behind = seen.filter((s) => (s.at(-1) ?? 0) < max - 1).length;
  delays.sort((a, b) => a - b);
  console.log(`clients ${count}, balls received ${delays.length}, last seq ${max}`);
  console.log(`95% delay ${delays[Math.floor(delays.length * 0.95)] ?? "-"} ms (needs clocks in step)`);
  const ok = !problems && !gaps && !behind && delays.length > 0;
  console.log(ok ? "PASS" : `FAIL errors=${problems} gaps=${gaps} behind=${behind}`);
  process.exit(ok ? 0 : 1);
}, seconds * 1000);
