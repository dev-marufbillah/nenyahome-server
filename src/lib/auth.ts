import type { NextFunction, Request, Response } from "express";
import { createHmac, timingSafeEqual } from "crypto";
import { userById, users } from "./store";

// jose is ESM-only \u2014 loaded lazily via dynamic import() so this module also
// works when compiled to CommonJS (e.g. Vercel serverless functions, where a
// static require("jose") throws ERR_REQUIRE_ESM).
type JoseMod = typeof import("jose");
let josePromise: Promise<JoseMod> | null = null;
function loadJose(): Promise<JoseMod> {
  josePromise ??= import("jose");
  return josePromise;
}
import type { Role } from "./types";

export interface AuthedRequest extends Request {
  user?: { id: string; email: string; role: Role };
}

const secretStr = () =>
  process.env.AUTH_JWT_SECRET || process.env.BETTER_AUTH_SECRET || "dev-only-change-me-in-production";
let remoteJwks: ReturnType<JoseMod["createRemoteJWKSet"]> | null = null;

// Manual HS256 (sign + verify) via node:crypto: robust under Vercel's bundler
// where the ESM-only jose dynamic import can fail. jose is still used for
// Better Auth JWKS verification below.
const b64url = (buf: Buffer) =>
  buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) =>
  Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
function signHs256(payload: Record<string, unknown>): string {
  const header = b64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const sig = b64url(createHmac("sha256", secretStr()).update(header + "." + body).digest());
  return header + "." + body + "." + sig;
}
function verifyHs256(token: string, issuer: string, audience: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("bad token");
  const [h, p, s] = parts;
  const expected = b64url(createHmac("sha256", secretStr()).update(h + "." + p).digest());
  const a = Buffer.from(s), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("bad signature");
  const payload = JSON.parse(fromB64url(p).toString("utf8")) as Record<string, unknown>;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp < now) throw new Error("expired");
  if (payload.iss !== issuer) throw new Error("bad issuer");
  const aud = payload.aud;
  if (aud !== audience && !(Array.isArray(aud) && aud.includes(audience))) throw new Error("bad audience");
  return payload;
}

/** Verify Better Auth JWTs (JWKS, issuer + audience) or the local HS256 dev token. */
export async function verifyToken(token: string) {
  const issuer = process.env.AUTH_JWT_ISSUER || process.env.BETTER_AUTH_URL || "http://localhost:3000";
  const audience = process.env.AUTH_JWT_AUDIENCE || "nenyahome-server";
  // Try JWKS first when a real (non-localhost) Better Auth URL is configured.
  if (process.env.BETTER_AUTH_URL && !process.env.BETTER_AUTH_URL.includes("localhost")) {
    try {
      const jose = await loadJose();
      const base = process.env.BETTER_AUTH_URL.replace(/\/$/, "");
      remoteJwks ??= jose.createRemoteJWKSet(new URL(base + "/api/auth/jwks"));
      const { payload } = await jose.jwtVerify(token, remoteJwks, { issuer, audience });
      return payload;
    } catch { /* fall through to HS256 */ }
  }
  return verifyHs256(token, process.env.AUTH_JWT_ISSUER || "nenyahome-local", audience);
}

export async function signDevToken(userId: string) {
  const u = userById(userId);
  if (!u) throw new Error("User not found");
  const now = Math.floor(Date.now() / 1000);
  return signHs256({
    sub: u.id, role: u.role, email: u.email,
    iss: process.env.AUTH_JWT_ISSUER || "nenyahome-local",
    aud: process.env.AUTH_JWT_AUDIENCE || "nenyahome-server",
    iat: now, exp: now + 7 * 24 * 3600,
  });
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    // Friendly dev fallback: x-demo-user header (local preview only, ignored if ALLOW_DEV_LOGIN unset)
    const demoId = req.headers["x-demo-user"] as string | undefined;
    if (demoId && process.env.ALLOW_DEV_LOGIN === "true") {
      const u = users.find((x) => x.id === demoId);
      if (u && u.status === "active") { req.user = { id: u.id, email: u.email, role: u.role }; return next(); }
    }
    return res.status(401).json({ success: false, message: "Please log in to continue." });
  }
  try {
    const payload = await verifyToken(token);
    const sub = String(payload.sub || (payload as Record<string, unknown>).id || "");
    const dbUser = userById(sub);
    const email = String((payload as Record<string, unknown>).email || dbUser?.email || "");
    const role = ((payload as Record<string, unknown>).role as Role) || dbUser?.role || "customer";
    if (dbUser && dbUser.status !== "active") return res.status(403).json({ success: false, message: "This account is deactivated. Contact NenyaHome support." });
    req.user = { id: sub, email, role: dbUser?.role || role };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Session expired. Please log in again." });
  }
}

export const requireRole = (...roles: Role[]) =>
  (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ success: false, message: "Please log in first." });
    if (!roles.includes(req.user.role)) return res.status(403).json({ success: false, message: "You do not have permission for this action." });
    return next();
  };

export const fail = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, message });
