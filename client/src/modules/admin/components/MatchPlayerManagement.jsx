import { useEffect, useMemo, useState } from "react";
import { useMatchPlayers } from "../hooks/useMatchPlayers.js";
import {
  EmptyState,
  ErrorState,
  SkeletonBlock,
} from "../../../shared/components/StateViews.jsx";

const ROLE_OPTIONS = ["Batter", "Bowler", "All-rounder", "Wicketkeeper"];
const STATUS_OPTIONS = [
  { value: "playing", label: "Playing" },
  { value: "substitute", label: "Substitute" },
  { value: "not_playing", label: "Not playing" },
];

const EMPTY_FORM = {
  name: "",
  team: "",
  role: "Batter",
  playingStatus: "playing",
  imageUrl: "",
  playerId: "",
  active: true,
};

function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function statusLabel(value) {
  return STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value ?? "Playing";
}

export default function MatchPlayerManagement({ matches = [], matchId = "", onSelectMatch }) {
  const roster = useMatchPlayers(matchId);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");

  const currentMatch = matches.find((item) => item.id === matchId) ?? null;
  const teamOptions = useMemo(() => {
    const teams = Array.isArray(currentMatch?.teams) ? currentMatch.teams : [];
    if (teams.length) return teams;
    return [...new Set(roster.players.map((player) => player.team).filter(Boolean))];
  }, [currentMatch, roster.players]);

  // Changing the match closes an open form and clears the search.
  useEffect(() => {
    setSearch("");
    setFormOpen(false);
    setEditing(null);
    setFormError("");
  }, [matchId]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return roster.players;
    return roster.players.filter((player) =>
      [player.name, player.playerId, player.team, player.role]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [roster.players, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, team: teamOptions[0] ?? "" });
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (player) => {
    setEditing(player);
    setForm({
      name: player.name ?? "",
      team: player.team ?? teamOptions[0] ?? "",
      role: player.role ?? "Batter",
      playingStatus: player.playingStatus ?? "playing",
      imageUrl: player.imageUrl ?? "",
      playerId: player.playerId ?? "",
      active: player.active !== false,
    });
    setFormError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    if (roster.saving) return;
    setFormOpen(false);
    setEditing(null);
    setFormError("");
  };

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setFormError("Player name is required.");
      return;
    }
    if (name.length > 60) {
      setFormError("Player name must be 60 characters or fewer.");
      return;
    }
    if (!form.team) {
      setFormError("Select a team for this match.");
      return;
    }
    setFormError("");

    const payload = {
      name,
      team: form.team,
      role: form.role,
      playingStatus: form.playingStatus,
      imageUrl: form.imageUrl.trim(),
      active: Boolean(form.active),
    };
    if (!editing && form.playerId.trim()) payload.playerId = form.playerId.trim();

    const result = editing
      ? await roster.editPlayer(editing.playerId, payload)
      : await roster.addPlayer(payload);
    if (result?.ok) {
      setFormOpen(false);
      setEditing(null);
      setFormError("");
    }
  };

  const handleRemove = async (player) => {
    const confirmed = window.confirm(
      `Remove ${player.name} from this match roster? Existing favourites will stop receiving new alerts. Historical records and notifications stay intact.`,
    );
    if (!confirmed) return;
    await roster.removePlayer(player.playerId);
  };

  const activeCount = roster.players.filter((player) => player.active !== false).length;

  return (
    <section className="card admin-players" aria-labelledby="match-player-management-title">
      <div className="card-head-row">
        <div>
          <p className="eyebrow">Roster</p>
          <h2 className="card-title" id="match-player-management-title">
            Match Player Management
          </h2>
          <p className="card-subtitle">
            Add, edit or remove players for a match. Removed players are deactivated safely;
            historical balls, records and notifications are kept.
          </p>
        </div>
        {matches.length > 0 ? (
          <label className="admin-match-select">
            <span className="sr-only">Match for player management</span>
            <select
              value={matchId}
              onChange={(event) => onSelectMatch?.(event.target.value)}
              aria-label="Match for player management"
            >
              {matches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title || item.id}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {roster.notice ? (
        <p
          className={`admin-players__notice admin-players__notice--${roster.notice.tone}`}
          role={roster.notice.tone === "error" ? "alert" : "status"}
        >
          {roster.notice.text}
        </p>
      ) : null}

      <div className="admin-players__toolbar">
        <label className="admin-players__search">
          <span className="sr-only">Search players</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search players by name"
            aria-label="Search players"
          />
        </label>
        <button
          type="button"
          className="btn btn--primary"
          onClick={openAdd}
          disabled={!matchId || roster.loading}
        >
          Add new player
        </button>
      </div>

      {formOpen ? (
        <form
          className="admin-player-form"
          onSubmit={handleSubmit}
          aria-label={editing ? `Edit ${editing.name}` : "Add player"}
        >
          <div className="admin-player-form__head">
            <h3 className="card-title">
              {editing ? `Edit ${editing.name}` : "Add a player to this match"}
            </h3>
            {editing ? (
              <span className="admin-player-form__id">Player ID: {editing.playerId}</span>
            ) : null}
          </div>

          <div className="admin-player-form__grid">
            <label className="admin-field">
              <span>Player name</span>
              <input
                type="text"
                value={form.name}
                maxLength={60}
                onChange={(event) => updateField("name", event.target.value)}
                required
              />
            </label>

            <label className="admin-field">
              <span>Team</span>
              <select
                value={form.team}
                onChange={(event) => updateField("team", event.target.value)}
                required
              >
                <option value="">Select team</option>
                {teamOptions.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-field">
              <span>Playing role</span>
              <select
                value={form.role}
                onChange={(event) => updateField("role", event.target.value)}
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-field">
              <span>Player status</span>
              <select
                value={form.playingStatus}
                onChange={(event) => updateField("playingStatus", event.target.value)}
              >
                {STATUS_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            {!editing ? (
              <label className="admin-field">
                <span>Player ID (optional)</span>
                <input
                  type="text"
                  value={form.playerId}
                  maxLength={60}
                  placeholder="Generated from the name if empty"
                  onChange={(event) => updateField("playerId", event.target.value)}
                />
              </label>
            ) : null}

            <label className="admin-field">
              <span>Image URL (optional)</span>
              <input
                type="url"
                value={form.imageUrl}
                maxLength={500}
                placeholder="https://example.com/player.png"
                onChange={(event) => updateField("imageUrl", event.target.value)}
              />
            </label>

            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={Boolean(form.active)}
                onChange={(event) => updateField("active", event.target.checked)}
              />
              <span>Active in roster</span>
            </label>
          </div>

          {formError ? (
            <p className="admin-player-form__error" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="admin-player-form__actions">
            <button type="submit" className="btn btn--primary" disabled={roster.saving}>
              {roster.saving ? "Saving…" : editing ? "Save changes" : "Add player"}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={closeForm}
              disabled={roster.saving}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {roster.loading && roster.players.length === 0 ? (
        <div className="admin-players__loading" aria-busy="true">
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
          <SkeletonBlock className="skeleton--row" />
        </div>
      ) : roster.error && roster.players.length === 0 ? (
        <ErrorState
          title="Could not load match players"
          message={roster.error}
          onRetry={roster.refresh}
        />
      ) : roster.players.length === 0 ? (
        <EmptyState
          title="No players in this roster"
          message="Add a player to make them available for My Cricket Idols."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No players found"
          message={`No players match "${search.trim()}". Try a different name.`}
        />
      ) : (
        <>
          <p className="admin-players__count" aria-live="polite">
            Showing {filtered.length} of {roster.players.length} players · {activeCount} active in
            roster
          </p>
          <ul className="admin-player-list">
            {filtered.map((player) => {
              const active = player.active !== false;
              const available = Boolean(player.availableForIdols);
              return (
                <li
                  key={player.playerId}
                  className={`admin-player-row${active ? "" : " is-inactive"}`}
                  data-player-id={player.playerId}
                >
                  <div className="admin-player-row__avatar" aria-hidden="true">
                    {player.imageUrl ? (
                      <img src={player.imageUrl} alt="" />
                    ) : (
                      initials(player.name)
                    )}
                  </div>

                  <div className="admin-player-row__info">
                    <div className="admin-player-row__name-line">
                      <strong>{player.name}</strong>
                      <span className="admin-player-row__id">{player.playerId}</span>
                    </div>
                    <div className="admin-player-row__meta">
                      <span>{player.team}</span>
                      <span>{player.role}</span>
                      <span>{statusLabel(player.playingStatus)}</span>
                    </div>
                    <div className="admin-player-row__badges">
                      <span
                        className={`admin-badge ${active ? "admin-badge--active" : "admin-badge--inactive"}`}
                      >
                        {active ? "Active" : "Inactive"}
                      </span>
                      <span
                        className={`admin-badge ${available ? "admin-badge--available" : "admin-badge--muted"}`}
                      >
                        {available ? "Available for idols" : "Not available for idols"}
                      </span>
                    </div>
                  </div>

                  <div className="admin-player-row__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      aria-label={`Edit ${player.name}`}
                      onClick={() => openEdit(player)}
                      disabled={roster.saving}
                    >
                      Edit
                    </button>
                    {active ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--small"
                        aria-label={`Remove ${player.name}`}
                        onClick={() => handleRemove(player)}
                        disabled={roster.saving}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
