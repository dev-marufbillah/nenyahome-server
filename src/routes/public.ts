import { Router } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { bookings, categories, contactMessages, notifications, partnerApplications, properties, reviews, siteContent, uid } from "../lib/store";
import { fail } from "../lib/auth";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ success: true, service: "NenyaHome Server", status: "ok", time: new Date().toISOString(), uptimePinger: "GET /api/health every 5 minutes keeps free hosts awake" });
});

router.get("/categories", (_req, res) => res.json({ success: true, data: categories }));

router.get("/properties", (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  let list = properties.filter((p) => p.isPublished && !p.isArchived);
  if (q.featured === "true") list = list.filter((p) => p.featured);
  if (q.search) {
    const s = q.search.toLowerCase();
    list = list.filter((p) => (p.name + " " + p.location + " " + p.description).toLowerCase().includes(s));
  }
  if (q.category) {
    const catQ = q.category;
    const cat = categories.find((c) => c.id === catQ || c.name.toLowerCase() === catQ.toLowerCase());
    list = list.filter((p) => p.categoryId === (cat?.id ?? catQ));
  }
  if (q.location) list = list.filter((p) => p.location.toLowerCase().includes((q.location as string).toLowerCase()));
  if (q.minPrice) list = list.filter((p) => p.pricePerNight >= Number(q.minPrice));
  if (q.maxPrice) list = list.filter((p) => p.pricePerNight <= Number(q.maxPrice));
  if (q.sort === "price-asc") list = [...list].sort((a, b) => a.pricePerNight - b.pricePerNight);
  if (q.sort === "price-desc") list = [...list].sort((a, b) => b.pricePerNight - a.pricePerNight);
  const total = list.length;
  const page = Math.max(1, Number(q.page || 1));
  const limit = Math.min(24, Math.max(1, Number(q.limit || 9)));
  const paged = list.slice((page - 1) * limit, page * limit);
  const enriched = paged.map((p) => ({
    ...p,
    category: categories.find((c) => c.id === p.categoryId)?.name || "Home",
    reviewCount: reviews.filter((r) => r.propertyId === p.id).length,
    avgRating: (() => { const rs = reviews.filter((r) => r.propertyId === p.id); return rs.length ? Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10 : 0; })(),
  }));
  res.json({ success: true, data: enriched, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
});

router.get("/properties/:id", (req, res) => {
  const p = properties.find((x) => x.id === req.params.id || x.slug === req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  const propertyReviews = reviews.filter((r) => r.propertyId === p.id);
  res.json({ success: true, data: { ...p, category: categories.find((c) => c.id === p.categoryId)?.name || "Home", reviews: propertyReviews } });
});

router.get("/reviews", (req, res) => {
  const list = req.query.propertyId ? reviews.filter((r) => r.propertyId === req.query.propertyId) : reviews;
  res.json({ success: true, data: list });
});

router.get("/site-content", (_req, res) => res.json({ success: true, data: siteContent }));
router.get("/stats", (_req, res) => {
  res.json({
    success: true,
    data: {
      properties: properties.filter((p) => p.isPublished && !p.isArchived).length,
      bookings: bookings.length,
      categories: categories.length,
      partners: new Set(properties.map((p) => p.managerId)).size,
    },
  });
});

const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many messages. Please try again in a few minutes." } });
const contactSchema = z.object({
  name: z.string().min(2, "Please enter your name."),
  email: z.string().email("Please enter a valid email."),
  subject: z.string().min(3, "Please add a subject."),
  message: z.string().min(10, "Message must be at least 10 characters."),
  company: z.string().optional(), // honeypot \u2014 real users leave this empty
});
router.post("/contact", contactLimiter, (req, res) => {
  if (req.body?.company) return res.json({ success: true, data: { received: true } }); // silently drop bots
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, parsed.error.issues[0]?.message || "Please fix the form.");
  contactMessages.unshift({ id: uid("cm"), ...parsed.data, company: undefined as never, createdAt: new Date().toISOString() } as never);
  notifications.unshift({ id: uid("ntf"), userId: "u-admin", title: "New contact message", message: parsed.data.name + ": " + parsed.data.subject, type: "contact", isRead: false, createdAt: new Date().toISOString() });
  res.status(201).json({ success: true, message: "Message sent. We usually reply within one working day." });
});

const partnerSchema = z.object({
  businessName: z.string().min(2, "Business name is required."),
  ownerName: z.string().min(2, "Your name is required."),
  email: z.string().email("Valid email required."),
  contact: z.string().min(6, "Contact number required."),
  address: z.string().min(6, "Address required."),
  description: z.string().min(20, "Tell us about your properties (min 20 characters)."),
});
router.post("/partner-applications", (req, res) => {
  const parsed = partnerSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, parsed.error.issues[0]?.message || "Please complete the application.");
  const appRec = { id: uid("pa"), ...parsed.data, status: "pending" as const, createdAt: new Date().toISOString() };
  partnerApplications.unshift(appRec);
  res.status(201).json({ success: true, message: "Application received. Our admin team will review and contact you.", data: appRec });
});

export default router;
