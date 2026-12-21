import { Router } from "express";
import Stripe from "stripe";
import { requireAuth, requireRole, fail, type AuthedRequest } from "../lib/auth";
import {
  bookingById, createPayment, listPayments, notify, paymentByTxnId, updateBooking, updatePaymentByTxnId,
} from "../lib/store";
import { bdtToUsdCents, type PaymentRec } from "../lib/types";

const router = Router();
const stripeKey = process.env.STRIPE_SECRET_KEY || "";
const stripe =
  stripeKey.startsWith("sk_test") || stripeKey.startsWith("sk_live") ||
  stripeKey.startsWith("rk_test") || stripeKey.startsWith("rk_live")
    ? new Stripe(stripeKey)
    : null;
const clientUrl = () => (process.env.CLIENT_URL || process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3000").replace(/\/$/, "");

async function alreadyPaid(bookingId: string) {
  const b = await bookingById(bookingId);
  return b?.paymentStatus === "paid";
}

/** Idempotent mark-paid: duplicate returns/webhooks never double-pay. */
async function markPaid(txnId: string, sessionId?: string) {
  const pay = await paymentByTxnId(txnId);
  if (!pay) return null;
  const bookingId = pay.bookingId;
  if (await alreadyPaid(bookingId)) return bookingById(bookingId);
  await updatePaymentByTxnId(txnId, { status: "paid", ...(sessionId ? { sessionId } : {}) });
  const b = await bookingById(bookingId);
  if (b) {
    await updateBooking(b.id, { paymentStatus: "paid" });
    notify(b.customerId, "Payment successful", "Payment of ৳" + b.total.toLocaleString() + " for " + b.propertyName + " is confirmed. Test mode — no real money moved.", "payment_success");
    notify(b.managerId, "Revenue received", b.total.toLocaleString() + " BDT received for " + b.propertyName + " (test mode).", "payment_success");
    return { ...b, paymentStatus: "paid" as const };
  }
  return b;
}

router.post("/create-session", requireAuth, async (req: AuthedRequest, res) => {
  const bookingId = String(req.body?.bookingId || "");
  if (!bookingId) return fail(res, 422, "bookingId is required. The amount is calculated by the server.");
  const b = await bookingById(bookingId);
  if (!b) return fail(res, 404, "Booking not found.");
  if (b.customerId !== req.user!.id) return fail(res, 403, "Only the booking owner can pay for this stay.");
  if (b.status !== "completed") return fail(res, 422, "Payment opens only after your stay is completed. Enjoy first, pay later.");
  if (b.paymentStatus === "paid") return fail(res, 409, "This booking is already paid.");
  const txnId = "txn_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  const cents = bdtToUsdCents(b.total);
  const rec: PaymentRec = {
    id: "pay_" + Date.now(), txnId, bookingId: b.id, customerId: b.customerId, managerId: b.managerId,
    amountBDT: b.total, amountUSDcents: cents, currency: "USD", method: "card",
    status: "pending", gateway: stripe ? "stripe-test" : "mock-test", createdAt: new Date().toISOString(),
  };
  await createPayment(rec); // every attempt stored, unique txnId
  try {
    if (stripe) {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        success_url: clientUrl() + "/dashboard/customer/payments/success?bookingId=" + b.id + "&txn=" + txnId + "&session_id={CHECKOUT_SESSION_ID}",
        cancel_url: clientUrl() + "/dashboard/customer/payments/cancelled?bookingId=" + b.id + "&txn=" + txnId,
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "usd", unit_amount: cents,
            product_data: { name: "NenyaHome stay — " + b.propertyName, description: b.nights + " night(s) • ৳" + b.total.toLocaleString() + " BDT shown in USD for Stripe test (120 BDT = 1 USD)" },
          },
        }],
        metadata: { bookingId: b.id, txnId },
      });
      await updatePaymentByTxnId(txnId, { sessionId: session.id });
      return res.json({ success: true, data: { url: session.url, txnId, mock: false, amountBDT: b.total, amountUSDcents: cents } });
    }
  } catch (e) {
    await updatePaymentByTxnId(txnId, { status: "failed" });
    return fail(res, 502, "Payment gateway error: " + (e as Error).message);
  }
  // No Stripe key configured: clearly-labelled mock test checkout (local/demo only)
  const mockSession = "mock_" + txnId;
  await updatePaymentByTxnId(txnId, { sessionId: mockSession });
  return res.json({
    success: true,
    data: {
      url: clientUrl() + "/dashboard/customer/payments/success?bookingId=" + b.id + "&txn=" + txnId + "&session_id=" + mockSession + "&mock=1",
      txnId, mock: true, amountBDT: b.total, amountUSDcents: cents,
    },
  });
});

router.post("/verify", requireAuth, async (req: AuthedRequest, res) => {
  const { bookingId, txnId, sessionId } = req.body || {};
  const pay = await paymentByTxnId(txnId);
  if (!pay || pay.bookingId !== bookingId) return fail(res, 404, "Payment attempt not found.");
  const b = await bookingById(bookingId);
  if (!b) return fail(res, 404, "Booking not found.");
  if (b.customerId !== req.user!.id) return fail(res, 403, "Only the booking owner can verify this payment.");
  if (b.paymentStatus === "paid") return res.json({ success: true, message: "Already paid (idempotent).", data: b });
  if (stripe && sessionId && !String(sessionId).startsWith("mock_")) {
    try {
      const session = await stripe.checkout.sessions.retrieve(String(sessionId));
      const ok = session.payment_status === "paid"
        && session.metadata?.bookingId === b.id
        && session.metadata?.txnId === txnId
        && session.amount_total === pay.amountUSDcents;
      if (!ok) return fail(res, 422, "Payment could not be verified with Stripe yet.");
    } catch (e) { return fail(res, 502, "Stripe verification failed: " + (e as Error).message); }
  } else if (!String(sessionId || "").startsWith("mock_")) {
    return fail(res, 422, "Invalid payment session.");
  }
  const updated = await markPaid(txnId, sessionId);
  res.json({ success: true, message: "Payment verified. Thank you — enjoy NenyaHome!", data: updated });
});

// Stripe webhook — registered in index.ts with express.raw() before json parsing
export async function stripeWebhook(req: import("express").Request, res: import("express").Response) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return res.status(200).json({ received: true, note: "webhook not configured (test/mock mode)" });
  const sig = req.headers["stripe-signature"] as string;
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(req.body as Buffer, sig, secret); }
  catch (e) { return res.status(400).json({ success: false, message: "Webhook signature failed: " + (e as Error).message }); }
  if (event.type === "checkout.session.completed") {
    const s = event.data.object as Stripe.Checkout.Session;
    const txnId = s.metadata?.txnId || "";
    if (txnId && s.payment_status === "paid") await markPaid(txnId, s.id);
  }
  return res.json({ received: true });
}

router.get("/", requireAuth, async (req: AuthedRequest, res) => {
  let list = await listPayments();
  if (req.user!.role === "customer") list = list.filter((p) => p.customerId === req.user!.id);
  if (req.user!.role === "manager") list = list.filter((p) => p.managerId === req.user!.id);
  const status = String(req.query.status || "");
  if (status) list = list.filter((p) => p.status === status);
  res.json({ success: true, data: list, revenueBDT: list.filter((p) => p.status === "paid").reduce((a, p) => a + p.amountBDT, 0) });
});

router.post("/:txnId/refund", requireAuth, requireRole("admin"), async (req, res) => {
  const pay = await paymentByTxnId(req.params.txnId);
  if (!pay) return fail(res, 404, "Transaction not found.");
  if (pay.status !== "paid") return fail(res, 422, "Only paid transactions can be refunded.");
  const updated = await updatePaymentByTxnId(req.params.txnId, { status: "refunded" });
  const b = await bookingById(pay.bookingId);
  if (b) { await updateBooking(b.id, { paymentStatus: "refunded" }); notify(b.customerId, "Refund recorded", "Refund for " + b.propertyName + " recorded by NenyaHome admin (test mode).", "refund"); }
  res.json({ success: true, message: "Refund recorded.", data: updated });
});

export default router;
