import cors from "cors";

// CLIENT_URL can hold several origins separated by commas
export function parseOrigins(value, fallback = "http://localhost:5173") {
  const origins = (value || fallback)
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, "")) // a trailing slash would never match
    .filter(Boolean);

  for (const o of origins) {
    let valid = false;
    try {
      const url = new URL(o);
      valid = ["http:", "https:"].includes(url.protocol) && url.origin === o;
    } catch {}
    if (!valid) throw new Error(`CLIENT_URL has an invalid origin: "${o}"`);
  }
  return [...new Set(origins)]; // drop duplicates
}

// How many proxies sit in front of the app. 0 locally, 1 on Render unless set.
export function parseTrustProxy(value, isProduction) {
  if (value === undefined || value === "") return isProduction ? 1 : 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 10) {
    throw new Error("TRUST_PROXY must be a whole number from 0 to 10");
  }
  return n;
}

// Requests with no Origin header (curl, server tests) are allowed; browsers always send one
export function buildCors(origins) {
  return cors({
    origin: (origin, callback) => callback(null, !origin || origins.includes(origin)),
  });
}