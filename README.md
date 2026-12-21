# NenyaHome Server

Express + TypeScript API for **NenyaHome** — a real-estate stay booking and management platform. Customers book verified homes at a fixed nightly price and **pay only after the stay is completed**. Property Managers run properties, requests and stays. Admin supervises the platform.

## Live / repos
- Client repo: `nenyahome-client` (Next.js, deployed on Vercel)
- This repo: `nenyahome-server` (Express, deployed on Vercel as a serverless function, or any Node host / Render)
- Health (uptime pinger target, every 5 minutes if the host sleeps): `GET /api/health`

## Key features
- REST API: properties (search/filter/sort/pagination via query params), categories, bookings, payments, reviews, issues, notifications, partner applications, contact messages, site content, admin stats (aggregation-style: monthly revenue, status distribution, popular properties, per-manager revenue, awaiting-payment list).
- Server-only booking total: `total = pricePerNight × nights`, snapshot of name/price/features stored on each booking. Overlap protection for confirmed stays. Server-enforced status transitions: pending → confirmed → preparation → in_progress → completed (+ rejected/cancelled). No price editing by managers.
- Auth: Better Auth runs in the Next.js app (same-origin cookie). The client sends the Better Auth JWT as `Authorization: Bearer …`; this server verifies it with `jose` against the JWKS endpoint (issuer + audience + expiry). Roles/status are always read from the database record. A clearly-gated local `POST /api/auth/dev-login` (only when `ALLOW_DEV_LOGIN=true`) issues an HS256 token with the same contract for local/demo use.
- Payments: Stripe **test mode** Checkout Session. Client sends only `bookingId`; server reads the amount, stores every attempt with a unique transaction ID, verifies the session server-side (payment_status, amount, booking id, txn id) and via webhook signature when configured, then marks paid idempotently (double-pay proof). Only the owner, only `completed`, only if unpaid can pay.
- AI: **NenyaHome Assistant** (Gemini from the server only, model from `GEMINI_MODEL`). The server first queries published properties and only that real data is given to Gemini — it never invents homes/prices. Without a Gemini key a deterministic rule-based matcher answers (same matching logic).
- Security: helmet, CORS allow-list, rate limiting (global, contact, AI), Zod validation everywhere, central JSON error handler.

## Currency rule (Stripe test)
Displayed prices are **BDT**. Stripe test charges USD converted at a fixed documented rate:
`USD cents = round(BDT / 120 × 100)` (`BDT_PER_USD=120`). Example: ৳25,500 → 21250 cents ($212.50). This is a test-mode conversion only.

## npm packages
express, cors, helmet, express-rate-limit, zod, mongoose, jose, stripe, dotenv, cookie-parser (removed in favour of bearer JWT) · dev: typescript, tsx, @types/express, @types/node, @types/cors

## Environment variables (names only — see .env.example)
`PORT`, `NODE_ENV`, `MONGODB_URI`, `CLIENT_URL`, `CORS_ORIGINS`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE`, `AUTH_JWT_SECRET`, `ALLOW_DEV_LOGIN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BDT_PER_USD`, `GEMINI_API_KEY`, `GEMINI_MODEL`

## Setup
```bash
npm install
cp .env.example .env   # fill values (MongoDB Atlas URI etc.)
npm run dev            # http://localhost:4000  (GET /api/health)
npm run typecheck
npm run build && npm start
```
Without `MONGODB_URI` the server runs on a seeded in-memory store (1 admin, 2 managers, 1 customer, 5 categories, 9 properties, demo bookings incl. completed-unpaid) so every endpoint is testable locally. With `MONGODB_URI` it connects to MongoDB Atlas and the Mongoose models in `src/models/` (indexed collections for all entities) are used by the Better Auth MongoDB adapter in the client app.

Seeded demo users: admin@nenyahome.com · manager@nenyahome.com · manager2@nenyahome.com · customer@nenyahome.com (passwords are set by the client seed/auth flow — see client README final report).

## Image credits
All photos are free Unsplash images (images.unsplash.com) — see client README for the full credit list. No scraped/copyrighted photos.

## License
Utilities: MIT-style coursework use. Photos remain under their Unsplash licences.

## Known limitations
- In-memory seed store is for local/demo when Atlas is not configured; production should point `MONGODB_URI` at Atlas (models + indexes are ready).
- Stripe keys must be **test-mode** keys (Bangladesh accounts are not supported by Stripe). Without keys the server uses a clearly labelled mock test checkout so the full flow can be demonstrated.
- Gemini answers fall back to the rule-based matcher when no API key is configured.
