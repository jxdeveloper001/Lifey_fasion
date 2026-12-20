// Lifey store data layer for the standalone (Vercel) build.
//
// This is the ONLY part that differs from the Lifey Space app: there the
// 35 actions run on the Space server (server/src/actions.ts) against a
// database; here there is no external database and no environment
// variables, so the same 35 actions — exact names, argument shapes,
// return shapes, error messages and handler behaviour, ported line by
// line from the Space server — run against the visitor's browser
// localStorage (`lifey_db_v1`). The catalog seed is the Space CATALOG
// verbatim (src/lifey/catalog.ts). That means each browser has its own
// store state (accounts, orders, admin edits are per-browser, not
// cross-device); swap this module for real API calls when a backend is
// added. Prices are whole Taka (BDT), validated from the products table
// at order time. Checkout is Cash on Delivery only.
//
// One deliberate difference, forced by having no server: in the Space,
// adminSetupPin is owner-gated by the platform (ctx.viewer). Here the
// first-run PIN setup is per browser — whoever opens admin first in a
// given browser creates that browser's PIN. The UI is identical.
//
// Migration: browsers that already used the previous standalone build
// keep their `lifey_db_v1` users, sessions, carts, wishlists, orders,
// subscribers, admin PIN and product edits/stock. On first load the
// stored rows are normalised to the Space row shapes (sizes string,
// featured 0/1) and the old `lifey_account_v1` extras (phone, date of
// birth, gender, member since, notification preferences, saved
// addresses) are folded into the user/address tables. Nothing is
// discarded; missing catalog products are inserted by slug exactly
// like seedCatalog, never overwriting existing rows.

import { CATALOG } from "./catalog";

// ---------- output shapes (the Space server's Zod response schemas) ----------

interface ProductOut {
  id: number;
  slug: string;
  name: string;
  category: string;
  audience: string;
  price: number;
  compareAt: number | null;
  imageKey: string;
  description: string;
  sizes: string[];
  stock: number;
  featured: boolean;
}

interface ProfileOut {
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  emailNotifications: boolean;
  smsNotifications: boolean;
  orderNotifications: boolean;
  promotionalNotifications: boolean;
  memberSince: string;
}

interface AddressOut {
  id: number;
  label: string;
  addressType: string;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  area: string;
  street: string;
  block: string;
  road: string;
  house: string;
  flat: string;
  landmark: string;
  postalCode: string;
  isDefault: boolean;
}

interface CartLineOut {
  id: number;
  productId: number;
  name: string;
  imageKey: string;
  size: string;
  qty: number;
  price: number;
  stock: number;
}

interface OrderOut {
  id: number;
  number: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  payment: string;
  subtotal: number;
  delivery: number;
  total: number;
  status: string;
  createdAt: string;
  items: Array<{
    productId: number;
    name: string;
    imageKey: string | null;
    size: string;
    qty: number;
    price: number;
  }>;
}

interface Identity {
  sessionToken?: string;
  guestId: string;
}

// ---------- stored rows (the Space server's table shapes) ----------

interface ProductRow {
  id: number;
  slug: string;
  name: string;
  category: string;
  audience: string;
  price: number;
  compareAt: number | null;
  imageKey: string;
  description: string;
  sizes: string; // comma-separated
  stock: number;
  featured: number; // 1 = Best Seller on the homepage
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  dateOfBirth: string; // YYYY-MM-DD, empty when not set
  gender: string;
  emailNotifications: number;
  smsNotifications: number;
  orderNotifications: number;
  promotionalNotifications: number;
  createdAt: string; // ISO
}

interface AddressRow {
  id: number;
  userId: number;
  label: string;
  addressType: string;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  area: string;
  street: string;
  block: string;
  road: string;
  house: string;
  flat: string;
  landmark: string;
  postalCode: string;
  isDefault: number;
}

interface CartRow {
  id: number;
  productId: number;
  size: string;
  qty: number;
}

interface OrderRow extends Omit<OrderOut, "items"> {
  idemKey: string | null;
  userId: number | null;
  guestId: string | null;
  items: Array<{ productId: number; name: string; size: string; qty: number; price: number }>;
}

interface Db {
  products: ProductRow[];
  users: UserRow[];
  addresses: AddressRow[];
  sessions: Record<string, number>; // token -> userId
  carts: Record<string, CartRow[]>; // ownerKey -> rows
  wishlists: Record<string, number[]>; // ownerKey -> productIds
  orders: OrderRow[];
  subscribers: string[];
  adminPinHash: string | null;
  nextProductId: number;
  nextUserId: number;
  nextAddressId: number;
  nextCartLineId: number;
  nextOrderId: number;
}

const DB_KEY = "lifey_db_v1";
const LEGACY_ACCOUNT_KEY = "lifey_account_v1";

function seedDb(): Db {
  return {
    products: CATALOG.map((p, i) => ({ id: i + 1, ...p })),
    users: [],
    addresses: [],
    sessions: {},
    carts: {},
    wishlists: {},
    orders: [],
    subscribers: [],
    adminPinHash: null,
    nextProductId: CATALOG.length + 1,
    nextUserId: 1,
    nextAddressId: 1,
    nextCartLineId: 1,
    nextOrderId: 1,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// Normalise a previous-standalone `lifey_db_v1` (and its
// `lifey_account_v1` extras) to the Space row shapes, in place.
function migrate(raw: any): Db {
  const db = raw as Db;
  db.addresses = db.addresses ?? [];
  db.nextAddressId = db.nextAddressId ?? 1;
  for (const p of db.products as any[]) {
    if (Array.isArray(p.sizes)) p.sizes = p.sizes.join(",");
    if (typeof p.featured === "boolean") p.featured = p.featured ? 1 : 0;
  }
  let extras: Record<string, any> = {};
  try {
    extras = JSON.parse(window.localStorage.getItem(LEGACY_ACCOUNT_KEY) ?? "{}");
  } catch {
    extras = {};
  }
  for (const u of db.users as any[]) {
    if (u.createdAt) continue; // already migrated
    const x = extras[String(u.id)];
    u.phone = x?.phone ?? "";
    u.dateOfBirth = x?.dateOfBirth ?? "";
    u.gender = x?.gender ?? "";
    u.emailNotifications = (x?.notifications?.email ?? true) ? 1 : 0;
    u.smsNotifications = (x?.notifications?.sms ?? true) ? 1 : 0;
    u.orderNotifications = (x?.notifications?.orderUpdates ?? true) ? 1 : 0;
    u.promotionalNotifications = (x?.notifications?.promotional ?? false) ? 1 : 0;
    u.createdAt = x?.memberSince ?? new Date().toISOString();
    for (const a of x?.addresses ?? []) {
      db.addresses.push({
        id: db.nextAddressId++,
        userId: u.id,
        label: a.label ?? "Home",
        addressType: "shipping",
        fullName: a.fullName ?? "",
        phone: a.phone ?? "",
        division: a.division ?? "",
        district: a.district ?? "",
        area: a.thana ?? "",
        street: composeStreet(a),
        block: a.block ?? "",
        road: a.road ?? "",
        house: a.house ?? "",
        flat: a.flat ?? "",
        landmark: a.landmark ?? "",
        postalCode: a.postal ?? "",
        isDefault: a.isDefault ? 1 : 0,
      });
    }
  }
  return db;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function loadDb(): Db {
  if (typeof window === "undefined") return seedDb();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) {
      const db = seedDb();
      saveDb(db);
      return db;
    }
    const db = migrate(JSON.parse(raw));
    // The Space seeds its database once via seedCatalog; here the same
    // insert-missing-by-slug step runs on load so a browser seeded
    // earlier picks up catalog additions, never overwriting existing
    // products, prices or stock.
    for (const p of db.products) {
      if (p.name === "Premium Polo") p.name = "Premium Polo T-Shirt";
    }
    const have = new Set(db.products.map((p) => p.slug));
    for (const p of CATALOG) {
      if (!have.has(p.slug)) db.products.push({ id: db.nextProductId++, ...p });
    }
    return db;
  } catch {
    return seedDb();
  }
}

function saveDb(db: Db): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Storage full/blocked: keep the in-memory result for this call.
  }
}

// ---------- helpers (verbatim from the Space server) ----------

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

function toProduct(row: ProductRow): ProductOut {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    audience: row.audience,
    price: row.price,
    compareAt: row.compareAt,
    imageKey: row.imageKey,
    description: row.description,
    sizes: row.sizes.split(",").map((s) => s.trim()).filter(Boolean),
    stock: row.stock,
    featured: row.featured === 1,
  };
}

// SQLite's default BINARY collation for ORDER BY name.
function byName(a: { name: string }, b: { name: string }): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

function userForToken(db: Db, token?: string): UserRow | null {
  if (!token) return null;
  const userId = db.sessions[token];
  if (userId === undefined) return null;
  return db.users.find((u) => u.id === userId) ?? null;
}

function ownerKey(db: Db, args: Identity): string {
  const user = userForToken(db, args.sessionToken);
  return user ? `u:${user.id}` : `g:${args.guestId}`;
}

// ---------- customer account (dashboard) ----------

function toProfile(user: UserRow): ProfileOut {
  return {
    name: user.name,
    email: user.email,
    phone: user.phone,
    dateOfBirth: user.dateOfBirth,
    gender: user.gender,
    emailNotifications: user.emailNotifications === 1,
    smsNotifications: user.smsNotifications === 1,
    orderNotifications: user.orderNotifications === 1,
    promotionalNotifications: user.promotionalNotifications === 1,
    memberSince: user.createdAt,
  };
}

function requireUser(db: Db, token: string): UserRow {
  const user = userForToken(db, token);
  if (!user) throw new Error("Please sign in to continue.");
  return user;
}

function toAddress(row: AddressRow): AddressOut {
  return {
    id: row.id,
    label: row.label,
    addressType: row.addressType,
    fullName: row.fullName,
    phone: row.phone,
    division: row.division,
    district: row.district,
    area: row.area,
    street: row.street,
    block: row.block,
    road: row.road,
    house: row.house,
    flat: row.flat,
    landmark: row.landmark,
    postalCode: row.postalCode,
    isDefault: row.isDefault === 1,
  };
}

// Compose the display address line from its structured parts, in the
// usual Bangladesh order. Short codes get their keyword ("12" ->
// "House 12", "5" -> "Road 5", "C" -> "Block C", "4B" -> "Flat 4B");
// anything fuller ("Section 10", "Bashundhara R/A, Block C",
// "Tajmahal Road", a legacy full line in `house`) is kept as typed.
function composeStreet(parts: { block: string; road: string; house: string; flat: string }): string {
  const line: string[] = [];
  const house = parts.house.trim();
  if (house) line.push(/^\d/.test(house) && house.length <= 8 ? `House ${house}` : house);
  const road = parts.road.trim();
  if (road) line.push(/^\d+[a-z]?(\/\d+)?$/i.test(road) ? `Road ${road}` : road);
  const block = parts.block.trim();
  if (block) line.push(block.length <= 3 ? `Block ${block}` : block);
  const flat = parts.flat.trim();
  if (flat) line.push(flat.length <= 6 && !/^(flat|apartment)\b/i.test(flat) ? `Flat ${flat}` : flat);
  return line.join(", ");
}

function listUserAddresses(db: Db, userId: number): AddressOut[] {
  return db.addresses
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.isDefault - a.isDefault || a.id - b.id)
    .map(toAddress);
}

function loadCart(db: Db, owner: string): CartLineOut[] {
  const rows = [...(db.carts[owner] ?? [])].sort((a, b) => a.id - b.id);
  if (!rows.length) return [];
  const byId = new Map(db.products.map((p) => [p.id, p]));
  return rows.flatMap((row) => {
    const product = byId.get(row.productId);
    if (!product) return [];
    return [{
      id: row.id,
      productId: row.productId,
      name: product.name,
      imageKey: product.imageKey,
      size: row.size,
      qty: row.qty,
      price: product.price,
      stock: product.stock,
    }];
  });
}

function loadOrders(db: Db, rows: OrderRow[]): OrderOut[] {
  const sorted = [...rows].sort((a, b) => b.id - a.id);
  // Product photos for the order card thumbnails (null if a product was
  // removed from the catalog after the order was placed).
  const imageKeyById = new Map(db.products.map((p) => [p.id, p.imageKey]));
  return sorted.map((row) => ({
    id: row.id,
    number: row.number,
    name: row.name,
    phone: row.phone,
    address: row.address,
    city: row.city,
    payment: row.payment,
    subtotal: row.subtotal,
    delivery: row.delivery,
    total: row.total,
    status: row.status,
    createdAt: row.createdAt,
    items: row.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      imageKey: imageKeyById.get(i.productId) ?? null,
      size: i.size,
      qty: i.qty,
      price: i.price,
    })),
  }));
}

// No default PIN exists. Until the first-run setup (adminSetupPin), no
// PIN is configured and every admin action refuses.
async function requireAdmin(db: Db, pin: string): Promise<void> {
  const expected = db.adminPinHash;
  if (!expected) throw new Error("Admin is not set up yet. Please create an admin PIN first.");
  const given = await sha256(`lifey-admin:${pin}`);
  if (given !== expected) throw new Error("Wrong admin PIN.");
}

// Adopt the guest cart/wishlist into the account (the Space server
// re-keys the rows; same here).
function adoptGuest(db: Db, userId: number, guestId: string): void {
  const guest = `g:${guestId}`;
  const owner = `u:${userId}`;
  if (db.carts[guest]?.length) {
    db.carts[owner] = [...(db.carts[owner] ?? []), ...db.carts[guest]];
    delete db.carts[guest];
  }
  if (db.wishlists[guest]?.length) {
    db.wishlists[owner] = [...(db.wishlists[owner] ?? []), ...db.wishlists[guest]];
    delete db.wishlists[guest];
  }
}

// ---------- actions (all 35, ported from the Space server handlers) ----------

export const api = {
  async seedCatalog(_args: Record<string, never>): Promise<{ seeded: boolean; count: number }> {
    const db = loadDb();
    // One-time fix-up: the reference names this product "Premium Polo T-Shirt".
    for (const p of db.products) {
      if (p.name === "Premium Polo") p.name = "Premium Polo T-Shirt";
    }
    const have = new Set(db.products.map((p) => p.slug));
    const missing = CATALOG.filter((p) => !have.has(p.slug));
    if (!missing.length) {
      saveDb(db);
      return { seeded: false, count: db.products.length };
    }
    for (const p of missing) db.products.push({ id: db.nextProductId++, ...p });
    saveDb(db);
    return { seeded: true, count: db.products.length };
  },

  async listProducts(args: {
    category?: string;
    audience?: "men" | "women" | "kids";
    query?: string;
  }): Promise<{ products: ProductOut[] }> {
    const db = loadDb();
    const rows = [...db.products].sort((a, b) => b.featured - a.featured || byName(a, b));
    const q = args.query?.trim().toLowerCase();
    return {
      products: rows
        .filter((r) => !args.category || r.category === args.category)
        .filter((r) => !args.audience || r.audience === args.audience)
        .filter((r) => !q || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
        .map(toProduct),
    };
  },

  async getProduct(args: { slug: string }): Promise<{ product: ProductOut | null; related: ProductOut[] }> {
    const db = loadDb();
    const row = db.products.find((p) => p.slug === args.slug);
    if (!row) return { product: null, related: [] };
    const all = [...db.products];
    // Suggestions for the product page: pieces like this one come
    // first (same category and audience, then same category, then
    // the same audience), best sellers float up inside each band,
    // and a close price breaks ties. Out-of-stock pieces sink to
    // the end. A full shelf of twenty, never the product itself.
    const score = (r: (typeof all)[number]) => {
      let s = 0;
      if (r.category === row.category && r.audience === row.audience) s += 100;
      else if (r.category === row.category) s += 60;
      else if (r.audience === row.audience) s += 30;
      if (r.featured) s += 12;
      s += Math.max(0, 10 - Math.abs(r.price - row.price) / 200);
      if (r.stock <= 0) s -= 200;
      return s;
    };
    const related = all
      .filter((r) => r.id !== row.id)
      .sort((a, b) => score(b) - score(a) || a.id - b.id)
      .slice(0, 20);
    return { product: toProduct(row), related: related.map(toProduct) };
  },

  async register(args: {
    name: string;
    email: string;
    password: string;
    guestId: string;
  }): Promise<{ token: string; name: string; email: string }> {
    const db = loadDb();
    const email = args.email.trim().toLowerCase();
    const existing = db.users.find((u) => u.email === email);
    if (existing) throw new Error("An account with this email already exists. Please sign in.");
    const user: UserRow = {
      id: db.nextUserId++,
      name: args.name.trim(),
      email,
      phone: "",
      passwordHash: await sha256(`lifey-user:${args.password}`),
      dateOfBirth: "",
      gender: "",
      emailNotifications: 1,
      smsNotifications: 1,
      orderNotifications: 1,
      promotionalNotifications: 0,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    const token = newToken();
    db.sessions[token] = user.id;
    // Adopt the guest cart/wishlist into the new account.
    adoptGuest(db, user.id, args.guestId);
    saveDb(db);
    return { token, name: user.name, email: user.email };
  },

  async login(args: {
    email: string;
    password: string;
    guestId: string;
  }): Promise<{ token: string; name: string; email: string }> {
    const db = loadDb();
    const user = db.users.find((u) => u.email === args.email.trim().toLowerCase());
    if (!user || user.passwordHash !== (await sha256(`lifey-user:${args.password}`))) {
      throw new Error("Email or password is incorrect.");
    }
    const token = newToken();
    db.sessions[token] = user.id;
    adoptGuest(db, user.id, args.guestId);
    saveDb(db);
    return { token, name: user.name, email: user.email };
  },

  async me(args: { sessionToken: string }): Promise<{ user: ProfileOut | null }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    return { user: user ? toProfile(user) : null };
  },

  async getAccountProfile(args: {
    sessionToken: string;
  }): Promise<{ profile: ProfileOut; addresses: AddressOut[] }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    return { profile: toProfile(user), addresses: listUserAddresses(db, user.id) };
  },

  async updateProfile(args: {
    sessionToken: string;
    name: string;
    email: string;
    dateOfBirth: string;
    gender: string;
  }): Promise<{ profile: ProfileOut }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    const name = args.name.trim();
    const email = args.email.trim().toLowerCase();
    const dateOfBirth = args.dateOfBirth.trim();
    const gender = args.gender.trim();
    if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      throw new Error("Please enter a valid date of birth.");
    }
    if (email !== user.email) {
      const existing = db.users.find((u) => u.email === email);
      if (existing) throw new Error("Another account already uses this email address.");
    }
    Object.assign(user, { name, email, dateOfBirth, gender });
    saveDb(db);
    return { profile: toProfile(user) };
  },

  async changePhone(args: { sessionToken: string; phone: string }): Promise<{ profile: ProfileOut }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    const phone = args.phone.trim();
    if (phone.replace(/\D/g, "").length < 6) {
      throw new Error("Please enter a valid phone number.");
    }
    user.phone = phone;
    saveDb(db);
    return { profile: toProfile(user) };
  },

  async changePassword(args: {
    sessionToken: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: true }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    if (user.passwordHash !== (await sha256(`lifey-user:${args.currentPassword}`))) {
      throw new Error("Your current password is incorrect.");
    }
    if (args.newPassword === args.currentPassword) {
      throw new Error("Please choose a different new password.");
    }
    user.passwordHash = await sha256(`lifey-user:${args.newPassword}`);
    for (const [token, userId] of Object.entries(db.sessions)) {
      if (userId === user.id && token !== args.sessionToken) delete db.sessions[token];
    }
    saveDb(db);
    return { ok: true };
  },

  async updateNotificationPrefs(args: {
    sessionToken: string;
    emailNotifications: boolean;
    smsNotifications: boolean;
    orderNotifications: boolean;
    promotionalNotifications: boolean;
  }): Promise<{ profile: ProfileOut }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    user.emailNotifications = args.emailNotifications ? 1 : 0;
    user.smsNotifications = args.smsNotifications ? 1 : 0;
    user.orderNotifications = args.orderNotifications ? 1 : 0;
    user.promotionalNotifications = args.promotionalNotifications ? 1 : 0;
    saveDb(db);
    return { profile: toProfile(user) };
  },

  async signOutOtherSessions(args: { sessionToken: string }): Promise<{ ok: true; signedOut: number }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    let signedOut = 0;
    for (const [token, userId] of Object.entries(db.sessions)) {
      if (userId === user.id && token !== args.sessionToken) {
        delete db.sessions[token];
        signedOut += 1;
      }
    }
    saveDb(db);
    return { ok: true, signedOut };
  },

  async listAddresses(args: { sessionToken: string }): Promise<{ addresses: AddressOut[] }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    return { addresses: listUserAddresses(db, user.id) };
  },

  async saveAddress(args: {
    sessionToken: string;
    id?: number;
    label: string;
    addressType: "shipping" | "billing";
    fullName: string;
    phone: string;
    division: string;
    district: string;
    area: string;
    street: string;
    block: string;
    road: string;
    house: string;
    flat: string;
    landmark: string;
    postalCode: string;
    isDefault: boolean;
  }): Promise<{ addresses: AddressOut[] }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    const existing = db.addresses.filter((a) => a.userId === user.id);
    const parts = {
      block: args.block.trim(),
      road: args.road.trim(),
      house: args.house.trim(),
      flat: args.flat.trim(),
    };
    const values = {
      label: args.label.trim(),
      addressType: args.addressType,
      fullName: args.fullName.trim(),
      phone: args.phone.trim(),
      division: args.division.trim(),
      district: args.district.trim(),
      area: args.area.trim(),
      // The composed line is authoritative when structured parts are
      // given, so the card/checkout line always matches the parts.
      street: composeStreet(parts) || args.street.trim(),
      ...parts,
      landmark: args.landmark.trim(),
      postalCode: args.postalCode.trim(),
      // The first saved address is always the default.
      isDefault: args.isDefault || existing.length === 0 ? 1 : 0,
    };
    let savedId: number;
    if (args.id) {
      const mine = existing.find((a) => a.id === args.id);
      if (!mine) throw new Error("That address could not be found.");
      savedId = mine.id;
      // Keep the default flag unless this save explicitly sets it.
      Object.assign(mine, { ...values, isDefault: args.isDefault ? 1 : mine.isDefault });
    } else {
      const inserted: AddressRow = { id: db.nextAddressId++, userId: user.id, ...values };
      db.addresses.push(inserted);
      savedId = inserted.id;
    }
    if (values.isDefault === 1) {
      for (const a of db.addresses) {
        if (a.userId === user.id && a.id !== savedId && a.isDefault === 1) a.isDefault = 0;
      }
    }
    saveDb(db);
    return { addresses: listUserAddresses(db, user.id) };
  },

  async deleteAddress(args: { sessionToken: string; id: number }): Promise<{ addresses: AddressOut[] }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    const mine = db.addresses.find((a) => a.id === args.id && a.userId === user.id);
    if (!mine) throw new Error("That address could not be found.");
    db.addresses = db.addresses.filter((a) => a.id !== mine.id);
    if (mine.isDefault === 1) {
      const rest = db.addresses.filter((a) => a.userId === user.id).sort((a, b) => a.id - b.id);
      const next = rest[0];
      if (next) next.isDefault = 1;
    }
    saveDb(db);
    return { addresses: listUserAddresses(db, user.id) };
  },

  async setDefaultAddress(args: { sessionToken: string; id: number }): Promise<{ addresses: AddressOut[] }> {
    const db = loadDb();
    const user = requireUser(db, args.sessionToken);
    const mine = db.addresses.find((a) => a.id === args.id && a.userId === user.id);
    if (!mine) throw new Error("That address could not be found.");
    for (const a of db.addresses) if (a.userId === user.id) a.isDefault = 0;
    mine.isDefault = 1;
    saveDb(db);
    return { addresses: listUserAddresses(db, user.id) };
  },

  async getOrderDetails(args: Identity & { orderId: number }): Promise<{ order: OrderOut | null }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    const row = db.orders.find((o) => o.id === args.orderId);
    if (!row) return { order: null };
    const mine = user ? row.userId === user.id : row.guestId === args.guestId;
    if (!mine) return { order: null };
    const orders = loadOrders(db, [row]);
    return { order: orders[0] ?? null };
  },

  async logout(args: { sessionToken: string }): Promise<{ ok: true }> {
    const db = loadDb();
    delete db.sessions[args.sessionToken];
    saveDb(db);
    return { ok: true };
  },

  async getCart(args: Identity): Promise<{ lines: CartLineOut[] }> {
    const db = loadDb();
    return { lines: loadCart(db, ownerKey(db, args)) };
  },

  async addToCart(args: Identity & {
    productId: number;
    size: string;
    qty?: number;
  }): Promise<{ lines: CartLineOut[] }> {
    const db = loadDb();
    const qty = args.qty ?? 1;
    const product = db.products.find((p) => p.id === args.productId);
    if (!product) throw new Error("That product is no longer available.");
    if (product.stock <= 0) throw new Error("This product is out of stock.");
    if (!product.sizes.split(",").includes(args.size)) throw new Error("Please choose a valid size.");
    const owner = ownerKey(db, args);
    const rows = (db.carts[owner] ??= []);
    const existing = rows.find((r) => r.productId === args.productId && r.size === args.size);
    if (existing) {
      existing.qty = Math.min(existing.qty + qty, product.stock);
    } else {
      rows.push({ id: db.nextCartLineId++, productId: args.productId, size: args.size, qty: Math.min(qty, product.stock) });
    }
    saveDb(db);
    return { lines: loadCart(db, owner) };
  },

  async updateCartLine(args: Identity & {
    lineId: number;
    qty: number;
  }): Promise<{ lines: CartLineOut[] }> {
    const db = loadDb();
    const owner = ownerKey(db, args);
    const rows = db.carts[owner] ?? [];
    const line = rows.find((r) => r.id === args.lineId);
    if (!line) throw new Error("That cart line is gone.");
    if (args.qty === 0) {
      db.carts[owner] = rows.filter((r) => r.id !== line.id);
    } else {
      const product = db.products.find((p) => p.id === line.productId);
      line.qty = Math.min(args.qty, product?.stock ?? args.qty);
    }
    saveDb(db);
    return { lines: loadCart(db, owner) };
  },

  async getWishlist(args: Identity): Promise<{ products: ProductOut[] }> {
    const db = loadDb();
    const owner = ownerKey(db, args);
    const ids = db.wishlists[owner] ?? [];
    if (!ids.length) return { products: [] };
    return { products: db.products.filter((p) => ids.includes(p.id)).map(toProduct) };
  },

  async toggleWishlist(args: Identity & {
    productId: number;
  }): Promise<{ saved: boolean; productIds: number[] }> {
    const db = loadDb();
    const owner = ownerKey(db, args);
    const rows = (db.wishlists[owner] ??= []);
    const index = rows.indexOf(args.productId);
    let saved: boolean;
    if (index >= 0) {
      rows.splice(index, 1);
      saved = false;
    } else {
      rows.push(args.productId);
      saved = true;
    }
    saveDb(db);
    return { saved, productIds: [...rows] };
  },

  async placeOrder(args: Identity & {
    name: string;
    phone: string;
    address: string;
    city: string;
    payment?: "cod";
    clientOrderKey: string;
  }): Promise<{ number: string; total: number }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    const owner = user ? `u:${user.id}` : `g:${args.guestId}`;
    const dupe = db.orders.find((o) => o.idemKey === args.clientOrderKey);
    if (dupe) return { number: dupe.number, total: dupe.total };
    const lines = loadCart(db, owner);
    if (!lines.length) throw new Error("Your cart is empty.");
    for (const line of lines) {
      if (line.qty > line.stock) throw new Error(`Only ${line.stock} left of ${line.name}. Please lower the quantity.`);
    }
    const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    const delivery = subtotal >= 2000 ? 0 : 60;
    const number = `LF-${1001 + db.orders.length}`;
    const order: OrderRow = {
      id: db.nextOrderId++,
      number,
      idemKey: args.clientOrderKey,
      userId: user?.id ?? null,
      guestId: user ? null : args.guestId,
      name: args.name.trim(),
      phone: args.phone.trim(),
      address: args.address.trim(),
      city: args.city.trim(),
      payment: args.payment ?? "cod",
      subtotal,
      delivery,
      total: subtotal + delivery,
      status: "Pending",
      createdAt: new Date().toISOString(),
      items: lines.map((l) => ({ productId: l.productId, name: l.name, size: l.size, qty: l.qty, price: l.price })),
    };
    db.orders.push(order);
    for (const l of lines) {
      const product = db.products.find((p) => p.id === l.productId);
      if (product) product.stock = l.stock - l.qty;
    }
    delete db.carts[owner];
    saveDb(db);
    return { number: order.number, total: order.total };
  },

  async myOrders(args: Identity): Promise<{ orders: OrderOut[] }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    const orders = user
      ? loadOrders(db, db.orders.filter((o) => o.userId === user.id))
      : loadOrders(db, db.orders.filter((o) => o.guestId === args.guestId));
    return { orders };
  },

  async trackOrder(args: { number: string; phone: string }): Promise<{ order: OrderOut | null }> {
    const db = loadDb();
    const row = db.orders.find((o) => o.number === args.number.trim().toUpperCase());
    if (!row || row.phone !== args.phone.trim()) return { order: null };
    const orders = loadOrders(db, [row]);
    return { order: orders[0] ?? null };
  },

  async subscribe(args: { email: string }): Promise<{ ok: true }> {
    const db = loadDb();
    const email = args.email.trim().toLowerCase();
    if (!db.subscribers.includes(email)) db.subscribers.push(email);
    saveDb(db);
    return { ok: true };
  },

  // ---------- admin (PIN-gated) ----------

  async adminStatus(_args: Record<string, never>): Promise<{ configured: boolean }> {
    const db = loadDb();
    return { configured: db.adminPinHash !== null };
  },

  async adminSetupPin(args: { newPin: string }): Promise<{ ok: true }> {
    // Standalone note: in the Space only the platform-verified owner may
    // claim the PIN. With no server there is no platform identity, so
    // first-run setup is per browser (see the module header). The
    // already-configured refusal is exactly the Space server's.
    const db = loadDb();
    if (db.adminPinHash !== null) {
      throw new Error("An admin PIN is already set. Sign in and change it in Admin Settings instead.");
    }
    db.adminPinHash = await sha256(`lifey-admin:${args.newPin}`);
    saveDb(db);
    return { ok: true };
  },

  async adminVerifyPin(args: { pin: string }): Promise<{ ok: true }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    return { ok: true };
  },

  async adminOverview(args: { pin: string }): Promise<{
    products: ProductOut[];
    orders: OrderOut[];
    stats: { productCount: number; orderCount: number; revenue: number; lowStock: number };
  }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    const rows = [...db.products].sort(byName);
    const orders = loadOrders(db, db.orders); // all rows
    return {
      products: rows.map(toProduct),
      orders,
      stats: {
        productCount: rows.length,
        orderCount: db.orders.length,
        revenue: db.orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + o.total, 0),
        lowStock: rows.filter((r) => r.stock <= 5).length,
      },
    };
  },

  async adminSaveProduct(args: {
    pin: string;
    id?: number;
    name: string;
    category: string;
    audience: "men" | "women" | "kids";
    price: number;
    compareAt?: number | null;
    imageKey: string;
    description?: string;
    sizes: string;
    stock: number;
    featured?: boolean;
  }): Promise<{ product: ProductOut }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    const name = args.name.trim();
    const values = {
      name,
      category: args.category.trim(),
      audience: args.audience,
      price: args.price,
      compareAt: args.compareAt ? args.compareAt : null,
      imageKey: args.imageKey.trim(),
      description: (args.description ?? "").trim(),
      sizes: args.sizes.trim(),
      stock: args.stock,
      featured: args.featured ? 1 : 0,
    };
    if (args.id) {
      const row = db.products.find((p) => p.id === args.id);
      if (!row) throw new Error("Product not found.");
      Object.assign(row, values);
      saveDb(db);
      return { product: toProduct(row) };
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36);
    const row: ProductRow = { id: db.nextProductId++, slug, ...values };
    db.products.push(row);
    saveDb(db);
    return { product: toProduct(row) };
  },

  async adminDeleteProduct(args: { pin: string; id: number }): Promise<{ ok: true }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    db.products = db.products.filter((p) => p.id !== args.id);
    saveDb(db);
    return { ok: true };
  },

  async adminSetOrderStatus(args: {
    pin: string;
    orderId: number;
    status: "Pending" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled";
  }): Promise<{ ok: true }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    const order = db.orders.find((o) => o.id === args.orderId);
    if (!order) throw new Error("Order not found.");
    if (args.status === "Cancelled" && order.status !== "Cancelled") {
      for (const item of order.items) {
        const product = db.products.find((p) => p.id === item.productId);
        if (product) product.stock = product.stock + item.qty;
      }
    }
    order.status = args.status;
    saveDb(db);
    return { ok: true };
  },

  async adminChangePin(args: { pin: string; newPin: string }): Promise<{ ok: true }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    db.adminPinHash = await sha256(`lifey-admin:${args.newPin}`);
    saveDb(db);
    return { ok: true };
  },
};

// The Space SDK's convenience types, same meaning here:
//
//     import { api, type ApiResponse } from "./api";
//     type Product = ApiResponse<typeof api, "listProducts">["products"][number];
export type ApiResponse<T, K extends keyof T> =
  T[K] extends (...args: never[]) => Promise<infer R> ? R : never;
export type ApiRequest<T, K extends keyof T> =
  T[K] extends (args: infer A) => Promise<unknown> ? A : never;
