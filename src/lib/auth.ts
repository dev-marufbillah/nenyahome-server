import type { NextFunction, Request, Response } from "express";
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

const secret = new TextEncoder().encode(
  process.env.AUTH_JWT_SECRET || process.env.BETTER_AUTH_SECRET || "dev-only-change-me-in-production"
);
let remoteJwks: ReturnType<JoseMod["createRemoteJWKSet"]> | null = null;

/** Verify Better Auth JWTs (JWKS, issuer + audience) or the local HS256 dev token. */
export async function verifyToken(token: string) {
  const issuer = process.env.AUTH_JWT_ISSUER || process.env.BETTER_AUTH_URL || "http://localhost:3000";
  const audience = process.env.AUTH_JWT_AUDIENCE || "nenyahome-server";
  const jose = await loadJose();
  // Try JWKS first when a real (non-localhost) Better Auth URL is configured.
  if (process.env.BETTER_AUTH_URL && !process.env.BETTER_AUTH_URL.includes("localhost")) {
    try {
      const base = process.env.BETTER_AUTH_URL.replace(/\/$/, "");
      remoteJwks ??= jose.createRemoteJWKSet(new URL(base + "/api/auth/jwks"));
      const { payload } = await jose.jwtVerify(token, remoteJwks, { issuer, audience });
      return payload;
    } catch { /* fall through to HS256 */ }
  }
  const { payload } = await jose.jwtVerify(token, secret, {
    issuer: process.env.AUTH_JWT_ISSUER || "nenyahome-local",
    audience,
  });
  return payload;
}

export async function signDevToken(userId: string) {
  const u = userById(userId);
  if (!u) throw new Error("User not found");
  const { SignJWT } = await loadJose();
  return new SignJWT({ role: u.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuer(process.env.AUTH_JWT_ISSUER || "nenyahome-local")
    .setAudience(process.env.AUTH_JWT_AUDIENCE || "nenyahome-server")
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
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
