export type Role = "admin" | "manager" | "customer";
export type BookingStatus =
  | "pending" | "rejected" | "cancelled" | "confirmed"
  | "preparation" | "in_progress" | "completed";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "refunded";

export interface UserRec {
  id: string; name: string; email: string; role: Role; status: "active" | "inactive";
  image?: string; contact?: string; businessId?: string; createdAt: string;
}
export interface BusinessRec {
  id: string; ownerId: string; name: string; description: string;
  contact: string; address: string; image?: string;
}
export interface CategoryRec { id: string; name: string; description: string; image: string; icon?: string }
export interface FeatureRec { name: string; description: string; category: "Interior" | "Exterior" | "Amenity" | "Nearby"; image?: string }
export interface PropertyRec {
  id: string; slug: string; name: string; description: string; categoryId: string;
  location: string; pricePerNight: number; minNights: number; maxGuests: number;
  bedrooms: number; bathrooms: number; sizeSqft: number; images: string[];
  features: FeatureRec[]; houseRules: string; additionalInfo: string;
  managerId: string; businessName: string; isPublished: boolean; isArchived: boolean;
  featured?: boolean; createdAt: string;
  blockedDates?: string[];
}
export interface BookingRec {
  id: string; propertyId: string; customerId: string; managerId: string;
  checkIn: string; checkOut: string; guests: number; purpose: string;
  contactNumber: string; specialRequirements?: string;
  pricePerNight: number; nights: number; total: number;
  propertyName: string; featuresSnapshot: FeatureRec[];
  status: BookingStatus; paymentStatus: PaymentStatus; createdAt: string;
}
export interface PaymentRec {
  id: string; txnId: string; bookingId: string; customerId: string; managerId: string;
  amountBDT: number; amountUSDcents: number; currency: "USD"; method: string;
  status: PaymentStatus | "failed"; gateway: string; sessionId?: string; createdAt: string;
}
export interface ReviewRec { id: string; bookingId: string; propertyId: string; customerId: string; customerName: string; rating: number; comment: string; createdAt: string }
export interface NotificationRec { id: string; userId: string; title: string; message: string; type: string; isRead: boolean; createdAt: string }
export interface IssueRec { id: string; bookingId: string; reporterId: string; description: string; status: "open" | "resolved"; createdAt: string }
export interface PartnerApplicationRec { id: string; businessName: string; ownerName: string; email: string; contact: string; address: string; description: string; status: "pending" | "approved" | "rejected"; createdAt: string }
export interface ContactMessageRec { id: string; name: string; email: string; subject: string; message: string; createdAt: string }

export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ["confirmed", "rejected", "cancelled"],
  confirmed: ["preparation", "cancelled"],
  preparation: ["in_progress", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  rejected: [],
  cancelled: [],
};
export const BDT_PER_USD = Number(process.env.BDT_PER_USD || 120);
export const bdtToUsdCents = (bdt: number) => Math.round((bdt / BDT_PER_USD) * 100);
