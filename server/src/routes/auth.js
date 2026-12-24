
import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";

import User from "../models/User.js";
import { requireAuth, signToken } from "../middleware/auth.js";

const router = Router();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Authentication rate limiter.
const limiter = (limit, extra = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "Too many attempts. Try again later.",
    },
    ...extra,
  });

// Configurable signup limit.
const signupLimitValue = Number(
  process.env.SIGNUP_LIMIT || 50
);

if (
  !Number.isInteger(signupLimitValue) ||
  signupLimitValue < 1
) {
  throw new Error("SIGNUP_LIMIT must be a positive integer");
}

const signupLimit = limiter(signupLimitValue);

// Only unsuccessful login attempts count.
const loginLimit = limiter(20, {
  skipSuccessfulRequests: true,
});

// Never expose the password hash in API responses.
const publicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
});

// GET CURRENT AUTHENTICATED USER
// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  return res.status(200).json({
    user: publicUser(req.user),
  });
});

// SIGNUP
// POST /api/auth/signup
router.post("/signup", signupLimit, async (req, res) => {
  const { email, password, name } = req.body || {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 50
  ) {
    return res.status(400).json({
      error: "Name is required (max 50 characters)",
    });
  }

  if (
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !EMAIL.test(email.trim())
  ) {
    return res.status(400).json({
      error: "A valid email is required",
    });
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  ) {
    return res.status(400).json({
      error: "Password must be 8 to 72 bytes",
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);

    // Role is deliberately not accepted from the request.
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
    });

    return res.status(201).json({
      token: signToken(user),
      user: publicUser(user),
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        error: "Email already registered",
      });
    }

    throw err;
  }
});

// LOGIN
// POST /api/auth/login
router.post("/login", loginLimit, async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    return res.status(400).json({
      error: "Email and password are required",
    });
  }

  if (
    email.trim().length > 254 ||
    Buffer.byteLength(password) > 72
  ) {
    return res.status(400).json({
      error: "Invalid email or password",
    });
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+passwordHash");

  const validPassword =
    user &&
    (await bcrypt.compare(password, user.passwordHash));

  if (!validPassword) {
    return res.status(401).json({
      error: "Invalid email or password",
    });
  }

  return res.status(200).json({
    token: signToken(user),
    user: publicUser(user),
  });
});

export default router;
