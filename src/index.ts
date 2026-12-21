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
import { ensureReady } from "./lib/store";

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
