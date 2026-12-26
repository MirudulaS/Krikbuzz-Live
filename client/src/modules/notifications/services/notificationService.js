import { ApiError, apiRequest } from "../../../shared/services/api.js";

const enc = (id) => encodeURIComponent(String(id ?? ""));

function isNotification(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    typeof value.eventType === "string" &&
    typeof value.message === "string"
  );
}

export async function fetchNotifications({ matchId, unread, limit, before, signal } = {}) {
  const params = new URLSearchParams();
  if (matchId) params.set("matchId", String(matchId));
  if (unread) params.set("unread", "true");
  if (limit) params.set("limit", String(limit));
  if (before) params.set("before", String(before));
  const query = params.toString() ? `?${params.toString()}` : "";
  const data = await apiRequest(`/api/notifications${query}`, { auth: true, signal });
  const list = Array.isArray(data?.notifications) ? data.notifications.filter(isNotification) : [];
  return { notifications: list, unreadCount: Number(data?.unreadCount) || 0 };
}

export async function markNotificationRead(notificationId, signal) {
  const data = await apiRequest(`/api/notifications/${enc(notificationId)}/read`, {
    method: "PATCH",
    auth: true,
    signal,
  });
  return data;
}

export async function fetchNotificationPreferences(signal) {
  const data = await apiRequest("/api/notifications/preferences", { auth: true, signal });
  return data?.preferences && typeof data.preferences === "object" ? data.preferences : {};
}

export async function updateNotificationPreferences(prefs, signal) {
  const data = await apiRequest("/api/notifications/preferences", {
    method: "PATCH",
    auth: true,
    body: prefs,
    signal,
  });
  return data?.preferences && typeof data.preferences === "object" ? data.preferences : {};
}