// Form input limits, derived from the Lifey Space server's Zod request
// schemas (server/src/actions.ts).
//
// In the Space, App.tsx gets these from the SDK macro
// `actionFields<typeof Actions>()`, which reads every action's request
// schema at build time and emits, per field, the HTML input props that
// schema implies: `name`, `type` where the schema names one (email /
// number), `required` when the schema cannot accept an empty value
// (a minimum length, an email, a required number — not for max-only
// strings like date of birth or landmark, which the schema allows
// empty), `minLength` / `maxLength` for strings and `min` / `max` /
// `step` for integers. The standalone build has no macro, so the same
// table is written out here, field by field from those schemas; if a
// schema limit ever changes in the Space, change it here too.
//
// `Actions` mirrors the Space server's action map type so App.tsx can
// keep its exact `actionFields<typeof Actions>()` line.

import type { api } from "./api";

export declare const Actions: typeof api;

export interface FieldProps {
  name: string;
  type?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
}

// z.string() with the schema's .min()/.max() (either may be absent).
function str(name: string, min?: number, max?: number): FieldProps {
  return {
    name,
    ...(min !== undefined && min >= 1 ? { required: true, minLength: min } : {}),
    ...(max !== undefined ? { maxLength: max } : {}),
  };
}

// z.string().trim().email().max(120)
function email(name: string): FieldProps {
  return { name, type: "email", required: true, maxLength: 120 };
}

// z.number().int() with the schema's .min()/.max(); `required` is off
// only for optional/nullable/defaulted numbers.
function int(name: string, min?: number, max?: number, required = true): FieldProps {
  return {
    name,
    type: "number",
    ...(required ? { required: true } : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    step: 1,
  };
}

// identity = z.object({ sessionToken: z.string().max(200).optional(),
//                       guestId: z.string().min(8).max(80) })
const identity = {
  sessionToken: str("sessionToken", undefined, 200),
  guestId: str("guestId", 8, 80),
};
const sessionToken = str("sessionToken", 1, 200);
const pin = str("pin", 4, 12);

const FIELDS = {
  seedCatalog: {},
  listProducts: {
    category: str("category", undefined, 40),
    audience: { name: "audience" } as FieldProps,
    query: str("query", undefined, 80),
  },
  getProduct: { slug: str("slug", 1, 80) },
  register: {
    name: str("name", 2, 60),
    email: email("email"),
    password: str("password", 6, 72),
    guestId: identity.guestId,
  },
  login: {
    email: email("email"),
    password: str("password", 1, 72),
    guestId: identity.guestId,
  },
  me: { sessionToken: str("sessionToken", undefined, 200) },
  getAccountProfile: { sessionToken },
  updateProfile: {
    sessionToken,
    name: str("name", 2, 60),
    email: email("email"),
    dateOfBirth: str("dateOfBirth", undefined, 10),
    gender: str("gender", undefined, 30),
  },
  changePhone: { sessionToken, phone: str("phone", 6, 20) },
  changePassword: {
    sessionToken,
    currentPassword: str("currentPassword", 1, 72),
    newPassword: str("newPassword", 6, 72),
  },
  updateNotificationPrefs: {
    sessionToken,
    emailNotifications: { name: "emailNotifications", type: "checkbox" } as FieldProps,
    smsNotifications: { name: "smsNotifications", type: "checkbox" } as FieldProps,
    orderNotifications: { name: "orderNotifications", type: "checkbox" } as FieldProps,
    promotionalNotifications: { name: "promotionalNotifications", type: "checkbox" } as FieldProps,
  },
  signOutOtherSessions: { sessionToken },
  listAddresses: { sessionToken },
  saveAddress: {
    sessionToken,
    id: int("id", 1, undefined, false),
    label: str("label", 1, 30),
    addressType: { name: "addressType", required: true } as FieldProps,
    fullName: str("fullName", 2, 60),
    phone: str("phone", 6, 20),
    division: str("division", 2, 40),
    district: str("district", 2, 60),
    area: str("area", 2, 80),
    street: str("street", 5, 300),
    block: str("block", undefined, 60),
    road: str("road", undefined, 60),
    house: str("house", 1, 120),
    flat: str("flat", undefined, 40),
    landmark: str("landmark", undefined, 120),
    postalCode: str("postalCode", undefined, 10),
    isDefault: { name: "isDefault", type: "checkbox" } as FieldProps,
  },
  deleteAddress: { sessionToken, id: int("id", 1) },
  setDefaultAddress: { sessionToken, id: int("id", 1) },
  getOrderDetails: { ...identity, orderId: int("orderId", 1) },
  logout: { sessionToken: str("sessionToken", undefined, 200) },
  getCart: { ...identity },
  addToCart: {
    ...identity,
    productId: int("productId", 1),
    size: str("size", 1, 10),
    qty: int("qty", 1, 10, false),
  },
  updateCartLine: { ...identity, lineId: int("lineId", 1), qty: int("qty", 0, 50) },
  getWishlist: { ...identity },
  toggleWishlist: { ...identity, productId: int("productId", 1) },
  placeOrder: {
    ...identity,
    name: str("name", 2, 60),
    phone: str("phone", 6, 20),
    address: str("address", 8, 300),
    city: str("city", 2, 60),
    payment: { name: "payment" } as FieldProps,
    clientOrderKey: str("clientOrderKey", 8, 80),
  },
  myOrders: { ...identity },
  trackOrder: { number: str("number", 3, 20), phone: str("phone", 6, 20) },
  subscribe: { email: email("email") },
  adminStatus: {},
  adminSetupPin: { newPin: str("newPin", 6, 12) },
  adminVerifyPin: { pin },
  adminOverview: { pin },
  adminSaveProduct: {
    pin,
    id: int("id", 1, undefined, false),
    name: str("name", 2, 80),
    category: str("category", 2, 40),
    audience: { name: "audience", required: true } as FieldProps,
    price: int("price", 1, 1000000),
    compareAt: int("compareAt", 0, 1000000, false),
    imageKey: str("imageKey", 1, 60),
    description: str("description", undefined, 600),
    sizes: str("sizes", 1, 60),
    stock: int("stock", 0, 100000),
    featured: { name: "featured", type: "checkbox" } as FieldProps,
  },
  adminDeleteProduct: { pin, id: int("id", 1) },
  adminSetOrderStatus: {
    pin,
    orderId: int("orderId", 1),
    status: { name: "status", required: true } as FieldProps,
  },
  adminChangePin: { pin, newPin: str("newPin", 4, 12) },
};

export function actionFields<T = typeof Actions>(): typeof FIELDS {
  void (null as T | null);
  return FIELDS;
}
