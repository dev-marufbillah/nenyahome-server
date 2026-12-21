import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole, fail, type AuthedRequest } from "../lib/auth";
import { bookings, issues, notify, properties, reviews, uid, userById } from "../lib/store";
import { BOOKING_TRANSITIONS, type BookingRec, type BookingStatus } from "../lib/types";

const router = Router();
const overlaps = (a: BookingRec, checkIn: string, checkOut: string) =>
  !["rejected", "cancelled"].includes(a.status) && a.checkIn < checkOut && checkIn < a.checkOut;

const createSchema = z.object({
  propertyId: z.string().min(1),
  checkIn: z.string().min(1),
  checkOut: z.string().min(1),
  guests: z.number().int().min(1),
  purpose: z.enum(["family holiday", "corporate retreat", "celebration", "other"]),
  contactNumber: z.string().min(6),
  specialRequirements: z.string().max(500).optional(),
});

router.post("/", requireAuth, (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, parsed.error.issues[0]?.message || "Invalid booking details.");
  const { propertyId, checkIn, checkOut, guests, purpose, contactNumber, specialRequirements } = parsed.data;
  const property = properties.find((p) => p.id === propertyId);
  if (!property || !property.isPublished || property.isArchived) return fail(res, 404, "This property is not available for booking.");
  const ci = new Date(checkIn), co = new Date(checkOut);
  if (Number.isNaN(ci.getTime()) || Number.isNaN(co.getTime()) || co <= ci) return fail(res, 422, "Check-out must be after check-in.");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (ci < today) return fail(res, 422, "Check-in date cannot be in the past.");
  const nights = Math.round((co.getTime() - ci.getTime()) / 86400000);
  if (nights < property.minNights) return fail(res, 422, "This home needs a minimum stay of " + property.minNights + " night(s).");
  if (guests > property.maxGuests) return fail(res, 422, "This home sleeps maximum " + property.maxGuests + " guests.");
  const clash = bookings.some((b) => b.propertyId === property.id && ["confirmed", "preparation", "in_progress"].includes(b.status) && overlaps(b, checkIn, checkOut));
  if (clash) return fail(res, 409, "These dates are already confirmed for this property. Please choose other dates.");
  const total = property.pricePerNight * nights; // server-only calculation
  const booking: BookingRec = {
    id: uid("bk"), propertyId: property.id, customerId: req.user!.id, managerId: property.managerId,
    checkIn, checkOut, guests, purpose, contactNumber, specialRequirements,
    pricePerNight: property.pricePerNight, nights, total,
    propertyName: property.name, featuresSnapshot: property.features,
    status: "pending", paymentStatus: "unpaid", createdAt: new Date().toISOString(),
  };
  bookings.unshift(booking);
  notify(property.managerId, "New booking request", (userById(req.user!.id)?.name || "A customer") + " requested " + property.name + " (" + nights + " night(s), \u09f3" + total.toLocaleString() + ").", "booking_created");
  notify(req.user!.id, "Quotation ready", "Your quotation for " + property.name + " is ready: \u09f3" + total.toLocaleString() + " total. Waiting for manager confirmation. Payment is due only after your stay.", "quotation_ready");
  res.status(201).json({ success: true, message: "Booking request submitted. The manager will confirm shortly.", data: booking });
});

router.get("/mine", requireAuth, (req: AuthedRequest, res) => {
  res.json({ success: true, data: bookings.filter((b) => b.customerId === req.user!.id) });
});
router.get("/manager", requireAuth, requireRole("manager", "admin"), (req: AuthedRequest, res) => {
  const list = req.user!.role === "admin" ? bookings : bookings.filter((b) => b.managerId === req.user!.id);
  res.json({ success: true, data: list });
});
router.get("/notifications", requireAuth, (req: AuthedRequest, res) => {
  const { notifications } = require("../lib/store") as typeof import("../lib/store");
  res.json({ success: true, data: notifications.filter((n: { userId: string }) => n.userId === req.user!.id) });
});
router.get("/:id", requireAuth, (req: AuthedRequest, res) => {
  const b = bookings.find((x) => x.id === req.params.id);
  if (!b) return fail(res, 404, "Booking not found.");
  const allowed = req.user!.role === "admin" || b.customerId === req.user!.id || b.managerId === req.user!.id;
  if (!allowed) return fail(res, 403, "You do not have access to this booking.");
  res.json({ success: true, data: { ...b, review: reviews.find((r) => r.bookingId === b.id) || null, property: properties.find((p) => p.id === b.propertyId) || null } });
});

// Manager accept/reject + stay progression, customer cancel \u2014 server-enforced transitions
router.patch("/:id/status", requireAuth, (req: AuthedRequest, res) => {
  const b = bookings.find((x) => x.id === req.params.id);
  if (!b) return fail(res, 404, "Booking not found.");
  const to = String(req.body?.status || "") as BookingStatus;
  const allowedNext = BOOKING_TRANSITIONS[b.status] || [];
  if (!allowedNext.includes(to)) return fail(res, 409, "Cannot move a " + b.status.replace("_", " ") + " booking to " + to.replace("_", " ") + ".");
  const isManager = b.managerId === req.user!.id || req.user!.role === "admin";
  const isOwner = b.customerId === req.user!.id;
  const managerOnly: BookingStatus[] = ["confirmed", "rejected", "preparation", "in_progress", "completed"];
  if (managerOnly.includes(to) && !isManager) return fail(res, 403, "Only the property manager can update this stage.");
  if (to === "cancelled" && !(isOwner && b.status === "pending") && !isManager) return fail(res, 403, "Customers can cancel only while the booking is pending.");
  if (to === "confirmed") {
    const clash = bookings.some((x) => x.id !== b.id && x.propertyId === b.propertyId && ["confirmed", "preparation", "in_progress"].includes(x.status) && overlaps(x, b.checkIn, b.checkOut));
    if (clash) return fail(res, 409, "These dates were just confirmed by another booking.");
  }
  b.status = to;
  const titles: Record<string, string> = { confirmed: "Booking confirmed", rejected: "Booking rejected", preparation: "Stay in preparation", in_progress: "Guest checked in", completed: "Stay completed \u2014 payment due", cancelled: "Booking cancelled" };
  notify(b.customerId, titles[to] || "Booking updated", b.propertyName + ": status is now " + to.replace("_", " ") + ".", "booking_" + to);
  notify(b.managerId, "Booking update", b.propertyName + " (" + b.id + ") is now " + to.replace("_", " ") + ".", "booking_" + to);
  res.json({ success: true, message: "Booking " + to.replace("_", " ") + ".", data: b });
});

const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().min(3).max(600) });
router.post("/:id/review", requireAuth, (req: AuthedRequest, res) => {
  const b = bookings.find((x) => x.id === req.params.id);
  if (!b) return fail(res, 404, "Booking not found.");
  if (b.customerId !== req.user!.id) return fail(res, 403, "Only the booking owner can review this stay.");
  if (b.status !== "completed") return fail(res, 422, "You can review only after the stay is completed.");
  if (reviews.some((r) => r.bookingId === b.id)) return fail(res, 409, "You already reviewed this stay (one review per booking).");
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, "Please add a star rating and a short comment.");
  const review = { id: uid("rv"), bookingId: b.id, propertyId: b.propertyId, customerId: req.user!.id, customerName: userById(req.user!.id)?.name || "Guest", rating: parsed.data.rating, comment: parsed.data.comment, createdAt: new Date().toISOString() };
  reviews.unshift(review);
  res.status(201).json({ success: true, message: "Thank you! Your review is live.", data: review });
});

router.post("/:id/report", requireAuth, (req: AuthedRequest, res) => {
  const b = bookings.find((x) => x.id === req.params.id);
  if (!b) return fail(res, 404, "Booking not found.");
  const description = String(req.body?.description || "").trim();
  if (description.length < 5) return fail(res, 422, "Please describe the issue briefly.");
  const issue = { id: uid("is"), bookingId: b.id, reporterId: req.user!.id, description, status: "open" as const, createdAt: new Date().toISOString() };
  issues.unshift(issue);
  notify("u-admin", "Issue reported", "Booking " + b.id + " (" + b.propertyName + "): " + description.slice(0, 80), "issue");
  res.status(201).json({ success: true, message: "Issue reported. Our team will look into it.", data: issue });
});

export default router;
