import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole, fail, type AuthedRequest } from "../lib/auth";
import {
  businessByOwnerId, categoryById, createBusiness, createCategory, createProperty, createUser,
  deleteCategory, deleteProperty, getSiteContent, listBookings, listBusinesses, listCategories,
  listContactMessages, listIssues, listNotifications, listPartnerApplications, listPayments,
  listProperties, listUsers, propertyById, setSiteContent, uid, updateIssue, updatePartnerApplication,
  updateCategory, updateProperty, updateUser, userByEmail, userById,
} from "../lib/store";
import type { FeatureRec } from "../lib/types";

const router = Router();
const adminOnly = [requireAuth, requireRole("admin")];

router.get("/stats", ...adminOnly, async (_req, res) => {
  const users = await listUsers();
  const properties = await listProperties();
  const bookings = await listBookings();
  const payments = await listPayments();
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

router.get("/users", ...adminOnly, async (req, res) => {
  const q = String(req.query.search || "").toLowerCase();
  const role = String(req.query.role || "");
  let list = await listUsers();
  if (q) list = list.filter((u) => (u.name + " " + u.email).toLowerCase().includes(q));
  if (role) list = list.filter((u) => u.role === role);
  res.json({ success: true, data: list });
});
router.patch("/users/:id", ...adminOnly, async (req, res) => {
  const u = await userById(req.params.id);
  if (!u) return fail(res, 404, "User not found.");
  const role = req.body?.role, status = req.body?.status;
  if (role && !["admin", "manager", "customer"].includes(role)) return fail(res, 422, "Invalid role.");
  if (status && !["active", "inactive"].includes(status)) return fail(res, 422, "Invalid status.");
  const patch: Partial<typeof u> = {};
  if (role) patch.role = role;
  if (status) patch.status = status;
  const updated = await updateUser(u.id, patch);
  res.json({ success: true, message: "User updated.", data: updated });
});
router.get("/users/:id/detail", ...adminOnly, async (req, res) => {
  const u = await userById(req.params.id);
  if (!u) return fail(res, 404, "User not found.");
  const properties = (await listProperties()).filter((p) => p.managerId === u.id);
  const bookings = (await listBookings()).filter((b) => b.customerId === u.id || b.managerId === u.id);
  const business = await businessByOwnerId(u.id);
  res.json({ success: true, data: { user: u, properties, bookings, business: business || null } });
});
router.get("/managers", ...adminOnly, async (_req, res) => {
  const users = await listUsers();
  const businesses = await listBusinesses();
  const properties = await listProperties();
  const payments = await listPayments();
  res.json({
    success: true,
    data: users.filter((u) => u.role === "manager").map((m) => ({
      ...m, business: businesses.find((b) => b.ownerId === m.id) || null,
      properties: properties.filter((p) => p.managerId === m.id).length,
      revenue: payments.filter((p) => p.status === "paid" && p.managerId === m.id).reduce((a, p) => a + p.amountBDT, 0),
    })),
  });
});

// Categories CRUD — block delete when in use
router.post("/categories", ...adminOnly, async (req, res) => {
  const name = String(req.body?.name || "").trim();
  if (name.length < 2) return fail(res, 422, "Category name is required.");
  const cat = await createCategory({ id: "cat-" + Date.now(), name, description: String(req.body?.description || ""), image: String(req.body?.image || ""), icon: req.body?.icon });
  res.status(201).json({ success: true, data: cat });
});
router.patch("/categories/:id", ...adminOnly, async (req, res) => {
  const c = await categoryById(req.params.id);
  if (!c) return fail(res, 404, "Category not found.");
  const patch: Partial<typeof c> = {};
  if (req.body?.name) patch.name = String(req.body.name);
  if (req.body?.description !== undefined) patch.description = String(req.body.description);
  if (req.body?.image !== undefined) patch.image = String(req.body.image);
  const updated = await updateCategory(c.id, patch);
  res.json({ success: true, data: updated });
});
router.delete("/categories/:id", ...adminOnly, async (req, res) => {
  const properties = await listProperties();
  if (properties.some((p) => p.categoryId === req.params.id)) return fail(res, 409, "Category is in use by properties and cannot be deleted.");
  await deleteCategory(req.params.id);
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
  isPublished: z.boolean().default(true), blockedDates: z.array(z.string()).default([]),
});
async function upsertProperty(req: AuthedRequest, id?: string) {
  const parsed = propertySchema.safeParse(req.body);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Invalid property." };
  const d = parsed.data;
  const existing = id ? await propertyById(id) : null;
  if (existing) {
    if (req.user!.role === "manager" && existing.managerId !== req.user!.id) return { error: "You can edit only your own properties." };
    const updated = await updateProperty(existing.id, {
      name: d.name, description: d.description, categoryId: d.categoryId, location: d.location,
      pricePerNight: d.pricePerNight, minNights: d.minNights, maxGuests: d.maxGuests,
      bedrooms: d.bedrooms, bathrooms: d.bathrooms, sizeSqft: d.sizeSqft, images: d.images,
      features: d.features as FeatureRec[], houseRules: d.houseRules, additionalInfo: d.additionalInfo,
      isPublished: d.isPublished, blockedDates: d.blockedDates,
    });
    return { property: updated };
  }
  const biz = await businessByOwnerId(req.user!.id);
  const property = await createProperty({
    id: uid("p"), slug: d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: d.name, description: d.description, categoryId: d.categoryId, location: d.location,
    pricePerNight: d.pricePerNight, minNights: d.minNights, maxGuests: d.maxGuests,
    bedrooms: d.bedrooms, bathrooms: d.bathrooms, sizeSqft: d.sizeSqft, images: d.images,
    features: d.features as FeatureRec[], houseRules: d.houseRules, additionalInfo: d.additionalInfo,
    isPublished: d.isPublished, blockedDates: d.blockedDates, managerId: req.user!.id,
    businessName: biz?.name || "NenyaHome Partner", isArchived: false, createdAt: new Date().toISOString(),
  });
  return { property };
}
router.post("/properties", requireAuth, requireRole("manager", "admin"), async (req: AuthedRequest, res) => {
  const r = await upsertProperty(req);
  if ("error" in r) return fail(res, 422, r.error as string);
  res.status(201).json({ success: true, message: "Property published.", data: r.property });
});
router.patch("/properties/:id", requireAuth, requireRole("manager", "admin"), async (req: AuthedRequest, res) => {
  const p = await propertyById(req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  if (req.user!.role === "manager" && p.managerId !== req.user!.id) return fail(res, 403, "You can edit only your own properties.");
  // allow partial visibility toggle without full form
  if (req.body && Object.keys(req.body).length <= 2 && ("isPublished" in req.body || "isArchived" in req.body)) {
    const patch: Partial<typeof p> = {};
    if (req.body.isPublished !== undefined) patch.isPublished = Boolean(req.body.isPublished);
    if (req.body.isArchived !== undefined) patch.isArchived = Boolean(req.body.isArchived);
    const updated = await updateProperty(p.id, patch);
    return res.json({ success: true, data: updated });
  }
  const r = await upsertProperty(req, p.id);
  if ("error" in r) return fail(res, 422, r.error as string);
  res.json({ success: true, message: "Property updated.", data: r.property });
});
router.delete("/properties/:id", ...adminOnly, async (req, res) => {
  const p = await propertyById(req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  const bookings = await listBookings({ propertyId: p.id });
  if (bookings.length) {
    const updated = await updateProperty(p.id, { isArchived: true, isPublished: false });
    return res.json({ success: true, message: "Property has bookings, so it was archived instead of deleted.", data: updated });
  }
  await deleteProperty(p.id);
  res.json({ success: true, message: "Property deleted." });
});
router.get("/properties", requireAuth, async (req: AuthedRequest, res) => {
  const all = await listProperties();
  const list = req.user!.role === "admin" ? all : all.filter((p) => p.managerId === req.user!.id);
  res.json({ success: true, data: list });
});

// Bookings admin filters + issues + fraud flag (cancel fraudulent)
router.get("/bookings", ...adminOnly, async (req, res) => {
  const q = req.query as Record<string, string>;
  let list = await listBookings();
  if (q.search) list = list.filter((b) => b.propertyName + " " + b.customerId + " " + b.id.toLowerCase().includes(q.search.toLowerCase()));
  if (q.managerId) list = list.filter((b) => b.managerId === q.managerId);
  if (q.status) list = list.filter((b) => b.status === q.status);
  if (q.paymentStatus) list = list.filter((b) => b.paymentStatus === q.paymentStatus);
  if (q.from) list = list.filter((b) => b.checkIn >= q.from!);
  if (q.to) list = list.filter((b) => b.checkOut <= q.to!);
  res.json({ success: true, data: list });
});
router.get("/issues", ...adminOnly, async (_req, res) => res.json({ success: true, data: await listIssues() }));
router.patch("/issues/:id", ...adminOnly, async (req, res) => {
  const list = await listIssues();
  const i = list.find((x) => x.id === req.params.id);
  if (!i) return fail(res, 404, "Issue not found.");
  const updated = await updateIssue(i.id, { status: req.body?.status === "resolved" ? "resolved" : "open" });
  res.json({ success: true, data: updated });
});
router.get("/partner-applications", ...adminOnly, async (_req, res) => res.json({ success: true, data: await listPartnerApplications() }));
router.patch("/partner-applications/:id", ...adminOnly, async (req, res) => {
  const list = await listPartnerApplications();
  const a = list.find((x) => x.id === req.params.id);
  if (!a) return fail(res, 404, "Application not found.");
  const status = req.body?.status;
  if (!["approved", "rejected", "pending"].includes(status)) return fail(res, 422, "Invalid status.");
  let updated = await updatePartnerApplication(a.id, { status });
  if (status === "approved") {
    let mgr = await userByEmail(a.email);
    if (!mgr) {
      mgr = await createUser({ id: uid("u"), name: a.ownerName, email: a.email, role: "manager", status: "active", contact: a.contact, createdAt: new Date().toISOString() });
    } else {
      mgr = (await updateUser(mgr.id, { role: "manager" })) || mgr;
    }
    const bizId = uid("b");
    await createBusiness({ id: bizId, ownerId: mgr.id, name: a.businessName, description: a.description, contact: a.contact, address: a.address });
    await updateUser(mgr.id, { businessId: bizId });
  }
  res.json({ success: true, message: "Application " + status + ".", data: updated });
});
router.get("/contact-messages", ...adminOnly, async (_req, res) => {
  res.json({ success: true, data: await listContactMessages() });
});
router.get("/transactions", ...adminOnly, async (req, res) => {
  const status = String(req.query.status || "");
  const payments = await listPayments();
  const bookings = await listBookings();
  let list = payments;
  if (status) list = list.filter((p) => p.status === status);
  res.json({ success: true, data: list, revenueBDT: payments.filter((p) => p.status === "paid").reduce((a, p) => a + p.amountBDT, 0), awaitingPayment: bookings.filter((b) => b.status === "completed" && b.paymentStatus !== "paid") });
});

// Site content (admin-managed images: hero, tour, story book)
router.get("/site-content", ...adminOnly, async (_req, res) => res.json({ success: true, data: await getSiteContent() }));
router.put("/site-content", ...adminOnly, async (req, res) => {
  const current = await getSiteContent();
  const merged = { ...current, ...req.body };
  await setSiteContent(merged);
  res.json({ success: true, message: "Site content updated. Refresh the home page to see new photos.", data: merged });
});
router.get("/notifications", ...adminOnly, async (_req, res) => res.json({ success: true, data: await listNotifications() }));

router.post("/authorize-manager", ...adminOnly, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const u = await userByEmail(email);
  if (!u) return fail(res, 404, "No user with that email yet — they must register first, then you can authorize them.");
  const updated = (await updateUser(u.id, { role: "manager", status: "active" })) || u;
  const existingBiz = await businessByOwnerId(u.id);
  if (!existingBiz) {
    await createBusiness({ id: uid("b"), ownerId: u.id, name: String(req.body?.businessName || u.name + " Stays"), description: String(req.body?.description || ""), contact: u.contact || "", address: String(req.body?.address || "") });
  }
  res.json({ success: true, message: u.name + " is now a Property Manager.", data: updated });
});

export default router;
