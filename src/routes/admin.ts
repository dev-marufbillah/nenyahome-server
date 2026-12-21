import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole, fail, type AuthedRequest } from "../lib/auth";
import {
  bookings, businesses, categories, issues, notifications, partnerApplications,
  payments, properties, siteContent, setSiteContent, uid, users,
} from "../lib/store";
import type { FeatureRec } from "../lib/types";

const router = Router();
const adminOnly = [requireAuth, requireRole("admin")];

router.get("/stats", ...adminOnly, (_req, res) => {
  const revenue = payments.filter((p) => p.status === "paid").reduce((a, p) => a + p.amountBDT, 0);
  const monthly: Record<string, number> = {};
  for (const p of payments.filter((x) => x.status === "paid")) {
    const k = p.createdAt.slice(0, 7);
    monthly[k] = (monthly[k] || 0) + p.amountBDT;
  }
  const statusDistribution: Record<string, number> = {};
  for (const b of bookings) statusDistribution[b.status] = (statusDistribution[b.status] || 0) + 1;
  const popular = properties.map((p) => ({
    id: p.id, name: p.name,
    bookings: bookings.filter((b) => b.propertyId === p.id).length,
    revenue: payments.filter((x) => x.status === "paid" && bookings.find((b) => b.id === x.bookingId)?.propertyId === p.id).reduce((a, x) => a + x.amountBDT, 0),
  })).sort((a, b) => b.bookings - a.bookings).slice(0, 5);
  res.json({
    success: true,
    data: {
      customers: users.filter((u) => u.role === "customer").length,
      managers: users.filter((u) => u.role === "manager").length,
      properties: properties.length,
      bookings: bookings.length,
      completedStays: bookings.filter((b) => b.status === "completed").length,
      revenue, monthlyRevenue: Object.entries(monthly).map(([month, amount]) => ({ month, amount })).sort((a, b) => a.month.localeCompare(b.month)),
      statusDistribution: Object.entries(statusDistribution).map(([status, count]) => ({ status, count })),
      popularProperties: popular,
      awaitingPayment: bookings.filter((b) => b.status === "completed" && b.paymentStatus !== "paid"),
      perManager: users.filter((u) => u.role === "manager").map((m) => ({
        managerId: m.id, name: m.name,
        bookings: bookings.filter((b) => b.managerId === m.id).length,
        revenue: payments.filter((p) => p.status === "paid" && p.managerId === m.id).reduce((a, p) => a + p.amountBDT, 0),
      })),
    },
  });
});

router.get("/users", ...adminOnly, (req, res) => {
  const q = String(req.query.search || "").toLowerCase();
  const role = String(req.query.role || "");
  let list = users;
  if (q) list = list.filter((u) => (u.name + " " + u.email).toLowerCase().includes(q));
  if (role) list = list.filter((u) => u.role === role);
  res.json({ success: true, data: list });
});
router.patch("/users/:id", ...adminOnly, (req, res) => {
  const u = users.find((x) => x.id === req.params.id);
  if (!u) return fail(res, 404, "User not found.");
  const role = req.body?.role, status = req.body?.status;
  if (role && !["admin", "manager", "customer"].includes(role)) return fail(res, 422, "Invalid role.");
  if (status && !["active", "inactive"].includes(status)) return fail(res, 422, "Invalid status.");
  if (role) u.role = role;
  if (status) u.status = status;
  res.json({ success: true, message: "User updated.", data: u });
});
router.get("/users/:id/detail", ...adminOnly, (req, res) => {
  const u = users.find((x) => x.id === req.params.id);
  if (!u) return fail(res, 404, "User not found.");
  res.json({
    success: true,
    data: {
      user: u,
      properties: properties.filter((p) => p.managerId === u.id),
      bookings: bookings.filter((b) => b.customerId === u.id || b.managerId === u.id),
      business: businesses.find((b) => b.ownerId === u.id) || null,
    },
  });
});
router.get("/managers", ...adminOnly, (_req, res) => {
  res.json({
    success: true,
    data: users.filter((u) => u.role === "manager").map((m) => ({
      ...m, business: businesses.find((b) => b.ownerId === m.id) || null,
      properties: properties.filter((p) => p.managerId === m.id).length,
      revenue: payments.filter((p) => p.status === "paid" && p.managerId === m.id).reduce((a, p) => a + p.amountBDT, 0),
    })),
  });
});

// Categories CRUD \u2014 block delete when in use
router.post("/categories", ...adminOnly, (req, res) => {
  const name = String(req.body?.name || "").trim();
  if (name.length < 2) return fail(res, 422, "Category name is required.");
  const cat = { id: "cat-" + Date.now(), name, description: String(req.body?.description || ""), image: String(req.body?.image || ""), icon: req.body?.icon };
  categories.push(cat);
  res.status(201).json({ success: true, data: cat });
});
router.patch("/categories/:id", ...adminOnly, (req, res) => {
  const c = categories.find((x) => x.id === req.params.id);
  if (!c) return fail(res, 404, "Category not found.");
  if (req.body?.name) c.name = String(req.body.name);
  if (req.body?.description !== undefined) c.description = String(req.body.description);
  if (req.body?.image !== undefined) c.image = String(req.body.image);
  res.json({ success: true, data: c });
});
router.delete("/categories/:id", ...adminOnly, (req, res) => {
  if (properties.some((p) => p.categoryId === req.params.id)) return fail(res, 409, "Category is in use by properties and cannot be deleted.");
  const i = categories.findIndex((c) => c.id === req.params.id);
  if (i >= 0) categories.splice(i, 1);
  res.json({ success: true, message: "Category deleted." });
});

// Admin/manager property management
export const propertySchema = z.object({
  name: z.string().min(3), description: z.string().min(20),
  categoryId: z.string().min(1), location: z.string().min(2),
  pricePerNight: z.number().positive(), minNights: z.number().int().min(1),
  maxGuests: z.number().int().min(1), bedrooms: z.number().int().min(0).default(1),
  bathrooms: z.number().int().min(0).default(1), sizeSqft: z.number().positive().default(1000),
  images: z.array(z.string().url()).min(1),
  features: z.array(z.object({
    name: z.string().min(1), description: z.string().default(""),
    category: z.enum(["Interior", "Exterior", "Amenity", "Nearby"]), image: z.string().optional(),
  })).default([]),
  houseRules: z.string().default(""), additionalInfo: z.string().default(""),
  isPublished: z.boolean().default(true),
});
function upsertProperty(req: AuthedRequest, id?: string) {
  const parsed = propertySchema.safeParse(req.body);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Invalid property." };
  const d = parsed.data;
  const existing = id ? properties.find((p) => p.id === id) : undefined;
  if (existing) {
    if (req.user!.role === "manager" && existing.managerId !== req.user!.id) return { error: "You can edit only your own properties." };
    Object.assign(existing, {
      name: d.name, description: d.description, categoryId: d.categoryId, location: d.location,
      pricePerNight: d.pricePerNight, minNights: d.minNights, maxGuests: d.maxGuests,
      bedrooms: d.bedrooms, bathrooms: d.bathrooms, sizeSqft: d.sizeSqft, images: d.images,
      features: d.features as FeatureRec[], houseRules: d.houseRules, additionalInfo: d.additionalInfo,
      isPublished: d.isPublished,
    });
    return { property: existing };
  }
  const biz = businesses.find((b) => b.ownerId === req.user!.id);
  const property = {
    id: uid("p"), slug: d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    ...d, features: d.features as FeatureRec[], managerId: req.user!.id,
    businessName: biz?.name || "NenyaHome Partner", isArchived: false, createdAt: new Date().toISOString(),
  };
  properties.unshift(property);
  return { property };
}
router.post("/properties", requireAuth, requireRole("manager", "admin"), (req: AuthedRequest, res) => {
  const r = upsertProperty(req);
  if ("error" in r) return fail(res, 422, r.error as string);
  res.status(201).json({ success: true, message: "Property published.", data: r.property });
});
router.patch("/properties/:id", requireAuth, requireRole("manager", "admin"), (req: AuthedRequest, res) => {
  const p = properties.find((x) => x.id === req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  if (req.user!.role === "manager" && p.managerId !== req.user!.id) return fail(res, 403, "You can edit only your own properties.");
  // allow partial visibility toggle without full form
  if (req.body && Object.keys(req.body).length <= 2 && ("isPublished" in req.body || "isArchived" in req.body)) {
    if (req.body.isPublished !== undefined) p.isPublished = Boolean(req.body.isPublished);
    if (req.body.isArchived !== undefined) p.isArchived = Boolean(req.body.isArchived);
    return res.json({ success: true, data: p });
  }
  const r = upsertProperty(req, p.id);
  if ("error" in r) return fail(res, 422, r.error as string);
  res.json({ success: true, message: "Property updated.", data: r.property });
});
router.delete("/properties/:id", ...adminOnly, (req, res) => {
  const p = properties.find((x) => x.id === req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  if (bookings.some((b) => b.propertyId === p.id)) {
    p.isArchived = true; p.isPublished = false;
    return res.json({ success: true, message: "Property has bookings, so it was archived instead of deleted.", data: p });
  }
  properties.splice(properties.indexOf(p), 1);
  res.json({ success: true, message: "Property deleted." });
});
router.get("/properties", requireAuth, (req: AuthedRequest, res) => {
  const list = req.user!.role === "admin" ? properties : properties.filter((p) => p.managerId === req.user!.id);
  res.json({ success: true, data: list });
});

// Bookings admin filters + issues + fraud flag (cancel fraudulent)
router.get("/bookings", ...adminOnly, (req, res) => {
  const q = req.query as Record<string, string>;
  let list = [...bookings];
  if (q.search) list = list.filter((b) => b.propertyName + " " + b.customerId + " " + b.id.toLowerCase().includes(q.search.toLowerCase()));
  if (q.managerId) list = list.filter((b) => b.managerId === q.managerId);
  if (q.status) list = list.filter((b) => b.status === q.status);
  if (q.paymentStatus) list = list.filter((b) => b.paymentStatus === q.paymentStatus);
  if (q.from) list = list.filter((b) => b.checkIn >= q.from!);
  if (q.to) list = list.filter((b) => b.checkOut <= q.to!);
  res.json({ success: true, data: list });
});
router.get("/issues", ...adminOnly, (_req, res) => res.json({ success: true, data: issues }));
router.patch("/issues/:id", ...adminOnly, (req, res) => {
  const i = issues.find((x) => x.id === req.params.id);
  if (!i) return fail(res, 404, "Issue not found.");
  i.status = req.body?.status === "resolved" ? "resolved" : "open";
  res.json({ success: true, data: i });
});
router.get("/partner-applications", ...adminOnly, (_req, res) => res.json({ success: true, data: partnerApplications }));
router.patch("/partner-applications/:id", ...adminOnly, (req, res) => {
  const a = partnerApplications.find((x) => x.id === req.params.id);
  if (!a) return fail(res, 404, "Application not found.");
  const status = req.body?.status;
  if (!["approved", "rejected", "pending"].includes(status)) return fail(res, 422, "Invalid status.");
  a.status = status;
  if (status === "approved") {
    let mgr = users.find((u) => u.email === a.email);
    if (!mgr) {
      mgr = { id: uid("u"), name: a.ownerName, email: a.email, role: "manager", status: "active", contact: a.contact, createdAt: new Date().toISOString() };
      users.push(mgr);
    } else mgr.role = "manager";
    const bizId = uid("b");
    businesses.push({ id: bizId, ownerId: mgr.id, name: a.businessName, description: a.description, contact: a.contact, address: a.address });
    mgr.businessId = bizId;
  }
  res.json({ success: true, message: "Application " + status + ".", data: a });
});
router.get("/contact-messages", ...adminOnly, (_req, res) => {
  const { contactMessages } = require("../lib/store") as typeof import("../lib/store");
  res.json({ success: true, data: contactMessages });
});
router.get("/transactions", ...adminOnly, (req, res) => {
  const status = String(req.query.status || "");
  let list = payments;
  if (status) list = list.filter((p) => p.status === status);
  res.json({ success: true, data: list, revenueBDT: payments.filter((p) => p.status === "paid").reduce((a, p) => a + p.amountBDT, 0), awaitingPayment: bookings.filter((b) => b.status === "completed" && b.paymentStatus !== "paid") });
});

// Site content (admin-managed images: hero, tour, story book)
router.get("/site-content", ...adminOnly, (_req, res) => res.json({ success: true, data: siteContent }));
router.put("/site-content", ...adminOnly, (req, res) => {
  const merged = { ...siteContent, ...req.body };
  setSiteContent(merged);
  res.json({ success: true, message: "Site content updated. Refresh the home page to see new photos.", data: merged });
});
router.get("/notifications", ...adminOnly, (_req, res) => res.json({ success: true, data: notifications }));

router.post("/authorize-manager", ...adminOnly, (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const u = users.find((x) => x.email === email);
  if (!u) return fail(res, 404, "No user with that email yet \u2014 they must register first, then you can authorize them.");
  u.role = "manager"; u.status = "active";
  if (!businesses.some((b) => b.ownerId === u.id)) {
    businesses.push({ id: uid("b"), ownerId: u.id, name: String(req.body?.businessName || u.name + " Stays"), description: String(req.body?.description || ""), contact: u.contact || "", address: String(req.body?.address || "") });
  }
  res.json({ success: true, message: u.name + " is now a Property Manager.", data: u });
});

export default router;
