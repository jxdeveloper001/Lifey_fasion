// Lifey store data layer for the standalone (Vercel) build.
//
// There is no external database and no environment variables: the
// catalog is seeded in code (src/lib/catalog.ts) and all mutable state
// — cart, wishlist, accounts, orders, admin product edits/stock, the
// admin PIN and newsletter signups — lives in the visitor's browser
// localStorage. That means each browser has its own store state; swap
// this module for real API calls when a backend is added. The method
// shapes and error messages mirror the original server actions.

import { CATALOG } from "./catalog";

export interface Product {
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

export interface CartLine {
  id: number;
  productId: number;
  name: string;
  imageKey: string;
  size: string;
  qty: number;
  price: number;
  stock: number;
}

export interface Order {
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
  items: Array<{ productId: number; name: string; imageKey?: string; size: string; qty: number; price: number }>;
}

interface StoredUser {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
}

interface StoredCartRow {
  id: number;
  productId: number;
  size: string;
  qty: number;
}

interface StoredOrder extends Order {
  idemKey: string | null;
  userId: number | null;
  guestId: string | null;
}

interface Db {
  products: Product[];
  users: StoredUser[];
  sessions: Record<string, number>; // token -> userId
  carts: Record<string, StoredCartRow[]>; // ownerKey -> rows
  wishlists: Record<string, number[]>; // ownerKey -> productIds
  orders: StoredOrder[];
  subscribers: string[];
  adminPinHash: string | null;
  nextProductId: number;
  nextUserId: number;
  nextCartLineId: number;
  nextOrderId: number;
}

const DB_KEY = "lifey_db_v1";

function seedDb(): Db {
  const products: Product[] = CATALOG.map((p, i) => ({
    id: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    audience: p.audience,
    price: p.price,
    compareAt: p.compareAt,
    imageKey: p.imageKey,
    description: p.description,
    sizes: p.sizes.split(",").map((s) => s.trim()).filter(Boolean),
    stock: p.stock,
    featured: p.featured === 1,
  }));
  return {
    products,
    users: [],
    sessions: {},
    carts: {},
    wishlists: {},
    orders: [],
    subscribers: [],
    adminPinHash: null,
    nextProductId: products.length + 1,
    nextUserId: 1,
    nextCartLineId: 1,
    nextOrderId: 1,
  };
}

function loadDb(): Db {
  if (typeof window === "undefined") return seedDb();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) {
      const db = seedDb();
      saveDb(db);
      return db;
    }
    const db = JSON.parse(raw) as Db;
    // Insert any catalog products added since this browser was seeded;
    // never overwrite existing products, prices or stock.
    const have = new Set(db.products.map((p) => p.slug));
    for (const p of CATALOG) {
      if (!have.has(p.slug)) {
        db.products.push({
          id: db.nextProductId++,
          slug: p.slug,
          name: p.name,
          category: p.category,
          audience: p.audience,
          price: p.price,
          compareAt: p.compareAt,
          imageKey: p.imageKey,
          description: p.description,
          sizes: p.sizes.split(",").map((s) => s.trim()).filter(Boolean),
          stock: p.stock,
          featured: p.featured === 1,
        });
      }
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

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

interface Identity {
  sessionToken?: string;
  guestId: string;
}

function userForToken(db: Db, token?: string): StoredUser | null {
  if (!token) return null;
  const userId = db.sessions[token];
  if (!userId) return null;
  return db.users.find((u) => u.id === userId) ?? null;
}

function ownerKey(db: Db, args: Identity): string {
  const user = userForToken(db, args.sessionToken);
  return user ? `u:${user.id}` : `g:${args.guestId}`;
}

function loadCart(db: Db, owner: string): CartLine[] {
  const rows = db.carts[owner] ?? [];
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

function toOrder(db: Db, order: StoredOrder): Order {
  const { idemKey: _idemKey, userId: _userId, guestId: _guestId, ...rest } = order;
  // Orders placed before imageKey was stored still get their product
  // photo, resolved from the catalog by productId.
  return {
    ...rest,
    items: rest.items.map((item) => ({
      ...item,
      imageKey: item.imageKey ?? db.products.find((p) => p.id === item.productId)?.imageKey,
    })),
  };
}

async function requireAdmin(db: Db, pin: string): Promise<void> {
  if (!db.adminPinHash) throw new Error("Admin is not set up yet. Please create an admin PIN first.");
  const given = await sha256(`lifey-admin:${pin}`);
  if (given !== db.adminPinHash) throw new Error("Wrong admin PIN.");
}

function adoptGuestState(db: Db, guestId: string, userId: number): void {
  const guestKey = `g:${guestId}`;
  const userKey = `u:${userId}`;
  if (db.carts[guestKey]?.length) {
    db.carts[userKey] = [...(db.carts[userKey] ?? []), ...db.carts[guestKey]];
    delete db.carts[guestKey];
  }
  if (db.wishlists[guestKey]?.length) {
    db.wishlists[userKey] = Array.from(new Set([...(db.wishlists[userKey] ?? []), ...db.wishlists[guestKey]]));
    delete db.wishlists[guestKey];
  }
}

export const api = {
  async listProducts(args: { category?: string; audience?: "men" | "women" | "kids"; query?: string } = {}): Promise<{ products: Product[] }> {
    const db = loadDb();
    const q = args.query?.trim().toLowerCase();
    const products = [...db.products]
      .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
      .filter((r) => !args.category || r.category === args.category)
      .filter((r) => !args.audience || r.audience === args.audience)
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q));
    return { products };
  },

  async getProduct(args: { slug: string }): Promise<{ product: Product | null; related: Product[] }> {
    const db = loadDb();
    const product = db.products.find((p) => p.slug === args.slug) ?? null;
    if (!product) return { product: null, related: [] };
    const related = db.products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4);
    return { product, related };
  },

  async register(args: { name: string; email: string; password: string; guestId: string }): Promise<{ token: string; name: string; email: string }> {
    const db = loadDb();
    const email = args.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      throw new Error("An account with this email already exists. Please sign in.");
    }
    const user: StoredUser = {
      id: db.nextUserId++,
      name: args.name.trim(),
      email,
      passwordHash: await sha256(`lifey-user:${args.password}`),
    };
    db.users.push(user);
    const token = newToken();
    db.sessions[token] = user.id;
    adoptGuestState(db, args.guestId, user.id);
    saveDb(db);
    return { token, name: user.name, email: user.email };
  },

  async login(args: { email: string; password: string; guestId: string }): Promise<{ token: string; name: string; email: string }> {
    const db = loadDb();
    const user = db.users.find((u) => u.email === args.email.trim().toLowerCase());
    if (!user || user.passwordHash !== (await sha256(`lifey-user:${args.password}`))) {
      throw new Error("Email or password is incorrect.");
    }
    const token = newToken();
    db.sessions[token] = user.id;
    adoptGuestState(db, args.guestId, user.id);
    saveDb(db);
    return { token, name: user.name, email: user.email };
  },

  async me(args: { sessionToken: string }): Promise<{ user: { name: string; email: string } | null }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    return { user: user ? { name: user.name, email: user.email } : null };
  },

  async logout(args: { sessionToken: string }): Promise<{ ok: true }> {
    const db = loadDb();
    delete db.sessions[args.sessionToken];
    saveDb(db);
    return { ok: true };
  },

  async getCart(args: Identity): Promise<{ lines: CartLine[] }> {
    const db = loadDb();
    return { lines: loadCart(db, ownerKey(db, args)) };
  },

  async addToCart(args: Identity & { productId: number; size: string; qty?: number }): Promise<{ lines: CartLine[] }> {
    const db = loadDb();
    const product = db.products.find((p) => p.id === args.productId);
    if (!product) throw new Error("That product is no longer available.");
    if (product.stock <= 0) throw new Error("This product is out of stock.");
    if (!product.sizes.includes(args.size)) throw new Error("Please choose a valid size.");
    const qty = args.qty ?? 1;
    const owner = ownerKey(db, args);
    const rows = db.carts[owner] ?? (db.carts[owner] = []);
    const existing = rows.find((r) => r.productId === args.productId && r.size === args.size);
    if (existing) {
      existing.qty = Math.min(existing.qty + qty, product.stock);
    } else {
      rows.push({ id: db.nextCartLineId++, productId: args.productId, size: args.size, qty: Math.min(qty, product.stock) });
    }
    saveDb(db);
    return { lines: loadCart(db, owner) };
  },

  async updateCartLine(args: Identity & { lineId: number; qty: number }): Promise<{ lines: CartLine[] }> {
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

  async getWishlist(args: Identity): Promise<{ products: Product[] }> {
    const db = loadDb();
    const ids = db.wishlists[ownerKey(db, args)] ?? [];
    return { products: db.products.filter((p) => ids.includes(p.id)) };
  },

  async toggleWishlist(args: Identity & { productId: number }): Promise<{ saved: boolean; productIds: number[] }> {
    const db = loadDb();
    const owner = ownerKey(db, args);
    const ids = db.wishlists[owner] ?? (db.wishlists[owner] = []);
    let saved: boolean;
    if (ids.includes(args.productId)) {
      db.wishlists[owner] = ids.filter((id) => id !== args.productId);
      saved = false;
    } else {
      ids.push(args.productId);
      saved = true;
    }
    saveDb(db);
    return { saved, productIds: db.wishlists[owner] ?? [] };
  },

  async placeOrder(
    args: Identity & {
      name: string;
      phone: string;
      address: string;
      city: string;
      payment?: "cod" | "bkash";
      clientOrderKey: string;
    },
  ): Promise<{ number: string; total: number }> {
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
    const order: StoredOrder = {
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
      items: lines.map((l) => ({ productId: l.productId, name: l.name, imageKey: l.imageKey, size: l.size, qty: l.qty, price: l.price })),
    };
    db.orders.push(order);
    for (const line of lines) {
      const product = db.products.find((p) => p.id === line.productId);
      if (product) product.stock = line.stock - line.qty;
    }
    delete db.carts[owner];
    saveDb(db);
    return { number: order.number, total: order.total };
  },

  async myOrders(args: Identity): Promise<{ orders: Order[] }> {
    const db = loadDb();
    const user = userForToken(db, args.sessionToken);
    const orders = db.orders
      .filter((o) => (user ? o.userId === user.id : o.guestId === args.guestId))
      .sort((a, b) => b.id - a.id)
      .map((o) => toOrder(db, o));
    return { orders };
  },

  async trackOrder(args: { number: string; phone: string }): Promise<{ order: Order | null }> {
    const db = loadDb();
    const row = db.orders.find((o) => o.number === args.number.trim().toUpperCase());
    if (!row || row.phone !== args.phone.trim()) return { order: null };
    return { order: toOrder(db, row) };
  },

  async subscribe(args: { email: string }): Promise<{ ok: true }> {
    const db = loadDb();
    const email = args.email.trim().toLowerCase();
    if (!db.subscribers.includes(email)) db.subscribers.push(email);
    saveDb(db);
    return { ok: true };
  },

  // ---------- admin (PIN-gated, stored in this browser) ----------

  async adminStatus(_args: Record<string, never> = {}): Promise<{ configured: boolean }> {
    const db = loadDb();
    return { configured: db.adminPinHash !== null };
  },

  async adminSetupPin(args: { newPin: string }): Promise<{ ok: true }> {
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
    products: Product[];
    orders: Order[];
    stats: { productCount: number; orderCount: number; revenue: number; lowStock: number };
  }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    const products = [...db.products].sort((a, b) => a.name.localeCompare(b.name));
    const orders = [...db.orders].sort((a, b) => b.id - a.id).map((o) => toOrder(db, o));
    return {
      products,
      orders,
      stats: {
        productCount: db.products.length,
        orderCount: db.orders.length,
        revenue: db.orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + o.total, 0),
        lowStock: db.products.filter((p) => p.stock <= 5).length,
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
  }): Promise<{ product: Product }> {
    const db = loadDb();
    await requireAdmin(db, args.pin);
    const values = {
      name: args.name.trim(),
      category: args.category.trim(),
      audience: args.audience,
      price: args.price,
      compareAt: args.compareAt ? args.compareAt : null,
      imageKey: args.imageKey.trim(),
      description: (args.description ?? "").trim(),
      sizes: args.sizes.split(",").map((s) => s.trim()).filter(Boolean),
      stock: args.stock,
      featured: args.featured ?? false,
    };
    if (args.id) {
      const product = db.products.find((p) => p.id === args.id);
      if (!product) throw new Error("Product not found.");
      Object.assign(product, values);
      saveDb(db);
      return { product };
    }
    const slug =
      args.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") +
      "-" +
      Date.now().toString(36);
    const product: Product = { id: db.nextProductId++, slug, ...values };
    db.products.push(product);
    saveDb(db);
    return { product };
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
        if (product) product.stock += item.qty;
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
