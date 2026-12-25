import { ApiError, apiRequest } from "../../../shared/services/api.js";

const enc = (id) => encodeURIComponent(id);

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function isPrediction(value) {
  return (
    isPlainObject(value) &&
    typeof value.id === "string" &&
    typeof value.bucket === "string" &&
    ["pending", "scored", "void"].includes(value.status) &&
    Number.isInteger(value.cycle) &&
    Number.isInteger(value.innings) &&
    Number.isInteger(value.over) &&
    typeof value.points === "number"
  );
}

// GET /api/matches/:id/predictions -> { open: { cycle, innings, over }, buckets, counts }
export async function fetchPredictionWindow(matchId, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/predictions`, { signal });
  const open = data?.open;

  if (
    !isPlainObject(open) ||
    !Number.isInteger(open.cycle) ||
    !Number.isInteger(open.innings) ||
    !Number.isInteger(open.over) ||
    !Array.isArray(data?.buckets) ||
    !data.buckets.every((bucket) => typeof bucket === "string") ||
    !isPlainObject(data?.counts)
  ) {
    throw new ApiError("The server sent an unexpected predictions response.", { status: 0 });
  }

  return {
    open: { cycle: open.cycle, innings: open.innings, over: open.over },
    buckets: data.buckets,
    counts: data.counts,
  };
}

// GET /api/matches/:id/predictions/me -> { predictions: [...] }
export async function fetchMyPredictions(matchId, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/predictions/me`, {
    auth: true,
    signal,
  });

  if (!Array.isArray(data?.predictions)) {
    throw new ApiError("The server sent an unexpected prediction history response.", { status: 0 });
  }

  return data.predictions.filter(isPrediction);
}

// POST /api/matches/:id/predictions with body { bucket, over } -> 201 { prediction }
export async function submitPrediction(matchId, { bucket, over } = {}, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/predictions`, {
    method: "POST",
    auth: true,
    body: { bucket, over },
    signal,
  });

  if (!isPrediction(data?.prediction)) {
    throw new ApiError("The server sent an unexpected prediction response.", { status: 0 });
  }

  return data.prediction;
}
