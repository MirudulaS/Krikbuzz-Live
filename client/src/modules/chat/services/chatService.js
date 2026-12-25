import { ApiError, apiRequest } from "../../../shared/services/api.js";
import {
  CHAT_PAGE_SIZE,
  isChatMessage,
  normalizeMessages,
} from "../utils/chatUtils.js";

const enc = (id) => encodeURIComponent(id);

function historyPath(matchId, before) {
  const base = `/api/matches/${enc(matchId)}/chat`;
  return before ? `${base}?before=${encodeURIComponent(before)}` : base;
}

// GET /api/matches/:id/chat -> { messages: [...] }
export async function fetchChatMessages(matchId, { before } = {}, signal) {
  const data = await apiRequest(historyPath(matchId, before), { signal });

  if (!Array.isArray(data?.messages)) {
    throw new ApiError("The server sent an unexpected chat response.", { status: 0 });
  }

  const messages = data.messages.filter(isChatMessage);
  if (messages.length !== data.messages.length) {
    throw new ApiError("The server sent an unexpected chat response.", { status: 0 });
  }

  return normalizeMessages(messages);
}

// POST /api/matches/:id/chat -> 201 { message }
export async function sendChatMessage(matchId, text, signal) {
  const data = await apiRequest(`/api/matches/${enc(matchId)}/chat`, {
    method: "POST",
    auth: true,
    body: { text },
    signal,
  });

  if (!isChatMessage(data?.message)) {
    throw new ApiError("The server sent an unexpected chat response.", { status: 0 });
  }

  return data.message;
}

// DELETE /api/matches/:id/chat/:messageId -> { deleted: true }
export async function deleteChatMessage(matchId, messageId, signal) {
  return apiRequest(`/api/matches/${enc(matchId)}/chat/${enc(messageId)}`, {
    method: "DELETE",
    auth: true,
    signal,
  });
}

export { CHAT_PAGE_SIZE };
