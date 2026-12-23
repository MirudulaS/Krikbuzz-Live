
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id) },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "7d",
    }
  );
}

// Verify the user's JWT and retrieve their current database role.
export async function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || "";
  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      error: "Login required",
    });
  }

  let payload;

  try {
    payload = jwt.verify(
      match[1],
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] }
    );
  } catch {
    return res.status(401).json({
      error: "Invalid or expired token",
    });
  }

  if (!mongoose.isValidObjectId(payload.sub)) {
    return res.status(401).json({
      error: "Invalid or expired token",
    });
  }

  try {
    const user = await User.findById(payload.sub);

    if (!user) {
      return res.status(401).json({
        error: "User no longer exists",
      });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Check whether the authenticated user has the required role.
export const requireRole = (role) => (req, res, next) => {
  if (req.user?.role !== role) {
    return res.status(403).json({
      error: "Forbidden",
    });
  }

  next();
};