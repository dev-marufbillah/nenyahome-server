import { Router } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import {
  createContactMessage, createPartnerApplication, getSiteContent,
  listBookings, listCategories, listProperties, listReviews, notify, propertyBySlugOrId, uid,
} from "../lib/store";
import { fail } from "../lib/auth";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ success: true, service: "NenyaHome Server", status: "ok", time: new Date().toISOString(), uptimePinger: "GET /api/health every 5 minutes keeps free hosts awake" });
});


const BLOCKING_STATUSES = new Set(["confirmed", "preparation", "in_progress"]);
function parseStayRange(checkIn?: string, checkOut?: string) {
  if (!checkIn || !checkOut) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) return null;
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1), t2 = Date.UTC(y2, m2 - 1, d2);
  const chk = (t: number, y: number, m: number, d: number) => { const dt = new Date(t); return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d; };
  if (!chk(t1, y1, m1, d1) || !chk(t2, y2, m2, d2)) return null;
  const nights = Math.round((t2 - t1) / 86400000);
  const today = new Date().toISOString().slice(0, 10);
  if (nights < 1 || nights > 365 || checkIn < today) return null;
  return { checkIn, checkOut, nights };
}
function filterAvailable<T extends { id: string; isPublished: boolean; isArchived: boolean; minNights?: number; blockedDates?: string[] }>(
  props: T[],
  bookings: { propertyId: string; checkIn: string; checkOut: string; status: string; purpose?: string }[],
  range: { checkIn: string; checkOut: string; nights: number },
): T[] {
  return props.filter((p) => {
    if (range.nights < (p.minNights || 1)) return false;
    if ((p.blockedDates || []).some((d) => d >= range.checkIn && d < range.checkOut)) return false;
    return !bookings.some((b) =>
      b.propertyId === p.id &&
      (BLOCKING_STATUSES.has(b.status) || (b.purpose === "blocked" && b.status !== "cancelled" && b.status !== "rejected")) &&
      b.checkIn < range.checkOut && b.checkOut > range.checkIn,
    );
  });
}

router.get("/availability/count", async (req, res) => {
  const range = parseStayRange(req.query.checkIn as string | undefined, req.query.checkOut as string | undefined);
  if (!range) return fail(res, 400, "Please choose a valid future check-in and check-out date.");
  const props = (await listProperties()).filter((p) => p.isPublished && !p.isArchived);
  const available = filterAvailable(props, await listBookings(), range);
  res.json({ success: true, data: { count: available.length, nights: range.nights, checkIn: range.checkIn, checkOut: range.checkOut } });
});

router.get("/categories", async (_req, res) => res.json({ success: true, data: await listCategories() }));

router.get("/properties", async (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  const categories = await listCategories();
  const allReviews = await listReviews();
  let list = (await listProperties()).filter((p) => p.isPublished && !p.isArchived);
  if (q.checkIn || q.checkOut) {
    const range = parseStayRange(q.checkIn, q.checkOut);
    if (!range) return fail(res, 400, "Please choose a valid future check-in and check-out date.");
    list = filterAvailable(list, await listBookings(), range);
  }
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
  const enriched = paged.map((p) => {
    const rs = allReviews.filter((r) => r.propertyId === p.id);
    return {
      ...p,
      category: categories.find((c) => c.id === p.categoryId)?.name || "Home",
      reviewCount: rs.length,
      avgRating: rs.length ? Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10 : 0,
    };
  });
  res.json({ success: true, data: enriched, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
});

router.get("/properties/:id", async (req, res) => {
  const p = await propertyBySlugOrId(req.params.id);
  if (!p) return fail(res, 404, "Property not found.");
  const categories = await listCategories();
  const propertyReviews = await listReviews(p.id);
  res.json({ success: true, data: { ...p, category: categories.find((c) => c.id === p.categoryId)?.name || "Home", reviews: propertyReviews } });
});

router.get("/reviews", async (req, res) => {
  const list = await listReviews(req.query.propertyId ? String(req.query.propertyId) : undefined);
  res.json({ success: true, data: list });
});

router.get("/site-content", async (_req, res) => res.json({ success: true, data: await getSiteContent() }));
router.get("/stats", async (_req, res) => {
  const properties = await listProperties();
  const bookings = await listBookings();
  const categories = await listCategories();
  const reviews = await listReviews();
  const ratingAvg = reviews.length ? Math.round((reviews.reduce((a, r) => a + (r.rating || 0), 0) / reviews.length) * 10) / 10 : 0;
  res.json({
    success: true,
    data: {
      properties: properties.filter((p) => p.isPublished && !p.isArchived).length,
      bookings: bookings.length,
      completedStays: bookings.filter((b) => b.status === "completed").length,
      categories: categories.length,
      partners: new Set(properties.map((p) => p.managerId)).size,
      avgRating: ratingAvg,
      reviewCount: reviews.length,
    },
  });
});

const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: "Too many messages. Please try again in a few minutes." } });
const contactSchema = z.object({
  name: z.string().min(2, "Please enter your name."),
  email: z.string().email("Please enter a valid email."),
  subject: z.string().min(3, "Please add a subject."),
  message: z.string().min(10, "Message must be at least 10 characters."),
  company: z.string().optional(), // honeypot — real users leave this empty
});
router.post("/contact", contactLimiter, async (req, res) => {
  if (req.body?.company) return res.json({ success: true, data: { received: true } }); // silently drop bots
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, parsed.error.issues[0]?.message || "Please fix the form.");
  await createContactMessage({
    id: uid("cm"), name: parsed.data.name, email: parsed.data.email,
    subject: parsed.data.subject, message: parsed.data.message, createdAt: new Date().toISOString(),
  });
  notify("u-admin", "New contact message", parsed.data.name + ": " + parsed.data.subject, "contact");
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
router.post("/partner-applications", async (req, res) => {
  const parsed = partnerSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 422, parsed.error.issues[0]?.message || "Please complete the application.");
  const appRec = await createPartnerApplication({ id: uid("pa"), ...parsed.data, status: "pending", createdAt: new Date().toISOString() });
  res.status(201).json({ success: true, message: "Application received. Our admin team will review and contact you.", data: appRec });
});

export default router;
