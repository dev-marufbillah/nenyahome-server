import mongoose, { Schema } from "mongoose";

// Mongoose models mirror the API collections with indexes required by the spec:
// users, businesses, categories, properties (embedded features), bookings,
// payments (unique txnId), reviews (unique per booking), notifications,
// issues, partnerApplications, contactMessages, wishlists.
const featureSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    category: { type: String, enum: ["Interior", "Exterior", "Amenity", "Nearby"], default: "Amenity" },
    image: String,
  },
  { _id: false }
);

export const UserModel = mongoose.models.User || mongoose.model("User", new Schema({
  name: String, email: { type: String, required: true, unique: true, index: true },
  role: { type: String, enum: ["admin", "manager", "customer"], default: "customer", index: true },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  image: String, contact: String, businessId: String,
}, { timestamps: true }));

export const BusinessModel = mongoose.models.Business || mongoose.model("Business", new Schema({
  ownerId: { type: String, index: true }, name: String, description: String,
  contact: String, address: String, image: String,
}, { timestamps: true }));

export const CategoryModel = mongoose.models.Category || mongoose.model("Category", new Schema({
  name: { type: String, required: true, unique: true }, description: String, image: String, icon: String,
}, { timestamps: true }));

export const PropertyModel = mongoose.models.Property || mongoose.model("Property", new Schema({
  name: { type: String, required: true, index: true }, slug: String, description: String,
  categoryId: { type: String, index: true }, location: { type: String, index: true },
  pricePerNight: { type: Number, required: true, min: 0 }, minNights: { type: Number, default: 1 },
  maxGuests: { type: Number, default: 2 }, bedrooms: Number, bathrooms: Number, sizeSqft: Number,
  images: [String], features: [featureSchema], houseRules: String, additionalInfo: String,
  managerId: { type: String, index: true }, businessName: String,
  isPublished: { type: Boolean, default: true }, isArchived: { type: Boolean, default: false },
}, { timestamps: true }));

export const BookingModel = mongoose.models.Booking || mongoose.model("Booking", new Schema({
  propertyId: { type: String, index: true }, customerId: { type: String, index: true },
  managerId: { type: String, index: true }, checkIn: String, checkOut: String,
  guests: Number, purpose: String, contactNumber: String, specialRequirements: String,
  pricePerNight: Number, nights: Number, total: Number, propertyName: String,
  featuresSnapshot: [featureSchema],
  status: { type: String, index: true, default: "pending" },
  paymentStatus: { type: String, index: true, default: "unpaid" },
}, { timestamps: true }));

export const PaymentModel = mongoose.models.Payment || mongoose.model("Payment", new Schema({
  txnId: { type: String, required: true, unique: true, index: true },
  bookingId: { type: String, index: true }, customerId: String, managerId: { type: String, index: true },
  amountBDT: Number, amountUSDcents: Number, currency: { type: String, default: "USD" },
  method: String, status: { type: String, index: true }, gateway: String, sessionId: String,
}, { timestamps: true }));

export const ReviewModel = mongoose.models.Review || mongoose.model("Review", new Schema({
  bookingId: { type: String, required: true, unique: true },
  propertyId: String, customerId: String, customerName: String, rating: Number, comment: String,
}, { timestamps: true }));

export const NotificationModel = mongoose.models.Notification || mongoose.model("Notification", new Schema({
  userId: { type: String, index: true }, title: String, message: String, type: String, isRead: { type: Boolean, default: false },
}, { timestamps: true }));

export const IssueModel = mongoose.models.Issue || mongoose.model("Issue", new Schema({
  bookingId: String, reporterId: String, description: String, status: { type: String, default: "open" },
}, { timestamps: true }));

export const PartnerApplicationModel = mongoose.models.PartnerApplication || mongoose.model("PartnerApplication", new Schema({
  businessName: String, ownerName: String, email: String, contact: String, address: String, description: String,
  status: { type: String, default: "pending" },
}, { timestamps: true }));

export const ContactMessageModel = mongoose.models.ContactMessage || mongoose.model("ContactMessage", new Schema({
  name: String, email: String, subject: String, message: String,
}, { timestamps: true }));

export const WishlistModel = mongoose.models.Wishlist || mongoose.model("Wishlist", new Schema({
  userId: { type: String, required: true, unique: true }, propertyIds: [String],
}, { timestamps: true }));
