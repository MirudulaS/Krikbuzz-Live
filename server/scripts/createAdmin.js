
import "dotenv/config";

import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import User from "../src/models/User.js";

async function createAdmin() {
  const {
    MONGODB_URI,
    ADMIN_EMAIL = "",
    ADMIN_PASSWORD = "",
  } = process.env;

  const email = ADMIN_EMAIL.trim().toLowerCase();

  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is missing");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_EMAIL is not a valid email");
  }

  if (
    ADMIN_PASSWORD.length < 8 ||
    Buffer.byteLength(ADMIN_PASSWORD) > 72
  ) {
    throw new Error(
      "ADMIN_PASSWORD must be 8 to 72 bytes"
    );
  }

  await mongoose.connect(MONGODB_URI, {
    dbName: "krikbuzz_live",
    serverSelectionTimeoutMS: 10000,
  });

  // Ensure the unique email index is initialized.
  await User.init();

  const passwordHash = await bcrypt.hash(
    ADMIN_PASSWORD,
    10
  );

  // Promote an existing account or create a new admin.
  await User.updateOne(
    { email },
    {
      $set: {
        role: "admin",
        passwordHash,
      },
      $setOnInsert: {
        name: "Admin",
      },
    },
    { upsert: true }
  );

  console.log(`Admin account ready: ${email}`);
}

try {
  await createAdmin();
} catch (err) {
  console.error("Could not create admin:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
