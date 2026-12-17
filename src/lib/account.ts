// Lifey customer account layer for the standalone (Vercel) build.
//
// Per-browser localStorage, like src/lib/api.ts: there is no backend,
// so an account, its addresses and its preferences live only in the
// browser that created them. Identity itself stays in api.ts's store
// (`lifey_db_v1`: users {id,name,email,passwordHash}, sessions
// token -> userId, password = SHA-256("lifey-user:" + password));
// this module reads/writes that same record for name, email and
// password changes — preserving every other field untouched — and
// keeps account-only data (phone, date of birth, gender, member
// since, addresses, notification preferences) in `lifey_account_v1`,
// keyed by the numeric user id, so two customers sharing one browser
// never see each other's data.
//
// Honest limits: api.ts never recorded a registration date or a phone
// number. `memberSince` is therefore stamped the first time an
// account is opened after this system shipped (exact for new
// accounts opened promptly, approximate for older ones), and phone
// starts empty until the customer saves one. No OTP, no "verified"
// badge — nothing here can actually verify a phone or an email.

import type { Order } from "./api";

const DB_KEY = "lifey_db_v1"; // owned by api.ts
const ACCOUNT_KEY = "lifey_account_v1";

export interface AccountUser {
  id: number;
  name: string;
  email: string;
}

export type AddressLabel = "Home" | "Office" | "Other";

export interface SavedAddress {
  id: string;
  label: AddressLabel;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  thana: string;
  block: string;
  road: string;
  house: string;
  flat: string;
  landmark: string;
  postal: string;
  isDefault: boolean;
}

export type AddressInput = Omit<SavedAddress, "id">;

export interface NotificationPrefs {
  email: boolean;
  sms: boolean;
  orderUpdates: boolean;
  promotional: boolean;
}

export interface AccountExtras {
  phone: string;
  dateOfBirth: string; // yyyy-mm-dd or ""
  gender: string;
  memberSince: string; // ISO
  addresses: SavedAddress[];
  notifications: NotificationPrefs;
}

interface StoredDbUser {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type RawDb = { users?: StoredDbUser[]; sessions?: Record<string, number> } & Record<string, any>;

function loadRawDb(): RawDb | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    return raw ? (JSON.parse(raw) as RawDb) : null;
  } catch {
    return null;
  }
}

function saveRawDb(db: RawDb): void {
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* storage full/blocked */
  }
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Resolve the signed-in user (with numeric id) from api.ts's session token. */
export function accountUserForToken(token: string | null | undefined): AccountUser | null {
  if (!token) return null;
  const db = loadRawDb();
  const id = db?.sessions?.[token];
  const user = db?.users?.find((u) => u.id === id);
  return user ? { id: user.id, name: user.name, email: user.email } : null;
}

function loadAll(): Record<string, AccountExtras> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(ACCOUNT_KEY) ?? "{}") as Record<string, AccountExtras>;
  } catch {
    return {};
  }
}

function saveAll(all: Record<string, AccountExtras>): void {
  try {
    window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(all));
  } catch {
    /* storage full/blocked */
  }
}

function freshExtras(): AccountExtras {
  return {
    phone: "",
    dateOfBirth: "",
    gender: "",
    memberSince: new Date().toISOString(),
    addresses: [],
    notifications: { email: true, sms: true, orderUpdates: true, promotional: false },
  };
}

/** The customer's extras, creating (and stamping member-since) on first open. */
export function getExtras(userId: number): AccountExtras {
  const all = loadAll();
  const key = String(userId);
  if (!all[key]) {
    all[key] = freshExtras();
    saveAll(all);
  }
  // Tolerate partially-shaped records from any earlier build.
  const base = freshExtras();
  return {
    ...base,
    ...all[key],
    memberSince: all[key].memberSince || base.memberSince,
    addresses: Array.isArray(all[key].addresses) ? all[key].addresses : [],
    notifications: { ...base.notifications, ...(all[key].notifications ?? {}) },
  };
}

function putExtras(userId: number, extras: AccountExtras): AccountExtras {
  const all = loadAll();
  all[String(userId)] = extras;
  saveAll(all);
  return extras;
}

// ---------- validation ----------

/** Normalise a Bangladeshi mobile to 01XXXXXXXXX, or null if invalid. */
export function normalizeBdPhone(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, "");
  const local = digits.startsWith("+880")
    ? "0" + digits.slice(4)
    : digits.startsWith("880")
      ? "0" + digits.slice(3)
      : digits;
  return /^01[3-9]\d{8}$/.test(local) ? local : null;
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

// ---------- profile / phone / password ----------

export function updatePersonalInformation(
  token: string,
  input: { name: string; email: string; dateOfBirth: string; gender: string },
): { user: AccountUser; extras: AccountExtras } {
  const me = accountUserForToken(token);
  if (!me) throw new Error("Your session has ended. Please sign in again.");
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2) throw new Error("Please enter your full name.");
  if (!isValidEmail(email)) throw new Error("Please enter a valid email address.");
  if (input.dateOfBirth) {
    const dob = new Date(input.dateOfBirth);
    if (Number.isNaN(dob.getTime()) || dob.getTime() > Date.now())
      throw new Error("Date of birth cannot be in the future.");
  }
  const db = loadRawDb();
  if (!db?.users) throw new Error("Your account could not be found on this device.");
  if (db.users.some((u) => u.id !== me.id && u.email === email))
    throw new Error("Another account on this device already uses that email.");
  const record = db.users.find((u) => u.id === me.id)!;
  record.name = name;
  record.email = email;
  saveRawDb(db);
  const extras = putExtras(me.id, {
    ...getExtras(me.id),
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
  });
  return { user: { id: me.id, name, email }, extras };
}

/** Direct save after format validation — deliberately no fake OTP. */
export function changePhone(userId: number, rawPhone: string): AccountExtras {
  const phone = normalizeBdPhone(rawPhone);
  if (!phone) throw new Error("Enter a valid Bangladeshi mobile number, e.g. 01712345678.");
  return putExtras(userId, { ...getExtras(userId), phone });
}

export async function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const me = accountUserForToken(token);
  if (!me) throw new Error("Your session has ended. Please sign in again.");
  if (newPassword.length < 6) throw new Error("New password must be at least 6 characters.");
  if (newPassword === currentPassword) throw new Error("New password must be different from the current one.");
  const db = loadRawDb();
  const record = db?.users?.find((u) => u.id === me.id);
  if (!db || !record) throw new Error("Your account could not be found on this device.");
  // Same hashing as api.ts register/login.
  if (record.passwordHash !== (await sha256(`lifey-user:${currentPassword}`)))
    throw new Error("Current password is incorrect.");
  record.passwordHash = await sha256(`lifey-user:${newPassword}`);
  saveRawDb(db);
}

// ---------- notification preferences ----------

export function setNotification(
  userId: number,
  key: keyof NotificationPrefs,
  value: boolean,
): AccountExtras {
  const extras = getExtras(userId);
  return putExtras(userId, {
    ...extras,
    notifications: { ...extras.notifications, [key]: value },
  });
}

// ---------- addresses (CRUD, exactly one default) ----------

function withSingleDefault(addresses: SavedAddress[]): SavedAddress[] {
  if (!addresses.length) return addresses;
  const first = addresses.findIndex((a) => a.isDefault);
  const keep = first === -1 ? 0 : first;
  return addresses.map((a, i) => ({ ...a, isDefault: i === keep }));
}

export function validateAddress(input: AddressInput): void {
  if (input.fullName.trim().length < 2) throw new Error("Please enter the receiver's full name.");
  if (!normalizeBdPhone(input.phone)) throw new Error("Enter a valid Bangladeshi mobile number, e.g. 01712345678.");
  if (!input.district) throw new Error("Please choose a district.");
  if (!input.thana) throw new Error("Please choose a thana / upazila.");
  if (!input.house.trim()) throw new Error("Please enter the house / holding number.");
  if (input.postal.trim() && !/^\d{4}$/.test(input.postal.trim()))
    throw new Error("Postal code should be 4 digits.");
}

export function saveAddress(
  userId: number,
  input: AddressInput,
  editingId?: string,
): AccountExtras {
  validateAddress(input);
  const extras = getExtras(userId);
  const clean: AddressInput = {
    ...input,
    fullName: input.fullName.trim(),
    phone: normalizeBdPhone(input.phone)!,
    block: input.block.trim(),
    road: input.road.trim(),
    house: input.house.trim(),
    flat: input.flat.trim(),
    landmark: input.landmark.trim(),
    postal: input.postal.trim(),
  };
  let addresses: SavedAddress[];
  if (editingId) {
    addresses = extras.addresses.map((a) => (a.id === editingId ? { ...clean, id: a.id } : a));
    if (clean.isDefault)
      addresses = addresses.map((a) => ({ ...a, isDefault: a.id === editingId }));
  } else {
    const created: SavedAddress = {
      ...clean,
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `a-${Date.now()}`,
      isDefault: clean.isDefault || extras.addresses.length === 0,
    };
    addresses = created.isDefault
      ? [...extras.addresses.map((a) => ({ ...a, isDefault: false })), created]
      : [...extras.addresses, created];
  }
  return putExtras(userId, { ...extras, addresses: withSingleDefault(addresses) });
}

export function deleteAddress(userId: number, id: string): AccountExtras {
  const extras = getExtras(userId);
  return putExtras(userId, {
    ...extras,
    addresses: withSingleDefault(extras.addresses.filter((a) => a.id !== id)),
  });
}

export function setDefaultAddress(userId: number, id: string): AccountExtras {
  const extras = getExtras(userId);
  return putExtras(userId, {
    ...extras,
    addresses: extras.addresses.map((a) => ({ ...a, isDefault: a.id === id })),
  });
}

export function defaultAddress(userId: number): SavedAddress | null {
  const list = getExtras(userId).addresses;
  return list.find((a) => a.isDefault) ?? list[0] ?? null;
}

/** One-line delivery address, e.g. for checkout prefill. */
export function formatAddress(a: SavedAddress): string {
  return [
    a.flat && `Flat ${a.flat}`,
    a.house && `House ${a.house}`,
    a.road && `Road ${a.road}`,
    a.block,
    a.thana,
    a.district,
    a.postal,
  ]
    .filter(Boolean)
    .join(", ");
}

// ---------- orders: real statuses, filters, timeline ----------
//
// api.ts only ever writes Pending / Confirmed / Shipped / Delivered /
// Cancelled (adminSetOrderStatus). The customer-facing filter row also
// shows Processing and Returned as requested: Processing is the real
// Confirmed stage (plus a literal "Processing" if admin ever adds it),
// and Returned matches only a literal "Returned" — today that is an
// honest empty result, never a fabricated order.

export const ORDER_FILTERS = [
  "All",
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

export function orderMatchesFilter(order: Order, filter: OrderFilter): boolean {
  if (filter === "All") return true;
  if (filter === "Processing") return order.status === "Confirmed" || order.status === "Processing";
  return order.status === filter;
}

/** Display name for a stored status (Confirmed reads as Processing to customers). */
export function statusLabel(status: string): string {
  return status === "Confirmed" ? "Processing" : status;
}

export const TIMELINE_STEPS = ["Pending", "Processing", "Shipped", "Delivered"] as const;

/** Index into TIMELINE_STEPS, or -1 for Cancelled / Returned / unknown. */
export function timelineIndex(status: string): number {
  if (status === "Pending") return 0;
  if (status === "Confirmed" || status === "Processing") return 1;
  if (status === "Shipped") return 2;
  if (status === "Delivered") return 3;
  return -1;
}

/** Cash on Delivery is the only payment method offered. */
export function paymentLabel(order: Order): string {
  return !order.payment || order.payment === "cod"
    ? "Cash on Delivery"
    : "Prepaid (legacy order)";
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatMonthYear(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}
