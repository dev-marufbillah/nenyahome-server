import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import dotenv from "dotenv";
dotenv.config();

import { connectDb } from "./lib/db";
import publicRoutes from "./routes/public";
import bookingRoutes from "./routes/bookings";
import paymentRoutes, { stripeWebhook } from "./routes/payments";
import aiRoutes from "./routes/ai";
import adminRoutes from "./routes/admin";
import { signDevToken } from "./lib/auth";
import { ensureReady, userByEmail } from "./lib/store";

const app = express();
app.set("trust proxy", 1);

const allowed = (process.env.CORS_ORIGINS || process.env.CLIENT_URL || "http://localhost:3000")
  .split(",").map((s) => s.trim()).filter(Boolean);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (allowed.includes(origin) || /\.e2b\.app$/.test(new URL(origin).hostname) || /vercel\.app$/.test(new URL(origin).hostname)) return cb(null, true);
    return cb(new Error("CORS blocked for " + origin));
  },
  credentials: true,
}));

// Connect to MongoDB + seed once per instance before handling API traffic
app.use(async (_req, res, next) => {
  try { await ensureReady(); next(); }
  catch { res.status(503).json({ success: false, message: "Database unavailable. Please try again shortly." }); }
});

// Stripe webhook MUST be raw and before express.json()
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);
app.use(express.json({ limit: "1mb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));

app.get("/", (_req, res) => res.json({ success: true, service: "NenyaHome Server", message: "API is running. See /api/health" }));
app.use("/api", publicRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/admin", adminRoutes);

// Local/dev login: issues the same HS256 JWT Express verifies. Disabled unless ALLOW_DEV_LOGIN=true.
// Production uses Better Auth (in the Next app) + JWKS verification \u2014 see README.
app.post("/api/auth/dev-login", async (req, res) => {
  if (process.env.ALLOW_DEV_LOGIN !== "true") {
    return res.status(404).json({ success: false, message: "Dev login is disabled. Use Better Auth login." });
  }
  const email = String(req.body?.email || "").trim().toLowerCase();
  const u = await userByEmail(email);
  if (!u) return res.status(404).json({ success: false, message: "No seeded user with that email." });
  if (u.status !== "active") return res.status(403).json({ success: false, message: "Account deactivated." });
  // Seeded demo accounts must present their correct password — a wrong
  // password must never receive a token.
  const DEMO_PASSWORDS: Record<string, string> = {
    "admin@nenyahome.com": "Admin#123",
    "manager@nenyahome.com": "Manager#123",
    "manager2@nenyahome.com": "Manager#123",
    "customer@nenyahome.com": "Customer#123",
  };
  const expectedPassword = DEMO_PASSWORDS[email];
  if (expectedPassword && String(req.body?.password || "") !== expectedPassword) {
    return res.status(401).json({ success: false, message: "Invalid email or password." });
  }
  const token = await signDevToken(u.id);
  res.json({ success: true, data: { token, user: u } });
});

// Central error handler \u2014 consistent JSON errors, no stack leaks in production
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[NenyaHome server error]", err.message);
  const status = /CORS blocked/.test(err.message) ? 403 : 500;
  res.status(status).json({ success: false, message: status === 403 ? err.message : "Something went wrong on our side. Please try again." });
});
app.use((_req, res) => res.status(404).json({ success: false, message: "API route not found." }));

export default app;

if (typeof require !== "undefined" && require.main === module) {
  const port = Number(process.env.PORT || 4000);
  connectDb().then(() => {
    app.listen(port, "0.0.0.0", () => console.log("[NenyaHome] Server listening on http://0.0.0.0:" + port + " (CORS: " + allowed.join(", ") + ")"));
  });
}
