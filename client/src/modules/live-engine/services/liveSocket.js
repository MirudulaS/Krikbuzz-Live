
// One managed WebSocket connection per active match.
// Protocol: /ws?matchId=<id>&since=<lastContiguousSeq>
// Server -> client: ball, synced, commentary, error, pong.
// Client -> server: ping only.

const BASE_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000];
const MAX_DELAY_MS = 30000;

export function backoffDelay(attempt, random = Math.random) {
  const base =
    BASE_DELAYS_MS[
      Math.min(Math.max(attempt, 0), BASE_DELAYS_MS.length - 1)
    ];

  // Jitter is +/- 20% so clients do not reconnect simultaneously.
  const value = typeof random === "function" ? random() : Number(random);
  const roll = Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : 0.5;

  const factor = 0.8 + 0.4 * roll;

  return Math.min(MAX_DELAY_MS, Math.round(base * factor));
}

export function wsUrl({ matchId, since } = {}) {
  const override = import.meta.env.VITE_WS_URL;

  const base =
    override ||
    `${
      typeof window !== "undefined" &&
      window.location.protocol === "https:"
        ? "wss:"
        : "ws:"
    }//${
      typeof window !== "undefined"
        ? window.location.host
        : "localhost"
    }/ws`;

  const params = new URLSearchParams({
    matchId: String(matchId ?? ""),
  });

  if (Number.isSafeInteger(since) && since >= 0) {
    params.set("since", String(since));
  }

  return `${base.replace(/\/+$/, "")}?${params.toString()}`;
}

export class LiveSocket {
  constructor({ WebSocketImpl = null, windowImpl = null } = {}) {
    this.WebSocketImpl = WebSocketImpl;
    this.win =
      windowImpl ??
      (typeof window !== "undefined" ? window : null);

    this.ws = null;
    this.matchId = null;
    this.initialSince = 0;
    this.getSince = null;
    this.onMessage = null;
    this.onStatus = null;

    this.attempt = 0;
    this.timer = null;
    this.pingTimer = null;
    this.intentional = true;

    this._onOffline = () => this._handleOffline();
    this._onOnline = () => this._handleOnline();
  }

  _impl() {
    return this.WebSocketImpl ?? globalThis.WebSocket;
  }

  _isOffline() {
    return Boolean(
      this.win &&
      this.win.navigator &&
      this.win.navigator.onLine === false,
    );
  }

  _emitStatus(status) {
    if (this.onStatus) {
      this.onStatus(status);
    }
  }

  connect({
    matchId,
    since = 0,
    getSince = null,
    onMessage = null,
    onStatus = null,
  }) {
    this.disconnect(false);

    this.matchId = matchId;

    this.initialSince =
      Number.isSafeInteger(since) && since >= 0
        ? since
        : 0;

    this.getSince = getSince;
    this.onMessage = onMessage;
    this.onStatus = onStatus;

    this.attempt = 0;
    this.intentional = false;

    this.win?.addEventListener?.("offline", this._onOffline);
    this.win?.addEventListener?.("online", this._onOnline);

    this._open();
  }

  _open() {
    if (this.intentional || !this.matchId) return;

    this._clearTimer();

    if (this._isOffline()) {
      this._emitStatus("offline");
      return;
    }

    if (this.ws) return;

    this._emitStatus(
      this.attempt === 0 ? "connecting" : "reconnecting",
    );

    // Always read the latest SAFE cursor before opening a connection.
    const candidate = this.getSince
      ? this.getSince()
      : this.initialSince;

    const since =
      Number.isSafeInteger(candidate) && candidate >= 0
        ? candidate
        : this.initialSince;

    let ws;

    try {
      ws = new (this._impl())(
        wsUrl({
          matchId: this.matchId,
          since,
        }),
      );
    } catch {
      this._scheduleReconnect();
      return;
    }

    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;

      this.attempt = 0;
      this._emitStatus("connected");
      this._startPing();
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;

      let data;

      try {
        data = JSON.parse(
          typeof event.data === "string" ? event.data : "",
        );
      } catch {
        return;
      }

      if (
        data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        this.onMessage
      ) {
        this.onMessage(data);
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;

      this.ws = null;
      this._stopPing();

      if (this.intentional) {
        this._emitStatus("disconnected");
        return;
      }

      if (this._isOffline()) {
        this._emitStatus("offline");
        return;
      }

      this._scheduleReconnect();
    };

    ws.onerror = () => {
      // A close event follows. Reconnection is handled there.
    };
  }

  _scheduleReconnect() {
    if (
      this.intentional ||
      this.timer ||
      !this.matchId
    ) {
      return;
    }

    if (this._isOffline()) {
      this._emitStatus("offline");
      return;
    }

    const delay = backoffDelay(this.attempt);

    this.attempt += 1;
    this._emitStatus("reconnecting");

    this.timer = setTimeout(() => {
      this.timer = null;
      this._open();
    }, delay);
  }

  _handleOffline() {
    if (this.intentional) return;

    this._clearTimer();

    const ws = this.ws;
    this.ws = null;

    this._stopPing();

    if (ws) {
      try {
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.onopen = null;
        ws.close();
      } catch {
        // The socket was already closed.
      }
    }

    this._emitStatus("offline");
  }

  _handleOnline() {
    if (
      this.intentional ||
      !this.matchId ||
      this.ws ||
      this._isOffline()
    ) {
      return;
    }

    this.attempt = 0;
    this._clearTimer();
    this._open();
  }

  _startPing() {
    this._stopPing();

    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === 1) {
        try {
          this.ws.send(JSON.stringify({ type: "ping" }));
        } catch {
          // The socket closed between the check and send.
        }
      }
    }, 25000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  // Intentional close never reconnects.
  disconnect(emit = true) {
    const hadSession =
      this.matchId !== null || this.ws !== null;

    this.intentional = true;

    this._clearTimer();
    this._stopPing();

    this.win?.removeEventListener?.(
      "offline",
      this._onOffline,
    );

    this.win?.removeEventListener?.(
      "online",
      this._onOnline,
    );

    const ws = this.ws;
    this.ws = null;

    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.close(1000, "Client closed");
      } catch {
        // The socket was already closed.
      }
    }

    this.matchId = null;
    this.getSince = null;
    this.onMessage = null;

    const onStatus = this.onStatus;
    this.onStatus = null;

    if (emit && hadSession && onStatus) {
      onStatus("disconnected");
    }
  }
}

export const liveSocket = new LiveSocket();
