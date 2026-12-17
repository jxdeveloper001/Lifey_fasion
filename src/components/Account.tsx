"use client";

// Lifey customer account — dashboard, orders, addresses, profile,
// settings and order tracking for the standalone build. Everything is
// real per-browser localStorage data (src/lib/api.ts + src/lib/account.ts):
// no demo orders, no fake OTP, no "verified" badges, Cash on Delivery only.
//
// INTEGRATION (LifeyApp.tsx keeps StoreCtx/useStore unexported, so this
// page takes explicit props — see AccountPageProps below):
//
//   import { AccountPage, TrackOrderPage } from "./Account";
//   {route.name === "account" && (
//     <AccountPage
//       user={store.user} token={store.token} guestId={store.guest}
//       onShop={() => store.go({ name: "shop" })}
//       onLogin={() => store.go({ name: "login" })}
//       onLoggedOut={() => { store.setSession(null, null); store.go({ name: "home" }); }}
//       onUserChange={(u) => store.setSession(store.token, u)}
//       toast={store.toast}
//       onWishlist={() => store.go({ name: "wishlist" })}
//       onBag={() => store.go({ name: "cart" })}
//     />
//   )}
//   {route.name === "track" && <TrackOrderPage onShop={() => store.go({ name: "shop" })} />}
//
// Notes: AccountPage calls api.logout itself, then onLoggedOut().
// onUserChange must keep the SAME token (setSession(token, user) also
// invalidates queries, which is wanted after a name/email edit).
// Must render inside the existing QueryClientProvider (it uses
// react-query with the same ["orders"|"cart"|"wishlist", identity]
// keys as LifeyApp). Styling reuses globals.css variables, .font-display
// (Playfair), .reveal/.fade-in/.drawer-in and the sort shutter classes
// (.sort-shutter-in/out, .sort-option-in) — no CSS changes needed.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, Briefcase, Calendar, Check, ChevronDown, Clock,
  Home, LayoutDashboard, LogOut, Mail, MapPin, Menu, Package, Pencil,
  Phone, Plus, Search, Settings as SettingsIcon, ShieldCheck, ShoppingBag,
  Star, Trash2, Truck, User, X,
} from "lucide-react";
import { api, type Order } from "../lib/api";
import { cardPhoto } from "../lib/images";
import { BD_DISTRICTS, blockSuggestions, districtByName } from "../lib/bd-areas";
import {
  ORDER_FILTERS, TIMELINE_STEPS, accountUserForToken, changePassword,
  changePhone, deleteAddress, formatAddress, formatDate, formatMonthYear,
  getExtras, normalizeBdPhone, orderMatchesFilter, paymentLabel, saveAddress,
  setDefaultAddress, setNotification, statusLabel, timelineIndex,
  updatePersonalInformation,
  type AccountExtras, type AccountUser, type AddressInput, type AddressLabel,
  type NotificationPrefs, type OrderFilter, type SavedAddress,
} from "../lib/account";

export type AccountSection = "dashboard" | "orders" | "addresses" | "profile" | "settings" | "track";

export interface AccountPageProps {
  user: { name: string; email: string } | null;
  token: string | null;
  guestId: string;
  onShop: () => void;
  onLogin: () => void;
  /** Called after api.logout succeeds: clear the session and go home. */
  onLoggedOut: () => void;
  /** Keep the header in sync after a name/email edit (same token). */
  onUserChange?: (user: { name: string; email: string }) => void;
  toast?: (msg: string) => void;
  /** Optional: dashboard Saved / Bag stats (fall back to onShop). */
  onWishlist?: () => void;
  onBag?: () => void;
  initialSection?: AccountSection;
}

const BLACK = "#1d1a16";
const CREAM = "#f8f3ec";
const inputCls =
  "w-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[#1d1a16]";
const labelCls = "mb-1.5 block text-[12px] font-semibold tracking-[0.14em]";
const kickerCls = "text-[10px] font-medium tracking-[0.3em] text-[var(--dim)]";
const blackBtn =
  "flex items-center justify-center gap-2 bg-[#1d1a16] px-7 py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] transition-opacity disabled:opacity-40";

function taka(n: number): string {
  return `৳${n.toLocaleString("en-IN")}`;
}
function errText(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}
function initial(name: string): string {
  return (name.trim()[0] ?? "L").toUpperCase();
}

function Diamond() {
  return (
    <span className="flex items-center gap-2" aria-hidden="true">
      <span className="h-px w-8 bg-[#d8c9ae]" />
      <span className="h-1.5 w-1.5 rotate-45 bg-[#a68a64]" />
      <span className="h-px w-8 bg-[#d8c9ae]" />
    </span>
  );
}

function SectionTitle({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div>
      <p className={kickerCls}>{kicker}</p>
      <h2 className="font-display mt-1.5 text-[26px] leading-tight font-medium md:text-[32px]">{title}</h2>
      <div className="mt-3"><Diamond /></div>
      {sub && <p className="mt-3 max-w-xl text-sm text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

// ---------- custom shutter dropdown (never a native <select>) ----------

export interface ShutterGroup { heading?: string; options: string[] }

/**
 * Lifey-themed searchable dropdown: the panel unrolls downward with the
 * same shutter motion as the shop sort menu (globals.css
 * .sort-shutter-in/out), options stagger in, the chosen one carries a
 * light pill + tick. Rendered in-flow so it can never be clipped by a
 * scrolling sheet.
 */
function ShutterSelect({
  label, value, placeholder, groups, onChange, disabled, searchable = true, emptyHint,
}: {
  label: string;
  value: string;
  placeholder: string;
  groups: ShutterGroup[];
  onChange: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
  emptyHint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = () => {
    setClosing(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setOpen(false); setClosing(false); setQuery(""); }, 190);
  };
  const q = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, options: g.options.filter((o) => !q || o.toLowerCase().includes(q)) }))
    .filter((g) => g.options.length);
  let stagger = 0;

  return (
    <div>
      <span className={labelCls}>{label}</span>
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={`flex w-full items-center justify-between gap-3 border bg-[var(--surface)] px-4 py-3 text-left text-sm disabled:opacity-45 ${open ? "border-[#1d1a16]" : "border-[var(--border)]"}`}
      >
        <span className={value ? "font-medium" : "text-[var(--dim)]"}>{value || placeholder}</span>
        <ChevronDown size={16} className={`shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className={`${closing ? "sort-shutter-out" : "sort-shutter-in"} mt-2 overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_18px_36px_-22px_rgba(29,26,22,0.5)]`}>
          {searchable && (
            <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[#f3ecdf] px-3.5">
              <Search size={15} className="shrink-0 text-[var(--dim)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search…"
                aria-label={`Search ${label.toLowerCase()}`}
                className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-[var(--dim)]"
              />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={14} /></button>
              )}
            </div>
          )}
          <div className="max-h-64 overflow-y-auto p-1.5">
            {shown.length === 0 && (
              <p className="px-3 py-4 text-center text-sm text-[var(--dim)]">{emptyHint ?? "Nothing matches that search."}</p>
            )}
            {shown.map((g) => (
              <div key={g.heading ?? "all"}>
                {g.heading && (
                  <p className="px-3 pt-3 pb-1 text-[10px] font-semibold tracking-[0.24em] text-[var(--dim)]">
                    {g.heading.toUpperCase()} DIVISION
                  </p>
                )}
                {g.options.map((o) => {
                  const delay = Math.min(stagger++ * 18, 220);
                  const active = o === value;
                  return (
                    <button
                      key={o}
                      type="button"
                      style={{ animationDelay: `${delay}ms` }}
                      onClick={() => { onChange(o); close(); }}
                      className={`sort-option-in flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2.5 text-left text-sm ${active ? "bg-[#f1e8da] font-semibold" : "hover:bg-[#f8f3ec]"}`}
                    >
                      {o}
                      {active && <Check size={15} strokeWidth={2.6} />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Free-text field with tap-to-fill suggestions (planned areas only). */
function SuggestionInput({
  label, value, onChange, placeholder, suggestions, maxLength = 80,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder: string; suggestions: string[]; maxLength?: number;
}) {
  const shown = suggestions.filter((s) => !value || s.toLowerCase().includes(value.toLowerCase())).slice(0, 14);
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />
      {shown.length > 0 && !suggestions.includes(value) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {shown.map((s) => (
            <button
              key={s} type="button" onClick={() => onChange(s)}
              className="rounded-full border border-[var(--border)] bg-[#f3ecdf] px-3 py-1 text-[11px] font-medium hover:border-[#1d1a16]"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- order pieces ----------

function StatusPill({ status }: { status: string }) {
  const label = statusLabel(status);
  if (status === "Pending")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1a16] px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#f8f3ec]">
        <Clock size={12} className="text-amber-400" strokeWidth={2.4} /> PENDING
      </span>
    );
  const cls =
    status === "Cancelled" || status === "Returned"
      ? "bg-red-100 text-red-800"
      : status === "Delivered"
        ? "bg-emerald-100 text-emerald-900"
        : "bg-[#e7dccb] text-[#1d1a16]";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] ${cls}`}>
      {status === "Delivered" && <Check size={12} strokeWidth={2.6} />}
      {label.toUpperCase()}
    </span>
  );
}

function OrderTimeline({ status, dark = false }: { status: string; dark?: boolean }) {
  const at = timelineIndex(status);
  if (at === -1)
    return <p className={`text-sm ${dark ? "text-[#f8f3ec]/70" : "text-[var(--dim)]"}`}>This order is {statusLabel(status).toLowerCase()}.</p>;
  return (
    <div className="flex" aria-label={`Order progress: ${statusLabel(status)}`}>
      {TIMELINE_STEPS.map((step, i) => (
        <div key={step} className="relative flex flex-1 flex-col items-center text-center">
          {i > 0 && (
            <span className={`absolute top-[7px] right-1/2 h-px w-full ${i <= at ? (dark ? "bg-[#d8c9ae]" : "bg-[#1d1a16]") : dark ? "bg-white/20" : "bg-[#e7dccb]"}`} aria-hidden="true" />
          )}
          <span
            className={`relative z-10 flex h-[15px] w-[15px] items-center justify-center rounded-full border ${
              i < at
                ? dark ? "border-[#d8c9ae] bg-[#d8c9ae] text-[#1d1a16]" : "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]"
                : i === at
                  ? dark ? "border-[#d8c9ae] bg-[#1d1a16]" : "border-[#1d1a16] bg-[var(--surface)]"
                  : dark ? "border-white/25 bg-[#1d1a16]" : "border-[#d8c9ae] bg-[var(--surface)]"
            }`}
          >
            {i < at ? <Check size={9} strokeWidth={3} /> : i === at ? <span className={`h-1.5 w-1.5 rotate-45 ${dark ? "bg-[#d8c9ae]" : "bg-[#a68a64]"}`} /> : null}
          </span>
          <span className={`mt-2 text-[10px] tracking-wide ${i <= at ? "font-semibold" : dark ? "text-[#f8f3ec]/45" : "text-[var(--dim)]"}`}>{step}</span>
        </div>
      ))}
    </div>
  );
}

function OrderThumbs({ order, size = "h-16 w-[52px]" }: { order: Order; size?: string }) {
  return (
    <div className="flex -space-x-2">
      {order.items.slice(0, 4).map((item, i) => (
        <img
          key={i} src={cardPhoto(item.imageKey ?? "")} alt={item.name} loading="lazy"
          className={`${size} rounded-[6px] border-2 border-[var(--surface)] bg-[#efe7d8] object-cover object-top`}
        />
      ))}
      {order.items.length > 4 && (
        <span className={`${size} flex items-center justify-center rounded-[6px] border-2 border-[var(--surface)] bg-[#1d1a16] text-[11px] font-semibold text-[#f8f3ec]`}>
          +{order.items.length - 4}
        </span>
      )}
    </div>
  );
}

function OrderCard({ order, onOpen }: { order: Order; onOpen?: (o: Order) => void }) {
  const items = order.items.reduce((s, i) => s + i.qty, 0);
  return (
    <article className="overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_14px_30px_-22px_rgba(29,26,22,0.45)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[#f3ecdf] px-5 py-3.5">
        <div>
          <p className="font-display text-[17px] leading-tight font-semibold tracking-[0.02em]">{order.number}</p>
          <p className="mt-0.5 text-[12px] text-[var(--dim)]">
            {formatDate(order.createdAt)} · {order.items.length} {order.items.length === 1 ? "product" : "products"} · {items} {items === 1 ? "item" : "items"}
          </p>
        </div>
        <StatusPill status={order.status} />
      </div>
      <div className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <OrderThumbs order={order} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{order.items.map((i) => i.name).join(", ")}</p>
            <p className="mt-1 text-[12px] text-[var(--dim)]">{paymentLabel(order)} · Deliver to {order.city}</p>
            <p className="font-display mt-1.5 text-lg font-semibold">{taka(order.total)}</p>
          </div>
          {onOpen && (
            <button
              type="button" onClick={() => onOpen(order)}
              className="flex items-center gap-2 border border-[#1d1a16] px-5 py-2.5 text-[11px] font-medium tracking-[0.16em] transition-colors hover:bg-[#1d1a16] hover:text-[#f8f3ec]"
            >
              DETAILS <ArrowRight size={13} />
            </button>
          )}
        </div>
        <div className="mt-5 border-t border-[var(--border)] pt-5">
          <OrderTimeline status={order.status} />
        </div>
      </div>
    </article>
  );
}

function OrderDetails({ order, onBack }: { order: Order; onBack?: () => void }) {
  const rows: Array<[string, ReactNode]> = [
    ["Order reference", order.number],
    ["Placed on", formatDate(order.createdAt)],
    ["Payment", paymentLabel(order)],
    ["Receiver", order.name],
    ["Phone", order.phone],
    ["Delivery address", `${order.address}${order.city ? `, ${order.city}` : ""}`],
  ];
  return (
    <div className="page-in">
      {onBack && (
        <button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] hover:text-[#a68a64]">
          <ArrowLeft size={14} /> ALL ORDERS
        </button>
      )}
      <div className="overflow-hidden rounded-[6px] bg-[#1d1a16] px-6 py-7 text-[#f8f3ec] md:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-medium tracking-[0.3em] text-[#d8c9ae]">ORDER {order.number}</p>
            <h3 className="font-display mt-2 text-2xl font-medium md:text-3xl">
              {order.status === "Delivered" ? "Delivered, with care." : order.status === "Cancelled" ? "This order was cancelled." : "Your pieces are on their way."}
            </h3>
            <p className="mt-1.5 text-sm text-[#f8f3ec]/65">Placed {formatDate(order.createdAt)} · {paymentLabel(order)}</p>
          </div>
          <StatusPill status={order.status} />
        </div>
        <div className="mt-7"><OrderTimeline status={order.status} dark /></div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6">
          <h4 className="text-[11px] font-semibold tracking-[0.22em]">THE PIECES</h4>
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {order.items.map((item, i) => (
              <li key={i} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                <span className="relative shrink-0">
                  <img src={cardPhoto(item.imageKey ?? "")} alt={item.name} loading="lazy" className="h-[76px] w-[60px] rounded-[6px] border border-[var(--border)] bg-[#efe7d8] object-cover object-top" />
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1d1a16] px-1 text-[10px] font-bold text-[#f8f3ec]">×{item.qty}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.name}</span>
                  <span className="mt-0.5 block text-[12px] text-[var(--dim)]">Size {item.size} · {taka(item.price)} each</span>
                </span>
                <span className="shrink-0 text-sm font-semibold">{taka(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Subtotal</dt><dd>{taka(order.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Delivery</dt><dd>{order.delivery === 0 ? "Free" : taka(order.delivery)}</dd></div>
            <div className="flex items-baseline justify-between border-t border-dashed border-[var(--border)] pt-3">
              <dt className="text-[11px] font-semibold tracking-[0.18em]">TOTAL {order.status === "Delivered" ? "PAID" : "TO PAY ON DELIVERY"}</dt>
              <dd className="font-display text-xl font-semibold">{taka(order.total)}</dd>
            </div>
          </dl>
        </section>
        <section className="h-fit rounded-[6px] border border-[var(--border)] bg-[#f3ecdf] p-5 md:p-6">
          <h4 className="text-[11px] font-semibold tracking-[0.22em]">DELIVERY &amp; PAYMENT</h4>
          <dl className="mt-4 space-y-3.5">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] font-semibold tracking-[0.18em] text-[var(--dim)]">{k.toUpperCase()}</dt>
                <dd className="mt-0.5 text-sm font-medium break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

// ---------- track order (also exported for the /?page=track route) ----------

async function lookupOrder(reference: string, phone: string): Promise<Order | null> {
  // api.trackOrder matches the stored phone string exactly, so try the
  // customer's typing plus its normalised local / +880 forms.
  const local = normalizeBdPhone(phone);
  const candidates = Array.from(
    new Set([phone.trim(), local ?? "", local ? `+880${local.slice(1)}` : "", local ? `880${local.slice(1)}` : ""].filter(Boolean)),
  );
  for (const p of candidates) {
    const { order } = await api.trackOrder({ number: reference.trim().toUpperCase(), phone: p });
    if (order) return order;
  }
  return null;
}

export function TrackOrderPanel({ onShop }: { onShop?: () => void }) {
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "searching" | "done">("idle");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");

  return (
    <div>
      <div className="mx-auto max-w-xl rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-[0_18px_40px_-28px_rgba(29,26,22,0.5)] md:p-9">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[6px] bg-[#1d1a16] text-[#d8c9ae]">
          <Truck size={28} strokeWidth={1.5} />
        </span>
        <p className={`${kickerCls} mt-5`}>WHERE IS MY ORDER?</p>
        <h2 className="font-display mt-1.5 text-[26px] font-medium md:text-[30px]">Track Your Order</h2>
        <div className="mt-3 flex justify-center"><Diamond /></div>
        <p className="mx-auto mt-3 max-w-sm text-sm text-[var(--dim)]">
          Enter the order reference from your confirmation and the phone number you used at checkout.
        </p>
        <form
          className="mt-7 space-y-4 text-left"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            if (reference.trim().length < 3) { setError("Please enter your order reference, e.g. LF-1001."); return; }
            if (!normalizeBdPhone(phone)) { setError("Enter the valid Bangladeshi mobile number used at checkout."); return; }
            setState("searching");
            try {
              setOrder(await lookupOrder(reference, phone));
            } catch {
              setOrder(null);
            }
            setState("done");
          }}
        >
          <div>
            <label htmlFor="lifey-track-ref" className={labelCls}>ORDER REFERENCE</label>
            <input id="lifey-track-ref" required maxLength={20} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. LF-1001" className={`${inputCls} tracking-[0.08em] uppercase`} />
          </div>
          <div>
            <label htmlFor="lifey-track-phone" className={labelCls}>PHONE NUMBER</label>
            <input id="lifey-track-phone" required maxLength={20} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className={inputCls} />
          </div>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <button type="submit" disabled={state === "searching"} className={`${blackBtn} w-full`}>
            {state === "searching" ? "SEARCHING…" : "TRACK ORDER"}
          </button>
        </form>
        {onShop && (
          <button type="button" onClick={onShop} className="mt-5 text-[11px] font-semibold tracking-[0.18em] underline underline-offset-4">
            CONTINUE SHOPPING
          </button>
        )}
      </div>
      {state === "done" && (
        <div className="mx-auto mt-8 max-w-3xl">
          {order ? (
            <OrderDetails order={order} />
          ) : (
            <p role="alert" className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-red-800">
              No order on this device matches that reference and phone. Please check both — orders placed in another browser cannot be seen here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function TrackOrderPage({ onShop }: { onShop?: () => void }) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 pb-16 md:px-8">
      <TrackOrderPanel onShop={onShop} />
    </div>
  );
}

// ---------- dashboard ----------

function Dashboard({
  me, extras, orders, savedCount, bagCount, go, onShop, onOpenOrder, onWishlist, onBag,
}: {
  me: AccountUser; extras: AccountExtras; orders: Order[];
  savedCount: number; bagCount: number;
  go: (s: AccountSection) => void; onShop: () => void; onOpenOrder: (o: Order) => void;
  onWishlist?: () => void; onBag?: () => void;
}) {
  const latest = orders[0];
  const firstName = me.name.trim().split(/\s+/)[0] || me.name;
  const stats = [
    { n: orders.length, label: orders.length === 1 ? "ORDER" : "ORDERS", act: () => go("orders") },
    { n: savedCount, label: "SAVED PIECES", act: onWishlist ?? onShop },
    { n: bagCount, label: "IN YOUR BAG", act: onBag ?? onShop },
    { n: extras.addresses.length, label: extras.addresses.length === 1 ? "ADDRESS" : "ADDRESSES", act: () => go("addresses") },
  ];
  const actions: Array<{ title: string; sub: string; icon: ReactNode; act: () => void }> = [
    { title: "Edit Profile", sub: "Name, email, phone & birthday", icon: <User size={20} strokeWidth={1.6} />, act: () => go("profile") },
    { title: "Manage Addresses", sub: extras.addresses.length ? `${extras.addresses.length} saved for delivery` : "Save your first delivery address", icon: <MapPin size={20} strokeWidth={1.6} />, act: () => go("addresses") },
    { title: "Settings", sub: "Notifications & password", icon: <SettingsIcon size={20} strokeWidth={1.6} />, act: () => go("settings") },
    { title: "Track Order", sub: "Follow a delivery by reference", icon: <Truck size={20} strokeWidth={1.6} />, act: () => go("track") },
  ];

  return (
    <div>
      {/* Black editorial welcome band */}
      <section className="relative overflow-hidden rounded-[6px] bg-[#1d1a16] text-[#f8f3ec]">
        <span aria-hidden="true" className="font-display pointer-events-none absolute -top-10 -right-2 text-[180px] leading-none font-semibold text-white/[0.05] italic select-none">L</span>
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#a68a64] to-transparent" />
        <div className="relative px-6 pt-8 pb-7 md:px-10 md:pt-11">
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-display flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full border border-[#a68a64]/70 bg-[#f8f3ec] text-[30px] font-semibold text-[#1d1a16] ring-4 ring-white/10">
              {initial(me.name)}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium tracking-[0.34em] text-[#d8c9ae]">LIFEY · CLOTHING CO. — MY ACCOUNT</p>
              <h1 className="font-display mt-2 text-[30px] leading-[1.08] font-medium md:text-[42px]">
                Welcome back, <em className="text-[#e7dccb]">{firstName}</em>
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#f8f3ec]/65">
                <span className="break-all">{me.email}</span>
                <span className="h-1 w-1 rotate-45 bg-[#a68a64]" aria-hidden="true" />
                <span>Member since {formatMonthYear(extras.memberSince)}</span>
              </p>
            </div>
          </div>
          {/* Real numbers, set like an editorial contents line */}
          <div className="mt-8 grid grid-cols-2 border-t border-white/12 md:grid-cols-4">
            {stats.map((s, i) => (
              <button
                key={s.label} type="button" onClick={s.act}
                className={`group px-2 py-5 text-left ${i > 0 ? "border-l border-white/12 pl-5" : ""} ${i === 2 ? "max-md:border-l-0 max-md:pl-2" : ""}`}
              >
                <span className="font-display block text-[34px] leading-none font-medium group-hover:text-[#d8c9ae]">{String(s.n).padStart(2, "0")}</span>
                <span className="mt-2 block text-[9px] font-semibold tracking-[0.24em] text-[#f8f3ec]/55">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {latest ? (
        <section className="reveal mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={kickerCls}>LATEST ORDER · {latest.number}</p>
              <h3 className="font-display mt-1.5 text-[22px] font-medium">
                {latest.status === "Delivered" ? "Delivered — enjoy wearing it." : latest.status === "Cancelled" ? "Your last order was cancelled." : "On its way to your wardrobe."}
              </h3>
            </div>
            <StatusPill status={latest.status} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <OrderThumbs order={latest} size="h-[72px] w-[58px]" />
            <div className="min-w-[220px] flex-1"><OrderTimeline status={latest.status} /></div>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <p className="text-sm text-[var(--dim)]">{formatDate(latest.createdAt)} · {paymentLabel(latest)} · <span className="font-semibold text-[#1d1a16]">{taka(latest.total)}</span></p>
            <button type="button" onClick={() => onOpenOrder(latest)} className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] hover:text-[#a68a64]">
              VIEW ORDER <ArrowRight size={13} />
            </button>
          </div>
        </section>
      ) : (
        <section className="reveal mt-6 rounded-[6px] border border-dashed border-[#d8c9ae] bg-[#f3ecdf]/60 px-6 py-12 text-center">
          <span className="font-display text-4xl text-[#a68a64] italic" aria-hidden="true">§</span>
          <h3 className="font-display mt-3 text-[26px] font-medium md:text-[30px]">Your wardrobe story begins here</h3>
          <p className="mx-auto mt-2.5 max-w-md text-sm text-[var(--dim)]">
            No orders yet. Linen, cotton and denim in warm, honest fabrics — cash on delivery, anywhere in Bangladesh.
          </p>
          <button type="button" onClick={onShop} className={`${blackBtn} mx-auto mt-6`}>SHOP THE COLLECTION <ArrowRight size={14} /></button>
        </section>
      )}

      {/* Numbered quick actions */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {actions.map((a, i) => (
          <button
            key={a.title} type="button" onClick={a.act}
            className="reveal group relative overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-left transition-colors duration-300 hover:border-[#1d1a16] hover:bg-[#1d1a16] hover:text-[#f8f3ec]"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <span className="flex items-start justify-between">
              <span className="font-display text-[13px] tracking-[0.2em] text-[#a68a64]">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-[#a68a64] transition-transform duration-300 group-hover:-translate-y-0.5">{a.icon}</span>
            </span>
            <span className="font-display mt-7 block text-[20px] font-medium">{a.title}</span>
            <span className="mt-1 block text-[13px] text-[var(--dim)] group-hover:text-[#f8f3ec]/65">{a.sub}</span>
            <span className="mt-4 flex items-center gap-2 text-[10px] font-semibold tracking-[0.2em]">
              OPEN <ArrowRight size={12} className="transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </button>
        ))}
      </div>

      {orders.length > 0 && (
        <section className="mt-10">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className={kickerCls}>THE ARCHIVE</p>
              <h3 className="font-display mt-1 text-[24px] font-medium">Recent Orders</h3>
            </div>
            <button type="button" onClick={() => go("orders")} className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] hover:text-[#a68a64]">
              ALL ORDERS <ArrowRight size={13} />
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {orders.slice(0, 3).map((o) => <OrderCard key={o.id} order={o} onOpen={onOpenOrder} />)}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- my orders ----------

function OrdersSection({
  orders, loading, selected, setSelected, go, onShop,
}: {
  orders: Order[]; loading: boolean;
  selected: Order | null; setSelected: (o: Order | null) => void;
  go: (s: AccountSection) => void; onShop: () => void;
}) {
  const [filter, setFilter] = useState<OrderFilter>("All");
  if (selected) return <OrderDetails order={selected} onBack={() => setSelected(null)} />;
  const shown = orders.filter((o) => orderMatchesFilter(o, filter));
  return (
    <div>
      <SectionTitle kicker="THE ARCHIVE" title="My Orders" sub="Every Lifey order placed with this account on this device, newest first. Cash on delivery, always." />
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter orders by status">
        {ORDER_FILTERS.map((f) => {
          const count = orders.filter((o) => orderMatchesFilter(o, f)).length;
          const active = filter === f;
          return (
            <button
              key={f} type="button" role="tab" aria-selected={active} onClick={() => setFilter(f)}
              className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-[11px] font-semibold tracking-[0.1em] transition-colors ${
                active ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[#1d1a16]"
              }`}
            >
              {f.toUpperCase()}
              <span className={`rounded-full px-1.5 text-[10px] ${active ? "bg-white/15 text-[#d8c9ae]" : "bg-[#f1e8da] text-[var(--dim)]"}`}>{count}</span>
            </button>
          );
        })}
      </div>
      {loading && <p className="mt-8 text-sm text-[var(--dim)]">Loading your orders…</p>}
      {!loading && shown.length === 0 && (
        <div className="mt-6 rounded-[6px] border border-dashed border-[#d8c9ae] bg-[#f3ecdf]/60 px-6 py-12 text-center">
          <Package size={34} strokeWidth={1.3} className="mx-auto text-[#a68a64]" />
          <h3 className="font-display mt-4 text-[24px] font-medium">
            {orders.length === 0 ? "Your wardrobe story begins here" : `No ${filter.toLowerCase()} orders`}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">
            {orders.length === 0
              ? "Nothing ordered with this account yet. Placed an order as a guest, or in another browser? Track it by its reference."
              : "Orders in this stage will appear here the moment they reach it."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={onShop} className={blackBtn}>SHOP NOW</button>
            <button type="button" onClick={() => go("track")} className="flex items-center gap-2 border border-[#1d1a16] px-7 py-3.5 text-[12px] font-medium tracking-[0.2em]">
              <Truck size={15} /> TRACK BY REFERENCE
            </button>
          </div>
        </div>
      )}
      <div className="mt-6 space-y-4">
        {shown.map((o) => <OrderCard key={o.id} order={o} onOpen={setSelected} />)}
      </div>
      {shown.length > 0 && (
        <button type="button" onClick={() => go("track")} className="mt-6 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] underline underline-offset-4">
          <Truck size={14} /> TRACK AN ORDER BY REFERENCE
        </button>
      )}
    </div>
  );
}

// ---------- addresses ----------

const emptyAddress = (me: AccountUser, extras: AccountExtras): AddressInput => ({
  label: "Home", fullName: me.name, phone: extras.phone, division: "", district: "",
  thana: "", block: "", road: "", house: "", flat: "", landmark: "", postal: "",
  isDefault: extras.addresses.length === 0,
});

function AddressSheet({
  initial, editing, onClose, onSave,
}: {
  initial: AddressInput; editing: boolean;
  onClose: () => void; onSave: (input: AddressInput) => string | null;
}) {
  const [form, setForm] = useState<AddressInput>(initial);
  const [error, setError] = useState("");
  const set = (patch: Partial<AddressInput>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const districtGroups: ShutterGroup[] = useMemo(() => {
    const byDivision = new Map<string, string[]>();
    for (const d of BD_DISTRICTS) byDivision.set(d.division, [...(byDivision.get(d.division) ?? []), d.name]);
    return [...byDivision.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([heading, options]) => ({ heading, options: options.sort() }));
  }, []);
  const thanas = districtByName(form.district)?.areas ?? [];
  const labels: Array<{ name: AddressLabel; icon: ReactNode }> = [
    { name: "Home", icon: <Home size={15} /> },
    { name: "Office", icon: <Briefcase size={15} /> },
    { name: "Other", icon: <MapPin size={15} /> },
  ];

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={editing ? "Edit address" : "Add address"}>
      <button type="button" aria-label="Close" onClick={onClose} className="fade-in absolute inset-0 bg-[#1d1a16]/55 backdrop-blur-[2px]" />
      <form
        className="page-in relative flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[14px] bg-[var(--bg)] shadow-2xl sm:rounded-[10px]"
        onSubmit={(e) => {
          e.preventDefault();
          const problem = onSave(form);
          if (problem) setError(problem);
        }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[#1d1a16] px-6 py-5 text-[#f8f3ec]">
          <div>
            <p className="text-[9px] font-medium tracking-[0.3em] text-[#d8c9ae]">DELIVERY ADDRESS</p>
            <h3 className="font-display mt-1 text-[22px] leading-tight font-medium">{editing ? "Edit Address" : "Add a New Address"}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close address form" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 hover:bg-white/10">
            <X size={16} />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          <div>
            <span className={labelCls}>ADDRESS LABEL</span>
            <div className="grid grid-cols-3 gap-2">
              {labels.map((l) => (
                <button
                  key={l.name} type="button" aria-pressed={form.label === l.name} onClick={() => set({ label: l.name })}
                  className={`flex items-center justify-center gap-2 border py-3 text-[12px] font-semibold tracking-[0.1em] transition-colors ${
                    form.label === l.name ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[#1d1a16]"
                  }`}
                >
                  {l.icon} {l.name.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>RECEIVER&apos;S FULL NAME *</label>
              <input required maxLength={60} value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="Full name" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>MOBILE NUMBER *</label>
              <input required maxLength={20} inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="01XXXXXXXXX" className={inputCls} />
            </div>
          </div>

          <ShutterSelect
            label="DISTRICT *"
            value={form.district}
            placeholder="Choose from all 64 districts"
            groups={districtGroups}
            onChange={(district) =>
              // A new district invalidates everything below it.
              set({ district, division: districtByName(district)?.division ?? "", thana: "", block: "" })
            }
          />
          <ShutterSelect
            label="THANA / UPAZILA *"
            value={form.thana}
            placeholder={form.district ? `Choose a thana in ${form.district}` : "Choose a district first"}
            groups={[{ options: thanas }]}
            disabled={!form.district}
            emptyHint="No thana matches that search."
            onChange={(thana) => set({ thana, block: "" })}
          />

          <SuggestionInput
            label="BLOCK / SECTOR / SECTION"
            value={form.block}
            onChange={(block) => set({ block })}
            placeholder="e.g. Section 10, Sector 7, Block C — or type your area"
            suggestions={blockSuggestions(form.thana)}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>ROAD</label>
              <input maxLength={40} value={form.road} onChange={(e) => set({ road: e.target.value })} placeholder="e.g. 5" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>HOUSE / HOLDING *</label>
              <input required maxLength={40} value={form.house} onChange={(e) => set({ house: e.target.value })} placeholder="e.g. 12" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>FLAT / FLOOR</label>
              <input maxLength={40} value={form.flat} onChange={(e) => set({ flat: e.target.value })} placeholder="e.g. 4B" className={inputCls} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
            <div>
              <label className={labelCls}>LANDMARK</label>
              <input maxLength={120} value={form.landmark} onChange={(e) => set({ landmark: e.target.value })} placeholder="Near the mosque, opposite the bazaar…" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>POSTAL CODE</label>
              <input maxLength={4} inputMode="numeric" value={form.postal} onChange={(e) => set({ postal: e.target.value.replace(/\D/g, "") })} placeholder="1216" className={inputCls} />
            </div>
          </div>

          <button
            type="button" aria-pressed={form.isDefault} onClick={() => set({ isDefault: !form.isDefault })}
            className="flex w-full items-center gap-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left"
          >
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border ${form.isDefault ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[#d8c9ae]"}`}>
              {form.isDefault && <Check size={13} strokeWidth={3} />}
            </span>
            <span>
              <span className="block text-sm font-semibold">Set as default address</span>
              <span className="block text-[12px] text-[var(--dim)]">Used first at checkout. Only one address can be default.</span>
            </span>
          </button>
          {error && <p role="alert" className="rounded-[6px] bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        </div>

        <footer className="sticky bottom-0 z-10 flex gap-3 border-t border-[var(--border)] bg-[var(--bg)] px-6 py-4">
          <button type="button" onClick={onClose} className="border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-[12px] font-medium tracking-[0.18em]">CANCEL</button>
          <button type="submit" className={`${blackBtn} flex-1`}>{editing ? "SAVE CHANGES" : "SAVE ADDRESS"}</button>
        </footer>
      </form>
    </div>
  );
}

function AddressesSection({
  me, extras, apply, toast,
}: {
  me: AccountUser; extras: AccountExtras;
  apply: (e: AccountExtras) => void; toast?: (m: string) => void;
}) {
  const [sheet, setSheet] = useState<{ initial: AddressInput; editingId?: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const sorted = [...extras.addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

  return (
    <div>
      <SectionTitle kicker="WHERE WE DELIVER" title="My Addresses" sub="Saved delivery addresses for cash-on-delivery orders — all 64 districts, with their real thanas and upazilas." />
      <button
        type="button"
        onClick={() => setSheet({ initial: emptyAddress(me, extras) })}
        className="mt-6 flex w-full items-center justify-center gap-2.5 bg-[#1d1a16] py-4 text-[12px] font-semibold tracking-[0.22em] text-[#f8f3ec] transition-opacity hover:opacity-90"
      >
        <Plus size={16} /> ADD NEW ADDRESS
      </button>

      {sorted.length === 0 ? (
        <div className="mt-6 rounded-[6px] border border-dashed border-[#d8c9ae] bg-[#f3ecdf]/60 px-6 py-14 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#d8c9ae] bg-[var(--surface)] text-[#a68a64]">
            <MapPin size={26} strokeWidth={1.4} />
          </span>
          <h3 className="font-display mt-5 text-[24px] font-medium">No address saved yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">
            Add where Lifey should knock — district, thana, block, road and house — and checkout becomes one tap.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {sorted.map((a) => (
            <article key={a.id} className={`relative overflow-hidden rounded-[6px] border bg-[var(--surface)] p-6 ${a.isDefault ? "border-[#1d1a16] shadow-[0_16px_34px_-24px_rgba(29,26,22,0.55)]" : "border-[var(--border)]"}`}>
              {a.isDefault && <span className="absolute inset-x-0 top-0 h-[3px] bg-[#1d1a16]" aria-hidden="true" />}
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.2em] text-[var(--dim)]">
                  {a.label === "Home" ? <Home size={13} /> : a.label === "Office" ? <Briefcase size={13} /> : <MapPin size={13} />}
                  {a.label.toUpperCase()}
                </span>
                {a.isDefault && (
                  <span className="flex items-center gap-1 rounded-full bg-[#1d1a16] px-2.5 py-1 text-[9px] font-semibold tracking-[0.14em] text-[#d8c9ae]">
                    <Star size={10} fill="currentColor" /> DEFAULT
                  </span>
                )}
              </div>
              <h3 className="font-display mt-3 text-[19px] font-medium">{a.fullName}</h3>
              <p className="mt-0.5 text-[13px] text-[var(--dim)]">{a.phone}</p>
              <p className="mt-3 text-sm leading-relaxed">{formatAddress(a)}</p>
              {a.landmark && <p className="mt-1 text-[13px] text-[var(--dim)] italic">Landmark: {a.landmark}</p>}
              {confirmDelete === a.id ? (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
                  <span className="text-[13px] font-medium text-red-800">Delete this address?</span>
                  <button type="button" onClick={() => { apply(deleteAddress(me.id, a.id)); setConfirmDelete(null); toast?.("Address deleted"); }} className="bg-red-800 px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-white">DELETE</button>
                  <button type="button" onClick={() => setConfirmDelete(null)} className="border border-[var(--border)] px-4 py-2 text-[11px] font-semibold tracking-[0.12em]">KEEP</button>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                  <button
                    type="button"
                    onClick={() => { const { id: _id, ...rest } = a; setSheet({ initial: rest, editingId: a.id }); }}
                    className="flex items-center gap-1.5 border border-[#1d1a16] px-4 py-2 text-[11px] font-semibold tracking-[0.12em] hover:bg-[#1d1a16] hover:text-[#f8f3ec]"
                  >
                    <Pencil size={12} /> EDIT
                  </button>
                  {!a.isDefault && (
                    <button type="button" onClick={() => { apply(setDefaultAddress(me.id, a.id)); toast?.("Default address updated"); }} className="border border-[var(--border)] px-4 py-2 text-[11px] font-semibold tracking-[0.12em] hover:border-[#1d1a16]">
                      SET DEFAULT
                    </button>
                  )}
                  <button type="button" onClick={() => setConfirmDelete(a.id)} className="flex items-center gap-1.5 px-3 py-2 text-[11px] font-semibold tracking-[0.12em] text-red-800">
                    <Trash2 size={12} /> DELETE
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {sheet && (
        <AddressSheet
          initial={sheet.initial}
          editing={!!sheet.editingId}
          onClose={() => setSheet(null)}
          onSave={(input) => {
            try {
              apply(saveAddress(me.id, input, sheet.editingId));
              setSheet(null);
              toast?.(sheet.editingId ? "Address updated" : "Address saved");
              return null;
            } catch (e) {
              return errText(e);
            }
          }}
        />
      )}
    </div>
  );
}

// ---------- profile ----------

function ProfileSection({
  me, token, extras, apply, onUserChange, toast,
}: {
  me: AccountUser; token: string; extras: AccountExtras;
  apply: (e: AccountExtras, user?: AccountUser) => void;
  onUserChange?: (u: { name: string; email: string }) => void;
  toast?: (m: string) => void;
}) {
  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState(me.email);
  const [dob, setDob] = useState(extras.dateOfBirth);
  const [gender, setGender] = useState(extras.gender);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");

  return (
    <div>
      <SectionTitle kicker="THE WEARER" title="My Profile" />
      <section className="relative mt-6 overflow-hidden rounded-[6px] bg-[#1d1a16] px-6 py-8 text-[#f8f3ec] md:px-9">
        <span aria-hidden="true" className="font-display pointer-events-none absolute -right-3 -bottom-12 text-[170px] leading-none font-semibold text-white/[0.05] italic select-none">{initial(me.name)}</span>
        <div className="relative flex flex-wrap items-center gap-6">
          <span className="font-display flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-[#f8f3ec] text-[42px] font-semibold text-[#1d1a16] ring-1 ring-[#a68a64] ring-offset-4 ring-offset-[#1d1a16]">
            {initial(me.name)}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-[28px] leading-tight font-medium md:text-[34px]">{me.name}</h3>
            <div className="mt-3 space-y-1.5 text-[13px] text-[#f8f3ec]/70">
              <p className="flex items-center gap-2"><Mail size={13} className="shrink-0 text-[#d8c9ae]" /> <span className="break-all">{me.email}</span></p>
              <p className="flex items-center gap-2"><Phone size={13} className="shrink-0 text-[#d8c9ae]" /> {extras.phone || "No phone number saved yet"}</p>
              <p className="flex items-center gap-2"><Calendar size={13} className="shrink-0 text-[#d8c9ae]" /> Member since {formatMonthYear(extras.memberSince)}</p>
            </div>
          </div>
        </div>
      </section>

      <form
        className="mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          setError(""); setSaved(false);
          try {
            const res = updatePersonalInformation(token, { name, email, dateOfBirth: dob, gender });
            apply(res.extras, res.user);
            onUserChange?.({ name: res.user.name, email: res.user.email });
            setSaved(true);
            toast?.("Profile saved");
          } catch (err) {
            setError(errText(err));
          }
        }}
      >
        <h3 className="text-[11px] font-semibold tracking-[0.22em]">PERSONAL INFORMATION</h3>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="lifey-profile-name" className={labelCls}>FULL NAME *</label>
            <input id="lifey-profile-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="lifey-profile-email" className={labelCls}>EMAIL *</label>
            <input id="lifey-profile-email" type="email" required maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            <p className="mt-1.5 text-[11px] text-[var(--dim)]">This is the email you sign in with.</p>
          </div>
          <div>
            <label htmlFor="lifey-profile-dob" className={labelCls}>DATE OF BIRTH</label>
            <input id="lifey-profile-dob" type="date" max={new Date().toISOString().slice(0, 10)} value={dob} onChange={(e) => setDob(e.target.value)} className={inputCls} />
          </div>
          <ShutterSelect
            label="GENDER"
            value={gender}
            placeholder="Prefer not to say"
            searchable={false}
            groups={[{ options: ["Female", "Male", "Other", "Prefer not to say"] }]}
            onChange={(g) => setGender(g === "Prefer not to say" ? "" : g)}
          />
        </div>
        {error && <p role="alert" className="mt-5 rounded-[6px] bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {saved && !error && <p role="status" className="mt-5 flex items-center gap-2 text-sm font-medium text-emerald-900"><Check size={15} /> Your profile is saved.</p>}
        <button type="submit" className={`${blackBtn} mt-6 w-full sm:w-auto`}>SAVE CHANGES</button>
      </form>

      <section className="mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
        <h3 className="text-[11px] font-semibold tracking-[0.22em]">PHONE NUMBER</h3>
        <p className="mt-2 text-sm text-[var(--dim)]">The rider calls this number on delivery day.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="flex min-w-[220px] flex-1 items-center gap-2.5 rounded-[6px] border border-[var(--border)] bg-[#f1e8da] px-4 py-3.5 text-sm font-semibold tracking-[0.06em] shadow-[inset_0_1px_4px_rgba(29,26,22,0.08)]">
            <Phone size={15} className="text-[#a68a64]" />
            {extras.phone || <span className="font-normal text-[var(--dim)]">Not saved yet</span>}
          </span>
          <button
            type="button"
            onClick={() => { setNewPhone(extras.phone); setPhoneError(""); setPhoneOpen(true); }}
            className="border border-[#1d1a16] px-6 py-3.5 text-[11px] font-semibold tracking-[0.18em] hover:bg-[#1d1a16] hover:text-[#f8f3ec]"
          >
            {extras.phone ? "CHANGE PHONE" : "ADD PHONE"}
          </button>
        </div>
      </section>

      {phoneOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Change phone number">
          <button type="button" aria-label="Close" onClick={() => setPhoneOpen(false)} className="fade-in absolute inset-0 bg-[#1d1a16]/55 backdrop-blur-[2px]" />
          <form
            className="page-in relative w-full max-w-md overflow-hidden rounded-t-[14px] bg-[var(--bg)] shadow-2xl sm:rounded-[10px]"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                apply(changePhone(me.id, newPhone));
                setPhoneOpen(false);
                toast?.("Phone number saved");
              } catch (err) {
                setPhoneError(errText(err));
              }
            }}
          >
            <header className="flex items-center justify-between bg-[#1d1a16] px-6 py-5 text-[#f8f3ec]">
              <div>
                <p className="text-[9px] font-medium tracking-[0.3em] text-[#d8c9ae]">PHONE NUMBER</p>
                <h3 className="font-display mt-1 text-[22px] font-medium">{extras.phone ? "Change Phone" : "Add Phone"}</h3>
              </div>
              <button type="button" onClick={() => setPhoneOpen(false)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25"><X size={16} /></button>
            </header>
            <div className="px-6 py-6">
              <label htmlFor="lifey-new-phone" className={labelCls}>MOBILE NUMBER *</label>
              <input id="lifey-new-phone" autoFocus required maxLength={20} inputMode="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="01712345678" className={inputCls} />
              <p className="mt-2 text-[12px] text-[var(--dim)]">Any Bangladeshi mobile — 01XXXXXXXXX or +8801XXXXXXXXX. Saved straight away, no code needed.</p>
              {phoneError && <p role="alert" className="mt-4 rounded-[6px] bg-red-50 px-4 py-3 text-sm text-red-800">{phoneError}</p>}
            </div>
            <footer className="flex gap-3 border-t border-[var(--border)] px-6 py-4">
              <button type="button" onClick={() => setPhoneOpen(false)} className="border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-[12px] font-medium tracking-[0.18em]">CANCEL</button>
              <button type="submit" className={`${blackBtn} flex-1`}>SAVE PHONE</button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
}

// ---------- settings ----------

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-7 w-[52px] shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-[#1d1a16]" : "bg-[#d8c9ae]"}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-[#f8f3ec] shadow transition-all duration-300 ${on ? "left-[27px]" : "left-1"}`} />
    </button>
  );
}

function SettingsSection({
  me, token, extras, apply, toast,
}: {
  me: AccountUser; token: string; extras: AccountExtras;
  apply: (e: AccountExtras) => void; toast?: (m: string) => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const info: Array<[string, ReactNode]> = [
    ["Email", me.email],
    ["Phone", extras.phone || "Not saved yet"],
    ["Member since", formatDate(extras.memberSince)],
    [
      "Account status",
      <span key="s" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] text-emerald-900">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> ACTIVE
      </span>,
    ],
  ];
  const prefs: Array<{ key: keyof NotificationPrefs; title: string; sub: string }> = [
    { key: "email", title: "Email notifications", sub: "Order confirmations and account news by email" },
    { key: "sms", title: "SMS notifications", sub: "Short messages to your saved mobile number" },
    { key: "orderUpdates", title: "Order updates", sub: "When an order is confirmed, shipped or delivered" },
    { key: "promotional", title: "Promotional offers", sub: "New seasons, restocks and members-only prices" },
  ];

  return (
    <div>
      <SectionTitle kicker="TAILORED TO YOU" title="Settings" sub="Preferences are saved with this account on this device and apply the moment you flip them." />

      <section className="mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
        <h3 className="text-[11px] font-semibold tracking-[0.22em]">ACCOUNT INFORMATION</h3>
        <dl className="mt-4 divide-y divide-[var(--border)]">
          {info.map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-3.5 first:pt-1 last:pb-0">
              <dt className="text-[11px] font-semibold tracking-[0.16em] text-[var(--dim)]">{k.toUpperCase()}</dt>
              <dd className="text-sm font-medium break-all">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
        <h3 className="text-[11px] font-semibold tracking-[0.22em]">NOTIFICATION PREFERENCES</h3>
        <div className="mt-2 divide-y divide-[var(--border)]">
          {prefs.map((p) => (
            <div key={p.key} className="flex items-center justify-between gap-5 py-4 last:pb-0">
              <div>
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="mt-0.5 text-[13px] text-[var(--dim)]">{p.sub}</p>
              </div>
              <Toggle
                label={p.title}
                on={extras.notifications[p.key]}
                onChange={(v) => apply(setNotification(me.id, p.key, v))}
              />
            </div>
          ))}
        </div>
      </section>

      <form
        className="mt-6 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(""); setDone(false);
          if (next !== confirm) { setError("New password and confirmation do not match."); return; }
          setBusy(true);
          try {
            await changePassword(token, current, next);
            setCurrent(""); setNext(""); setConfirm("");
            setDone(true);
            toast?.("Password changed");
          } catch (err) {
            setError(errText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h3 className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em]">
          <ShieldCheck size={15} className="text-[#a68a64]" /> SECURITY — CHANGE PASSWORD
        </h3>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="lifey-pw-current" className={labelCls}>CURRENT PASSWORD *</label>
            <input id="lifey-pw-current" type="password" required maxLength={72} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="lifey-pw-new" className={labelCls}>NEW PASSWORD *</label>
            <input id="lifey-pw-new" type="password" required maxLength={72} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="At least 6 characters" className={inputCls} />
          </div>
          <div>
            <label htmlFor="lifey-pw-confirm" className={labelCls}>CONFIRM NEW *</label>
            <input id="lifey-pw-confirm" type="password" required maxLength={72} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} />
          </div>
        </div>
        {error && <p role="alert" className="mt-5 rounded-[6px] bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {done && !error && <p role="status" className="mt-5 flex items-center gap-2 text-sm font-medium text-emerald-900"><Check size={15} /> Password changed — use it next time you sign in.</p>}
        <button type="submit" disabled={busy} className={`${blackBtn} mt-6 w-full sm:w-auto`}>
          {busy ? "PLEASE WAIT…" : "CHANGE PASSWORD"}
        </button>
      </form>
    </div>
  );
}

// ---------- the account page ----------

export function AccountPage({
  user, token, guestId, onShop, onLogin, onLoggedOut, onUserChange, toast, onWishlist, onBag,
  initialSection = "dashboard",
}: AccountPageProps) {
  const [section, setSection] = useState<AccountSection>(initialSection);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [me, setMe] = useState<AccountUser | null>(null);
  const [extras, setExtras] = useState<AccountExtras | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Resolve the numeric user id from api.ts's session (props only carry
  // name/email) and load this customer's extras. Re-run when the
  // session or identity changes; local edits update state directly.
  useEffect(() => {
    const resolved = accountUserForToken(token);
    setMe(resolved);
    setExtras(resolved ? getExtras(resolved.id) : null);
    setSelectedOrder(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.email]);

  const identity = useMemo(
    () => ({ guestId, ...(token ? { sessionToken: token } : {}) }),
    [guestId, token],
  );
  const ordersQ = useQuery({ queryKey: ["orders", identity], queryFn: () => api.myOrders(identity), enabled: !!guestId });
  const cartQ = useQuery({ queryKey: ["cart", identity], queryFn: () => api.getCart(identity), enabled: !!guestId });
  const wishlistQ = useQuery({ queryKey: ["wishlist", identity], queryFn: () => api.getWishlist(identity), enabled: !!guestId });
  const orders = ordersQ.data?.orders ?? [];

  const go = (s: AccountSection) => {
    setSection(s);
    if (s !== "orders") setSelectedOrder(null);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };
  const openOrder = (o: Order) => { setSelectedOrder(o); setSection("orders"); setMenuOpen(false); window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }); };
  const apply = (e: AccountExtras, updated?: AccountUser) => {
    setExtras(e);
    if (updated) setMe(updated);
  };
  const logout = async () => {
    setLoggingOut(true);
    try {
      if (token) await api.logout({ sessionToken: token });
    } finally {
      setLoggingOut(false);
      setMenuOpen(false);
      onLoggedOut();
    }
  };

  // Guest: sign-in invitation, tracking, and any guest orders from this
  // device (the old account page showed those — keep that promise).
  if (!user || !token) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-12 pb-16 md:px-8">
        <div className="relative overflow-hidden rounded-[6px] bg-[#1d1a16] px-6 py-12 text-center text-[#f8f3ec]">
          <span aria-hidden="true" className="font-display pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 text-[160px] leading-none font-semibold text-white/[0.05] italic select-none">L</span>
          <div className="relative">
            <p className="text-[10px] font-medium tracking-[0.34em] text-[#d8c9ae]">MY ACCOUNT</p>
            <h1 className="font-display mt-3 text-[30px] font-medium md:text-[38px]">Your wardrobe, kept beautifully.</h1>
            <p className="mx-auto mt-3 max-w-md text-sm text-[#f8f3ec]/65">
              Sign in for your orders, saved addresses and settings — or track any order by its reference below.
            </p>
            <button type="button" onClick={onLogin} className="mx-auto mt-7 flex items-center gap-2 bg-[#f8f3ec] px-8 py-3.5 text-[12px] font-semibold tracking-[0.2em] text-[#1d1a16]">
              SIGN IN <ArrowRight size={14} />
            </button>
          </div>
        </div>
        {orders.length > 0 && (
          <div className="mt-10 space-y-4">
            <h2 className="text-[12px] font-semibold tracking-[0.22em]">ORDERS FROM THIS DEVICE</h2>
            {selectedOrder
              ? <OrderDetails order={selectedOrder} onBack={() => setSelectedOrder(null)} />
              : orders.map((o) => <OrderCard key={o.id} order={o} onOpen={setSelectedOrder} />)}
          </div>
        )}
        <div className="mt-10"><TrackOrderPanel onShop={onShop} /></div>
      </div>
    );
  }

  if (!me || !extras) {
    return <p className="mx-auto max-w-4xl px-4 py-20 text-center text-sm text-[var(--dim)]">Opening your account…</p>;
  }

  const nav: Array<{ key: string; label: string; icon: ReactNode; active?: boolean; act: () => void; danger?: boolean }> = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} strokeWidth={1.7} />, active: section === "dashboard", act: () => go("dashboard") },
    { key: "orders", label: "My Orders", icon: <Package size={18} strokeWidth={1.7} />, active: section === "orders", act: () => go("orders") },
    { key: "addresses", label: "Addresses", icon: <MapPin size={18} strokeWidth={1.7} />, active: section === "addresses", act: () => go("addresses") },
    { key: "profile", label: "My Profile", icon: <User size={18} strokeWidth={1.7} />, active: section === "profile", act: () => go("profile") },
    { key: "settings", label: "Settings", icon: <SettingsIcon size={18} strokeWidth={1.7} />, active: section === "settings", act: () => go("settings") },
    { key: "shop", label: "Shop", icon: <ShoppingBag size={18} strokeWidth={1.7} />, act: () => { setMenuOpen(false); onShop(); } },
    { key: "track", label: "Track Order", icon: <Truck size={18} strokeWidth={1.7} />, active: section === "track", act: () => go("track") },
    { key: "logout", label: loggingOut ? "Logging out…" : "Logout", icon: <LogOut size={18} strokeWidth={1.7} />, act: logout, danger: true },
  ];

  const navList = (onDark: boolean) => (
    <nav aria-label="Account" className="space-y-1">
      {nav.map((item) => (
        <button
          key={item.key} type="button" onClick={item.act} aria-current={item.active ? "page" : undefined}
          className={`flex w-full items-center gap-3 rounded-full px-4 py-3 text-left text-[13px] transition-colors ${
            item.active
              ? onDark ? "bg-[#f8f3ec] font-semibold text-[#1d1a16]" : "bg-[#f1e8da] font-semibold text-[#1d1a16] shadow-[inset_0_0_0_1px_#e7dccb]"
              : item.danger
                ? onDark ? "text-red-300 hover:bg-white/10" : "text-red-800 hover:bg-red-50"
                : onDark ? "text-[#f8f3ec]/80 hover:bg-white/10 hover:text-[#f8f3ec]" : "text-[#1d1a16]/80 hover:bg-[#f3ecdf]"
          }`}
        >
          <span className={item.active ? "text-[#a68a64]" : ""}>{item.icon}</span>
          {item.label}
          {item.key === "orders" && orders.length > 0 && (
            <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${onDark && !item.active ? "bg-white/15 text-[#d8c9ae]" : "bg-[#1d1a16] text-[#f8f3ec]"}`}>{orders.length}</span>
          )}
        </button>
      ))}
    </nav>
  );

  const identityBlock = (onDark: boolean) => (
    <div className="flex items-center gap-3.5">
      <span className={`font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[19px] font-semibold ${onDark ? "bg-[#f8f3ec] text-[#1d1a16]" : "bg-[#1d1a16] text-[#f8f3ec]"}`}>
        {initial(me.name)}
      </span>
      <span className="min-w-0">
        <span className="font-display block truncate text-[16px] font-semibold">{me.name}</span>
        <span className={`block truncate text-[11px] ${onDark ? "text-[#f8f3ec]/60" : "text-[var(--dim)]"}`}>{me.email}</span>
      </span>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 pb-16 md:px-8 lg:pt-10">
      {/* Mobile: account bar opening a full-screen panel */}
      <div className="mb-5 flex items-center justify-between gap-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:hidden">
        {identityBlock(false)}
        <button
          type="button" onClick={() => setMenuOpen(true)} aria-expanded={menuOpen}
          className="flex shrink-0 items-center gap-2 bg-[#1d1a16] px-4 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-[#f8f3ec]"
        >
          <Menu size={15} /> MENU
        </button>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label="Account menu">
          <button type="button" aria-label="Close account menu" onClick={() => setMenuOpen(false)} className="fade-in absolute inset-0 bg-[#1d1a16]/50" />
          <aside className="drawer-in absolute inset-0 flex flex-col overflow-y-auto bg-[#1d1a16] px-6 py-7 text-[#f8f3ec]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9px] font-medium tracking-[0.34em] text-[#d8c9ae]">LIFEY · CLOTHING CO.</p>
                <p className="font-display mt-1.5 text-[26px] font-medium italic">My Account</p>
              </div>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/25">
                <X size={17} />
              </button>
            </div>
            <div className="mt-7 border-y border-white/12 py-5">{identityBlock(true)}</div>
            <div className="mt-6 flex-1">{navList(true)}</div>
            <p className="mt-8 text-center text-[10px] tracking-[0.24em] text-[#f8f3ec]/40">DRESS BETTER. LIVE BETTER.</p>
          </aside>
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[264px_1fr]">
        {/* Desktop sidebar */}
        <aside className="sticky top-6 hidden overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] lg:block">
          <div className="bg-[#1d1a16] px-6 py-6 text-[#f8f3ec]">
            <p className="text-[9px] font-medium tracking-[0.34em] text-[#d8c9ae]">LIFEY · CLOTHING CO.</p>
            <div className="mt-4">{identityBlock(true)}</div>
            <p className="mt-4 text-[11px] text-[#f8f3ec]/55">Member since {formatMonthYear(extras.memberSince)}</p>
          </div>
          <div className="p-3.5">{navList(false)}</div>
          <p className="border-t border-[var(--border)] px-6 py-4 text-center text-[9px] tracking-[0.24em] text-[var(--dim)]">DRESS BETTER. LIVE BETTER.</p>
        </aside>

        <main key={section} className="page-in min-w-0">
          {section === "dashboard" && (
            <Dashboard
              me={me} extras={extras} orders={orders}
              savedCount={wishlistQ.data?.products.length ?? 0}
              bagCount={cartQ.data?.lines.reduce((s, l) => s + l.qty, 0) ?? 0}
              go={go} onShop={onShop} onOpenOrder={openOrder} onWishlist={onWishlist} onBag={onBag}
            />
          )}
          {section === "orders" && (
            <OrdersSection orders={orders} loading={ordersQ.isPending} selected={selectedOrder} setSelected={setSelectedOrder} go={go} onShop={onShop} />
          )}
          {section === "addresses" && <AddressesSection me={me} extras={extras} apply={apply} toast={toast} />}
          {section === "profile" && (
            <ProfileSection key={`${me.email}-${extras.phone}`} me={me} token={token} extras={extras} apply={apply} onUserChange={onUserChange} toast={toast} />
          )}
          {section === "settings" && <SettingsSection me={me} token={token} extras={extras} apply={apply} toast={toast} />}
          {section === "track" && <TrackOrderPanel onShop={onShop} />}
        </main>
      </div>
    </div>
  );
}

export { BLACK as LIFEY_BLACK, CREAM as LIFEY_CREAM };
export type { SavedAddress };
