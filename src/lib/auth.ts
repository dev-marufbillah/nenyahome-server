import type { NextFunction, Request, Response } from "express";
import { createHmac, createPublicKey, timingSafeEqual, verify as cryptoVerify } from "crypto";
import mongoose from "mongoose";
import { userById } from "./store";

import type { Role } from "./types";

export interface AuthedRequest extends Request {
  user?: { id: string; email: string; role: Role };
}

const secretStr = () =>
  process.env.AUTH_JWT_SECRET || process.env.BETTER_AUTH_SECRET || "dev-only-change-me-in-production";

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

/** Verify Better Auth JWTs (JWKS, issuer + audience) or the local HS256 dev token.
 *  Ed25519 verification is done manually with node:crypto + fetched JWKS:
 *  the ESM-only jose package cannot be loaded reliably under the Vercel bundler. */
type Jwk = Record<string, string>;
let jwksCache: { keys: Jwk[]; at: number } | null = null;
async function fetchJwks(base: string): Promise<Jwk[]> {
  if (jwksCache && Date.now() - jwksCache.at < 10 * 60 * 1000) return jwksCache.keys;
  const r = await fetch(base + "/api/auth/jwks");
  if (!r.ok) throw new Error("jwks fetch failed");
  const j = (await r.json()) as { keys: Jwk[] };
  jwksCache = { keys: j.keys, at: Date.now() };
  return j.keys;
}
async function verifyBaJwt(token: string, issuer: string, audience: string): Promise<Record<string, unknown>> {
  const base = (process.env.BETTER_AUTH_URL || "").replace(/\/$/, "");
  if (!base) throw new Error("Better Auth URL not configured");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("bad token");
  const [h, pl, sg] = parts;
  const header = JSON.parse(Buffer.from(h, "base64url").toString("utf8")) as { kid?: string; alg?: string };
  if (header.alg !== "EdDSA") throw new Error("unexpected alg");
  let keys = await fetchJwks(base);
  let jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
  if (!jwk) {
    jwksCache = null;
    keys = await fetchJwks(base);
    jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
  }
  if (!jwk) throw new Error("signing key not found");
  const pub = createPublicKey({ key: jwk as unknown as Record<string, string>, format: "jwk" } as never);
  if (!cryptoVerify(null, Buffer.from(h + "." + pl), pub, Buffer.from(sg, "base64url"))) throw new Error("bad signature");
  const payload = JSON.parse(Buffer.from(pl, "base64url").toString("utf8")) as Record<string, unknown>;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp < now) throw new Error("expired");
  if (payload.iss !== issuer) throw new Error("bad issuer");
  const aud = payload.aud;
  if (aud !== audience && !(Array.isArray(aud) && aud.includes(audience))) throw new Error("bad audience");
  return payload;
}
export async function verifyToken(token: string) {
  const issuer = process.env.AUTH_JWT_ISSUER || process.env.BETTER_AUTH_URL || "http://localhost:3000";
  const audience = process.env.AUTH_JWT_AUDIENCE || "nenyahome-server";
  if (process.env.BETTER_AUTH_URL) {
    try { return await verifyBaJwt(token, issuer, audience); } catch { /* fall through to HS256 */ }
  }
  return verifyHs256(token, process.env.AUTH_JWT_ISSUER || "nenyahome-local", audience);
}

export async function signDevToken(userId: string) {
  const u = await userById(userId);
  if (!u) throw new Error("User not found");
  const now = Math.floor(Date.now() / 1000);
  return signHs256({
    sub: u.id, role: u.role, email: u.email,
    iss: process.env.AUTH_JWT_ISSUER || "nenyahome-local",
    aud: process.env.AUTH_JWT_AUDIENCE || "nenyahome-server",
    iat: now, exp: now + 7 * 24 * 3600,
  });
}

interface BaUserRec { email?: string; role?: Role; status?: string; banned?: boolean }

/** Better Auth users live in the "user" collection of the same MongoDB.
 *  Resolve them when the token subject is not a seeded app user. */
async function baUserById(sub: string): Promise<BaUserRec | null> {
  try {
    const db = mongoose.connection.db;
    if (!db || !sub) return null;
    let oid: mongoose.Types.ObjectId | null = null;
    try { oid = new mongoose.Types.ObjectId(sub); } catch { oid = null; }
    const doc = oid
      ? await db.collection("user").findOne({ _id: oid })
      : await db.collection("user").findOne({ _id: sub } as never);
    if (!doc) return null;
    const d = doc as unknown as Record<string, unknown>;
    return {
      email: typeof d.email === "string" ? d.email : undefined,
      role: (d.role as Role) || undefined,
      status: typeof d.status === "string" ? d.status : undefined,
      banned: d.banned === true || undefined,
    };
  } catch { return null; }
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    // Friendly dev fallback: x-demo-user header (local preview only, ignored if ALLOW_DEV_LOGIN unset)
    const demoId = req.headers["x-demo-user"] as string | undefined;
    if (demoId && process.env.ALLOW_DEV_LOGIN === "true") {
      const u = await userById(demoId);
      if (u && u.status === "active") { req.user = { id: u.id, email: u.email, role: u.role }; return next(); }
    }
    return res.status(401).json({ success: false, message: "Please log in to continue." });
  }
  try {
    const payload = await verifyToken(token);
    const sub = String(payload.sub || (payload as Record<string, unknown>).id || "");
    const dbUser = await userById(sub);
    const baUser = dbUser ? null : await baUserById(sub);
    const email = String((payload as Record<string, unknown>).email || dbUser?.email || baUser?.email || "");
    const role = ((payload as Record<string, unknown>).role as Role) || dbUser?.role || baUser?.role || "customer";
    if ((dbUser && dbUser.status !== "active") || baUser?.status === "inactive" || baUser?.banned === true) return res.status(403).json({ success: false, message: "This account is deactivated. Contact NenyaHome support." });
    req.user = { id: sub, email, role: dbUser?.role || baUser?.role || role };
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
