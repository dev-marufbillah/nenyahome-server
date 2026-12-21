import { seedBookings, seedBusinesses, seedCategories, seedNotifications, seedProperties, seedReviews, seedUsers, siteContentSeed } from "./seed";
import type { BookingRec, BusinessRec, CategoryRec, ContactMessageRec, IssueRec, NotificationRec, PartnerApplicationRec, PaymentRec, PropertyRec, ReviewRec, UserRec } from "./types";

// In-memory store seeded at boot. When MONGODB_URI is provided the mongoose
// connection (lib/db + models/) is established for the Better Auth adapter
// collections; this store remains the deterministic local/demo data layer so
// the API always answers even before Atlas is configured. Swap functions here
// for mongoose queries in production without changing route contracts.
export const users: UserRec[] = [...seedUsers];
export const businesses: BusinessRec[] = [...seedBusinesses];
export const categories: CategoryRec[] = [...seedCategories];
export const properties: PropertyRec[] = [...seedProperties];
export const bookings: BookingRec[] = [...seedBookings];
export const reviews: ReviewRec[] = [...seedReviews];
export const notifications: NotificationRec[] = [...seedNotifications];
export let payments: PaymentRec[] = [
  { id: "pay-seed-1", txnId: "txn_seed_1", bookingId: "bk-seed-1", customerId: "u-customer", managerId: "u-manager-2", amountBDT: 27000, amountUSDcents: Math.round(27000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-02-20T11:00:00.000Z" },
  { id: "pay-seed-2", txnId: "txn_seed_2", bookingId: "bk-seed-2", customerId: "u-customer", managerId: "u-manager-1", amountBDT: 50000, amountUSDcents: Math.round(50000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-03-02T11:00:00.000Z" },
  { id: "pay-seed-3", txnId: "txn_seed_3", bookingId: "bk-seed-6", customerId: "u-customer", managerId: "u-manager-2", amountBDT: 34000, amountUSDcents: Math.round(34000 / 120 * 100), currency: "USD", method: "card", status: "paid", gateway: "stripe-test", createdAt: "2026-01-25T11:00:00.000Z" },
];
export const issues: IssueRec[] = [];
export const partnerApplications: PartnerApplicationRec[] = [
  { id: "pa-seed-1", businessName: "Padma River Stays", ownerName: "Tanvir Hasan", email: "tanvir@example.com", contact: "+8801700000099", address: "Rajshahi Sadar", description: "Six riverside apartments, fully furnished.", status: "pending", createdAt: "2026-03-01T09:00:00.000Z" },
];
export const contactMessages: ContactMessageRec[] = [];
export const wishlists = new Map<string, string[]>();
export let siteContent: typeof siteContentSeed = structuredClone(siteContentSeed);
export const setSiteContent = (v: typeof siteContentSeed) => { siteContent = v; };

export const addPayment = (p: PaymentRec) => { payments.push(p); };
export const uid = (prefix: string) =>
  prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
export const nowIso = () => new Date().toISOString();

export function notify(userId: string, title: string, message: string, type: string) {
  notifications.unshift({ id: uid("ntf"), userId, title, message, type, isRead: false, createdAt: nowIso() });
}
export const userById = (id?: string) => users.find((u) => u.id === id);
export const propertyById = (id?: string) => properties.find((p) => p.id === id);
export function bookingHasActiveReviews(bookingId: string) { return reviews.some((r) => r.bookingId === bookingId); }
