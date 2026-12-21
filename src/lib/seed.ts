import type { BookingRec, BusinessRec, CategoryRec, NotificationRec, PropertyRec, ReviewRec, UserRec } from "./types";

const img = (id: string, w = 1400) => "https://images.unsplash.com/" + id + "?auto=format&fit=crop&w=" + w + "&q=80";
export const U = {
  villaExterior: "photo-1613490493576-7fde63acd811",
  modernHouse: "photo-1600585154340-be6161a56a0c",
  luxuryHouse: "photo-1512917774080-9991f1c4c750",
  whiteHouse: "photo-1600596542815-ffad4c1539a9",
  duplex: "photo-1580587771525-78b9dba3b914",
  house2: "photo-1568605114967-8130f3a36994",
  house3: "photo-1605146769289-440113cc3d00",
  house4: "photo-1600047509807-ba8f99d2cdde",
  cabin: "photo-1470770841072-f978cf4d019e",
  cottage: "photo-1449157291145-7efd050a4d0e",
  living1: "photo-1600607687939-ce8a6c25118c",
  living2: "photo-1600210492486-724fe5c67fb0",
  living3: "photo-1616486338812-3dadae4b4ace",
  living4: "photo-1522708323590-d24dbb6b0267",
  living5: "photo-1493809842364-78817add7ffb",
  kitchen: "photo-1556912167-f556f1f39fdf",
  bedroom1: "photo-1505693416388-ac5ce068fe85",
  bedroom2: "photo-1540518614846-7eded433c457",
  bath1: "photo-1620626011761-996317b8d101",
  bath2: "photo-1552321554-5fefe8c9ef14",
  balcony: "photo-1600566753086-00f18fb6b3ea",
  garden: "photo-1556912167-f556f1f39fdf",
  apt1: "photo-1560448204-e02f11c3d0e2",
  apt2: "photo-1502672260266-1c1ef2d93688",
};

export const seedUsers: UserRec[] = [
  { id: "u-admin", name: "NenyaHome Admin", email: "admin@nenyahome.com", role: "admin", status: "active", contact: "+8801700000001", createdAt: "2026-01-05T09:00:00.000Z" },
  { id: "u-manager-1", name: "Arif Rahman", email: "manager@nenyahome.com", role: "manager", status: "active", contact: "+8801700000002", businessId: "b-1", createdAt: "2026-01-06T09:00:00.000Z" },
  { id: "u-manager-2", name: "Sharmin Akter", email: "manager2@nenyahome.com", role: "manager", status: "active", contact: "+8801700000003", businessId: "b-2", createdAt: "2026-01-08T09:00:00.000Z" },
  { id: "u-customer", name: "Demo Customer", email: "customer@nenyahome.com", role: "customer", status: "active", contact: "+8801700000004", createdAt: "2026-01-10T09:00:00.000Z" },
];

export const seedBusinesses: BusinessRec[] = [
  { id: "b-1", ownerId: "u-manager-1", name: "Skyline Stays Ltd", description: "Verified property manager for premium city homes and villas in Dhaka and Chattogram.", contact: "+8801700000002", address: "House 12, Road 5, Gulshan-1, Dhaka 1212", image: img(U.modernHouse, 800) },
  { id: "b-2", ownerId: "u-manager-2", name: "GreenNest Properties", description: "Family homes, cottages and duplexes across Sylhet, Khulna and Cox's Bazar.", contact: "+8801700000003", address: "Zindabazar, Sylhet 3100", image: img(U.cabin, 800) },
];

export const seedCategories: CategoryRec[] = [
  { id: "cat-apartment", name: "Apartment", description: "Smart city apartments with everything close by.", image: img(U.apt1, 900) },
  { id: "cat-villa", name: "Villa", description: "Large private villas with gardens and pools.", image: img(U.villaExterior, 900) },
  { id: "cat-duplex", name: "Duplex", description: "Two-level homes with generous living space.", image: img(U.duplex, 900) },
  { id: "cat-cottage", name: "Cottage", description: "Quiet cottages near nature and tea gardens.", image: img(U.cabin, 900) },
  { id: "cat-family", name: "Family Home", description: "Warm, practical homes built for families.", image: img(U.house2, 900) },
];

const F = {
  pool: { name: "Private plunge pool", description: "Heated outdoor pool with deck chairs.", category: "Amenity" as const, image: img(U.villaExterior, 700) },
  wifi: { name: "Fast Wi-Fi 300 Mbps", description: "Fibre internet suitable for remote work.", category: "Amenity" as const },
  sofa: { name: "Sunlit living room", description: "Floor-to-ceiling windows and a 6-seat sofa.", category: "Interior" as const, image: img(U.living1, 700) },
  kitchen: { name: "Fully equipped kitchen", description: "Oven, hob, fridge and dining for eight.", category: "Interior" as const, image: img(U.kitchen, 700) },
  garden: { name: "Private garden", description: "Landscaped garden with seating for evening tea.", category: "Exterior" as const, image: img(U.garden, 700) },
  parking: { name: "Secure parking", description: "Covered parking for two cars inside the gate.", category: "Exterior" as const },
  lake: { name: "Lake view terrace", description: "Wide terrace overlooking the water at Hatirjheel side.", category: "Nearby" as const },
  tea: { name: "Tea gardens nearby", description: "5-minute drive to rolling tea gardens and viewpoint.", category: "Nearby" as const },
  beach: { name: "400 m to the beach", description: "Short walk to the sand; sunset point nearby.", category: "Nearby" as const },
  ac: { name: "Climate control", description: "Split AC in every bedroom and the living room.", category: "Amenity" as const },
};

export const seedProperties: PropertyRec[] = [
  { id: "p1", slug: "gulshan-skyline-penthouse", name: "Gulshan Skyline Penthouse", description: "A bright penthouse above Gulshan with a wraparound balcony, marble kitchen and skyline views \u2014 made for family celebrations and corporate retreats.", categoryId: "cat-apartment", location: "Gulshan, Dhaka", pricePerNight: 18000, minNights: 2, maxGuests: 6, bedrooms: 3, bathrooms: 3, sizeSqft: 2400, images: [img(U.living1), img(U.kitchen), img(U.bedroom1), img(U.balcony)], features: [F.sofa, F.kitchen, F.wifi, F.ac, F.lake], houseRules: "No smoking indoors. Events up to 12 guests with prior notice. Check-in from 2 PM.", additionalInfo: "Caretaker on call 24/7. Grocery delivery available from nearby stores.", managerId: "u-manager-1", businessName: "Skyline Stays Ltd", isPublished: true, isArchived: false, featured: true, createdAt: "2026-02-01T09:00:00.000Z" },
  { id: "p2", slug: "uttara-lakeview-villa", name: "Uttara Lakeview Villa", description: "A modern villa by the lake in Uttara with a private pool, large garden and sunset terrace \u2014 our most loved family escape near Dhaka.", categoryId: "cat-villa", location: "Uttara, Dhaka", pricePerNight: 25000, minNights: 2, maxGuests: 10, bedrooms: 4, bathrooms: 4, sizeSqft: 4200, images: [img(U.villaExterior), img(U.living2), img(U.bedroom2), img(U.garden)], features: [F.pool, F.garden, F.parking, F.kitchen, F.wifi, F.ac], houseRules: "Pool use until 10 PM. No outdoor music after 11 PM.", additionalInfo: "Housekeeper included daily. Airport pickup can be arranged.", managerId: "u-manager-1", businessName: "Skyline Stays Ltd", isPublished: true, isArchived: false, featured: true, createdAt: "2026-02-02T09:00:00.000Z" },
  { id: "p3", slug: "banani-modern-apartment", name: "Banani Modern Apartment", description: "Compact, design-led apartment in Banani with a work corner, chef kitchen and balcony over the tree-lined street.", categoryId: "cat-apartment", location: "Banani, Dhaka", pricePerNight: 9500, minNights: 1, maxGuests: 4, bedrooms: 2, bathrooms: 2, sizeSqft: 1350, images: [img(U.apt1), img(U.living4), img(U.bath1), img(U.bedroom2)], features: [F.wifi, F.ac, F.kitchen], houseRules: "Quiet hours after 10 PM. Maximum 4 guests.", additionalInfo: "Self check-in with smart lock. Gym access included.", managerId: "u-manager-1", businessName: "Skyline Stays Ltd", isPublished: true, isArchived: false, featured: true, createdAt: "2026-02-03T09:00:00.000Z" },
  { id: "p4", slug: "sylhet-tea-garden-cottage", name: "Sylhet Tea Garden Cottage", description: "A calm cottage wrapped in tea gardens near Sreemangal road \u2014 slow mornings, bird song and verified local hospitality.", categoryId: "cat-cottage", location: "Sylhet", pricePerNight: 9000, minNights: 2, maxGuests: 5, bedrooms: 2, bathrooms: 2, sizeSqft: 1100, images: [img(U.cabin), img(U.living5), img(U.garden), img(U.bedroom1)], features: [F.tea, F.garden, F.wifi], houseRules: "Pets allowed on request. Bonfire with manager permission.", additionalInfo: "Homemade breakfast available on request. Guided tea-garden walk weekly.", managerId: "u-manager-2", businessName: "GreenNest Properties", isPublished: true, isArchived: false, featured: true, createdAt: "2026-02-04T09:00:00.000Z" },
  { id: "p5", slug: "cox-bazar-beach-family-home", name: "Cox's Bazar Beach Family Home", description: "Steps from the longest sea beach in the world: breezy family home with rooftop terrace for sunset and seafood dinners.", categoryId: "cat-family", location: "Cox's Bazar", pricePerNight: 14000, minNights: 2, maxGuests: 8, bedrooms: 3, bathrooms: 3, sizeSqft: 2100, images: [img(U.whiteHouse), img(U.living3), img(U.bath2), img(U.balcony)], features: [F.beach, F.kitchen, F.ac, F.parking], houseRules: "Rooftop gatherings until 11 PM. Beach towels provided.", additionalInfo: "Boat trips and Saint Martin tours can be arranged.", managerId: "u-manager-2", businessName: "GreenNest Properties", isPublished: true, isArchived: false, featured: true, createdAt: "2026-02-05T09:00:00.000Z" },
  { id: "p6", slug: "khulna-family-duplex", name: "Khulna Family Duplex", description: "Practical two-level duplex near Sonadanga \u2014 big living room, courtyard garden and room for a family of six or more.", categoryId: "cat-duplex", location: "Khulna", pricePerNight: 8500, minNights: 1, maxGuests: 6, bedrooms: 3, bathrooms: 2, sizeSqft: 1850, images: [img(U.duplex), img(U.living2), img(U.bedroom2), img(U.kitchen)], features: [F.garden, F.parking, F.wifi, F.ac], houseRules: "Family-friendly quiet hours apply. Cooking allowed.", additionalInfo: "Sundarbans day-trip desk in reception.", managerId: "u-manager-2", businessName: "GreenNest Properties", isPublished: true, isArchived: false, featured: false, createdAt: "2026-02-06T09:00:00.000Z" },
  { id: "p7", slug: "chattogram-hillview-villa", name: "Chattogram Hillview Villa", description: "Hill-view villa in Chattogram with infinity-edge pool terrace, open-plan living and cool sea breeze from every room.", categoryId: "cat-villa", location: "Chattogram", pricePerNight: 21000, minNights: 3, maxGuests: 8, bedrooms: 4, bathrooms: 4, sizeSqft: 3600, images: [img(U.luxuryHouse), img(U.living1), img(U.bath1), img(U.villaExterior)], features: [F.pool, F.sofa, F.kitchen, F.wifi, F.ac], houseRules: "Events by prior agreement. Pool closes 10 PM.", additionalInfo: "Chef on request for celebrations.", managerId: "u-manager-1", businessName: "Skyline Stays Ltd", isPublished: true, isArchived: false, featured: false, createdAt: "2026-02-07T09:00:00.000Z" },
  { id: "p8", slug: "rajshahi-riverside-apartment", name: "Rajshahi Riverside Apartment", description: "Sunny riverside apartment near the Padma bank \u2014 mango orchards, cycle paths and a calm base for exploring Rajshahi.", categoryId: "cat-apartment", location: "Rajshahi", pricePerNight: 7000, minNights: 1, maxGuests: 4, bedrooms: 2, bathrooms: 1, sizeSqft: 1050, images: [img(U.apt2), img(U.living4), img(U.bedroom1)], features: [F.wifi, F.ac, F.lake], houseRules: "Maximum 4 guests. No parties.", additionalInfo: "Bicycles available free of charge.", managerId: "u-manager-2", businessName: "GreenNest Properties", isPublished: true, isArchived: false, featured: false, createdAt: "2026-02-08T09:00:00.000Z" },
  { id: "p9", slug: "barishal-canal-side-family-home", name: "Barishal Canal-Side Family Home", description: "A canal-side family home in Barishal with veranda breakfasts, boat views and warm southern hospitality.", categoryId: "cat-family", location: "Barishal", pricePerNight: 11000, minNights: 2, maxGuests: 7, bedrooms: 3, bathrooms: 2, sizeSqft: 1950, images: [img(U.house3), img(U.living3), img(U.garden)], features: [F.garden, F.kitchen, F.parking], houseRules: "Early check-in on request. Veranda furniture stays outside.", additionalInfo: "Boat ride to floating market can be arranged.", managerId: "u-manager-2", businessName: "GreenNest Properties", isPublished: true, isArchived: false, featured: false, createdAt: "2026-02-09T09:00:00.000Z" },
];

export const seedReviews: ReviewRec[] = [
  { id: "r1", bookingId: "bk-seed-2", propertyId: "p2", customerId: "u-customer", customerName: "Demo Customer", rating: 5, comment: "The villa looked exactly like the tour. Pool, garden and lake sunset \u2014 perfect family weekend.", createdAt: "2026-03-02T10:00:00.000Z" },
  { id: "r2", bookingId: "bk-seed-1", propertyId: "p4", customerId: "u-customer", customerName: "Demo Customer", rating: 5, comment: "Woke up inside a tea garden. Transparent fixed price, no surprises at all.", createdAt: "2026-02-20T10:00:00.000Z" },
  { id: "r3", bookingId: "bk-seed-3", propertyId: "p1", customerId: "u-customer", customerName: "Demo Customer", rating: 4, comment: "Skyline balcony at night is unforgettable. Manager replied to every request quickly.", createdAt: "2026-03-10T10:00:00.000Z" },
];

const past = (daysAgo: number, nights: number) => {
  const ci = new Date(Date.now() - daysAgo * 86400000);
  const co = new Date(ci.getTime() + nights * 86400000);
  return { checkIn: ci.toISOString().slice(0, 10), checkOut: co.toISOString().slice(0, 10) };
};
function seedBooking(id: string, propertyId: string, status: BookingRec["status"], paymentStatus: BookingRec["paymentStatus"], daysAgo: number, nights: number, guests: number, purpose: string): BookingRec {
  const p = seedProperties.find((x) => x.id === propertyId)!;
  const { checkIn, checkOut } = past(daysAgo, nights);
  return {
    id, propertyId, customerId: "u-customer", managerId: p.managerId,
    checkIn, checkOut, guests, purpose, contactNumber: "+8801700000004",
    specialRequirements: "Late check-in please.",
    pricePerNight: p.pricePerNight, nights, total: p.pricePerNight * nights,
    propertyName: p.name, featuresSnapshot: p.features, status, paymentStatus,
    createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
  };
}
export const seedBookings: BookingRec[] = [
  seedBooking("bk-seed-1", "p4", "completed", "paid", 40, 3, 5, "family holiday"),
  seedBooking("bk-seed-2", "p2", "completed", "paid", 35, 2, 7, "celebration"),
  seedBooking("bk-seed-3", "p1", "completed", "unpaid", 20, 2, 4, "corporate retreat"),
  seedBooking("bk-seed-4", "p3", "pending", "unpaid", 1, 2, 3, "family holiday"),
  seedBooking("bk-seed-5", "p5", "confirmed", "unpaid", 5, 3, 6, "family holiday"),
  seedBooking("bk-seed-6", "p6", "completed", "paid", 60, 4, 6, "other"),
];

export const seedNotifications: NotificationRec[] = [
  { id: "n1", userId: "u-customer", title: "Payment received", message: "Payment for Sylhet Tea Garden Cottage confirmed. Thank you!", type: "payment", isRead: false, createdAt: "2026-03-02T10:00:00.000Z" },
  { id: "n2", userId: "u-manager-1", title: "New booking request", message: "A customer requested Banani Modern Apartment.", type: "booking_created", isRead: false, createdAt: "2026-03-04T10:00:00.000Z" },
  { id: "n3", userId: "u-customer", title: "Booking confirmed", message: "Cox's Bazar Beach Family Home is confirmed for your dates.", type: "booking_confirmed", isRead: false, createdAt: "2026-03-05T10:00:00.000Z" },
];

export const siteContentSeed = {
  heroImage: img(U.villaExterior, 2000),
  heroBadgeCount: "+300",
  heroStat: "274",
  tourStages: [
    { key: "exterior", label: "Exterior", title: "Arrive at the house", text: "A wide view of the home you will stay in.", image: img(U.luxuryHouse, 1800), marker: { x: 50, y: 55 }, focus: "the front facade and entrance path" },
    { key: "living", label: "Living", title: "Sunlit living room", text: "Sofas, warm light and windows that frame the garden.", image: img(U.living1, 1800), marker: { x: 45, y: 60 }, focus: "the sofa and large windows" },
    { key: "kitchen", label: "Kitchen", title: "Kitchen & dining", text: "Cook together in a fully equipped kitchen built for eight.", image: img(U.kitchen, 1800), marker: { x: 55, y: 55 }, focus: "the kitchen island and dining table" },
    { key: "bedroom", label: "Bedroom", title: "Quiet bedrooms", text: "Crisp linen, blackout curtains and space to truly rest.", image: img(U.bedroom1, 1800), marker: { x: 50, y: 55 }, focus: "the made bed and bedside lamps" },
    { key: "bathroom", label: "Bathroom", title: "Spa-like bathrooms", text: "Rain showers, warm tiles and fluffy towels waiting.", image: img(U.bath1, 1800), marker: { x: 50, y: 50 }, focus: "the rain shower and vanity" },
    { key: "balcony", label: "Balcony", title: "Balcony with a view", text: "Morning tea above the neighbourhood, sunset on request.", image: img(U.balcony, 1800), marker: { x: 55, y: 45 }, focus: "the balcony railing and the view beyond" },
    { key: "nearby", label: "Nearby", title: "The neighbourhood", text: "Gardens, caf\u00e9s and quiet streets \u2014 verified by our partners.", image: img(U.garden, 1800), marker: { x: 45, y: 55 }, focus: "the garden path and nearby greenery" },
  ],
  bookPages: [
    { title: "Our story", text: "NenyaHome began with a simple frustration: beautiful homes in Bangladesh were hard to find, harder to trust, and pricing was never clear.", image: img(U.modernHouse, 1200) },
    { title: "Our promise", text: "Every partner is verified. Every price is fixed upfront. You pay only after your stay is completed \u2014 never before.", image: img(U.living3, 1200) },
    { title: "How a stay works", text: "Explore, submit dates and guests, get an instant server-calculated total, and watch your stay move from Confirmed to Completed.", image: img(U.kitchen, 1200) },
    { title: "Verified partners", text: "Managers like Skyline Stays and GreenNest are checked by our admin team before their first listing goes live.", image: img(U.house2, 1200) },
    { title: "Transparent pricing", text: "Total = price per night \u00d7 nights. No negotiation, no hidden quotation games, no advance payment surprises.", image: img(U.bedroom2, 1200) },
    { title: "Meet the places", text: "From Gulshan penthouses to tea-garden cottages in Sylhet \u2014 274+ stays and counting, each with its own real photos.", image: img(U.cabin, 1200) },
  ],
};
