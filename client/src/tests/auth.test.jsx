import { describe, it, expect } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderApp, seedSession, makeToken, mockFetch, FAN, ADMIN } from "./helpers.jsx";
import {
  validateLogin,
  validateSignup,
  validatePassword,
  validateEmail,
} from "../modules/auth/utils/validation.js";
import { isTokenExpired, decodeJwtPayload } from "../shared/utils/jwt.js";
import { restoreSession, isValidUser } from "../modules/auth/services/authService.js";

describe("auth validation", () => {
  it("validates login fields", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: "Enter your email address.",
      password: "Enter your password.",
    });
    expect(validateLogin({ email: "bad", password: "x" })).toEqual({ email: "Enter a valid email address." });
    expect(validateLogin({ email: "fan@example.com", password: "secret" })).toEqual({});
  });

  it("validates signup fields and password rules", () => {
    expect(validateSignup({ name: "", email: "", password: "", confirmPassword: "" })).toEqual({
      name: "Enter your name.",
      email: "Enter your email address.",
      password: "Enter a password.",
      confirmPassword: "Confirm your password.",
    });
    expect(validatePassword("short")).toBe("Password must be at least 8 characters.");
    expect(validatePassword("a".repeat(73))).toBe("Password must be 72 bytes or less.");
    expect(validatePassword("password123")).toBe("");
    expect(validateEmail("a@b.com")).toBe("");
    expect(validateSignup({ name: "A", email: "a@b.com", password: "password123", confirmPassword: "other12345" })).toEqual({
      confirmPassword: "Passwords do not match.",
    });
    expect(validateSignup({ name: "A", email: "a@b.com", password: "password123", confirmPassword: "password123" })).toEqual({});
  });
});

describe("token and session handling", () => {
  it("reads token expiry without trusting other token fields", () => {
    const token = makeToken({ expOffsetSeconds: 60 });
    expect(decodeJwtPayload(token).sub).toBe("507f1f77bcf86cd799439011");
    expect(isTokenExpired(token)).toBe(false);
    expect(isTokenExpired(token, Date.now() + 120000)).toBe(true);
    expect(isTokenExpired("not-a-token")).toBe(true);
  });

  it("rejects malformed users and roles from storage", () => {
    expect(isValidUser(FAN)).toBe(true);
    expect(isValidUser({ ...FAN, role: "superadmin" })).toBe(false);
    expect(isValidUser({ ...FAN, email: "" })).toBe(false);
  });

  it("restores a valid session and clears an expired one", () => {
    seedSession(FAN);
    expect(restoreSession()?.user.email).toBe(FAN.email);
    sessionStorage.clear();
    seedSession(FAN, { expOffsetSeconds: -120 });
    expect(restoreSession()).toBeNull();
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });
});

describe("M1 pages and routes", () => {
  it("validates the login form before calling the API", async () => {
    const { calls } = mockFetch(() => ({ matches: [] }));
    renderApp(["/login"]);
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(calls.length).toBe(0);
  });

  it("logs in with the real backend contract and opens the match list", async () => {
    const token = makeToken();
    const { calls } = mockFetch(({ url }) => {
      if (url === "/api/auth/login") return { token, user: FAN };
      if (url === "/api/matches") return { matches: [] };
      return { status: 404, body: { error: "Route not found" } };
    });

    renderApp(["/login"]);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " Fan@Example.com " } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("heading", { name: "Matches" })).toBeInTheDocument();
    const loginCall = calls.find((call) => call.url === "/api/auth/login");
    expect(loginCall.body).toEqual({ email: "fan@example.com", password: "password123" });
    expect(calls.some((call) => call.url === "/api/auth/login" && call.headers.Authorization)).toBe(false);
    expect(JSON.parse(sessionStorage.getItem("krikbuzz.session")).token).toBe(token);
  });

  it("shows the backend invalid credentials message and enables retry", async () => {
    mockFetch(() => ({ status: 401, body: { error: "Invalid email or password" } }));
    renderApp(["/login"]);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "fan@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrongpass1" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid email or password");
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  it("handles a network error on login", async () => {
    mockFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    renderApp(["/login"]);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "fan@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
  });

  it("shows signup field errors and blocks mismatched passwords", async () => {
    const { calls } = mockFetch(() => ({ status: 500, body: { error: "Should not be called" } }));
    renderApp(["/signup"]);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Confirm your password.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "New Fan" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "different1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
    expect(calls.length).toBe(0);
  });

  it("prevents a duplicate signup submission while the first request is pending", async () => {
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    const { calls } = mockFetch(({ url }) => {
      if (url === "/api/auth/signup") return pending;
      if (url === "/api/matches") return { matches: [] };
      return { status: 404, body: { error: "Route not found" } };
    });

    renderApp(["/signup"]);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "New Fan" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "password123" } });

    const button = screen.getByRole("button", { name: "Create account" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(calls.filter((call) => call.url === "/api/auth/signup").length).toBe(1));
    expect(screen.getByRole("button", { name: /Creating account/ })).toBeDisabled();

    release({ status: 201, body: { token: makeToken(), user: { ...FAN, name: "New Fan", email: "new@example.com" } } });
    expect(await screen.findByRole("heading", { name: "Matches" })).toBeInTheDocument();
  });

  it("sends a signup without a token to the login page with a notice", async () => {
    mockFetch(({ url }) => {
      if (url === "/api/auth/signup") return { status: 201, body: { user: { ...FAN, email: "new@example.com" } } };
      return { status: 404, body: { error: "Route not found" } };
    });
    renderApp(["/signup"]);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "New Fan" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Account created. Log in to continue.");
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("sends a logged-out user from /matches to the login page", async () => {
    mockFetch(() => ({ matches: [] }));
    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
  });

  it("sends a logged-in fan from /login to the match list", async () => {
    seedSession(FAN);
    mockFetch(({ url }) => (url === "/api/matches" ? { matches: [] } : { status: 404, body: {} }));
    renderApp(["/login"]);
    expect(await screen.findByRole("heading", { name: "Matches" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Log in to Krikbuzz Live" })).not.toBeInTheDocument();
  });

  it("blocks a fan from the admin route", async () => {
    seedSession(FAN);
    mockFetch(() => ({ matches: [] }));
    renderApp(["/admin"]);
    expect(await screen.findByRole("heading", { name: "You do not have access to this page" })).toBeInTheDocument();
  });

  it("allows an admin into the admin route", async () => {
    seedSession(ADMIN);
    mockFetch(() => ({ matches: [] }));
    renderApp(["/admin"]);
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getAllByText(/Admin/).length).toBeGreaterThan(0);
  });

  it("logs out, clears the stored session and returns to login", async () => {
    seedSession(FAN);
    mockFetch(() => ({ matches: [] }));
    renderApp(["/profile"]);
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /log out/i })[0]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("rejects an expired stored token on application load", async () => {
    seedSession(FAN, { expOffsetSeconds: -300 });
    mockFetch(({ url }) => (url === "/api/matches" ? { matches: [] } : { status: 404, body: {} }));
    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("clears the session when an authenticated request returns 401", async () => {
    seedSession(ADMIN);
    mockFetch(({ url, method }) => {
      if (url === "/api/matches/demo/simulate" && method === "POST") {
        return { status: 401, body: { error: "Invalid or expired token" } };
      }
      return { matches: [] };
    });
    renderApp(["/profile"]);
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();

    const { apiRequest } = await import("../shared/services/api.js");
    // The provider configured the API client with its token and 401 handler.
    await act(async () => {
      await expect(
        apiRequest("/api/matches/demo/simulate", { method: "POST", body: { action: "start" }, auth: true }),
      ).rejects.toMatchObject({ status: 401 });
    });

    expect(await screen.findByRole("heading", { name: "Log in to Krikbuzz Live" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
    expect(sessionStorage.getItem("krikbuzz.session")).toBeNull();
  });

  it("sends the token only on authenticated API requests", async () => {
    seedSession(FAN);
    const { calls } = mockFetch(({ url }) => {
      if (url === "/api/matches/demo/simulate") return { running: true };
      return { matches: [] };
    });
    renderApp(["/matches"]);
    expect(await screen.findByRole("heading", { name: "Matches" })).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.url === "/api/matches")).toBe(true));
    expect(calls.filter((call) => call.url.startsWith("/api/matches")).every((call) => !call.headers.Authorization)).toBe(true);
  });
});
