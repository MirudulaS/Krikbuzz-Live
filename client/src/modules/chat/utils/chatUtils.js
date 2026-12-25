// Display and validation helpers for chat. The backend is the source of truth
// for message content and identity; these helpers only format and guard the UI.

export const CHAT_MAX_LENGTH = 300;
export const CHAT_PAGE_SIZE = 50;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function isChatMessage(value) {
  if (!isPlainObject(value)) return false;
  if (typeof value.id !== "string" || value.id.length === 0) return false;
  if (typeof value.userId !== "string" || value.userId.length === 0) return false;
  if (typeof value.name !== "string" || value.name.length === 0) return false;
  if (typeof value.text !== "string" || value.text.length === 0) return false;
  if (value.text.length > CHAT_MAX_LENGTH) return false;
  if (typeof value.createdAt !== "string" || Number.isNaN(Date.parse(value.createdAt))) {
    return false;
  }
  return true;
}

export function normalizeMessage(message) {
  if (!isChatMessage(message)) return null;
  return {
    id: message.id,
    matchId: message.matchId,
    userId: message.userId,
    name: message.name,
    text: message.text,
    createdAt: message.createdAt,
  };
}

export function normalizeMessages(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const message = normalizeMessage(item);
    if (!message || seen.has(message.id)) continue;
    seen.add(message.id);
    result.push(message);
  }
  result.sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id).localeCompare(String(b.id));
  });
  return result;
}

export function mergeMessages(existing, incoming) {
  return normalizeMessages([...(existing ?? []), ...(incoming ?? [])]);
}

export function validateMessageText(text) {
  const trimmed = typeof text === "string" ? text.trim() : "";
  if (!trimmed) return { ok: false, error: "Message cannot be empty." };
  if (trimmed.length > CHAT_MAX_LENGTH) {
    return { ok: false, error: `Message must be ${CHAT_MAX_LENGTH} characters or fewer.` };
  }
  return { ok: true, value: trimmed };
}

export function formatChatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function isCurrentUserMessage(message, userId) {
  return Boolean(userId && message && String(message.userId) === String(userId));
}
