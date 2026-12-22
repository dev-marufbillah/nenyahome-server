import mongoose, { Schema } from "mongoose";

// Mongoose models mirroring the API collections. Every document carries the
// stable string `id` used by the API contracts (e.g. "p1", "bk-seed-1") so
// switching from the old in-memory arrays to MongoDB changed storage only,
// never response shapes. createdAt is stored as ISO string to match contracts.
const featureSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    category: { type: String, default: "Amenity" },
    image: String,
  },
  { _id: false }
);

const idField = { type: String, required: true, unique: true, index: true };

export const UserModel = mongoose.models.User || mongoose.model("User", new Schema({
  id: idField,
  name: String, email: { type: String, required: true, unique: true, index: true },
  role: { type: String, enum: ["admin", "manager", "customer"], default: "customer", index: true },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  image: String, contact: String, businessId: String, createdAt: String,
}));

export const BusinessModel = mongoose.models.Business || mongoose.model("Business", new Schema({
  id: idField,
  ownerId: { type: String, index: true }, name: String, description: String,
  contact: String, address: String, image: String,
}));

export const CategoryModel = mongoose.models.Category || mongoose.model("Category", new Schema({
  id: idField,
  name: { type: String, required: true, unique: true }, description: String, image: String, icon: String,
}));

export const PropertyModel = mongoose.models.Property || mongoose.model("Property", new Schema({
  id: idField,
  name: { type: String, required: true, index: true }, slug: String, description: String,
  categoryId: { type: String, index: true }, location: { type: String, index: true },
  pricePerNight: { type: Number, required: true, min: 0 }, minNights: { type: Number, default: 1 },
  maxGuests: { type: Number, default: 2 }, bedrooms: Number, bathrooms: Number, sizeSqft: Number,
  images: [String], features: [featureSchema], houseRules: String, additionalInfo: String,
  managerId: { type: String, index: true }, businessName: String,
  isPublished: { type: Boolean, default: true }, isArchived: { type: Boolean, default: false },
  featured: { type: Boolean, default: false }, blockedDates: { type: [String], default: [] }, createdAt: String,
}));

export const BookingModel = mongoose.models.Booking || mongoose.model("Booking", new Schema({
  id: idField,
  propertyId: { type: String, index: true }, customerId: { type: String, index: true },
  managerId: { type: String, index: true }, checkIn: String, checkOut: String,
  guests: Number, purpose: String, contactNumber: String, specialRequirements: String,
  pricePerNight: Number, nights: Number, total: Number, propertyName: String,
  featuresSnapshot: [featureSchema],
  status: { type: String, index: true, default: "pending" },
  paymentStatus: { type: String, index: true, default: "unpaid" },
  createdAt: String,
}));

export const PaymentModel = mongoose.models.Payment || mongoose.model("Payment", new Schema({
  id: idField,
  txnId: { type: String, required: true, unique: true, index: true },
  bookingId: { type: String, index: true }, customerId: String, managerId: { type: String, index: true },
  amountBDT: Number, amountUSDcents: Number, currency: { type: String, default: "USD" },
  method: String, status: { type: String, index: true }, gateway: String, sessionId: String,
  createdAt: String,
}));

export const ReviewModel = mongoose.models.Review || mongoose.model("Review", new Schema({
  id: idField,
  bookingId: { type: String, required: true, unique: true },
  propertyId: String, customerId: String, customerName: String, rating: Number, comment: String,
  createdAt: String,
}));

export const NotificationModel = mongoose.models.Notification || mongoose.model("Notification", new Schema({
  id: idField,
  userId: { type: String, index: true }, title: String, message: String, type: String, isRead: { type: Boolean, default: false },
  createdAt: String,
}));

export const IssueModel = mongoose.models.Issue || mongoose.model("Issue", new Schema({
  id: idField,
  bookingId: String, reporterId: String, description: String, status: { type: String, default: "open" },
  createdAt: String,
}));

export const PartnerApplicationModel = mongoose.models.PartnerApplication || mongoose.model("PartnerApplication", new Schema({
  id: idField,
  businessName: String, ownerName: String, email: String, contact: String, address: String, description: String,
  status: { type: String, default: "pending" },
  createdAt: String,
}));

export const ContactMessageModel = mongoose.models.ContactMessage || mongoose.model("ContactMessage", new Schema({
  id: idField,
  name: String, email: String, subject: String, message: String,
  createdAt: String,
}));

export const WishlistModel = mongoose.models.Wishlist || mongoose.model("Wishlist", new Schema({
  id: idField,
  userId: { type: String, required: true, unique: true }, propertyIds: [String],
}));

export const SiteContentModel = mongoose.models.SiteContent || mongoose.model("SiteContent", new Schema({
  key: { type: String, required: true, unique: true },
  data: { type: Schema.Types.Mixed, required: true },
}));
