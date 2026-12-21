import mongoose from "mongoose";
import { connectDb } from "./db";
import {
  seedBookings, seedBusinesses, seedCategories, seedNotifications,
  seedProperties, seedReviews, siteContentSeed,
} from "./seed";
import type {
  BookingRec, BusinessRec, CategoryRec, ContactMessageRec, IssueRec,
  NotificationRec, PartnerApplicationRec, PaymentRec, PropertyRec, ReviewRec, UserRec,
} from "./types";
import {
  BookingModel, BusinessModel, CategoryModel, ContactMessageModel, IssueModel,
  NotificationModel, PartnerApplicationModel, PaymentModel, PropertyModel,
  ReviewModel, SiteContentModel, UserModel, WishlistModel,
} from "../models";

/**
 * MongoDB data layer. All API data lives in Atlas collections; the old
 * in-memory arrays are gone. Collections are seeded once (when empty) from
 * lib/seed.ts so a fresh database boots with the same demo dataset.
 * Response shapes are unchanged: lean docs with _id/__v stripped, stable
 * string `id` fields preserved.
 */

export const uid = (prefix: string) =>
  prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
export const nowIso = () => new Date().toISOString();

type AnyRec = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clean = <T>(doc: any): T => {
  if (!doc) return doc as T;
  const o: AnyRec = typeof doc.toObject === "function" ? { ...doc.toObject() } : { ...doc };
  delete o._id;
  delete o.__v;
  return o as T;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cleanList = <T>(docs: any[]): T[] => docs.map((d) => clean<T>(d));
const sid = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

const seedPayments: PaymentRec[] = [
  { id: "pay-seed-1", txnId: "txn_seed_1", bookingId: "bk-seed-1", customerId: "u-customer", managerId: "u-manager-2", amountBDT: 27000, amountUSDcents: Math.round(27000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-02-20T11:00:00.000Z" },
  { id: "pay-seed-2", txnId: "txn_seed_2", bookingId: "bk-seed-2", customerId: "u-customer", managerId: "u-manager-1", amountBDT: 50000, amountUSDcents: Math.round(50000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-03-02T11:00:00.000Z" },
  { id: "pay-seed-3", txnId: "txn_seed_3", bookingId: "bk-seed-6", customerId: "u-customer", managerId: "u-manager-2", amountBDT: 34000, amountUSDcents: Math.round(34000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-01-25T11:00:00.000Z" },
];

const seedPartnerApplications: PartnerApplicationRec[] = [
  { id: "pa-seed-1", businessName: "Padma River Stays", ownerName: "Tanvir Hasan", email: "tanvir@example.com", contact: "+8801700000099", address: "Rajshahi Sadar", description: "Six riverside apartments, fully furnished.", status: "pending", createdAt: "2026-03-01T09:00:00.000Z" },
];

async function seedIfEmpty(): Promise<void> {
  const jobs: Array<[Promise<number>, () => Promise<unknown>]> = [
    [BusinessModel.countDocuments(), async () => { if (await BusinessModel.countDocuments() === 0) await BusinessModel.insertMany(seedBusinesses); }],
    [CategoryModel.countDocuments(), async () => { if (await CategoryModel.countDocuments() === 0) await CategoryModel.insertMany(seedCategories); }],
    [PropertyModel.countDocuments(), async () => { if (await PropertyModel.countDocuments() === 0) await PropertyModel.insertMany(seedProperties.map((p) => ({ ...p }))); }],
    [BookingModel.countDocuments(), async () => { if (await BookingModel.countDocuments() === 0) await BookingModel.insertMany(seedBookings); }],
    [ReviewModel.countDocuments(), async () => { if (await ReviewModel.countDocuments() === 0) await ReviewModel.insertMany(seedReviews); }],
    [NotificationModel.countDocuments(), async () => { if (await NotificationModel.countDocuments() === 0) await NotificationModel.insertMany(seedNotifications); }],
    [PaymentModel.countDocuments(), async () => { if (await PaymentModel.countDocuments() === 0) await PaymentModel.insertMany(seedPayments); }],
    [PartnerApplicationModel.countDocuments(), async () => { if (await PartnerApplicationModel.countDocuments() === 0) await PartnerApplicationModel.insertMany(seedPartnerApplications); }],
  ];
  for (const [, run] of jobs) await run();
  const sc = await SiteContentModel.findOne({ key: "main" }).lean();
  if (!sc) await SiteContentModel.create({ key: "main", data: structuredClone(siteContentSeed) });
}

let readyPromise: Promise<void> | null = null;
/** Connect to MongoDB (once per instance) and seed empty collections. */
export function ensureReady(): Promise<void> {
  readyPromise ??= (async () => {
    const { connected } = await connectDb();
    if (!connected) throw new Error("MongoDB unavailable — check MONGODB_URI");
    await seedIfEmpty();
  })().catch((e) => { readyPromise = null; throw e; });
  return readyPromise;
}

/* ---------------- users ----------------
 * Real accounts live in Better Auth's "user" collection (same MongoDB).
 * The app "users" collection only holds legacy profiles created by admin
 * actions (e.g. partner approvals). Reads merge both sources. */
type BaDoc = Record<string, unknown>;
async function baUserRawById(id: string): Promise<BaDoc | null> {
  try {
    const db = mongoose.connection.db; if (!db) return null;
    let oid: mongoose.Types.ObjectId | null = null;
    try { oid = new mongoose.Types.ObjectId(id); } catch { oid = null; }
    const doc = oid ? await db.collection("user").findOne({ _id: oid }) : await db.collection("user").findOne({ _id: id } as never);
    return (doc as BaDoc) || null;
  } catch { return null; }
}
function baToUserRec(d: BaDoc): UserRec {
  const role = (["admin", "manager", "customer"].includes(String(d.role)) ? String(d.role) : "customer") as UserRec["role"];
  return {
    id: String(d._id),
    name: typeof d.name === "string" ? d.name : "",
    email: typeof d.email === "string" ? d.email : "",
    role,
    status: d.status === "inactive" || d.banned === true ? "inactive" : "active",
    contact: typeof d.contact === "string" ? d.contact : "",
    ...(typeof d.businessId === "string" && d.businessId ? { businessId: d.businessId } : {}),
    ...(typeof d.image === "string" && d.image ? { image: d.image } : {}),
    createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt || ""),
  } as UserRec;
}
export async function listUsers(): Promise<UserRec[]> {
  const legacy = cleanList<UserRec>(await UserModel.find().sort({ _id: 1 }).lean());
  let ba: UserRec[] = [];
  try {
    const db = mongoose.connection.db;
    if (db) ba = (await db.collection("user").find({}).sort({ _id: 1 }).toArray()).map((d) => baToUserRec(d as BaDoc));
  } catch { ba = []; }
  const seen = new Set<string>();
  return [...ba, ...legacy].filter((u) => {
    const key = u.email.toLowerCase();
    if (seen.has(u.id) || seen.has(key)) return false;
    seen.add(u.id); seen.add(key); return true;
  });
}
export async function userById(id?: string | string[]): Promise<UserRec | null> {
  const v = sid(id); if (!v) return null;
  const doc = await UserModel.findOne({ id: v }).lean();
  if (doc) return clean<UserRec>(doc);
  const ba = await baUserRawById(v);
  return ba ? baToUserRec(ba) : null;
}
export async function userByEmail(email: string): Promise<UserRec | null> {
  const cleanEmail = email.trim().toLowerCase();
  const doc = await UserModel.findOne({ email: cleanEmail }).lean();
  if (doc) return clean<UserRec>(doc);
  try {
    const db = mongoose.connection.db;
    if (!db) return null;
    const ba = await db.collection("user").findOne({ email: cleanEmail });
    return ba ? baToUserRec(ba as BaDoc) : null;
  } catch { return null; }
}
export async function createUser(u: UserRec): Promise<UserRec> {
  return clean<UserRec>(await UserModel.create({ ...u }));
}
export async function updateUser(id: string, patch: Partial<UserRec>): Promise<UserRec | null> {
  const doc = await UserModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  if (doc) return clean<UserRec>(doc);
  try {
    const db = mongoose.connection.db;
    if (!db) return null;
    let oid: mongoose.Types.ObjectId | null = null;
    try { oid = new mongoose.Types.ObjectId(id); } catch { oid = null; }
    const filter = oid ? { _id: oid } : ({ _id: id } as never);
    await db.collection("user").updateOne(filter, { $set: { ...patch, updatedAt: new Date() } });
    const ba = await baUserRawById(id);
    return ba ? baToUserRec(ba) : null;
  } catch { return null; }
}

/* ---------------- businesses ---------------- */
export async function listBusinesses(): Promise<BusinessRec[]> {
  return cleanList<BusinessRec>(await BusinessModel.find().sort({ _id: 1 }).lean());
}
export async function businessById(id?: string | string[]): Promise<BusinessRec | null> {
  const v = sid(id); if (!v) return null;
  const doc = await BusinessModel.findOne({ id: v }).lean();
  return doc ? clean<BusinessRec>(doc) : null;
}
export async function businessByOwnerId(ownerId: string): Promise<BusinessRec | null> {
  const doc = await BusinessModel.findOne({ ownerId }).lean();
  return doc ? clean<BusinessRec>(doc) : null;
}
export async function createBusiness(b: BusinessRec): Promise<BusinessRec> {
  return clean<BusinessRec>(await BusinessModel.create({ ...b }));
}
export async function updateBusiness(id: string, patch: Partial<BusinessRec>): Promise<BusinessRec | null> {
  const doc = await BusinessModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<BusinessRec>(doc) : null;
}

/* ---------------- categories ---------------- */
export async function listCategories(): Promise<CategoryRec[]> {
  return cleanList<CategoryRec>(await CategoryModel.find().sort({ _id: 1 }).lean());
}
export async function categoryById(id?: string | string[]): Promise<CategoryRec | null> {
  const v = sid(id); if (!v) return null;
  const doc = await CategoryModel.findOne({ id: v }).lean();
  return doc ? clean<CategoryRec>(doc) : null;
}
export async function createCategory(c: CategoryRec): Promise<CategoryRec> {
  return clean<CategoryRec>(await CategoryModel.create({ ...c }));
}
export async function updateCategory(id: string, patch: Partial<CategoryRec>): Promise<CategoryRec | null> {
  const doc = await CategoryModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<CategoryRec>(doc) : null;
}
export async function deleteCategory(id: string | string[]): Promise<boolean> {
  const r = await CategoryModel.deleteOne({ id: sid(id) });
  return r.deletedCount > 0;
}

/* ---------------- properties ---------------- */
export async function listProperties(): Promise<PropertyRec[]> {
  return cleanList<PropertyRec>(await PropertyModel.find().sort({ _id: 1 }).lean());
}
export async function propertyById(id?: string | string[]): Promise<PropertyRec | null> {
  const v = sid(id); if (!v) return null;
  const doc = await PropertyModel.findOne({ id: v }).lean();
  return doc ? clean<PropertyRec>(doc) : null;
}
export async function propertyBySlugOrId(slugOrId: string | string[]): Promise<PropertyRec | null> {
  const v = sid(slugOrId) || "";
  const doc = await PropertyModel.findOne({ $or: [{ id: v }, { slug: v }] }).lean();
  return doc ? clean<PropertyRec>(doc) : null;
}
export async function createProperty(p: PropertyRec): Promise<PropertyRec> {
  return clean<PropertyRec>(await PropertyModel.create({ ...p }));
}
export async function updateProperty(id: string, patch: Partial<PropertyRec>): Promise<PropertyRec | null> {
  const doc = await PropertyModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<PropertyRec>(doc) : null;
}
export async function deleteProperty(id: string): Promise<boolean> {
  const r = await PropertyModel.deleteOne({ id });
  return r.deletedCount > 0;
}

/* ---------------- bookings ---------------- */
export async function listBookings(filter: Partial<BookingRec> = {}): Promise<BookingRec[]> {
  return cleanList<BookingRec>(await BookingModel.find(filter).sort({ _id: -1 }).lean());
}
export async function bookingById(id?: string | string[]): Promise<BookingRec | null> {
  const v = sid(id); if (!v) return null;
  const doc = await BookingModel.findOne({ id: v }).lean();
  return doc ? clean<BookingRec>(doc) : null;
}
export async function createBooking(b: BookingRec): Promise<BookingRec> {
  return clean<BookingRec>(await BookingModel.create({ ...b }));
}
export async function updateBooking(id: string, patch: Partial<BookingRec>): Promise<BookingRec | null> {
  const doc = await BookingModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<BookingRec>(doc) : null;
}

/* ---------------- payments ---------------- */
export async function listPayments(filter: Partial<PaymentRec> = {}): Promise<PaymentRec[]> {
  return cleanList<PaymentRec>(await PaymentModel.find(filter).sort({ _id: 1 }).lean());
}
export async function paymentByTxnId(txnId: string | string[]): Promise<PaymentRec | null> {
  const doc = await PaymentModel.findOne({ txnId: sid(txnId) }).lean();
  return doc ? clean<PaymentRec>(doc) : null;
}
export async function createPayment(p: PaymentRec): Promise<PaymentRec> {
  return clean<PaymentRec>(await PaymentModel.create({ ...p }));
}
export const addPayment = createPayment;
export async function updatePaymentByTxnId(txnId: string | string[], patch: Partial<PaymentRec>): Promise<PaymentRec | null> {
  const doc = await PaymentModel.findOneAndUpdate({ txnId: sid(txnId) }, { $set: patch }, { new: true }).lean();
  return doc ? clean<PaymentRec>(doc) : null;
}

/* ---------------- reviews ---------------- */
export async function listReviews(propertyId?: string): Promise<ReviewRec[]> {
  const filter = propertyId ? { propertyId } : {};
  return cleanList<ReviewRec>(await ReviewModel.find(filter).sort({ _id: 1 }).lean());
}
export async function reviewByBookingId(bookingId: string | string[]): Promise<ReviewRec | null> {
  const doc = await ReviewModel.findOne({ bookingId: sid(bookingId) }).lean();
  return doc ? clean<ReviewRec>(doc) : null;
}
export async function createReview(r: ReviewRec): Promise<ReviewRec> {
  return clean<ReviewRec>(await ReviewModel.create({ ...r }));
}
export async function bookingHasActiveReviews(bookingId: string): Promise<boolean> {
  return (await ReviewModel.countDocuments({ bookingId })) > 0;
}

/* ---------------- notifications ---------------- */
export async function listNotifications(userId?: string): Promise<NotificationRec[]> {
  const filter = userId ? { userId } : {};
  return cleanList<NotificationRec>(await NotificationModel.find(filter).sort({ _id: -1 }).lean());
}
export async function createNotification(n: NotificationRec): Promise<NotificationRec> {
  return clean<NotificationRec>(await NotificationModel.create({ ...n }));
}
/** Fire-and-forget notification writer (same call signature as before). */
export function notify(userId: string, title: string, message: string, type: string) {
  void createNotification({ id: uid("ntf"), userId, title, message, type, isRead: false, createdAt: nowIso() }).catch(() => {});
}

/* ---------------- issues ---------------- */
export async function listIssues(): Promise<IssueRec[]> {
  return cleanList<IssueRec>(await IssueModel.find().sort({ _id: -1 }).lean());
}
export async function createIssue(i: IssueRec): Promise<IssueRec> {
  return clean<IssueRec>(await IssueModel.create({ ...i }));
}
export async function updateIssue(id: string, patch: Partial<IssueRec>): Promise<IssueRec | null> {
  const doc = await IssueModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<IssueRec>(doc) : null;
}

/* ---------------- partner applications ---------------- */
export async function listPartnerApplications(): Promise<PartnerApplicationRec[]> {
  return cleanList<PartnerApplicationRec>(await PartnerApplicationModel.find().sort({ _id: -1 }).lean());
}
export async function createPartnerApplication(a: PartnerApplicationRec): Promise<PartnerApplicationRec> {
  return clean<PartnerApplicationRec>(await PartnerApplicationModel.create({ ...a }));
}
export async function updatePartnerApplication(id: string, patch: Partial<PartnerApplicationRec>): Promise<PartnerApplicationRec | null> {
  const doc = await PartnerApplicationModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean();
  return doc ? clean<PartnerApplicationRec>(doc) : null;
}

/* ---------------- contact messages ---------------- */
export async function listContactMessages(): Promise<ContactMessageRec[]> {
  return cleanList<ContactMessageRec>(await ContactMessageModel.find().sort({ _id: -1 }).lean());
}
export async function createContactMessage(c: ContactMessageRec): Promise<ContactMessageRec> {
  return clean<ContactMessageRec>(await ContactMessageModel.create({ ...c }));
}

/* ---------------- wishlist ---------------- */
export async function getWishlist(userId: string): Promise<string[]> {
  const doc = (await WishlistModel.findOne({ userId }).lean()) as unknown as { propertyIds?: string[] } | null;
  return doc?.propertyIds || [];
}
export async function setWishlist(userId: string, propertyIds: string[]): Promise<string[]> {
  await WishlistModel.findOneAndUpdate(
    { userId },
    { $set: { userId, propertyIds }, $setOnInsert: { id: uid("wl") } },
    { upsert: true, new: true }
  );
  return propertyIds;
}

/* ---------------- site content ---------------- */
export type SiteContent = typeof siteContentSeed;
export async function getSiteContent(): Promise<SiteContent> {
  const doc = (await SiteContentModel.findOne({ key: "main" }).lean()) as unknown as { data?: SiteContent } | null;
  return doc?.data || structuredClone(siteContentSeed);
}
export async function setSiteContent(v: SiteContent): Promise<SiteContent> {
  await SiteContentModel.findOneAndUpdate(
    { key: "main" },
    { $set: { key: "main", data: v } },
    { upsert: true, new: true }
  );
  return v;
}
