import { Router } from "express";
import { db, usersTable, passwordResetTokensTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { sendPasswordResetEmail } from "../lib/email.js";

const router = Router();

const TOKEN_EXPIRY_MINUTES = 60;
function getFrontendBaseUrl(req: any): string {
  if (process.env.FRONTEND_URL) return process.env.FRONTEND_URL.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host = (req.headers["x-forwarded-host"] as string) ?? req.headers["host"] ?? "localhost";
  return `${proto}://${host}`;
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

router.post("/forgot-password", async (req, res) => {
  try {
    const email = (req.body?.email ?? "").trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: "Bad Request", message: "Email is required." });
      return;
    }

    const [user] = await db
      .select({ id: usersTable.id, email: usersTable.email, isActive: usersTable.isActive })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    if (!user || !user.isActive) {
      res.json({ message: "If the email is registered, a reset link has been sent." });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_EXPIRY_MINUTES * 60 * 1000);

    await db.insert(passwordResetTokensTable).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const resetUrl = `${getFrontendBaseUrl(req)}/reset-password?token=${rawToken}`;

    const { ok, error } = await sendPasswordResetEmail({
      to: user.email,
      resetUrl,
      expiresInMinutes: TOKEN_EXPIRY_MINUTES,
    });

    if (!ok) {
      console.error("[forgot-password] Email send failed:", error);
    }

    res.json({ message: "If the email is registered, a reset link has been sent." });
  } catch (err: any) {
    console.error("[forgot-password] Error:", err);
    res.status(500).json({ error: "Internal Server Error", message: "An unexpected error occurred." });
  }
});

router.post("/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body ?? {};

    if (!token || typeof token !== "string") {
      res.status(400).json({ error: "Bad Request", message: "Reset token is required." });
      return;
    }
    if (!password || typeof password !== "string" || password.length < 8) {
      res.status(400).json({ error: "Bad Request", message: "Password must be at least 8 characters." });
      return;
    }

    const tokenHash = hashToken(token);
    const now = new Date();

    const [record] = await db
      .select()
      .from(passwordResetTokensTable)
      .where(
        and(
          eq(passwordResetTokensTable.tokenHash, tokenHash),
          eq(passwordResetTokensTable.used, false),
          gt(passwordResetTokensTable.expiresAt, now),
        ),
      )
      .limit(1);

    if (!record) {
      res.status(400).json({ error: "Bad Request", message: "This reset link is invalid or has expired. Please request a new one." });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await db
      .update(usersTable)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(usersTable.id, record.userId));

    await db
      .update(passwordResetTokensTable)
      .set({ used: true })
      .where(eq(passwordResetTokensTable.id, record.id));

    res.json({ message: "Password updated successfully." });
  } catch (err: any) {
    console.error("[reset-password] Error:", err);
    res.status(500).json({ error: "Internal Server Error", message: "An unexpected error occurred." });
  }
});

export default router;
