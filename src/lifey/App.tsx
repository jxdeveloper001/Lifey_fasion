"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowRight, Baby, Bell, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, CreditCard, Eye, Flame, Flower2, Home, Layers, LayoutDashboard, LayoutGrid, Lock,
LogOut, MapPin, Menu, Minus, MoreVertical, Package, Pencil, PersonStanding, Phone, Plus, Save, Scissors, Search, Settings, ShieldCheck, Shirt,
ShoppingBag, ShoppingCart, Snowflake, Sparkles, Star, Tag, Trash2, Truck, User, Watch, X
} from "lucide-react";
import { actionFields } from "./fields";
import type { Actions } from "./fields";
import { api, type ApiResponse } from "./api";
import { PHOTO_KEYS, cardPhoto, photo } from "./images";
import { BD_DISTRICTS, areaSuggestions } from "./bd-areas";

const FIELDS = actionFields<typeof Actions>();

type Product = ApiResponse<typeof api, "listProducts">["products"][number];
type Order = ApiResponse<typeof api, "myOrders">["orders"][number];
type Audience = "men" | "women" | "kids";
type InfoPage = "about" | "shipping" | "returns" | "privacy" | "terms" | "contact" | "careers";
type AccountSection = "dashboard" | "profile" | "addresses" | "orders" | "order" | "track" | "settings";

type Route =
  | { name: "home" }
  | { name: "shop"; category?: string; audience?: Audience; query?: string }
  | { name: "product"; slug: string }
  | { name: "cart" }
  | { name: "checkout" }
  | { name: "wishlist" }
  | { name: "account"; section?: AccountSection; orderId?: number }
  | { name: "login" }
  | { name: "register" }
  | { name: "track" }
  | { name: "info"; page: InfoPage }
  | { name: "admin" }
  | { name: "success"; number: string; total: number };

const CATEGORIES = ["Shirts", "T-Shirts", "Jeans", "Dresses", "Kurtas", "Jackets", "Accessories"];
const CATEGORY_PHOTOS: Record<string, string> = {
  Shirts: "cat-shirts", "T-Shirts": "cat-tshirts", Jeans: "cat-jeans", Dresses: "cat-dresses",
  Kurtas: "cat-kurtas", Jackets: "cat-jackets", Accessories: "cat-accessories",
};
// Focal point per category photo inside the square circle crop, judged
// per image: portrait shots anchor near the head, the folded-jeans
// stack sits right of centre in its landscape photo.
const CATEGORY_FOCAL: Record<string, string> = {
  Shirts: "50% 12%", "T-Shirts": "50% 15%", Jeans: "72% 50%", Dresses: "50% 18%",
  Kurtas: "50% 22%", Jackets: "50% 6%", Accessories: "50% 50%",
};
const FREE_DELIVERY_OVER = 2000;
const DELIVERY_FEE = 60;

function taka(n: number): string {
  return `৳${n.toLocaleString("en-IN")}`;
}

function guestId(): string {
  const key = "lifey_guest";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

// ---------- store context ----------

interface Store {
  route: Route;
  go: (route: Route) => void;
  guest: string;
  token: string | null;
  user: { name: string; email: string } | null;
  setSession: (token: string | null, user: { name: string; email: string } | null) => void;
  cartCount: number;
  openCart: () => void;
  closeCart: () => void;
  wishlistIds: number[];
  toast: (msg: string) => void;
}

const StoreCtx = createContext<Store | null>(null);

function useStore(): Store {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("store context missing");
  return ctx;
}

// ---------- browser history (phone back button / PC back) ----------
// Every in-app page is a real history entry with a hash URL, so Back
// steps back one page inside Lifey instead of leaving the site, and
// Forward returns. The cart drawer and the search/sidebar overlays
// get their own entries too: Back closes the overlay first. The very
// first entry is replaced, never pushed, so Back from the first page
// still leaves normally — the user is never trapped.
type HistoryState = { lifeyRoute: Route; lifeyCart?: true; lifeyOverlay?: string };

function hashForRoute(route: Route): string {
  switch (route.name) {
    case "home": return "#/";
    case "shop": {
      const q = new URLSearchParams();
      if (route.category) q.set("category", route.category);
      if (route.audience) q.set("audience", route.audience);
      if (route.query) q.set("q", route.query);
      const qs = q.toString();
      return qs ? `#/shop?${qs}` : "#/shop";
    }
    case "product": return `#/product/${encodeURIComponent(route.slug)}`;
    case "account": {
      if (route.section === "order" && route.orderId) return `#/account/orders/${route.orderId}`;
      if (route.section && route.section !== "dashboard") return `#/account/${route.section}`;
      return "#/account";
    }
    case "info": return `#/info/${route.page}`;
    case "success": return `#/success?number=${encodeURIComponent(route.number)}&total=${route.total}`;
    default: return `#/${route.name}`;
  }
}

function routeFromHash(): Route | null {
  const raw = window.location.hash.replace(/^#\/?/, "");
  if (!raw) return null;
  const [path = "", qs = ""] = raw.split("?");
  const q = new URLSearchParams(qs);
  const parts = path.split("/").filter(Boolean);
  const head = parts[0] ?? "";
  if (head === "shop") {
    const audience = q.get("audience");
    return {
      name: "shop",
      ...(q.get("category") ? { category: q.get("category") ?? undefined } : {}),
      ...(audience === "men" || audience === "women" || audience === "kids" ? { audience } : {}),
      ...(q.get("q") ? { query: q.get("q") ?? undefined } : {}),
    };
  }
  if (head === "product" && parts[1]) return { name: "product", slug: decodeURIComponent(parts[1]) };
  if (head === "info" && parts[1]) {
    const pages: InfoPage[] = ["about", "shipping", "returns", "privacy", "terms", "contact", "careers"];
    const page = pages.find((x) => x === parts[1]);
    if (page) return { name: "info", page };
  }
  if (head === "success") return { name: "success", number: q.get("number") ?? "", total: Number(q.get("total") ?? 0) };
  if (head === "account") {
    if (parts[1] === "orders" && parts[2] && Number.isFinite(Number(parts[2]))) {
      return { name: "account", section: "order", orderId: Number(parts[2]) };
    }
    const sections: AccountSection[] = ["profile", "addresses", "orders", "track", "settings"];
    const section = sections.find((x) => x === parts[1]);
    return section ? { name: "account", section } : { name: "account" };
  }
  const simple: Route["name"][] = ["checkout", "wishlist", "login", "register", "track", "admin"];
  if (simple.includes(head as Route["name"])) return { name: head } as Route;
  return { name: "home" };
}

function currentHistoryState(): HistoryState | null {
  const st = window.history.state as HistoryState | null;
  return st && st.lifeyRoute ? st : null;
}

// Gives an overlay (sidebar, search) a history entry while it is open:
// Back closes it instead of leaving the page, Forward reopens it, and
// closing it from the UI steps back over its entry. Navigating away
// from inside the overlay replaces its entry (see go()), so Back from
// the destination returns to the page underneath, not the overlay.
function useOverlayHistory(id: string, open: boolean, setOpen: (v: boolean) => void, route: Route) {
  const prevOpen = useRef(false);
  const suppressPush = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const was = prevOpen.current;
    prevOpen.current = open;
    if (open && !was) {
      if (suppressPush.current) { suppressPush.current = false; return; }
      if (currentHistoryState()?.lifeyOverlay === id) return;
      window.history.pushState({ lifeyRoute: route, lifeyOverlay: id } satisfies HistoryState, "", hashForRoute(route));
    } else if (!open && was) {
      if (currentHistoryState()?.lifeyOverlay === id) window.history.back();
    }
    // route is read at open time only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const st = e.state as HistoryState | null;
      const mine = st?.lifeyOverlay === id;
      if (mine && !openRef.current) {
        suppressPush.current = true;
        setOpen(true);
      } else if (!mine && openRef.current) {
        setOpen(false);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [id, setOpen]);
}

export function App() {
  const queryClient = useQueryClient();
  const [route, setRoute] = useState<Route>(() => routeFromHash() ?? { name: "home" });
  const routeRef = useRef(route);
  routeRef.current = route;
  const [guest] = useState(guestId);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("lifey_token"));
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  // Cart drawer: mounted while open/closing, `cartEntered` drives the
  // slide-in/out transform so closing animates back to the right.
  const [cartMounted, setCartMounted] = useState(false);
  const [cartEntered, setCartEntered] = useState(false);
  const cartCloseTimer = useRef<number | undefined>(undefined);

  const openCartVisual = useCallback(() => {
    window.clearTimeout(cartCloseTimer.current);
    setCartMounted(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setCartEntered(true)));
  }, []);

  const closeCartVisual = useCallback(() => {
    setCartEntered(false);
    window.clearTimeout(cartCloseTimer.current);
    cartCloseTimer.current = window.setTimeout(() => setCartMounted(false), 520);
  }, []);

  // Opening the bag pushes a history entry, so the phone/PC Back
  // button closes the bag and returns to the page underneath.
  const openCart = useCallback(() => {
    if (currentHistoryState()?.lifeyCart) { openCartVisual(); return; }
    const entry: HistoryState = { lifeyRoute: routeRef.current, lifeyCart: true };
    // Replacing an overlay entry (menu/search was open) keeps Back
    // from reopening that overlay after the bag.
    if (currentHistoryState()?.lifeyOverlay) {
      window.history.replaceState(entry, "", hashForRoute(routeRef.current));
    } else {
      window.history.pushState(entry, "", hashForRoute(routeRef.current));
    }
    openCartVisual();
  }, [openCartVisual]);

  // Closing from the UI steps back over the bag's entry (popstate
  // plays the slide-out); if we already navigated away from the bag,
  // just slide it out.
  const closeCart = useCallback(() => {
    if (currentHistoryState()?.lifeyCart) window.history.back();
    else closeCartVisual();
  }, [closeCartVisual]);

  // While the cart drawer is open: lock body scroll, Escape closes it.
  useEffect(() => {
    if (!cartMounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [cartMounted, closeCart]);
  const toastTimer = useRef<number | undefined>(undefined);

  const go = useCallback((next: Route) => {
    if (JSON.stringify(next) === JSON.stringify(routeRef.current)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const entry: HistoryState = { lifeyRoute: next };
    // Navigating out of an open overlay replaces its entry, so Back
    // from the new page lands on the page the overlay sat over.
    // Navigating out of the bag pushes, so Back returns to the bag.
    if (currentHistoryState()?.lifeyOverlay) {
      window.history.replaceState(entry, "", hashForRoute(next));
    } else {
      window.history.pushState(entry, "", hashForRoute(next));
    }
    setRoute(next);
  }, []);

  // First entry: replace (never push) so Back from the first page
  // leaves normally. Then Back/Forward restore page + bag state.
  useEffect(() => {
    if (!currentHistoryState()) {
      window.history.replaceState(
        { lifeyRoute: routeRef.current } satisfies HistoryState, "", hashForRoute(routeRef.current),
      );
    }
    const onPop = (e: PopStateEvent) => {
      const st = e.state as HistoryState | null;
      if (st?.lifeyRoute) {
        setRoute(st.lifeyRoute);
        if (st.lifeyCart) openCartVisual();
        else closeCartVisual();
      } else {
        setRoute(routeFromHash() ?? { name: "home" });
        closeCartVisual();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [openCartVisual, closeCartVisual]);

  // Every page change opens at the very top. Scrolling inside go()
  // happens before the new page renders, and the browser's scroll
  // anchoring / focused-element restoration then drags the view back
  // to the old position — so reset after render, again on the next
  // frame, and once more shortly after, to win over both.
  useEffect(() => {
    const toTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.tagName === "BUTTON") active.blur();
    toTop();
    const raf = requestAnimationFrame(toTop);
    const t = window.setTimeout(toTop, 80);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [route]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const identity = useMemo(
    () => ({ guestId: guest, ...(token ? { sessionToken: token } : {}) }),
    [guest, token],
  );

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ sessionToken: token ?? "" }),
    enabled: !!token,
  });
  useEffect(() => {
    if (me.data) setUser(me.data.user);
    if (me.data && !me.data.user && token) {
      localStorage.removeItem("lifey_token");
      setToken(null);
    }
  }, [me.data, token]);

  const cart = useQuery({ queryKey: ["cart", identity], queryFn: () => api.getCart(identity) });
  const wishlist = useQuery({ queryKey: ["wishlist", identity], queryFn: () => api.getWishlist(identity) });

  const setSession = useCallback((nextToken: string | null, nextUser: { name: string; email: string } | null) => {
    if (nextToken) localStorage.setItem("lifey_token", nextToken);
    else localStorage.removeItem("lifey_token");
    setToken(nextToken);
    setUser(nextUser);
    queryClient.invalidateQueries();
  }, [queryClient]);

  const store: Store = {
    route, go, guest, token, user, setSession,
    cartCount: cart.data?.lines.reduce((s, l) => s + l.qty, 0) ?? 0,
    openCart, closeCart,
    wishlistIds: wishlist.data?.products.map((p) => p.id) ?? [],
    toast,
  };

  return (
    <StoreCtx.Provider value={store}>
      <div className="min-h-screen bg-[var(--bg)] pb-24 text-[var(--text)] lg:pb-0">
        <Header />
        <main key={JSON.stringify(route)} className="page-in">
          {route.name === "home" && <HomePage />}
          {route.name === "shop" && <ShopPage route={route} />}
          {route.name === "product" && <ProductPage slug={route.slug} />}
          {route.name === "checkout" && <CheckoutPage />}
          {route.name === "wishlist" && <WishlistPage />}
          {route.name === "account" && <AccountPage section={route.section ?? "dashboard"} orderId={route.orderId} />}
          {route.name === "login" && <AuthPage mode="login" />}
          {route.name === "register" && <AuthPage mode="register" />}
          {route.name === "track" && <TrackPage />}
          {route.name === "info" && <InfoPageView page={route.page} />}
          {route.name === "admin" && <AdminPage />}
          {route.name === "success" && <SuccessPage number={route.number} total={route.total} />}
        </main>
        <Footer />
        <MobileBottomNav />
        {cartMounted && <CartDrawer entered={cartEntered} onClose={closeCart} />}
        {toastMsg && (
          <div role="status" className="toast-in fixed bottom-safe-offset-24 left-1/2 z-[70] -translate-x-1/2 rounded-[6px] bg-[#1d1a16] px-5 py-3 text-sm whitespace-nowrap text-[#f8f3ec] shadow-xl lg:bottom-safe-offset-6">
            {toastMsg}
          </div>
        )}
      </div>
    </StoreCtx.Provider>
  );
}

// ---------- bottom navigation (mobile + tablet, liquid-glass dock) ----------

function MobileBottomNav() {
  const store = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  useOverlayHistory("search-dock", searchOpen, setSearchOpen, store.route);
  const r = store.route.name;
  const activeKey =
    searchOpen ? "search" :
    r === "home" ? "home" :
    r === "shop" || r === "product" ? "shop" :
    r === "wishlist" ? "saved" :
    r === "account" || r === "login" || r === "register" ? "account" : "";

  // One shared black bubble glides behind the active icon (iOS
  // liquid-glass style) instead of the highlight jumping: measured
  // from the active button, moved with a GPU transform and a
  // spring-like ease, with a slight liquid stretch while travelling.
  const dockRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef(new Map<string, HTMLButtonElement>());
  const [bubble, setBubble] = useState<{ left: number; width: number } | null>(null);
  const [bubbleReady, setBubbleReady] = useState(false);

  const measureBubble = useCallback(() => {
    const btn = btnRefs.current.get(activeKey);
    if (!btn || btn.offsetWidth === 0) return;
    setBubble({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [activeKey]);

  useLayoutEffect(() => {
    measureBubble();
    // First placement is instant; later moves glide.
    const raf = requestAnimationFrame(() => setBubbleReady(true));
    return () => cancelAnimationFrame(raf);
  }, [measureBubble]);

  useEffect(() => {
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureBubble());
    ro.observe(dock);
    return () => ro.disconnect();
  }, [measureBubble]);

  const closeSearch = () => setSearchOpen(false);
  const navTo = (route: Route) => {
    closeSearch();
    store.go(route);
  };

  // Cart lives in the header now; the dock carries Search in its place.
  const items: Array<{
    key: string; label: string; icon: typeof Home; target?: Route; badge?: number;
    aria: string; action?: "search";
  }> = [
    { key: "home", label: "Home", icon: Home, target: { name: "home" }, aria: "Home page" },
    { key: "shop", label: "Shop", icon: LayoutGrid, target: { name: "shop" }, aria: "Shop page" },
    { key: "saved", label: "Saved", icon: Bookmark, target: { name: "wishlist" }, badge: store.wishlistIds.length, aria: `Wishlist page, ${store.wishlistIds.length} saved items` },
    { key: "search", label: "Search", icon: Search, action: "search", aria: "Search products" },
    { key: "account", label: "Account", icon: User, target: store.user ? { name: "account" } : { name: "login" }, aria: "Account page" },
  ];
  return (
    <>
      <SearchShutter open={searchOpen} onClose={closeSearch} onNavigate={navTo} />
      <nav
        aria-label="Mobile"
        className="mobile-dock fixed inset-x-0 bottom-safe-offset-1 z-[60] mx-auto w-[calc(100%-24px)] max-w-[430px] md:max-w-[560px] lg:hidden"
      >
        <div ref={dockRef} className="relative flex items-stretch justify-between gap-1 rounded-full border border-white/60 bg-[#fffaf1]/85 p-1.5 shadow-[0_18px_38px_-12px_rgba(29,26,22,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md">
          {/* The gliding black bubble behind the selected section */}
          <span
            aria-hidden="true"
            className="nav-bubble pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full bg-[#1d1a16] shadow-[0_8px_18px_-8px_rgba(29,26,22,0.7)] will-change-transform"
            style={{
              width: bubble?.width ?? 0,
              opacity: bubble && activeKey ? 1 : 0,
              transform: `translateX(${bubble?.left ?? 0}px)`,
              transition: bubbleReady
                ? "transform 520ms cubic-bezier(0.34, 1.25, 0.64, 1), width 520ms cubic-bezier(0.34, 1.25, 0.64, 1), opacity 250ms ease"
                : "opacity 250ms ease",
            }}
          />
          {items.map((item) => {
            const isActive = item.key === activeKey;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                ref={(el) => {
                  if (el) btnRefs.current.set(item.key, el);
                  else btnRefs.current.delete(item.key);
                }}
                type="button"
                aria-label={item.aria}
                aria-current={isActive && item.action !== "search" ? "page" : undefined}
                aria-expanded={item.action === "search" ? searchOpen : undefined}
                onClick={() => {
                  if (item.action === "search") {
                    if (searchOpen) closeSearch();
                    else setSearchOpen(true);
                  } else if (item.target) {
                    closeSearch();
                    store.go(item.target);
                  }
                }}
                className={`relative z-10 flex min-h-[52px] min-w-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-colors duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] active:scale-90 ${isActive ? "text-[#f8f3ec]" : "text-[#5c5347] hover:text-[#1d1a16]"}`}
              >
                <span key={`${item.key}-${isActive}`} className={isActive ? "nav-icon-pop relative" : "relative"}>
                  <Icon size={21} strokeWidth={isActive ? 2.1 : 1.8} className={item.key === "saved" && isActive ? "fill-[#f8f3ec]" : item.key === "saved" && store.wishlistIds.length > 0 ? "fill-[#1d1a16] text-[#1d1a16]" : ""} />
                  {!!item.badge && (
                    <span className={`badge-pop absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[9px] font-bold ${isActive ? "bg-[#f8f3ec] text-[#1d1a16]" : "bg-[#1d1a16] text-[#f8f3ec]"}`}>
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className={`text-[10px] leading-none tracking-[0.04em] ${isActive ? "font-semibold" : "font-medium"}`}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

// ---------- header / footer ----------

const NAV: Array<{ label: string; route: Route }> = [
  { label: "HOME", route: { name: "home" } },
  { label: "SHOP", route: { name: "shop" } },
  { label: "MEN", route: { name: "shop", audience: "men" } },
  { label: "WOMEN", route: { name: "shop", audience: "women" } },
  { label: "KIDS", route: { name: "shop", audience: "kids" } },
  { label: "TRACK ORDER", route: { name: "track" } },
];

// One distinct icon per product category, used in the sidebar menu.
const CATEGORY_ICONS: Record<string, ReactNode> = {
  Shirts: <Shirt size={17} />,
  "T-Shirts": <Layers size={17} />,
  Jeans: <Scissors size={17} />,
  Dresses: <Sparkles size={17} />,
  Kurtas: <PersonStanding size={17} />,
  Jackets: <Snowflake size={17} />,
  Accessories: <Watch size={17} />,
};

function Logo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Lifey — home" className="flex flex-col items-start leading-none">
      <span className="font-display text-[34px] font-semibold tracking-[0.08em]">Lifey</span>
      <span className="mt-1 text-[9px] font-medium tracking-[0.42em] text-[var(--dim)]">CLOTHING CO.</span>
    </button>
  );
}

function SearchSuggestions({ query, onNavigate }: { query: string; onNavigate: (route: Route) => void }) {
  const products = useQuery({ queryKey: ["products", {}], queryFn: () => api.listProducts({}) });
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const matchedProducts = (products.data?.products ?? [])
    .filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
    .slice(0, 6);
  const matchedCategories = CATEGORIES.filter((c) => c.toLowerCase().includes(q));
  return (
    <div className="overflow-hidden border border-[var(--border)] bg-[var(--surface)] text-left shadow-[0_24px_48px_-16px_rgba(29,26,22,0.35)] rounded-[6px]">
      {products.isPending ? (
        <p className="px-4 py-3.5 text-sm text-[var(--dim)]">Searching the collection…</p>
      ) : matchedProducts.length === 0 && matchedCategories.length === 0 ? (
        <div className="flex h-12 items-center justify-center px-4">
          <p className="text-center text-sm font-medium">Result not found</p>
        </div>
      ) : (
        <>
          {matchedCategories.length > 0 && (
            <div className="border-b border-[var(--border)] py-1.5">
              {matchedCategories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onNavigate({ name: "shop", category: c })}
                  className="flex w-full items-center justify-between px-4 py-2 text-sm hover:bg-[#f1e9db]"
                  aria-label={`Browse category ${c}`}
                >
                  <span>
                    <span className="text-[var(--dim)]">Category:</span> {c}
                  </span>
                  <ArrowRight size={14} className="text-[var(--dim)]" />
                </button>
              ))}
            </div>
          )}
          <ul className="py-1.5">
            {matchedProducts.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onNavigate({ name: "product", slug: p.slug })}
                  className="flex w-full items-center gap-3 px-4 py-2 hover:bg-[#f1e9db]"
                  aria-label={`View ${p.name}`}
                >
                  <img src={cardPhoto(p.imageKey)} alt="" className="h-11 w-9 shrink-0 bg-[#efe7d8] object-cover object-center" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block text-[12px] text-[var(--dim)]">{p.category}</span>
                  </span>
                  <span className="text-sm font-medium">{taka(p.price)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate({ name: "shop", query: query.trim() })}
            className="flex w-full items-center justify-center gap-2 border-t border-[var(--border)] px-4 py-2.5 text-[11px] font-semibold tracking-[0.16em] hover:bg-[#f1e9db]"
            aria-label={`See all results for ${query.trim()}`}
          >
            SEE ALL RESULTS <ArrowRight size={13} />
          </button>
        </>
      )}
    </div>
  );
}

// Search shutter: a strip exactly the header's height that slides down
// from the top edge over the header (and shutters back up on close).
// Live suggestions drop down below the header as a dropdown list.
function SearchShutter({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (route: Route) => void }) {
  const [mounted, setMounted] = useState(false);
  const [down, setDown] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setDown(true)));
      return () => cancelAnimationFrame(raf);
    }
    setDown(false);
    const t = setTimeout(() => { setMounted(false); setQuery(""); }, 430);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (down) inputRef.current?.focus();
  }, [down]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[79] cursor-pointer" onClick={onClose} />
      <div
        role="search"
        aria-label="Search"
        className="fixed inset-x-0 top-0 z-[80] transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none"
        style={{ transform: down ? "translateY(0)" : "translateY(-100%)" }}
      >
        <div className="h-16 border-b border-[var(--border)] bg-[var(--surface)] shadow-[0_18px_36px_-18px_rgba(29,26,22,0.45)]">
          {/* The whole header strip is the search bar: the input spans
              the full width, only the search icon sits inside it — no
              Search button, no cross. Close by tapping outside, Esc,
              or tapping Search again; Enter opens the results. */}
          <form
            className="relative flex h-full w-full items-center px-3 md:px-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) onNavigate({ name: "shop", query: query.trim() });
            }}
          >
            <Search size={20} className="pointer-events-none absolute top-1/2 left-6 -translate-y-1/2 text-[var(--dim)] md:left-9" aria-hidden="true" />
            <input
              {...FIELDS.listProducts.query}
              ref={inputRef}
              aria-label="Search products"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shirts, dresses, kurtas…"
              className="h-11 w-full rounded-[6px] border border-[var(--border)] bg-[var(--bg)] pr-4 pl-11 text-base outline-none placeholder:text-[var(--dim)] focus:border-[#a68a64]"
            />
          </form>
        </div>
        {query.trim() && (
          <div className="mx-auto max-h-[60vh] max-w-7xl overflow-y-auto px-4 pt-2 md:px-8">
            <SearchSuggestions query={query} onNavigate={onNavigate} />
          </div>
        )}
      </div>
    </>
  );
}

// PC search (lg+ only): the search icon itself leaves its spot on the
// right and travels quickly into the middle of the header, stretching
// into a pill as it goes. The pill is opaque, so it visibly overlaps
// the nav names (HOME SHOP MEN WOMEN KIDS TRACK ORDER) one after
// another from the right, and it settles covering exactly the space
// those names occupy — never the whole header. The logo on the left
// and the cart on the right stay in view the whole time. Closing (Esc
// or a click outside) plays the same journey in reverse: the bar
// shrinks back into the icon's spot and the nav names reappear from
// underneath. Both ends of the trip are measured from the real icon
// button and the real nav, so the motion stays exact at any PC width.
// Mobile and tablet keep the full-width shutter above, untouched.
function DesktopSearchBar({ open, onClose, onNavigate, onMountedChange, innerRef, navRef, buttonRef }: {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: Route) => void;
  onMountedChange: (mounted: boolean) => void;
  innerRef: RefObject<HTMLDivElement | null>;
  navRef: RefObject<HTMLElement | null>;
  buttonRef: RefObject<HTMLButtonElement | null>;
}) {
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [geo, setGeo] = useState<{ fromLeft: number; fromWidth: number; fromTop: number; toLeft: number; toWidth: number; toTop: number } | null>(null);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const measure = useCallback(() => {
    const inner = innerRef.current;
    const nav = navRef.current;
    const button = buttonRef.current;
    if (!inner || !nav || !button) return null;
    const i = inner.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    if (n.width === 0 || b.width === 0) return null;
    return {
      fromLeft: b.left - i.left,
      fromWidth: b.width,
      fromTop: (b.top + b.bottom) / 2 - i.top,
      // The nav names' own space, plus a hair of breathing room on
      // each side so the pill's border never grazes a letter.
      toLeft: n.left - i.left - 10,
      toWidth: n.width + 20,
      toTop: (n.top + n.bottom) / 2 - i.top,
    };
  }, [innerRef, navRef, buttonRef]);

  useEffect(() => {
    if (open) {
      const g = measure();
      if (g) setGeo(g);
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setExpanded(true)));
      return () => cancelAnimationFrame(raf);
    }
    setExpanded(false);
    const t = setTimeout(() => { setMounted(false); setQuery(""); }, reducedMotion ? 0 : 400);
    return () => clearTimeout(t);
    // reducedMotion is read once per open/close; measure is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, measure]);

  // The header hides its own search icon (and stills the nav) for as
  // long as the travelling pill is on screen, closing trip included.
  useEffect(() => {
    onMountedChange(mounted);
  }, [mounted, onMountedChange]);
  useEffect(() => () => onMountedChange(false), [onMountedChange]);

  useEffect(() => {
    if (expanded) inputRef.current?.focus({ preventScroll: true });
  }, [expanded]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // A resized window moves both the nav and the icon; remeasure so the
  // bar keeps covering the nav space and still knows the way home.
  useEffect(() => {
    if (!mounted) return;
    const onResize = () => {
      const g = measure();
      if (g) setGeo(g);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted, measure]);

  if (!mounted || !geo) return null;
  // Quick, with a soft landing — fast off the mark, never a slow crawl,
  // and a whisper of overshoot as the pill settles over the nav.
  const trip = reducedMotion
    ? "none"
    : expanded
      ? "left 480ms cubic-bezier(0.2,1.06,0.3,1), width 480ms cubic-bezier(0.2,1.06,0.3,1), top 480ms cubic-bezier(0.2,1.06,0.3,1), box-shadow 480ms ease, border-color 480ms ease"
      : "left 380ms cubic-bezier(0.55,0,0.2,1), width 380ms cubic-bezier(0.55,0,0.2,1), top 380ms cubic-bezier(0.55,0,0.2,1), box-shadow 380ms ease, border-color 380ms ease";
  return (
    <>
      {/* Click anywhere outside the bar to send it home. The header's
          logo and cart sit above this layer, so they keep working. */}
      {open && <div aria-hidden="true" className="fixed inset-0 z-[5] cursor-pointer" onClick={onClose} />}
      <div
        role="search"
        aria-label="Search"
        className="absolute z-20 -translate-y-1/2"
        style={{
          left: expanded ? geo.toLeft : geo.fromLeft,
          width: expanded ? geo.toWidth : geo.fromWidth,
          top: expanded ? geo.toTop : geo.fromTop,
          transition: trip,
        }}
      >
        <form
          className="relative h-11 w-full overflow-hidden rounded-full border bg-[var(--surface)]"
          style={{
            borderColor: expanded ? "#d8c9ae" : "rgba(216,201,174,0)",
            boxShadow: expanded
              ? "0 18px 34px -14px rgba(29,26,22,0.38), inset 0 1px 0 rgba(255,255,255,0.8)"
              : "0 2px 8px -4px rgba(29,26,22,0.18)",
            transition: trip,
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) onNavigate({ name: "shop", query: query.trim() });
          }}
        >
          {/* The icon rides the leading edge: it starts exactly where
              the header's search icon sat and ends inside the pill's
              left end, so the eye follows one icon the whole way. */}
          <Search
            size={21}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -translate-y-1/2"
            style={{
              left: expanded ? 16 : (geo.fromWidth - 21) / 2,
              color: expanded ? "#a68a64" : "var(--text)",
              transition: reducedMotion ? "none" : `left ${expanded ? 480 : 380}ms ${expanded ? "cubic-bezier(0.2,1.06,0.3,1)" : "cubic-bezier(0.55,0,0.2,1)"}, color 300ms ease`,
            }}
          />
          <input
            {...FIELDS.listProducts.query}
            ref={inputRef}
            aria-label="Search products"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shirts, dresses, kurtas…"
            className="h-full w-full rounded-full bg-transparent pr-5 pl-[46px] text-base outline-none placeholder:text-[var(--dim)]"
            style={{
              opacity: expanded ? 1 : 0,
              transition: reducedMotion ? "none" : expanded ? "opacity 220ms ease 170ms" : "opacity 90ms ease",
            }}
          />
        </form>
        {/* Live suggestions, exactly as wide as the bar above them. */}
        {open && query.trim() && (
          <div className="absolute inset-x-0 top-full max-h-[60vh] overflow-y-auto pt-2.5">
            <SearchSuggestions query={query} onNavigate={onNavigate} />
          </div>
        )}
      </div>
    </>
  );
}

// The sidebar's scroll area with an iOS-style bubble scrollbar for PC:
// no native scrollbar anywhere. On a fine pointer a small, thin pill
// thumb floats over a hairline track on the right — it fades in softly
// while scrolling (or on hover), glides after the scroll with a spring
// lag, stretches a little like a bubble when you move fast, swells
// under the cursor, and can be dragged or clicked like a real
// scrollbar. Touch screens get no visible bar at all; the menu just
// scrolls. The animation writes styles straight to the DOM each frame,
// so React never re-renders for it.
function BubbleScroll({ children, className = "" }: { children: ReactNode; className?: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [finePointer, setFinePointer] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const anim = useRef({
    y: -1, w: 4.5, thumbOpacity: 0, trackOpacity: 0,
    hovering: false, dragging: false, visibleUntil: 0,
    thumbH: 44, trackTop: 10, trackH: 0, maxScroll: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const apply = () => setFinePointer(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !finePointer) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const a = anim.current;
    a.y = -1;
    a.visibleUntil = performance.now() + 1400; // a soft hello when the menu opens
    const onScroll = () => { a.visibleUntil = performance.now() + 1100; };
    el.addEventListener("scroll", onScroll, { passive: true });

    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const thumb = thumbRef.current;
      const track = trackRef.current;
      const maxScroll = el.scrollHeight - el.clientHeight;
      setCanScroll((v) => (v === maxScroll > 4 ? v : maxScroll > 4));
      if (!thumb || !track || maxScroll <= 4) return;

      // A deliberately small pill: proportional, but capped short so it
      // reads as a dot-like bubble rather than a long bar.
      const trackTop = 10;
      const trackH = el.clientHeight - trackTop * 2;
      const thumbH = Math.min(60, Math.max(34, (el.clientHeight / el.scrollHeight) * trackH * 0.5));
      const targetY = trackTop + (el.scrollTop / maxScroll) * (trackH - thumbH);
      a.thumbH = thumbH; a.trackTop = trackTop; a.trackH = trackH; a.maxScroll = maxScroll;

      if (a.y < 0 || reduced || a.dragging) a.y = targetY;
      else a.y += (targetY - a.y) * 0.16; // spring lag behind the scroll
      const gap = targetY - a.y;
      // Bubble jelly: the faster the scroll, the more the pill stretches
      // along its travel and thins across it, then settles back.
      const stretch = reduced ? 0 : Math.min(0.7, Math.abs(gap) / 85);

      const targetW = a.hovering || a.dragging ? 8.5 : 4.5;
      a.w += (targetW - a.w) * 0.18;
      const active = a.hovering || a.dragging || performance.now() < a.visibleUntil;
      a.thumbOpacity += ((active ? 1 : 0) - a.thumbOpacity) * 0.12;
      a.trackOpacity += ((a.hovering || a.dragging ? 0.6 : active ? 0.3 : 0) - a.trackOpacity) * 0.12;

      thumb.style.height = `${thumbH}px`;
      thumb.style.width = `${a.w}px`;
      thumb.style.right = `${7.5 - a.w / 2}px`;
      thumb.style.opacity = String(a.thumbOpacity);
      thumb.style.transform = `translateY(${a.y}px) scaleY(${1 + stretch}) scaleX(${1 - stretch * 0.3})`;
      thumb.style.backgroundColor = a.dragging ? "rgba(29,26,22,0.78)" : a.hovering ? "rgba(58,49,38,0.68)" : "rgba(122,102,74,0.58)";
      track.style.opacity = String(a.trackOpacity);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", onScroll); };
  }, [finePointer]);

  // Dragging the pill (or clicking the track) scrolls the menu, exactly
  // like the native bar it replaces.
  const dragOffset = useRef(0);
  const scrollToPointer = (clientY: number, wrap: HTMLElement) => {
    const el = scrollRef.current;
    const a = anim.current;
    if (!el || a.trackH <= a.thumbH) return;
    const y = clientY - wrap.getBoundingClientRect().top - dragOffset.current;
    const progress = Math.min(1, Math.max(0, (y - a.trackTop) / (a.trackH - a.thumbH)));
    el.scrollTop = progress * a.maxScroll;
  };
  const onBarPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const a = anim.current;
    const wrap = e.currentTarget.parentElement;
    if (!wrap) return;
    const y = e.clientY - wrap.getBoundingClientRect().top;
    dragOffset.current = y >= a.y && y <= a.y + a.thumbH ? y - a.y : a.thumbH / 2;
    a.dragging = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrollToPointer(e.clientY, wrap);
  };
  const onBarPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!anim.current.dragging) return;
    const wrap = e.currentTarget.parentElement;
    if (wrap) scrollToPointer(e.clientY, wrap);
  };
  const endDrag = () => {
    anim.current.dragging = false;
    anim.current.visibleUntil = performance.now() + 1100;
  };

  return (
    <div className={`relative ${className}`}>
      <div ref={scrollRef} className="lifey-no-scrollbar h-full overflow-y-auto overscroll-contain">
        {children}
      </div>
      {finePointer && canScroll && (
        <>
          <div
            ref={trackRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 bottom-2.5 w-[2px] rounded-full bg-[#d8c9ae]"
            style={{ right: "6.5px", opacity: 0 }}
          />
          <div
            ref={thumbRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 rounded-full shadow-[inset_0_1px_0_rgba(255,253,249,0.55),0_1px_5px_rgba(29,26,22,0.25)] transition-[background-color] duration-200 will-change-transform"
            style={{ opacity: 0 }}
          />
          {/* Generous invisible hit area so the thin pill is easy to grab */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-[18px] cursor-pointer touch-none"
            onPointerEnter={() => { anim.current.hovering = true; }}
            onPointerLeave={() => { anim.current.hovering = false; }}
            onPointerDown={onBarPointerDown}
            onPointerMove={onBarPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />
        </>
      )}
    </div>
  );
}

function Header() {
  const store = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  // PC gets the travelling search pill; tablet and phone keep the
  // full-width shutter. lg is the same line the bottom dock uses.
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches,
  );
  const [desktopSearchMounted, setDesktopSearchMounted] = useState(false);
  const headerInnerRef = useRef<HTMLDivElement>(null);
  const headerNavRef = useRef<HTMLElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  useOverlayHistory("search-header", searchOpen, setSearchOpen, store.route);
  useOverlayHistory("menu", menuOpen, setMenuOpen, store.route);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setIsDesktop(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // While the sidebar is open: lock body scroll, Escape closes it.
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const nav = (route: Route) => {
    setSearchOpen(false);
    setMenuOpen(false);
    setCatOpen(false);
    store.go(route);
  };

  const signOut = async () => {
    if (store.token) {
      try {
        await api.logout({ sessionToken: store.token });
      } catch {
        // Session already gone — signing out locally is enough.
      }
    }
    store.setSession(null, null);
    nav({ name: "home" });
  };

  // Sidebar row: the icon sits in a soft cream disc, the label beside
  // it, and an optional chevron that nudges forward on hover. The row
  // itself is a rounded inset pill, so the hover feels like a bubble
  // rather than a full-width stripe.
  const sideRow = (opts: {
    label: string;
    icon: ReactNode;
    onClick: () => void;
    accent?: string;
    chevron?: boolean;
  }) => (
    <button
      type="button"
      onClick={opts.onClick}
      aria-label={opts.label}
      className="group mx-2.5 flex w-[calc(100%-20px)] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left transition-colors duration-200 hover:bg-[#f1e9db] active:bg-[#eadfc9]"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#ece0cb] bg-[#f6efe1] text-[#5c5347] transition-all duration-200 group-hover:border-[#e0d2b8] group-hover:bg-[#fffdf9] group-hover:shadow-[0_6px_14px_-8px_rgba(29,26,22,0.35)]"
        style={opts.accent ? { color: opts.accent } : undefined}
      >
        {opts.icon}
      </span>
      <span
        className="flex-1 text-[15px] font-medium"
        style={opts.accent ? { color: opts.accent } : undefined}
      >
        {opts.label}
      </span>
      {opts.chevron && (
        <ChevronRight size={17} className="shrink-0 text-[#b7a583] transition-transform duration-200 group-hover:translate-x-0.5" />
      )}
    </button>
  );

  return (
    <>
    <header className={`sticky top-0 border-b border-[var(--border)] bg-[var(--bg)] shadow-[0_6px_24px_-16px_rgba(29,26,22,0.35)] ${menuOpen ? "z-[70]" : "z-50"}`}>
      <div ref={headerInnerRef} className="relative mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 pt-3 pb-2 md:px-8">
        <div className="relative z-10 flex items-center gap-1">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => { setSearchOpen(false); setMenuOpen((v) => !v); }}
            className="p-2"
          >
            <MoreVertical size={21} />
          </button>
          {/* Tablet + PC: the Lifey logo sits on the left, beside the
              three-dot sidebar button, nudged a little to the right so
              it breathes. */}
          <div className="ml-3 hidden md:block lg:ml-6">
            <Logo onClick={() => nav({ name: "home" })} />
          </div>
        </div>
        {/* Tablet + PC: the category/nav names sit in the exact middle
            of the header (tighter on tablet so nothing crowds). On PC
            the search pill travels over exactly this space, so while
            it's out the names stay painted underneath — you watch the
            pill overlap them — but they don't take clicks or focus. */}
        <nav
          ref={headerNavRef}
          aria-label="Main"
          aria-hidden={desktopSearchMounted || undefined}
          className={`absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-4 whitespace-nowrap md:flex lg:gap-7 ${desktopSearchMounted ? "pointer-events-none" : ""}`}
        >
          {NAV.map((item) => (
            <button
              key={item.label}
              type="button"
              tabIndex={desktopSearchMounted ? -1 : undefined}
              onClick={() => nav(item.route)}
              className="text-[11px] font-medium tracking-[0.14em] hover:text-[#a68a64] lg:text-[12px] lg:tracking-[0.18em]"
            >
              {item.label}
            </button>
          ))}
        </nav>
        {/* Mobile only: logo centred as before — three-dot on the left,
            logo in the middle, cart on the right. */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 md:hidden">
          <Logo onClick={() => nav({ name: "home" })} />
        </div>
        <div className="relative z-10 flex items-center gap-1 md:gap-2">
          {/* On PC this icon hands over to the travelling pill the
              moment it mounts, and only comes back once the pill has
              shrunk home into this exact spot. */}
          <button
            ref={searchButtonRef}
            type="button"
            aria-label="Search products"
            aria-expanded={searchOpen}
            tabIndex={desktopSearchMounted ? -1 : undefined}
            onClick={() => setSearchOpen((v) => !v)}
            className={`hidden p-2 transition-opacity duration-150 md:block ${desktopSearchMounted ? "pointer-events-none opacity-0" : ""}`}
          >
            <Search size={21} />
          </button>
          <button type="button" aria-label={`Shopping cart, ${store.cartCount} items`} onClick={() => { setSearchOpen(false); setMenuOpen(false); store.openCart(); }} className="relative p-2">
            <ShoppingCart size={21} />
            {store.cartCount > 0 && (
              <span key={store.cartCount} className="badge-pop absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#1d1a16] text-[10px] text-[#f8f3ec]">
                {store.cartCount}
              </span>
            )}
          </button>
        </div>
        {isDesktop && (
          <DesktopSearchBar
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            onNavigate={nav}
            onMountedChange={setDesktopSearchMounted}
            innerRef={headerInnerRef}
            navRef={headerNavRef}
            buttonRef={searchButtonRef}
          />
        )}
      </div>
      {menuOpen && (
        <div className="absolute inset-x-0 top-0 h-[100dvh]">
          <div aria-hidden="true" className="fade-in absolute inset-0 cursor-pointer bg-black/40" onClick={() => setMenuOpen(false)} />
          <aside aria-label="Menu" className="drawer-in absolute inset-y-0 left-0 flex w-[310px] max-w-[86vw] flex-col overflow-hidden bg-[var(--bg)] shadow-[24px_0_48px_-24px_rgba(29,26,22,0.5)]">
            {/* Welcome panel in Lifey's own colours: warm cream with a
                hairline boutique frame, the serif "L" watermark from
                the account dashboard, and the customer held on a soft
                ivory card — initial medallion, name, email, member
                mark. Guests get the same card, inviting them in. The
                panel stays put; only the menu below it scrolls. */}
            <div className="relative shrink-0 overflow-hidden border-b border-[#e0d2b8] bg-[linear-gradient(165deg,#f7f0e2_0%,#f1e6d2_55%,#eadcbf_100%)] px-5 pt-5 pb-5">
              <span aria-hidden="true" className="font-display pointer-events-none absolute -right-1 -bottom-12 text-[160px] leading-none font-medium text-[#1d1a16]/[0.06] italic select-none">L</span>
              <span aria-hidden="true" className="pointer-events-none absolute inset-[7px] rounded-[16px] border border-[#d8c9ae]/80" />
              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold tracking-[0.34em] text-[#a68a64]">LIFEY · CLOTHING CO.</p>
                    <p className="font-display mt-1.5 text-[26px] leading-tight font-medium text-[#1d1a16]">
                      Welcome to <span className="italic">Lifey</span>
                    </p>
                    <span className="mt-2.5 flex items-center gap-2" aria-hidden="true">
                      <span className="h-px w-9 bg-[#cbbd9d]" />
                      <span className="h-1.5 w-1.5 rotate-45 bg-[#a68a64]" />
                      <span className="h-px w-4 bg-[#cbbd9d]" />
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setMenuOpen(false)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0d2b8] bg-[#fffdf9]/80 text-[#5c5347] transition-all duration-200 hover:bg-[#fffdf9] hover:text-[#1d1a16] active:scale-90"
                  >
                    <X size={16} />
                  </button>
                </div>

                {store.user ? (
                  <>
                    <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-[#e3d5ba] bg-[#fffdf9]/95 p-3.5 shadow-[0_14px_28px_-18px_rgba(29,26,22,0.4)]">
                      <span className="relative shrink-0">
                        <span aria-hidden="true" className="font-display flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#1d1a16] text-[21px] font-semibold text-[#f1e8da] ring-1 ring-[#cbbd9d] ring-offset-2 ring-offset-[#fffdf9]">
                          {store.user.name.trim().charAt(0).toUpperCase() || "L"}
                        </span>
                        <span aria-hidden="true" className="absolute right-0 -bottom-0.5 h-2 w-2 rotate-45 bg-[#a68a64]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-display truncate text-[18px] leading-tight font-semibold text-[#1d1a16]">{store.user.name}</p>
                        <p className="mt-0.5 truncate text-[12.5px] text-[var(--dim)]">{store.user.email}</p>
                        <span className="mt-1.5 inline-block rounded-full bg-[#f1e8da] px-2 py-[3px] text-[8.5px] leading-none font-semibold tracking-[0.2em] text-[#8a7355]">
                          LIFEY MEMBER
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => nav({ name: "account" })}
                        className="flex h-11 flex-[1.35] items-center justify-center gap-2 rounded-full bg-[#1d1a16] text-sm font-semibold text-[#f8f3ec] shadow-[0_12px_22px_-12px_rgba(29,26,22,0.55)] transition-all duration-200 hover:bg-[#2b2620] active:scale-[0.97]"
                      >
                        <LayoutDashboard size={15} /> My Account
                      </button>
                      <button
                        type="button"
                        onClick={signOut}
                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#cbbd9d] bg-[#fffdf9]/60 text-sm font-semibold text-[#5c5347] transition-all duration-200 hover:bg-[#fffdf9] hover:text-[#1d1a16] active:scale-[0.97]"
                      >
                        <LogOut size={15} /> Sign Out
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-[#e3d5ba] bg-[#fffdf9]/95 p-3.5 shadow-[0_14px_28px_-18px_rgba(29,26,22,0.4)]">
                      <span aria-hidden="true" className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border border-dashed border-[#cbbd9d] bg-[#f6efe1] text-[#a68a64]">
                        <User size={22} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-[17px] leading-tight font-semibold text-[#1d1a16]">Browsing as a guest</p>
                        <p className="mt-1 text-[12.5px] leading-snug text-[var(--dim)]">
                          Sign in for your orders, addresses and wishlist.
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => nav({ name: "login" })}
                        className="flex h-11 flex-[1.35] items-center justify-center gap-2 rounded-full bg-[#1d1a16] text-sm font-semibold text-[#f8f3ec] shadow-[0_12px_22px_-12px_rgba(29,26,22,0.55)] transition-all duration-200 hover:bg-[#2b2620] active:scale-[0.97]"
                      >
                        Sign In <ArrowRight size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => nav({ name: "register" })}
                        className="flex h-11 flex-1 items-center justify-center rounded-full border border-[#cbbd9d] bg-[#fffdf9]/60 text-sm font-semibold text-[#5c5347] transition-all duration-200 hover:bg-[#fffdf9] hover:text-[#1d1a16] active:scale-[0.97]"
                      >
                        Register
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
            <BubbleScroll className="min-h-0 flex-1">
            <nav aria-label="Sidebar" className="py-2.5 pb-5">
              {sideRow({ label: "Home", icon: <Home size={20} />, onClick: () => nav({ name: "home" }) })}
              {sideRow({ label: "Shop All", icon: <LayoutGrid size={20} />, onClick: () => nav({ name: "shop" }) })}

              <div aria-hidden="true" className="mx-5 my-2 border-t border-[var(--border)]" />
              <div className="flex items-center gap-3 px-5 pt-2 pb-1.5">
                <p className="text-[10px] font-semibold tracking-[0.28em] text-[#a68a64]">COLLECTIONS</p>
                <span aria-hidden="true" className="h-px flex-1 bg-[#e7dccb]" />
                <span aria-hidden="true" className="h-1 w-1 rotate-45 bg-[#cbbd9d]" />
              </div>
              {sideRow({ label: "Men's Collection", icon: <User size={20} />, chevron: true, onClick: () => nav({ name: "shop", audience: "men" }) })}
              {sideRow({ label: "Women's Collection", icon: <Flower2 size={20} />, chevron: true, onClick: () => nav({ name: "shop", audience: "women" }) })}
              {sideRow({ label: "Kids Collection", icon: <Baby size={20} />, chevron: true, onClick: () => nav({ name: "shop", audience: "kids" }) })}

              <div aria-hidden="true" className="mx-5 my-2 border-t border-[var(--border)]" />
              <div>
                <button
                  type="button"
                  aria-expanded={catOpen}
                  aria-label="Categories"
                  onClick={() => setCatOpen((v) => !v)}
                  className="group mx-2.5 flex w-[calc(100%-20px)] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left transition-colors duration-200 hover:bg-[#f1e9db] active:bg-[#eadfc9]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#ece0cb] bg-[#f6efe1] text-[#5c5347] transition-all duration-200 group-hover:border-[#e0d2b8] group-hover:bg-[#fffdf9]">
                    <Tag size={19} />
                  </span>
                  <span className="flex-1 text-[15px] font-medium">Categories</span>
                  <ChevronDown size={17} className={`shrink-0 text-[var(--dim)] transition-transform duration-300 ${catOpen ? "rotate-180" : ""}`} />
                </button>
                <div className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${catOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <div className="overflow-hidden">
                    <div className="pb-2">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          aria-label={`Shop ${cat}`}
                          onClick={() => nav({ name: "shop", category: cat })}
                          className="group mx-2.5 flex w-[calc(100%-20px)] items-center gap-3 rounded-2xl py-1 pr-2.5 pl-[18px] text-left transition-colors duration-200 hover:bg-[#f1e9db] active:bg-[#eadfc9]"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f6efe1] text-[#5c5347] transition-colors duration-200 group-hover:bg-[#fffdf9]">
                            {CATEGORY_ICONS[cat] ?? <Tag size={17} />}
                          </span>
                          <span className="flex-1 text-sm text-[#5c5347]">{cat}</span>
                          <ChevronRight size={15} className="shrink-0 text-[#b7a583] transition-transform duration-200 group-hover:translate-x-0.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div aria-hidden="true" className="mx-5 my-2 border-t border-[var(--border)]" />
              {sideRow({ label: "New Arrivals", icon: <Star size={20} />, accent: "#2e7d4f", onClick: () => nav({ name: "shop" }) })}
              {sideRow({ label: "Free Delivery", icon: <Truck size={20} />, accent: "#2f6fb2", onClick: () => nav({ name: "info", page: "shipping" }) })}
              {sideRow({ label: "Top Selling", icon: <Flame size={20} />, onClick: () => nav({ name: "shop" }) })}
              {sideRow({ label: "Track Order", icon: <Package size={20} />, onClick: () => nav({ name: "track" }) })}
            </nav>
            </BubbleScroll>
          </aside>
        </div>
      )}
    </header>
    {/* Phone + tablet keep the full-width shutter exactly as before;
        PC search lives inside the header itself (DesktopSearchBar). */}
    {!isDesktop && <SearchShutter open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={nav} />}
    </>
  );
}

function Footer() {
  const store = useStore();

  const linkCls = "block py-0.5 text-[13px] text-[#5c5347] hover:text-[#1d1a16]";
  return (
    <footer className="mt-36 md:mt-48">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-6 px-4 py-7 md:grid-cols-3 md:px-8">
        <div className="col-span-2 md:col-span-1">
          <Logo onClick={() => store.go({ name: "home" })} />
          <p className="mt-2 max-w-[240px] text-[13px] leading-snug text-[#5c5347]">
            Timeless fashion for every occasion. Premium quality.
          </p>
        </div>
        <nav aria-label="Quick links">
          <h3 className="text-[11px] font-semibold tracking-[0.22em]">QUICK LINKS</h3>
          <div className="mt-2.5">
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "about" })}>About Us</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "careers" })}>Careers</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "shop" })}>Shop All</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "track" })}>Track Order</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "admin" })}>Admin</button>
          </div>
        </nav>
        <nav aria-label="Customer service">
          <h3 className="text-[11px] font-semibold tracking-[0.22em]">CUSTOMER SERVICE</h3>
          <div className="mt-2.5">
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "shipping" })}>Shipping Policy</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "returns" })}>Returns &amp; Exchange</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "privacy" })}>Privacy Policy</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "terms" })}>Terms &amp; Conditions</button>
            <button type="button" className={linkCls} onClick={() => store.go({ name: "info", page: "contact" })}>Contact Us</button>
          </div>
        </nav>
      </div>
      <div className="border-t border-[var(--border)] px-4 py-3 text-center text-xs text-[var(--dim)]">
        © {new Date().getFullYear()} Lifey Clothing Co. All rights reserved.
      </div>
    </footer>
  );
}

// ---------- shared ----------

function useIdentity() {
  const store = useStore();
  return useMemo(
    () => ({ guestId: store.guest, ...(store.token ? { sessionToken: store.token } : {}) }),
    [store.guest, store.token],
  );
}

function SectionHeading({ kicker, title }: { kicker?: string; title: string }) {
  return (
    <div className="text-center">
      {kicker && <p className="text-[10px] font-medium tracking-[0.3em] text-[var(--dim)]">{kicker}</p>}
      <h2 className={`font-display text-[22px] leading-tight font-medium md:text-[26px] ${kicker ? "mt-1.5" : ""}`}>{title}</h2>
      <span className="mx-auto mt-2.5 flex items-center justify-center gap-2" aria-hidden="true">
        <span className="h-px w-8 bg-[#d8c9ae]" />
        <span className="h-1.5 w-1.5 rotate-45 bg-[#a68a64]" />
        <span className="h-px w-8 bg-[#d8c9ae]" />
      </span>
    </div>
  );
}

// Entrance wrapper: the `.reveal` CSS animation fades content up once when
// it mounts; `delay` staggers siblings. It always completes on its own.
function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <div className={`reveal ${className}`} style={delay ? { animationDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  );
}

function ProductCard({ product, plain = false, revealDelay = 0 }: { product: Product; plain?: boolean; revealDelay?: number }) {
  const store = useStore();
  const identity = useIdentity();
  const queryClient = useQueryClient();
  // Quick-add from the card uses the default size (M when available,
  // otherwise the first listed size). No toast popup on success — the
  // button's own "Added ✓" state is the confirmation.
  const defaultSize = product.sizes.includes("M") ? "M" : product.sizes[0] ?? "M";

  // Brief "Added ✓" confirmation on the button itself after a tap.
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(addedTimer.current), []);

  const addToCart = useMutation({
    mutationFn: () => api.addToCart({ ...identity, productId: product.id, size: defaultSize, qty: 1 }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      setJustAdded(true);
      window.clearTimeout(addedTimer.current);
      addedTimer.current = window.setTimeout(() => setJustAdded(false), 1400);
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not add to bag."),
  });
  return (
    <article className="group reveal" style={revealDelay ? { animationDelay: `${revealDelay}ms` } : undefined}>
      <div className="relative overflow-hidden rounded-[6px] bg-[#efe7d8] transition-shadow duration-500 group-hover:shadow-[0_20px_38px_-18px_rgba(29,26,22,0.4)]">
        <button
          type="button"
          onClick={() => store.go({ name: "product", slug: product.slug })}
          aria-label={`View ${product.name}`}
          className="relative block w-full overflow-hidden"
        >
          {/* Card photo: each product image is pre-framed into this
              exact 4/5 frame with the subject centered and fully
              visible (see cardPhoto), so every card lines up. */}
          <img
            src={cardPhoto(product.imageKey)}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className="block aspect-[4/5] w-full rounded-none object-cover object-center"
          />
        </button>
        {product.stock <= 0 && (
          <span className="absolute top-0 left-2.5 rounded-b-[6px] bg-[#1d1a16] px-2 py-0.5 text-[9px] leading-tight tracking-[0.14em] text-[#f8f3ec]">
            OUT OF STOCK
          </span>
        )}
        {product.compareAt && product.stock > 0 && !plain && (
          <span className="absolute top-0 left-2.5 rounded-b-[6px] bg-[#f8f3ec] px-2 py-0.5 text-[9px] leading-tight font-semibold tracking-[0.1em]">
            SAVE {taka(product.compareAt - product.price)}
          </span>
        )}
        <button
          type="button"
          aria-label={`Add ${product.name} to cart`}
          disabled={product.stock <= 0 || addToCart.isPending}
          onClick={() => addToCart.mutate()}
          className={`absolute bottom-0 left-1/2 h-[30px] min-h-0 min-w-[108px] -translate-x-1/2 touch-manipulation rounded-t-[6px] rounded-b-none px-[18px] py-0 text-[12px] leading-none font-semibold whitespace-nowrap text-white shadow-[0_-2px_10px_rgba(0,0,0,0.18)] transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black active:scale-[0.92] active:shadow-none active:duration-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${justAdded ? "bg-[#1f6b3a]" : "bg-black hover:bg-[#26221d] active:bg-[#26221d]"} ${product.stock <= 0 ? "opacity-50" : ""}`}
        >
          {justAdded ? "Added ✓" : addToCart.isPending ? "Adding…" : "Add to Cart"}
        </button>
      </div>
      <div className="flex flex-col items-center pt-3 text-center">
        <button
          type="button"
          onClick={() => store.go({ name: "product", slug: product.slug })}
          className={`line-clamp-2 min-h-[2.6em] text-center leading-snug font-medium hover:underline ${plain ? "text-[13px] md:text-sm" : "text-sm"}`}
        >
          {product.name}
        </button>
        <p className={`mt-0.5 flex flex-wrap items-baseline justify-center gap-x-2 text-center ${plain ? "text-[13px] md:text-sm" : "text-sm"}`}>
          {taka(product.price)}
          {product.compareAt && !plain && (
            <span className="whitespace-nowrap text-[var(--dim)] line-through">{taka(product.compareAt)}</span>
          )}
        </p>
      </div>
    </article>
  );
}

// Shop-by-category row: big circle tiles in one horizontal row that
// slides continuously right-to-left, then back left-to-right
// (ping-pong, constant speed, no pauses or steps). Hovering, touching
// or pressing stops it; the user can also drag/swipe it manually, and
// the continuous slide resumes from wherever they let go. A drag never
// triggers a tile tap; a clean tap opens the category.
function CategoryRow({ onPick }: { onPick: (cat: string) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pos = useRef(0); // current translateX, <= 0
  const dir = useRef(-1); // -1 = sliding right-to-left first
  const hovered = useRef(false);
  const focused = useRef(false);
  const onScreen = useRef(true);
  const drag = useRef<{ startX: number; startPos: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => { onScreen.current = entries[0]?.isIntersecting ?? true; },
      { rootMargin: "80px" },
    );
    io.observe(wrap);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const SPEED = 30; // px per second, constant
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const wrap = wrapRef.current;
      const track = trackRef.current;
      const held = hovered.current || focused.current || drag.current || !onScreen.current || document.hidden;
      if (wrap && track && !held) {
        const min = Math.min(0, wrap.clientWidth - track.scrollWidth);
        if (min < 0) {
          pos.current += dir.current * SPEED * (dt / 1000);
          if (pos.current <= min) { pos.current = min; dir.current = 1; }
          if (pos.current >= 0) { pos.current = 0; dir.current = -1; }
          track.style.transform = `translate3d(${pos.current}px,0,0)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const clampPos = (v: number) => {
    const wrap = wrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track) return 0;
    const min = Math.min(0, wrap.clientWidth - track.scrollWidth);
    return Math.min(0, Math.max(min, v));
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    drag.current = { startX: e.clientX, startPos: pos.current, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) d.moved = true;
    if (d.moved) {
      pos.current = clampPos(d.startPos + dx);
      if (trackRef.current) trackRef.current.style.transform = `translate3d(${pos.current}px,0,0)`;
    }
  };
  const endDrag = () => {
    if (drag.current?.moved) suppressClick.current = true;
    drag.current = null;
    // Hover/focus are tracked separately: releasing a press while the
    // cursor is still over the row keeps it paused until mouse-leave.
  };

  return (
    <div
      ref={wrapRef}
      className="mt-6 overflow-hidden md:mt-10"
      style={{ touchAction: "pan-y" }}
      onPointerEnter={(e) => { if (e.pointerType !== "touch") hovered.current = true; }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") hovered.current = false; }}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          suppressClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div ref={trackRef} className="flex w-max flex-nowrap justify-start gap-3 px-1 py-1 will-change-transform select-none sm:gap-4 md:gap-6">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onPick(cat)}
            className="group flex w-[76px] shrink-0 flex-col items-center gap-2 rounded-[6px] sm:w-32 md:gap-3 lg:w-40"
            aria-label={`Shop ${cat}`}
          >
            <span className="block w-full overflow-hidden rounded-full">
              <img
                src={photo(CATEGORY_PHOTOS[cat] ?? "cat-shirts")}
                alt={cat}
                loading="lazy"
                decoding="async"
                draggable={false}
                style={{ objectPosition: CATEGORY_FOCAL[cat] ?? "50% 50%" }}
                className="pointer-events-none aspect-square w-full rounded-full object-cover transition duration-500 group-hover:scale-105"
              />
            </span>
            <span className="text-xs font-medium whitespace-nowrap md:text-sm">{cat}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- home ----------

// Hero banners: one full-frame image per slide — no text, no buttons on
// top of them, the whole slide is the link. The wide 2200x1000 zoomed-out
// banners (hero-wide-1/2/3) are used at every width, so the model stays
// fully in frame inside the inset hero card.
const SLIDES: Array<{ image: string; title: string }> = [
  { image: "hero-wide-1", title: "New Collection" },
  { image: "hero-wide-2", title: "New Season" },
  { image: "hero-wide-3", title: "The Edit" },
];

// Homepage Best Sellers follow the reference order, not the shop sort.
const BEST_SELLER_ORDER = ["linen-shirt", "floral-maxi-dress", "premium-polo", "cotton-kurta-set", "denim-jacket"];

// --- Hero slider: Lifey's original inset-card structure, batabd.com's
// measured slider motion (inspected live 2026-12-17 from the reference's
// own hero implementation and observed across full cycles). The motion:
// stacked layers, no track. The incoming banner sits in its final
// position on top and is revealed by a sharp vertical edge sweeping
// right-to-left for next/autoplay/wrap (mirrored for prev), while the
// outgoing banner slips away underneath the incoming one, drifting
// 12% of the width toward the side the new banner is covering from
// (right for next, left for prev) so it visibly slides under instead
// of sitting still. It stays perfectly clear and sharp at full
// brightness the whole way — no blur, dim, brightness, opacity fade,
// or scale on it; the physical drift is the only motion, and a
// mirrored copy of the same photo parked outside the trailing edge
// fills the vacated strip seamlessly so no background sliver opens
// behind it. A 2px light edge line rides the sweeping boundary,
// fading in by 12% and out after 85%. No rubber-band and no settle
// zoom on the incoming banner. Transition 1150ms autoplay /
// 520ms manual, cubic-bezier(0.22, 1, 0.36, 1) either way.
// Autoplay 5000ms start-to-start,
// indicator switches at transition start, wrap last->first is the same
// forward reveal (no rewind, no clones). Autoplay pauses on hover,
// keyboard focus, offscreen, hidden tab, and while dragging, and
// resumes with its remaining time. Dragging is finger-controlled:
// the reveal and the outgoing under-drift follow the finger exactly
// (scrubbed, opposite to the swipe for the banner underneath) and
// freeze wherever the finger holds; only on release does the slide
// settle — completing if dragged past 24px, snapping back if not.
// Rapid manual input never speeds up, stacks,
// or interrupts a transition: at most one step queues and runs only
// after the current slide settles at full coverage, so no
// previous-banner sliver can remain at an edge.
//
// Glitch-proofing (2026-12-17, user reported a glitch on every slide):
// all three banner layers stay mounted for the life of the slider —
// a slide never mounts/unmounts a layer, so no image decode, raster,
// or layout churn can flash mid-slide. The reveal is a transform
// mask (entering layer slides in while its inner content counter-
// slides, netting a stationary banner revealed by a moving edge),
// not a clip-path sweep: transforms are compositor-only, while
// clip-path repainted the full banner every frame and juddered on
// phones. Finished animations are cancelled only in a layout effect
// AFTER React commits the settled styles, and their fill holds the
// final frame until then — cancelling before the commit used to
// revert the top layer to its fully-clipped inline style for a
// painted frame, flashing the drifted banner underneath on every
// slide. The card and entering layer use overflow-clip, never
// overflow-hidden: hidden makes a scroll container, and with the
// parked mirrored fills overflowing it, tap/focus scroll-into-view
// could scroll the card sideways and shift the rail and banners
// off their places mid-slide; clip cannot be scrolled at all.
const HERO_MS = 1150;
// Manual slides (swipe release, arrows, indicators) run the exact
// same effect/easing/drift, just quicker, so the wait before the
// next slide is ~half a second instead of over a second. Autoplay
// keeps the graceful 1150ms.
const HERO_MANUAL_MS = 520;
const HERO_AUTOPLAY_MS = 5000;
// Fast-off-the-mark easing: the reveal is visibly moving the instant a
// swipe starts it (no dead slow start), then takes its full graceful
// time to land. No scale anywhere — banners never stretch or zoom.
const HERO_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
// Inverse of HERO_EASE for drag scrubbing: given the visual progress
// the finger has reached, the animation-time fraction that renders
// exactly there — so the reveal tracks the finger 1:1 instead of
// racing ahead of it on the fast-out easing curve.
function heroEaseTimeForProgress(p: number) {
  const t = 1 - Math.cbrt(1 - Math.min(1, Math.max(0, p)));
  const u = 1 - t;
  return 3 * u * u * t * 0.22 + 3 * u * t * t * 0.36 + t * t * t;
}

type HeroTransition = {
  seq: number;
  from: number;
  to: number;
  dir: 1 | -1;
  // run: autoplay/button transition playing on its own.
  // scrub: finger-held, animations paused at `progress`.
  // completing / snapping: released, playing out or reversing.
  mode: "run" | "scrub" | "completing" | "snapping";
  progress: number;
  ms: number;
};

function HeroSlider({ onShop }: { onShop: () => void }) {
  const count = SLIDES.length;
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const [trans, setTrans] = useState<HeroTransition | null>(null);
  const transRef = useRef<HeroTransition | null>(null);
  const outerEls = useRef(new Map<number, HTMLDivElement>());
  const innerEls = useRef(new Map<number, HTMLDivElement>());
  const edgeEls = useRef(new Map<number, HTMLSpanElement>());
  const animsRef = useRef(new Map<number, Animation[]>());
  const startedSeqRef = useRef(0);
  const seqRef = useRef(1);
  const busyRef = useRef(false);
  const queuedRef = useRef<{ target: number; dir: 1 | -1 } | null>(null);
  const navigateRef = useRef<((target: number, dir: 1 | -1, manual?: boolean) => void) | null>(null);
  const [hoverPause, setHoverPause] = useState(false);
  const [focusPause, setFocusPause] = useState(false);
  const [hoverSide, setHoverSide] = useState<"left" | "right" | null>(null);
  const [dragging, setDragging] = useState(false);
  const [heroOnScreen, setHeroOnScreen] = useState(true);
  const [docHidden, setDocHidden] = useState(false);
  const heroSectionRef = useRef<HTMLElement>(null);
  const suppressClickRef = useRef(false);
  const swipeRef = useRef<{
    pointerId: number; startX: number; startY: number; dx: number;
    visual: boolean; locked: boolean;
  } | null>(null);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const applyTrans = useCallback((t: HeroTransition | null) => {
    transRef.current = t;
    setTrans(t);
  }, []);

  // --- Autoplay clock: 5000ms start-to-start. Pausing freezes the
  // remaining time (like the reference's progress fill); any slide
  // change restarts the full interval.
  const remainingRef = useRef(HERO_AUTOPLAY_MS);
  const autoplayGenRef = useRef(0);
  const [autoplayReset, setAutoplayReset] = useState(0);
  const resetAutoplay = useCallback(() => {
    remainingRef.current = HERO_AUTOPLAY_MS;
    autoplayGenRef.current += 1;
    setAutoplayReset((r) => r + 1);
  }, []);

  const paused = hoverPause || focusPause || dragging || !heroOnScreen || docHidden;
  useEffect(() => {
    if (reducedMotion || paused) return;
    const gen = autoplayGenRef.current;
    const startedAt = performance.now();
    const t = window.setTimeout(() => {
      remainingRef.current = HERO_AUTOPLAY_MS;
      navigateRef.current?.((activeRef.current + 1) % count, 1, false);
    }, remainingRef.current);
    return () => {
      window.clearTimeout(t);
      // Freeze the remaining time on pause; a reset (slide change)
      // already restored the full interval and must not be debited.
      if (autoplayGenRef.current === gen) {
        remainingRef.current = Math.max(0, remainingRef.current - (performance.now() - startedAt));
      }
    };
  }, [reducedMotion, paused, autoplayReset, count]);

  // Decode every banner up front so a reveal never waits on decode.
  // The layers themselves stay mounted (below), so the decoded
  // bitmaps are the very ones that paint.
  useEffect(() => {
    for (const s of SLIDES) {
      const img = new Image();
      img.src = photo(s.image);
      img.decode?.().catch(() => { /* best-effort warm-up */ });
    }
  }, []);

  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setHeroOnScreen(entries[0]?.isIntersecting ?? true),
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const cancelAnims = useCallback((index: number) => {
    for (const a of animsRef.current.get(index) ?? []) a.cancel();
    animsRef.current.delete(index);
  }, []);
  const cancelAllAnims = useCallback(() => {
    for (const index of [...animsRef.current.keys()]) cancelAnims(index);
  }, [cancelAnims]);
  const currentAnims = useCallback(
    () => [...animsRef.current.values()].flat(),
    [],
  );
  const animDuration = (a: Animation) => {
    const d = a.effect?.getTiming().duration;
    return typeof d === "number" && d > 0 ? d : HERO_MS;
  };

  const beginTransition = useCallback((from: number, to: number, dir: 1 | -1, mode: HeroTransition["mode"], ms: number = HERO_MANUAL_MS) => {
    busyRef.current = true;
    const t: HeroTransition = { seq: seqRef.current++, from, to, dir, mode, progress: 0, ms };
    applyTrans(t);
    return t;
  }, [applyTrans]);

  // A transition landed at exact full coverage. The animations keep
  // their fill (final frame) until the layout effect cancels them
  // after the settled styles commit, so no intermediate frame can
  // show a reverted layer. Then the one queued step, if any, runs —
  // batched into the same commit, straight into the next transition.
  const settleTransition = useCallback((seq: number) => {
    const t = transRef.current;
    if (!t || t.seq !== seq || t.mode === "scrub" || t.mode === "snapping") return;
    busyRef.current = false;
    applyTrans(null);
    const q = queuedRef.current;
    queuedRef.current = null;
    if (q && q.target !== activeRef.current) navigateRef.current?.(q.target, q.dir, true);
  }, [applyTrans]);

  // Snap-back finished (or a direction flip aborted the drag): the
  // original banner is showing again, exactly as before the drag.
  // Same fill-until-commit rule as settle — no flash frame.
  const snapCleanup = useCallback(() => {
    const t = transRef.current;
    if (!t) return;
    busyRef.current = false;
    queuedRef.current = null;
    applyTrans(null);
  }, [applyTrans]);

  const onEnteringFinish = useCallback((seq: number) => {
    const t = transRef.current;
    if (!t || t.seq !== seq) return;
    if (t.mode === "scrub") return; // held at the end; release decides
    if (t.mode === "snapping") { snapCleanup(); return; }
    settleTransition(seq);
  }, [settleTransition, snapCleanup]);

  const startDragTransition = useCallback((dir: 1 | -1) => {
    if (busyRef.current || transRef.current) return false;
    const target = (activeRef.current + dir + count) % count;
    beginTransition(activeRef.current, target, dir, "scrub");
    return true;
  }, [beginTransition, count]);

  const scrubDrag = useCallback((progress: number) => {
    const t = transRef.current;
    if (!t || t.mode !== "scrub") return;
    t.progress = Math.min(0.999, Math.max(0, progress));
    const timeFrac = reducedMotion ? t.progress : heroEaseTimeForProgress(t.progress);
    for (const a of currentAnims()) {
      a.pause();
      a.currentTime = timeFrac * animDuration(a);
    }
  }, [currentAnims, reducedMotion]);

  const navigate = useCallback((target: number, dir: 1 | -1, manual = false) => {
    if (busyRef.current) {
      // A transition always runs its full measured duration. Manual
      // input queues at most one next step for after the settle
      // (repeat clicks overwrite it, never stack or accelerate); an
      // autoplay tick mid-transition is simply dropped.
      if (manual) queuedRef.current = target === activeRef.current ? null : { target, dir };
      return;
    }
    if (target === activeRef.current) {
      resetAutoplay();
      return;
    }
    resetAutoplay();
    beginTransition(activeRef.current, target, dir, "run", manual ? HERO_MANUAL_MS : HERO_MS);
    activeRef.current = target;
    setActive(target);
  }, [beginTransition, resetAutoplay]);

  useEffect(() => { navigateRef.current = navigate; }, [navigate]);

  const goNext = useCallback(() => navigate((activeRef.current + 1) % count, 1, true), [count, navigate]);
  const goPrev = useCallback(() => navigate((activeRef.current - 1 + count) % count, -1, true), [count, navigate]);
  const goToSlide = useCallback((i: number) => {
    if (i === activeRef.current) {
      resetAutoplay();
      return;
    }
    navigate(i, i > activeRef.current ? 1 : -1, true);
  }, [navigate, resetAutoplay]);

  // Start a transition's motion the moment its styles commit (layout
  // effect = after DOM update, before paint), driven by the Web
  // Animations API with the reference's exact durations and easings —
  // compositor-timed transforms only, no per-frame React renders and
  // no clip-path repaint. When no transition is active, this is also
  // where finished animations are cancelled: post-commit, so the
  // settled inline styles are already in place and cancelling the
  // fill cannot flash a reverted frame.
  useLayoutEffect(() => {
    const t = trans;
    if (!t) {
      startedSeqRef.current = 0;
      cancelAllAnims();
      return;
    }
    if (startedSeqRef.current === t.seq) return;
    startedSeqRef.current = t.seq;
    // Stale animations from a transition that was batched straight
    // into this one (queued step / drag direction flip): cancel
    // before starting fresh, still pre-paint.
    cancelAllAnims();
    const outer = outerEls.current.get(t.to);
    const inner = innerEls.current.get(t.to);
    const leaving = outerEls.current.get(t.from);
    if (!outer || !inner || !leaving || typeof outer.animate !== "function") {
      const seq = t.seq;
      window.setTimeout(() => onEnteringFinish(seq), 0);
      return;
    }
    const enteringAnims: Animation[] = [];
    const leavingAnims: Animation[] = [];
    const duration = reducedMotion ? 300 : t.ms;
    if (reducedMotion) {
      const fade = outer.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration, easing: "ease", fill: "both" },
      );
      enteringAnims.push(fade);
      fade.onfinish = () => onEnteringFinish(t.seq);
    } else {
      // Transform mask reveal: the entering layer (overflow hidden)
      // slides in from the covering side while its inner content
      // counter-slides by the same amount, so the banner itself
      // never moves — a sharp edge sweeps across it, exactly like
      // the reference, but compositor-only.
      const mask = outer.animate(
        [
          { transform: `translateX(${t.dir * 100}%)` },
          { transform: "translateX(0%)" },
        ],
        { duration, easing: HERO_EASE, fill: "both" },
      );
      const counter = inner.animate(
        [
          { transform: `translateX(${-t.dir * 100}%)` },
          { transform: "translateX(0%)" },
        ],
        { duration, easing: HERO_EASE, fill: "both" },
      );
      enteringAnims.push(mask, counter);
      const edge = edgeEls.current.get(t.to);
      if (edge) {
        enteringAnims.push(edge.animate(
          [
            { opacity: 0, offset: 0 },
            { opacity: 1, offset: 0.12 },
            { opacity: 1, offset: 0.85 },
            { opacity: 0, offset: 1 },
          ],
          { duration, easing: HERO_EASE, fill: "both" },
        ));
      }
      mask.onfinish = () => onEnteringFinish(t.seq);
      // Under-drift: the outgoing banner slides underneath the
      // incoming one toward the side being covered from, synced to
      // the reveal (same duration/easing). Drift only — it stays
      // perfectly clear and sharp at full brightness, with no
      // blur, dim, brightness, opacity fade, or scale softening.
      leavingAnims.push(leaving.animate(
        [
          { transform: "translateX(0%)" },
          { transform: `translateX(${t.dir * 12}%)` },
        ],
        { duration, easing: HERO_EASE, fill: "both" },
      ));
    }
    animsRef.current.set(t.to, enteringAnims);
    if (leavingAnims.length) animsRef.current.set(t.from, leavingAnims);
    if (t.mode === "run") {
      // Watchdog: if frames were throttled (hidden tab) and the
      // reveal somehow hasn't landed shortly after its duration,
      // force the exact settled state instead of leaving a partial
      // reveal behind. A drag-controlled reveal is exempt: it may
      // be held mid-slide for as long as the finger holds.
      const seq = t.seq;
      window.setTimeout(() => {
        const cur = transRef.current;
        if (cur && cur.seq === seq && cur.mode === "run") settleTransition(seq);
      }, duration + 300);
    } else {
      // Drag-controlled: pin the motion to the finger's progress
      // instead of letting it run on its own. (Release may already
      // have decided complete/snap before this first frame.)
      const timeFrac = reducedMotion ? t.progress : heroEaseTimeForProgress(t.progress);
      for (const a of [...enteringAnims, ...leavingAnims]) {
        a.currentTime = timeFrac * animDuration(a);
        if (t.mode === "scrub") a.pause();
        else if (t.mode === "completing") { a.playbackRate = 1; a.play(); }
        else a.reverse();
      }
    }
  }, [trans, reducedMotion, cancelAllAnims, onEnteringFinish, settleTransition]);

  useEffect(() => () => {
    queuedRef.current = null;
    cancelAllAnims();
  }, [cancelAllAnims]);

  // Drag/swipe: crossing 24px starts the slide immediately.
  // A drag never triggers the slide's Shop click; a plain tap does.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest?.("[data-hero-control]")) return;
    swipeRef.current = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0,
      visual: false,
      // Finger down mid-transition: this gesture must not interrupt
      // or speed up the slide already in flight.
      locked: busyRef.current,
    };
    suppressClickRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && !swipeRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      setHoverSide(ratio < 0.2 ? "left" : ratio > 0.8 ? "right" : null);
    }
    const s = swipeRef.current;
    if (!s || e.pointerId !== s.pointerId) return;
    s.dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (s.locked) {
      if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
      // Swipe during a slide: it can never speed the slide up or stack.
      // At most one step queues (navigate() overwrites, never appends)
      // and runs only after the current banner settles at full coverage.
      if (!s.visual && Math.abs(s.dx) > 24 && Math.abs(s.dx) > Math.abs(dy)) {
        s.visual = true;
        if (s.dx < 0) goNext();
        else goPrev();
      }
      return;
    }
    // Finger-controlled drag: the slide comes only as far as the
    // finger takes it and freezes wherever the finger holds. Swipe
    // right-to-left reveals the next banner while the previous one
    // slips left-to-right underneath it (mirrored the other way) —
    // both motions scrubbed to the same finger progress.
    const width = e.currentTarget.clientWidth || 1;
    const t = transRef.current;
    if (t && t.mode === "scrub") {
      if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
      // Distance dragged in the slide's direction (next = leftward).
      const dist = t.dir === 1 ? -s.dx : s.dx;
      if (dist < -8) {
        // Dragged back past the start and into the other direction:
        // abandon this slide and start the opposite one instead.
        const opposite: 1 | -1 = t.dir === 1 ? -1 : 1;
        snapCleanup();
        if (startDragTransition(opposite)) {
          scrubDrag(Math.abs(s.dx) / width);
        }
      } else {
        scrubDrag(Math.max(0, dist) / width);
      }
      return;
    }
    if (Math.abs(s.dx) > 8 && Math.abs(s.dx) > Math.abs(dy)) {
      if (startDragTransition(s.dx < 0 ? 1 : -1)) {
        s.visual = true;
        setDragging(true);
        if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
        scrubDrag(Math.abs(s.dx) / width);
      }
    }
  };

  const endSwipe = (cancelled: boolean, pointerId?: number) => {
    const s = swipeRef.current;
    if (!s) return;
    if (pointerId !== undefined && pointerId !== s.pointerId) return;
    swipeRef.current = null;
    if (s.visual) setDragging(false);
    if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
    const t = transRef.current;
    if (t && t.mode === "scrub") {
      // Release decides: dragged past 24px in the slide's direction
      // completes it from wherever the finger left it; anything less
      // (or a cancelled gesture) snaps back to the original banner.
      const dist = t.dir === 1 ? -s.dx : s.dx;
      const seq = t.seq;
      if (!cancelled && dist > 24) {
        t.mode = "completing";
        activeRef.current = t.to;
        setActive(t.to);
        resetAutoplay();
        for (const a of currentAnims()) { a.playbackRate = 1; a.play(); }
        window.setTimeout(() => {
          const cur = transRef.current;
          if (cur && cur.seq === seq && cur.mode === "completing") settleTransition(seq);
        }, (1 - heroEaseTimeForProgress(t.progress)) * t.ms + 400);
      } else if (t.progress <= 0.001) {
        snapCleanup();
      } else {
        t.mode = "snapping";
        for (const a of currentAnims()) a.reverse();
        window.setTimeout(() => {
          const cur = transRef.current;
          if (cur && cur.seq === seq && cur.mode === "snapping") snapCleanup();
        }, heroEaseTimeForProgress(t.progress) * t.ms + 400);
      }
      return;
    }
    if (s.locked) return;
    // Fallback for a flick so fast no move event crossed the threshold.
    if (!cancelled && Math.abs(s.dx) > 24) {
      suppressClickRef.current = true;
      if (s.dx < 0) goNext();
      else goPrev();
    }
  };

  const onCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.("[data-hero-control]")) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onShop();
  };

  const onCardKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  return (
    <section ref={heroSectionRef} className="mx-auto max-w-7xl px-3 pt-2 md:px-8 md:pt-4" aria-roledescription="carousel" aria-label="Featured collections">
      <div
        data-hero-card
        data-hero-active={active}
        className="group relative h-[250px] overflow-clip bg-[#a08e76] shadow-[0_24px_48px_-24px_rgba(29,26,22,0.45)] select-none sm:h-[340px] md:h-[460px] lg:h-[530px]"
        style={{ borderRadius: "24px 24px 7% 7% / 24px 24px 26% 26%" }}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setHoverPause(true);
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          setHoverPause(false);
          setHoverSide(null);
        }}
        onPointerDown={onPointerDown}
        onPointerUp={(e) => endSwipe(false, e.pointerId)}
        onPointerCancel={(e) => endSwipe(true, e.pointerId)}
        onLostPointerCapture={(e) => endSwipe(true, e.pointerId)}
        onClick={onCardClick}
        onKeyDown={onCardKeyDown}
        onFocus={(e) => {
          if ((e.target as HTMLElement).matches?.(":focus-visible")) setFocusPause(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusPause(false);
        }}
      >
        {SLIDES.map((s, i) => {
          const role = !trans
            ? (i === active ? "settled" : "hidden")
            : i === trans.to
              ? "entering"
              : i === trans.from
                ? "leaving"
                : "hidden";
          const isTop = role === "entering" || role === "settled";
          return (
            <div
              key={s.image}
              ref={(el) => {
                if (el) outerEls.current.set(i, el);
                else outerEls.current.delete(i);
              }}
              data-hero-layer
              data-slide-index={i}
              data-hero-role={role}
              className={`absolute inset-0 ${role === "entering" ? "overflow-clip" : ""}`}
              style={{
                zIndex: role === "entering" ? 2 : role === "hidden" ? 0 : 1,
                pointerEvents: isTop ? "auto" : "none",
                willChange: role === "entering" || role === "leaving" ? "transform" : undefined,
                // First paint of the entering banner is masked fully
                // off-card; the animation takes over in the layout
                // effect, before that paint can happen.
                transform: role === "entering" && trans && !reducedMotion
                  ? `translateX(${trans.dir * 100}%)`
                  : undefined,
                opacity: role === "entering" && reducedMotion ? 0 : undefined,
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!isTop}
            >
              <div
                ref={(el) => {
                  if (el) innerEls.current.set(i, el);
                  else innerEls.current.delete(i);
                }}
                className="absolute inset-0"
                style={{
                  willChange: role === "entering" ? "transform" : undefined,
                  // Counter-slide guard, paired with the outer mask
                  // above: net banner position is always final.
                  transform: role === "entering" && trans && !reducedMotion
                    ? `translateX(${-trans.dir * 100}%)`
                    : undefined,
                }}
              >
                {/* Trailing-edge extension for the leaving banner:
                    a mirrored copy of the same photo parked just
                    outside the trailing edge, so as the banner drifts
                    underneath (unscaled, full brightness) the strip
                    it vacates shows a seamless continuation of the
                    photo instead of a background sliver. The banner
                    itself is never scaled, dimmed, or blurred. */}
                {/* Both sides, always mounted (clipped by the card
                    while parked outside it) so the fill is already
                    decoded when a slide starts. */}
                {["-100%", "100%"].map((side) => (
                  <div
                    key={side}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 h-full w-full bg-cover bg-[position:72%_50%] md:bg-[position:62%_50%]"
                    style={{
                      left: side,
                      backgroundImage: `url(${photo(s.image)})`,
                      transform: "scaleX(-1)",
                    }}
                  />
                ))}
                <button
                  type="button"
                  aria-label={`Shop the ${s.title}`}
                  tabIndex={isTop ? undefined : -1}
                  className="block h-full w-full cursor-pointer touch-pan-y"
                >
                  <img
                    src={photo(s.image)}
                    alt={isTop ? `Lifey ${s.title}` : ""}
                    decoding="sync"
                    className="absolute inset-0 h-full w-full rounded-none object-cover object-[72%_50%] md:object-[62%_50%]"
                    draggable={false}
                  />
                </button>
              </div>
              {/* 2px light edge riding the sweeping mask boundary
                  (the entering layer's leading edge), fading in by
                  12% and out after 85% of the reveal. Always
                  mounted; only its opacity animates. */}
              <span
                ref={(el) => {
                  if (el) edgeEls.current.set(i, el);
                  else edgeEls.current.delete(i);
                }}
                aria-hidden="true"
                data-hero-seam
                className="pointer-events-none absolute inset-y-0 w-[2px]"
                style={{
                  zIndex: 3,
                  left: trans && trans.dir === 1 ? 0 : undefined,
                  right: trans && trans.dir === -1 ? 0 : undefined,
                  opacity: 0,
                  background: "linear-gradient(180deg, transparent, rgba(255,255,255,0.85) 30%, rgba(255,255,255,0.85) 70%, transparent)",
                }}
              />
            </div>
          );
        })}

        {/* Hover side arrows (desktop): left appears over the left edge,
            right over the right edge. Phones swipe instead. */}
        <button
          type="button"
          data-hero-control
          aria-label="Previous slide"
          onClick={goPrev}
          className={`absolute top-1/2 left-3 z-20 hidden h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md hover:bg-black/45 focus-visible:opacity-100 md:flex ${hoverSide === "left" ? "opacity-100" : "opacity-0"}`}
          style={{
            transform: `translateY(-50%) translateX(${hoverSide === "left" ? 0 : -10}px)`,
            transition: `opacity 350ms ease, transform 450ms ${HERO_EASE}, background-color 300ms ease`,
          }}
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          data-hero-control
          aria-label="Next slide"
          onClick={goNext}
          className={`absolute top-1/2 right-12 z-20 hidden h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-md hover:bg-black/45 focus-visible:opacity-100 md:flex ${hoverSide === "right" ? "opacity-100" : "opacity-0"}`}
          style={{
            transform: `translateY(-50%) translateX(${hoverSide === "right" ? 0 : 10}px)`,
            transition: `opacity 350ms ease, transform 450ms ${HERO_EASE}, background-color 300ms ease`,
          }}
        >
          <ChevronRight size={20} />
        </button>

        {/* 01 / 02 / 03 number rail on the right edge */}
        <div data-hero-control className="absolute top-1/2 right-4 z-20 flex -translate-y-1/2 flex-col items-center md:right-6" role="group" aria-label="Choose slide">
          {SLIDES.map((s, i) => (
            <span key={s.image} className="flex flex-col items-center">
              <button
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                onClick={() => goToSlide(i)}
                className={`px-1 py-0.5 text-[11px] tracking-[0.14em] transition-colors [text-shadow:0_1px_6px_rgba(0,0,0,0.45)] ${i === active ? "font-semibold text-white" : "text-white/55 hover:text-white"}`}
              >
                {String(i + 1).padStart(2, "0")}
              </button>
              {i < count - 1 && (
                <span
                  aria-hidden="true"
                  className="my-1.5 w-px bg-white/70 transition-all duration-500"
                  style={{ height: i === active ? 36 : 20 }}
                />
              )}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function HomePage() {
  const store = useStore();
  const products = useQuery({ queryKey: ["products", {}], queryFn: () => api.listProducts({}) });

  const bestSellers = (products.data?.products ?? [])
    .filter((p) => p.featured)
    .sort((a, b) => {
      const ia = BEST_SELLER_ORDER.indexOf(a.slug);
      const ib = BEST_SELLER_ORDER.indexOf(b.slug);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .slice(0, 5);
  const allProducts = products.data?.products ?? [];
  // Curated homepage sections from the existing catalog.
  const winterCollection = allProducts.filter((p) => p.category === "Jackets").slice(0, 8);
  const formalCollection = allProducts
    .filter((p) => (p.category === "Kurtas" && p.audience !== "kids") || /oxford|formal|classic white shirt|crisp white shirt|white fitted shirt/i.test(p.name))
    .slice(0, 8);
  const tiles: Array<{ label: string; image: string; audience: Audience; focal: string }> = [
    { label: "MEN", image: "tile-men", audience: "men", focal: "82% 50%" },
    { label: "WOMEN", image: "tile-women", audience: "women", focal: "82% 50%" },
    { label: "KIDS", image: "tile-kids", audience: "kids", focal: "82% 50%" },
  ];
  return (
    <div>
      <HeroSlider onShop={() => store.go({ name: "shop" })} />

      {/* Audience tiles — three horizontal ovals in one row: the photo fills
          the pill, the name sits on the left over a soft scrim. The row
          keeps its original full-width size on PC too — the ovals run
          edge to edge with only the small gap between them, because the
          pulled-in, widely spaced version read too small. */}
      <section className="mx-auto max-w-7xl px-2 pt-4 md:px-8 md:pt-8" aria-label="Shop by audience">
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {tiles.map((tile, i) => (
            <Reveal key={tile.label} delay={i * 90} className="overflow-hidden rounded-full shadow-[0_10px_24px_-12px_rgba(29,26,22,0.4)]">
              <button
                type="button"
                onClick={() => store.go({ name: "shop", audience: tile.audience })}
                className="relative block h-14 w-full overflow-hidden rounded-full sm:h-24 md:h-40 lg:h-32"
                aria-label={`Open ${tile.label.toLowerCase()} collection page`}
              >
                <img src={photo(tile.image)} alt={`${tile.label} collection`} loading="lazy" style={{ objectPosition: tile.focal }} className="absolute inset-0 h-full w-full rounded-none object-cover" />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/50 via-black/15 to-transparent" />
                <span className="absolute inset-y-0 left-2.5 flex items-center text-left text-xs font-semibold tracking-[0.08em] text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.5)] sm:left-4 sm:text-base md:left-7 md:text-3xl lg:left-6 lg:text-2xl">{tile.label}</span>
              </button>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Categories — big circle tiles, continuously sliding row */}
      <section className="mx-auto max-w-7xl px-3 pt-10 md:px-8 md:pt-16">
        <Reveal>
        <SectionHeading title="Shop By Category" />
        <CategoryRow onPick={(cat) => store.go({ name: "shop", category: cat })} />
        </Reveal>
      </section>

      {/* Best sellers — small-caps label only, 5 plain cards in one row */}
      <section className="mx-auto max-w-7xl px-3 pt-10 md:px-8 md:pt-16">
        <Reveal>
          <p className="text-center text-[11px] font-medium tracking-[0.34em] text-[var(--dim)]">BEST SELLERS</p>
        </Reveal>
        {products.isPending && <p className="mt-10 text-center text-sm text-[var(--dim)]">Loading the collection…</p>}
        {products.isError && (
          <p role="alert" className="mt-10 text-center text-sm text-red-800">
            The collection could not be loaded. Please reload the page.
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:mt-10 md:gap-x-4 lg:grid-cols-5">
          {bestSellers.map((p, i) => (
            <ProductCard key={p.id} product={p} plain revealDelay={i * 70} />
          ))}
        </div>
      </section>

      {[
        { title: "Winter Collection", items: winterCollection },
        { title: "Formal Collection", items: formalCollection },
      ].map((section) => section.items.length > 0 && (
        <section key={section.title} className="mx-auto max-w-7xl px-3 pt-10 md:px-8 md:pt-16" aria-label={section.title}>
          <SectionHeading title={section.title} />
          <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-10 md:grid-cols-3 md:gap-x-4 lg:grid-cols-4">
            {section.items.map((p, i) => (
              <ProductCard key={p.id} product={p} revealDelay={(i % 4) * 60} />
            ))}
          </div>
        </section>
      ))}

    </div>
  );
}

// ---------- shop ----------

type ShopRoute = Extract<Route, { name: "shop" }>;
type SortKey = "featured" | "price-asc" | "price-desc" | "name";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price Low to High" },
  { value: "price-desc", label: "Price High to Low" },
  { value: "name", label: "Name A to Z" },
];

/* Custom sort dropdown in the Lifey theme — replaces the system select.
   Clicking the field drops a shutter panel down below it (clip-path
   unroll, see theme.css) with the options staggered in; choosing one
   applies the sort and rolls the shutter back up. Outside click, Esc
   or Tab closes it; arrow keys move between options. */
function SortDropdown({ value, onChange }: { value: SortKey; onChange: (next: SortKey) => void }) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeTimer = useRef<number | undefined>(undefined);

  const selected = SORT_OPTIONS.find((o) => o.value === value) ?? SORT_OPTIONS[0]!;

  const close = useCallback(() => {
    setClosing((wasClosing) => {
      if (wasClosing) return wasClosing;
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 190);
      return true;
    });
  }, []);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  const openPanel = (focusSelected: boolean) => {
    window.clearTimeout(closeTimer.current);
    setClosing(false);
    setOpen(true);
    if (focusSelected) {
      const idx = SORT_OPTIONS.findIndex((o) => o.value === value);
      requestAnimationFrame(() => optionRefs.current[idx]?.focus());
    }
  };

  const choose = (next: SortKey) => {
    onChange(next);
    close();
    triggerRef.current?.focus();
  };

  const onRootKeyDown = (e: ReactKeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const current = optionRefs.current.findIndex((el) => el === document.activeElement);
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const next = current === -1
        ? SORT_OPTIONS.findIndex((o) => o.value === value)
        : (current + delta + SORT_OPTIONS.length) % SORT_OPTIONS.length;
      optionRefs.current[next]?.focus();
    }
  };

  return (
    <div ref={rootRef} className="relative" onKeyDown={onRootKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open && !closing}
        aria-label={`Sort products, currently ${selected.label}`}
        onClick={() => (open && !closing ? close() : openPanel(false))}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openPanel(true);
          }
        }}
        className={`flex h-10 w-[212px] max-w-[calc(100vw-6rem)] items-center justify-between gap-2 border bg-[var(--surface)] pr-2.5 pl-3.5 text-left text-sm shadow-none transition-colors duration-200 ${
          open && !closing
            ? "border-[#1d1a16]"
            : "border-[var(--border)] hover:border-[#a68a64]"
        }`}
      >
        <span className="truncate font-medium">{selected.label}</span>
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open && !closing ? "rotate-180 bg-[#1d1a16] text-[#f8f3ec]" : "bg-[#f1e9db] text-[#5c5347]"
          }`}
        >
          <ChevronDown size={15} strokeWidth={2.2} />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Sort products"
          className={`absolute inset-x-0 top-[calc(100%+8px)] z-40 overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-none ${
            closing ? "sort-shutter-out" : "sort-shutter-in"
          }`}
        >
          <p className="px-3.5 pt-3 pb-1.5 text-[10px] font-semibold tracking-[0.24em] text-[var(--dim)]">SORT BY</p>
          <div className="p-1.5 pt-0">
            {SORT_OPTIONS.map((option, i) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  ref={(el) => { optionRefs.current[i] = el; }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => choose(option.value)}
                  style={{ animationDelay: `${60 + i * 45}ms` }}
                  className="sort-option-in flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[var(--text)] transition-colors duration-150 hover:bg-[#f1e9db] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#a68a64] active:bg-[#e9dcc4]"
                >
                  <span className="min-w-0 truncate text-sm font-medium">{option.label}</span>
                  {isSelected && <Check size={17} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ShopPage({ route }: { route: ShopRoute }) {
  const store = useStore();
  const [category, setCategory] = useState<string | undefined>(route.category);
  const [audience, setAudience] = useState<Audience | undefined>(route.audience);
  const [sort, setSort] = useState<SortKey>("featured");
  const [maxPrice, setMaxPrice] = useState(3500);

  useEffect(() => {
    setCategory(route.category);
    setAudience(route.audience);
  }, [route.category, route.audience, route.query]);

  const products = useQuery({
    queryKey: ["products", { query: route.query ?? "" }],
    queryFn: () => api.listProducts(route.query ? { query: route.query } : {}),
  });

  const all = products.data?.products ?? [];
  const filtered = all
    .filter((p) => !category || p.category === category)
    .filter((p) => !audience || p.audience === audience)
    .filter((p) => p.price <= maxPrice);
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "price-asc") return a.price - b.price;
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "name") return a.name.localeCompare(b.name);
    return Number(b.featured) - Number(a.featured);
  });

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 md:px-8 md:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--border)] py-4">
        <label className="flex items-center gap-3 text-sm">
          <span className="text-[var(--dim)]">Max price {taka(maxPrice)}</span>
          <input
            type="range"
            min={500}
            max={3500}
            step={100}
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
            aria-label="Maximum price in Taka"
            className="w-36 accent-[#1d1a16]"
          />
        </label>
        <p className="text-sm text-[var(--dim)]" role="status">{sorted.length} product{sorted.length === 1 ? "" : "s"}</p>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[var(--dim)]">Sort</span>
          <SortDropdown value={sort} onChange={setSort} />
        </div>
      </div>

      {products.isPending && <p className="py-16 text-center text-sm text-[var(--dim)]">Loading products…</p>}
      {products.isError && <p role="alert" className="py-16 text-center text-sm text-red-800">Products could not be loaded. Please reload the page.</p>}
      {products.isSuccess && sorted.length === 0 && (
        <div className="py-16 text-center">
          <p className="font-display text-2xl">Nothing matches those filters</p>
          <p className="mt-2 text-sm text-[var(--dim)]">Try a different category or raise the max price.</p>
          <button
            type="button"
            className="mt-6 border border-[#1d1a16] px-6 py-3 text-[12px] tracking-[0.18em]"
            onClick={() => { setCategory(undefined); setAudience(undefined); setMaxPrice(3500); store.go({ name: "shop" }); }}
          >
            CLEAR FILTERS
          </button>
        </div>
      )}
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4">
        {sorted.map((p, i) => (
          <ProductCard key={p.id} product={p} revealDelay={(i % 4) * 60} />
        ))}
      </div>
    </div>
  );
}

// ---------- product details ----------

function ProductPage({ slug }: { slug: string }) {
  const store = useStore();
  const identity = useIdentity();
  const queryClient = useQueryClient();
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState("");

  const detail = useQuery({ queryKey: ["product", slug], queryFn: () => api.getProduct({ slug }) });
  const product = detail.data?.product ?? null;
  const related = detail.data?.related ?? [];

  useEffect(() => {
    setSize(null);
    setQty(1);
    setSizeError("");
  }, [slug]);

  const add = useMutation({
    mutationFn: () => {
      if (!product || !size) throw new Error("Please select a size first.");
      return api.addToCart({ ...identity, productId: product.id, size, qty });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      store.openCart();
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not add to cart."),
  });
  const toggleWish = useMutation({
    mutationFn: () => {
      if (!product) throw new Error("Product unavailable.");
      return api.toggleWishlist({ ...identity, productId: product.id });
    },
    onSuccess: (res) => {
      store.toast(res.saved ? "Saved to wishlist" : "Removed from wishlist");
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    },
    onError: () => store.toast("Could not update the wishlist."),
  });

  if (detail.isPending) return <p className="py-20 text-center text-sm text-[var(--dim)]">Loading product…</p>;
  if (!product) {
    return (
      <div className="py-20 text-center">
        <p className="font-display text-2xl">This product is no longer available</p>
        <button type="button" onClick={() => store.go({ name: "shop" })} className="mt-6 bg-[#1d1a16] px-6 py-3 text-[12px] tracking-[0.18em] text-[#f8f3ec]">
          CONTINUE SHOPPING
        </button>
      </div>
    );
  }

  const saved = store.wishlistIds.includes(product.id);
  const out = product.stock <= 0;

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 md:px-8 md:pt-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--dim)] md:text-[13px]">
        <button type="button" onClick={() => store.go({ name: "home" })} className="hover:text-[#1d1a16]">Home</button>
        <ChevronRight size={13} />
        <button type="button" onClick={() => store.go({ name: "shop", category: product.category })} className="hover:text-[#1d1a16]">{product.category}</button>
        <ChevronRight size={13} />
        <span className="text-[#1d1a16]">{product.name}</span>
      </nav>

      <div className="mt-4 grid gap-6 md:mt-7 md:grid-cols-2 md:gap-10">
        <div className="relative mx-auto w-full max-w-[440px] overflow-hidden rounded-[6px] bg-[#efe7d8] md:max-w-[520px]">
          <img
            src={cardPhoto(product.imageKey)}
            alt={product.name}
            className="block aspect-[4/5] w-full rounded-none object-cover object-[50%_18%]"
          />
        </div>
        <div>
          <p className="text-[11px] font-medium tracking-[0.3em] text-[var(--dim)]">{product.category.toUpperCase()} · {product.audience.toUpperCase()}</p>
          <h1 className="font-display mt-1.5 text-2xl font-medium md:mt-2 md:text-3xl">{product.name}</h1>
          <p className="mt-3 flex items-baseline gap-3 md:mt-4">
            <span className="font-display text-2xl md:text-3xl">{taka(product.price)}</span>
            {product.compareAt && (
              <>
                <span className="text-base text-[var(--dim)] line-through md:text-lg">{taka(product.compareAt)}</span>
                <span className="bg-[#1d1a16] px-2 py-0.5 text-[11px] font-semibold tracking-[0.1em] text-[#f8f3ec]">
                  SAVE {taka(product.compareAt - product.price)}
                </span>
              </>
            )}
          </p>
          <div className="mt-5 md:mt-7">
            <p className="text-[12px] font-semibold tracking-[0.18em]">
              SELECT SIZE {size && <span className="ml-2 font-normal tracking-normal text-[var(--dim)]">— {size}</span>}
            </p>
            <div className="mt-3 flex items-start gap-2">
              <div className="flex flex-1 flex-wrap gap-2" role="group" aria-label="Sizes">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={size === s}
                    onClick={() => { setSize(s); setSizeError(""); }}
                    className={`min-w-12 border px-4 py-2.5 text-sm ${size === s ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[var(--border)] bg-[var(--surface)]"}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {/* Saved: small icon-only toggle at the far right of the size line */}
              <button
                type="button"
                aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
                aria-pressed={saved}
                onClick={() => toggleWish.mutate()}
                className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center border ${saved ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[var(--border)] bg-[var(--surface)]"}`}
              >
                <Bookmark size={18} className={saved ? "fill-[#f8f3ec]" : ""} />
              </button>
            </div>
            {sizeError && <p role="alert" className="mt-2 text-sm text-red-800">{sizeError}</p>}
          </div>

          <p className="mt-4 text-sm md:mt-5" role="status">
            {out ? <span className="font-medium text-red-800">Out of stock</span> : product.stock <= 5 ? <span className="font-medium text-[#8a5a13]">Only {product.stock} left in stock</span> : <span className="text-[var(--dim)]">In stock, ready to ship</span>}
          </p>

          {/* Quantity + Add to Cart (in Saved's former spot) on one line */}
          <div className="mt-4 flex max-w-[520px] items-stretch gap-3 md:mt-5">
            <div className="flex items-center border border-[var(--border)] bg-[var(--surface)]">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3.5 py-3">
                <Minus size={15} />
              </button>
              <span className="w-8 text-center text-sm font-medium" aria-label={`Quantity ${qty}`}>{qty}</span>
              <button type="button" aria-label="Increase quantity" onClick={() => setQty((q) => Math.min(product.stock, q + 1))} className="px-3.5 py-3">
                <Plus size={15} />
              </button>
            </div>
            <button
              type="button"
              disabled={out || add.isPending}
              onClick={() => {
                if (!size) { setSizeError("Please select a size first."); return; }
                add.mutate();
              }}
              className="flex flex-1 items-center justify-center gap-2 bg-[#1d1a16] px-6 py-3.5 text-[12px] font-medium tracking-[0.2em] whitespace-nowrap text-[#f8f3ec] disabled:opacity-40"
            >
              <ShoppingCart size={16} /> ADD TO CART
            </button>
          </div>

          <p className="mt-5 max-w-[520px] text-[15px] leading-relaxed text-[#5c5347] md:mt-6 md:text-base">{product.description}</p>

        </div>
      </div>

      {related.length > 0 && (
        <section aria-label="Suggestions" className="pt-12 md:pt-20">
          <SectionHeading kicker="SUGGESTIONS FOR YOU" title="You May Also Like" />
          <p className="mx-auto mt-3 max-w-[420px] text-center text-sm leading-relaxed text-[var(--dim)]">
            Pieces like this one first, then our best sellers — picked from the whole collection.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 md:mt-10 lg:grid-cols-4">
            {related.map((p, i) => (
              <ProductCard key={p.id} product={p} revealDelay={(i % 4) * 60} />
            ))}
          </div>
          <div className="mt-12 flex justify-center">
            <button
              type="button"
              onClick={() => store.go({ name: "shop" })}
              className="flex items-center gap-2 border border-[#1d1a16] px-7 py-3 text-[12px] font-medium tracking-[0.2em] transition-colors hover:bg-[#1d1a16] hover:text-[#f8f3ec]"
            >
              SHOP THE FULL COLLECTION <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- cart / checkout ----------

// The cart is a full-screen panel that slides in from the right over
// whatever page is underneath (not a page navigation). Closing slides
// it back out and returns to that page exactly as it was.
function CartDrawer({ entered, onClose }: { entered: boolean; onClose: () => void }) {
  const store = useStore();
  const identity = useIdentity();
  const queryClient = useQueryClient();
  const cart = useQuery({ queryKey: ["cart", identity], queryFn: () => api.getCart(identity) });
  const lines = cart.data?.lines ?? [];

  const update = useMutation({
    mutationFn: (args: { lineId: number; qty: number }) => api.updateCartLine({ ...identity, ...args }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart"] }),
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not update the bag."),
  });

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const delivery = lines.length === 0 || subtotal >= FREE_DELIVERY_OVER ? 0 : DELIVERY_FEE;
  const itemCount = lines.reduce((sum, l) => sum + l.qty, 0);
  const leave = (route: Route) => {
    store.go(route);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Shopping bag">
      {/* Dim layer over the page underneath, fading with the slide */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 transition-opacity duration-500 ease-out ${entered ? "opacity-100" : "opacity-0"}`}
      />
      <div
        className="cart-panel absolute inset-0 flex flex-col bg-[var(--bg)] shadow-[-24px_0_64px_-24px_rgba(29,26,22,0.55)] will-change-transform"
        style={{ transform: entered ? "translateX(0)" : "translateX(100%)" }}
      >
        {/* Drawer top bar: back + title + close */}
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-[var(--border)] bg-[var(--bg)] px-4 py-3 md:px-8">
          <button
            type="button"
            aria-label="Back"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 active:scale-90"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-xl leading-tight font-semibold">Shopping Bag</p>
            <p className="text-[12px] tracking-[0.14em] text-[var(--dim)]">
              {itemCount} {itemCount === 1 ? "ITEM" : "ITEMS"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bag"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1d1a16] text-[#f8f3ec] transition-transform duration-200 active:scale-90"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain">
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-20 md:px-8">
      {cart.isPending && <p className="py-14 text-center text-sm text-[var(--dim)]">Loading your bag…</p>}
      {cart.isSuccess && lines.length === 0 && (
        <div className="py-14 text-center">
          <ShoppingBag size={40} className="mx-auto text-[var(--dim)]" strokeWidth={1.4} />
          <p className="font-display mt-4 text-2xl">Your bag is empty</p>
          <p className="mt-2 text-sm text-[var(--dim)]">Beautiful things are waiting in the collection.</p>
          <button type="button" onClick={() => leave({ name: "shop" })} className="mt-6 bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em] text-[#f8f3ec]">
            START SHOPPING
          </button>
        </div>
      )}
      {lines.length > 0 && (
        <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
          <ul className="divide-y divide-[var(--border)]">
            {lines.map((line) => (
              <li key={line.id} className="flex gap-4 py-5">
                <img src={cardPhoto(line.imageKey)} alt={line.name} className="h-28 w-22 shrink-0 bg-[#efe7d8] object-cover object-center" />
                <div className="flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{line.name}</p>
                      <p className="mt-0.5 text-sm text-[var(--dim)]">Size {line.size}</p>
                    </div>
                    <p className="font-medium">{taka(line.price * line.qty)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div className="flex items-center border border-[var(--border)] bg-[var(--surface)]">
                      <button type="button" aria-label={`Decrease quantity of ${line.name}`} onClick={() => update.mutate({ lineId: line.id, qty: line.qty - 1 })} className="px-2.5 py-1.5">
                        <Minus size={14} />
                      </button>
                      <span className="w-7 text-center text-sm font-medium">{line.qty}</span>
                      <button type="button" aria-label={`Increase quantity of ${line.name}`} onClick={() => update.mutate({ lineId: line.id, qty: line.qty + 1 })} className="px-2.5 py-1.5">
                        <Plus size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${line.name} from bag`}
                      onClick={() => update.mutate({ lineId: line.id, qty: 0 })}
                      className="flex items-center gap-1.5 text-[13px] text-[var(--dim)] hover:text-red-800"
                    >
                      <Trash2 size={15} /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <aside className="h-fit rounded-[6px] bg-[#f3ecdf] p-6">
            <h2 className="text-[12px] font-semibold tracking-[0.22em]">ORDER SUMMARY</h2>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-[#5c5347]">Subtotal</dt><dd className="font-medium">{taka(subtotal)}</dd></div>
              <div className="flex justify-between">
                <dt className="text-[#5c5347]">Delivery</dt>
                <dd className="font-medium">{delivery === 0 ? "Free" : taka(delivery)}</dd>
              </div>
              {delivery > 0 && <p className="text-[13px] text-[var(--dim)]">Add {taka(FREE_DELIVERY_OVER - subtotal)} more for free delivery.</p>}
              <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base font-semibold">
                <dt>Total</dt><dd>{taka(subtotal + delivery)}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => leave({ name: "checkout" })}
              className="mt-6 w-full bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec]"
            >
              PROCEED TO CHECKOUT
            </button>
            <button type="button" onClick={() => leave({ name: "shop" })} className="mt-3 w-full py-2 text-[12px] tracking-[0.16em] underline underline-offset-4">
              CONTINUE SHOPPING
            </button>
          </aside>
        </div>
      )}
    </div>
        </div>
      </div>
    </div>
  );
}

const inputCls = "w-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[#1d1a16]";
const labelCls = "mb-1.5 block text-[12px] font-semibold tracking-[0.14em]";

function CheckoutPage() {
  const store = useStore();
  const identity = useIdentity();
  const queryClient = useQueryClient();
  const cart = useQuery({ queryKey: ["cart", identity], queryFn: () => api.getCart(identity) });
  const lines = cart.data?.lines ?? [];
  const [form, setForm] = useState({ name: store.user?.name ?? "", phone: "", address: "", city: "Dhaka" });
  const [error, setError] = useState("");
  const orderKey = useRef(crypto.randomUUID());

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const delivery = lines.length === 0 || subtotal >= FREE_DELIVERY_OVER ? 0 : DELIVERY_FEE;

  const place = useMutation({
    mutationFn: () =>
      api.placeOrder({
        ...identity, ...form, payment: "cod" as const, clientOrderKey: orderKey.current,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      store.go({ name: "success", number: res.number, total: res.total });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not place the order. Please try again."),
  });

  if (cart.isSuccess && lines.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="font-display text-2xl">Your bag is empty</p>
        <button type="button" onClick={() => store.go({ name: "shop" })} className="mt-6 bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em] text-[#f8f3ec]">
          CONTINUE SHOPPING
        </button>
      </div>
    );
  }

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 md:px-8">
      <SectionHeading kicker="ALMOST THERE" title="Checkout" />
      <form
        className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (form.name.trim().length < 2) { setError("Please enter your full name."); return; }
          if (form.phone.trim().length < 6) { setError("Please enter a valid phone number."); return; }
          if (form.address.trim().length < 8) { setError("Please enter your full delivery address."); return; }
          if (form.city.trim().length < 2) { setError("Please enter your city."); return; }
          place.mutate();
        }}
      >
        <div>
          <h2 className="text-[12px] font-semibold tracking-[0.22em]">DELIVERY DETAILS</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="co-name" className={labelCls}>FULL NAME</label>
              <input {...FIELDS.placeOrder.name} id="co-name" value={form.name} onChange={set("name")} placeholder="Your full name" className={inputCls} />
            </div>
            <div>
              <label htmlFor="co-phone" className={labelCls}>PHONE NUMBER</label>
              <input {...FIELDS.placeOrder.phone} id="co-phone" value={form.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-address" className={labelCls}>DELIVERY ADDRESS</label>
              <input {...FIELDS.placeOrder.address} id="co-address" value={form.address} onChange={set("address")} placeholder="House, road, area" className={inputCls} />
            </div>
            <div>
              <label htmlFor="co-city" className={labelCls}>CITY</label>
              <input {...FIELDS.placeOrder.city} id="co-city" value={form.city} onChange={set("city")} placeholder="City" className={inputCls} />
            </div>
          </div>

          <h2 className="mt-9 text-[12px] font-semibold tracking-[0.22em]">PAYMENT METHOD</h2>
          <div className="mt-4">
            <div className="flex items-start gap-3 border border-[#1d1a16] bg-[var(--surface)] p-4">
              <input type="radio" name="payment" value="cod" checked readOnly aria-label="Cash on Delivery" className="mt-1 accent-[#1d1a16]" />
              <span>
                <span className="block text-sm font-semibold">Cash on Delivery</span>
                <span className="mt-0.5 block text-sm text-[var(--dim)]">Pay in cash when your order arrives at your door.</span>
              </span>
            </div>
          </div>
          {error && <p role="alert" className="mt-5 text-sm text-red-800">{error}</p>}
        </div>

        <aside className="h-fit rounded-[6px] bg-[#f3ecdf] p-6">
          <h2 className="text-[12px] font-semibold tracking-[0.22em]">YOUR ORDER</h2>
          <ul className="mt-5 space-y-3">
            {lines.map((line) => (
              <li key={line.id} className="flex items-center gap-3 text-sm">
                <img src={cardPhoto(line.imageKey)} alt="" className="h-14 w-11 bg-[#efe7d8] object-cover object-center" />
                <span className="flex-1">
                  {line.name}
                  <span className="block text-[13px] text-[var(--dim)]">Size {line.size} × {line.qty}</span>
                </span>
                <span className="font-medium">{taka(line.price * line.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-2.5 border-t border-[var(--border)] pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-[#5c5347]">Subtotal</dt><dd>{taka(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#5c5347]">Delivery</dt><dd>{delivery === 0 ? "Free" : taka(delivery)}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{taka(subtotal + delivery)}</dd></div>
          </dl>
          <button
            type="submit"
            disabled={place.isPending || lines.length === 0}
            className="mt-6 flex w-full items-center justify-center gap-2 bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] disabled:opacity-40"
          >
            <Lock size={14} /> {place.isPending ? "PLACING ORDER…" : "PLACE ORDER"}
          </button>
          <p className="mt-3 text-center text-[13px] text-[var(--dim)]">Prices are confirmed from the store at checkout — no surprises.</p>
        </aside>
      </form>
    </div>
  );
}

function SuccessPage({ number, total }: { number: string; total: number }) {
  const store = useStore();
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <span className="badge-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1d1a16] text-[#f8f3ec]">
        <Package size={28} />
      </span>
      <h1 className="font-display mt-6 text-4xl font-medium">Thank you — order placed!</h1>
      <p className="mt-4 leading-relaxed text-[#5c5347]">
        Your order <strong className="text-[#1d1a16]">{number}</strong> is confirmed with a total of{" "}
        <strong className="text-[#1d1a16]">{taka(total)}</strong>. We will call you shortly to confirm delivery.
        Keep your order number and phone number handy to track it anytime.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => store.go({ name: "track" })} className="bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em] text-[#f8f3ec]">
          TRACK YOUR ORDER
        </button>
        <button type="button" onClick={() => store.go({ name: "shop" })} className="border border-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em]">
          CONTINUE SHOPPING
        </button>
      </div>
    </div>
  );
}

// ---------- wishlist ----------

function WishlistPage() {
  const store = useStore();
  const identity = useIdentity();
  const wishlist = useQuery({ queryKey: ["wishlist", identity], queryFn: () => api.getWishlist(identity) });
  const products = wishlist.data?.products ?? [];
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 md:px-8">
      <SectionHeading kicker="SAVED FOR LATER" title="My Wishlist" />
      {wishlist.isPending && <p className="py-14 text-center text-sm text-[var(--dim)]">Loading your wishlist…</p>}
      {wishlist.isSuccess && products.length === 0 && (
        <div className="py-14 text-center">
          <Bookmark size={40} className="mx-auto text-[var(--dim)]" strokeWidth={1.4} />
          <p className="font-display mt-4 text-2xl">Nothing saved yet</p>
          <p className="mt-2 text-sm text-[var(--dim)]">Tap the bookmark icon below any product to keep it here.</p>
          <button type="button" onClick={() => store.go({ name: "shop" })} className="mt-6 bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em] text-[#f8f3ec]">
            BROWSE THE COLLECTION
          </button>
        </div>
      )}
      <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4">
        {products.map((p, i) => (
          <ProductCard key={p.id} product={p} revealDelay={(i % 4) * 60} />
        ))}
      </div>
    </div>
  );
}

// ---------- auth / account / tracking / info ----------

function paymentLabel(order: Order): string {
  if (order.status === "Cancelled") return "No payment due";
  if (order.payment === "cod") return order.status === "Delivered" ? "Paid on delivery" : "Pay on delivery";
  return order.status === "Delivered" ? "Paid via bKash" : "bKash — confirmed by phone";
}

function OrderCard({ order, onViewDetails, onTrack }: { order: Order; onViewDetails?: () => void; onTrack?: () => void }) {
  const steps = ["Pending", "Confirmed", "Shipped", "Delivered"];
  const stepIndex = order.status === "Cancelled" ? -1 : steps.indexOf(order.status);
  const totalQty = order.items.reduce((sum, item) => sum + item.qty, 0);
  const productCount = order.items.length;
  // Solid, high-contrast status pill — the pale tint blended into the
  // cream card header and was hard to read, especially "Pending".
  const statusStyle =
    order.status === "Cancelled"
      ? "bg-[#b42318] text-white"
      : order.status === "Delivered"
        ? "bg-[#237a4b] text-white"
        : order.status === "Shipped"
          ? "bg-[#2563a8] text-white"
          : order.status === "Confirmed"
            ? "bg-[#1f7a6d] text-white"
            : "bg-[#1d1a16] text-[#f8f3ec]";
  const StatusIcon =
    order.status === "Cancelled" ? X
    : order.status === "Delivered" ? Check
    : order.status === "Shipped" ? Truck
    : order.status === "Confirmed" ? Package
    : Clock;
  return (
    <article className="overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_14px_32px_-20px_rgba(29,26,22,0.45)]">
      {/* Header: order number, date, how much was ordered, status */}
      <div className="flex flex-wrap items-start justify-between gap-3 bg-[#f6efe2] px-5 py-4">
        <div>
          <p className="font-display text-lg leading-tight font-semibold">Order {order.number}</p>
          <p className="mt-1 text-[13px] text-[var(--dim)]">
            {new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            {" · "}
            {totalQty} {totalQty === 1 ? "item" : "items"} · {productCount} {productCount === 1 ? "product" : "products"}
          </p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-bold tracking-[0.06em] shadow-[0_8px_18px_-8px_rgba(29,26,22,0.65)] ring-1 ring-black/10 ${statusStyle}`}>
          <StatusIcon aria-hidden="true" size={15} strokeWidth={2.6} className={order.status === "Pending" ? "animate-pulse text-amber-400" : ""} />
          {order.status}
          {order.status === "Pending" && (
            <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
          )}
        </span>
      </div>

      <div className="px-5 py-4">
        {order.status !== "Cancelled" && (
          <div className="flex items-center gap-1.5" aria-label={`Order progress: ${order.status}`}>
            {steps.map((step, i) => (
              <div key={step} className="flex flex-1 flex-col gap-1.5">
                <span className={`h-1.5 rounded-full ${i < stepIndex ? "bg-[#1d1a16]" : i === stepIndex ? "bg-amber-500" : "bg-[#e7dccb]"}`} />
                <span className={`text-[11px] tracking-wide ${i === stepIndex ? "font-bold text-[#8a5a12]" : i < stepIndex ? "font-semibold" : "text-[var(--dim)]"}`}>{step}</span>
              </div>
            ))}
          </div>
        )}

        {/* Ordered products, with their photos */}
        <ul className="mt-4 divide-y divide-[var(--border)] rounded-[6px] border border-[var(--border)] bg-[#fbf7ee]">
          {order.items.map((item, i) => (
            <li key={i} className="flex items-center gap-3.5 px-3.5 py-3">
              {item.imageKey ? (
                <img
                  src={cardPhoto(item.imageKey)}
                  alt={item.name}
                  loading="lazy"
                  className="h-16 w-[52px] shrink-0 rounded-[6px] bg-[#efe7d8] object-cover object-center"
                />
              ) : (
                <span aria-hidden="true" className="flex h-16 w-[52px] shrink-0 items-center justify-center rounded-[6px] bg-[#efe7d8] text-[var(--dim)]">
                  <ShoppingBag size={20} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="mt-0.5 text-[13px] text-[var(--dim)]">
                  Size {item.size} · Qty {item.qty}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold">{taka(item.price * item.qty)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-[var(--dim)]">
            {order.payment === "cod" ? "Cash on Delivery" : "bKash"} · {paymentLabel(order)} · Deliver to {order.city}
          </span>
          <span className="text-[15px] font-semibold">Total {taka(order.total)}</span>
        </div>
        {(onViewDetails || onTrack) && (
          <div className="mt-4 flex flex-wrap gap-2.5 border-t border-[var(--border)] pt-4">
            {onViewDetails && (
              <button type="button" onClick={onViewDetails} className="inline-flex items-center gap-2 bg-[#1d1a16] px-5 py-2.5 text-[11px] font-medium tracking-[0.16em] text-[#f8f3ec]">
                <Eye size={14} /> VIEW DETAILS
              </button>
            )}
            {onTrack && (
              <button type="button" onClick={onTrack} className="inline-flex items-center gap-2 border border-[#1d1a16] px-5 py-2.5 text-[11px] font-medium tracking-[0.16em]">
                <Truck size={14} /> TRACK ORDER
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function AuthPage({ mode }: { mode: "login" | "register" }) {
  const store = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const auth = useMutation({
    mutationFn: async () => {
      if (mode === "register") {
        return api.register({ name: name.trim(), email: email.trim(), password, guestId: store.guest });
      }
      return api.login({ email: email.trim(), password, guestId: store.guest });
    },
    onSuccess: (res) => {
      store.setSession(res.token, { name: res.name, email: res.email });
      store.toast(`Welcome, ${res.name}`);
      store.go({ name: "account" });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Something went wrong. Please try again."),
  });

  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <SectionHeading kicker={mode === "login" ? "WELCOME BACK" : "JOIN LIFEY"} title={mode === "login" ? "Sign In" : "Create Account"} />
      <form
        className="mt-9 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (mode === "register" && name.trim().length < 2) { setError("Please enter your username."); return; }
          if (!email.includes("@")) { setError("Please enter a valid email address."); return; }
          if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
          auth.mutate();
        }}
      >
        {mode === "register" && (
          <div className="mb-4">
            <label htmlFor="auth-name" className={labelCls}>USERNAME</label>
            <input {...FIELDS.register.name} id="auth-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter username" className={inputCls} />
          </div>
        )}
        <div className="mb-4">
          <label htmlFor="auth-email" className={labelCls}>EMAIL ADDRESS</label>
          {mode === "login" ? (
            <input {...FIELDS.login.email} id="auth-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={inputCls} />
          ) : (
            <input {...FIELDS.register.email} id="auth-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={inputCls} />
          )}
        </div>
        <div>
          <label htmlFor="auth-password" className={labelCls}>PASSWORD</label>
          {mode === "login" ? (
            <input {...FIELDS.login.password} id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={inputCls} />
          ) : (
            <input {...FIELDS.register.password} id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={inputCls} />
          )}
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}
        <button type="submit" disabled={auth.isPending} className="mt-6 w-full bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] disabled:opacity-50">
          {auth.isPending ? "PLEASE WAIT…" : mode === "login" ? "SIGN IN" : "CREATE ACCOUNT"}
        </button>
        <p className="mt-5 text-center text-sm text-[var(--dim)]">
          {mode === "login" ? (
            <>New to Lifey?{" "}
              <button type="button" className="font-medium text-[#1d1a16] underline underline-offset-4" onClick={() => store.go({ name: "register" })}>Create an account</button>
            </>
          ) : (
            <>Already have an account?{" "}
              <button type="button" className="font-medium text-[#1d1a16] underline underline-offset-4" onClick={() => store.go({ name: "login" })}>Sign in</button>
            </>
          )}
        </p>
      </form>
    </div>
  );
}

// ---------- customer account dashboard ----------
// Account section rebuilt to match the Fabrilife customer account
// structure inspected live after the owner signed in personally
// (mobile layout: light page, white radius-20 cards, black primary
// buttons, drawer navigation, 2x2 quick actions, empty states with
// icon-in-circle). Adapted to Lifey's cream/black branding; the
// FabriSquad affiliate and Partner Discount programs are not part of
// Lifey and are intentionally not reproduced. Desktop keeps a left
// sidebar in the same visual system. All data is the signed-in
// customer's real account data.

type Profile = ApiResponse<typeof api, "getAccountProfile">["profile"];
type Address = ApiResponse<typeof api, "getAccountProfile">["addresses"][number];
type AccountData = ApiResponse<typeof api, "getAccountProfile">;

// Bangladesh districts + their real thanas/upazilas live in
// ./bd-areas (bundled open datasets). Division is derived from the
// chosen district.
function divisionForDistrict(district: string): string {
  return BD_DISTRICTS.find((d) => d.name === district)?.division ?? "Dhaka";
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function accountRoute(section: AccountSection): Route {
  return section === "dashboard" ? { name: "account" } : { name: "account", section };
}

// Account design system (Fabrilife structure, Lifey cream/black).
const accountCardCls =
  "rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] p-6 shadow-[0_12px_32px_-20px_rgba(29,26,22,0.35)]";
const primaryBtnCls =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] bg-[#1d1a16] px-6 py-3 text-[15px] font-semibold text-[#f8f3ec] transition-transform active:scale-[0.99] disabled:opacity-50";
const secondaryBtnCls =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] bg-[#f1e8da] px-6 py-3 text-[15px] font-semibold text-[#1d1a16] transition-transform active:scale-[0.99] disabled:opacity-50";
const ghostBtnCls =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] border border-[#ddd2bd] bg-[#fffdf9] px-6 py-3 text-[15px] font-semibold text-[#1d1a16] transition-transform active:scale-[0.99] disabled:opacity-50";
const acctInputCls =
  "h-12 w-full rounded-[10px] border border-[#ddd2bd] bg-white px-4 text-[16px] text-[#1d1a16] outline-none placeholder:text-[#9a8d78] focus:border-[#1d1a16] focus:ring-4 focus:ring-[#1d1a16]/10";
const acctLabelCls = "mb-2 block text-[14px] font-medium text-[#1d1a16]";

function RequiredMark() {
  return <span aria-hidden="true" className="text-[#b42318]"> *</span>;
}

function StatusPill({ status }: { status: string }) {
  const style =
    status === "Cancelled" ? "bg-[#b42318] text-white"
    : status === "Delivered" ? "bg-[#237a4b] text-white"
    : status === "Shipped" ? "bg-[#2563a8] text-white"
    : status === "Confirmed" ? "bg-[#1f7a6d] text-white"
    : "bg-[#1d1a16] text-[#f8f3ec]";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[12px] font-semibold ${style}`}>
      {status}
    </span>
  );
}

function AccountSectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[32px] leading-tight font-bold tracking-tight text-[#1d1a16] md:text-[36px]">{title}</h1>
      {subtitle && <p className="mt-1 text-[16px] text-[#7a6f61]">{subtitle}</p>}
    </div>
  );
}

function AccountEmptyState({ icon, title, message, actionLabel, onAction }: {
  icon: ReactNode; title: string; message: string; actionLabel: string; onAction: () => void;
}) {
  return (
    <div className="rounded-[16px] border border-[#e9dfcd] bg-[#fbf7ee] px-6 py-10 text-center">
      <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f1e8da] text-[#7a6f61]">
        {icon}
      </span>
      <h3 className="mt-4 text-[20px] font-semibold text-[#1d1a16]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-[15px] text-[#7a6f61]">{message}</p>
      <button type="button" onClick={onAction} className={`${primaryBtnCls} mt-6`}>
        {actionLabel}
      </button>
    </div>
  );
}

// Modal sheet used inside the account section (change phone, address
// add/edit): dimmed backdrop, white sheet, sticky header and footer,
// scrollable body. Full-width bottom sheet on phones.
function AccountModal({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);
  // Portal to <body>: the page-transition transform on <main> would
  // otherwise become the containing block for this fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close dialog" onClick={onClose} className="fade-in absolute inset-0 bg-[#1d1a16]/50" />
      <div className="relative flex max-h-[94dvh] w-full flex-col rounded-t-[20px] bg-[#fffdf9] shadow-2xl sm:max-w-lg sm:rounded-[20px]">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#e9dfcd] px-6 py-4">
          <h2 className="text-[20px] font-semibold text-[#1d1a16]">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1e8da] text-[#1d1a16]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        <div className="flex shrink-0 gap-3 border-t border-[#e9dfcd] px-6 py-4">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

// Order card in the account visual system (the shared OrderCard used
// by the public track page is left untouched).
function AccountOrderCard({ order, onViewDetails, onTrack }: {
  order: Order; onViewDetails?: () => void; onTrack?: () => void;
}) {
  const totalQty = order.items.reduce((sum, item) => sum + item.qty, 0);
  return (
    <article className={accountCardCls}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[18px] font-semibold text-[#1d1a16]">Order {order.number}</h3>
          <p className="mt-0.5 text-[14px] text-[#7a6f61]">
            {fmtDate(order.createdAt)} · {totalQty} {totalQty === 1 ? "item" : "items"}
          </p>
        </div>
        <StatusPill status={order.status} />
      </div>
      <ul className="mt-5 divide-y divide-[#e9dfcd]">
        {order.items.map((item, i) => (
          <li key={i} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
            {item.imageKey ? (
              <img src={cardPhoto(item.imageKey)} alt={item.name} loading="lazy" className="h-16 w-[52px] shrink-0 rounded-[10px] bg-[#efe7d8] object-cover object-center" />
            ) : (
              <span aria-hidden="true" className="flex h-16 w-[52px] shrink-0 items-center justify-center rounded-[10px] bg-[#efe7d8] text-[#7a6f61]">
                <ShoppingBag size={20} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium text-[#1d1a16]">{item.name}</p>
              <p className="mt-0.5 text-[13px] text-[#7a6f61]">Size {item.size} · Qty {item.qty}</p>
            </div>
            <span className="shrink-0 text-[15px] font-semibold text-[#1d1a16]">{taka(item.price * item.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e9dfcd] pt-4 text-[14px]">
        <span className="text-[#7a6f61]">
          {order.payment === "cod" ? "Cash on Delivery" : "bKash"} · {paymentLabel(order)}
        </span>
        <span className="text-[16px] font-semibold text-[#1d1a16]">Total {taka(order.total)}</span>
      </div>
      {(onViewDetails || onTrack) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {onViewDetails && (
            <button type="button" onClick={onViewDetails} className={`${primaryBtnCls} min-h-[48px] flex-1 whitespace-nowrap sm:flex-none`}>
              <Eye size={16} /> View Details
            </button>
          )}
          {onTrack && (
            <button type="button" onClick={onTrack} className={`${ghostBtnCls} min-h-[48px] flex-1 whitespace-nowrap sm:flex-none`}>
              <Truck size={16} /> Track Order
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function AccountPage({ section, orderId }: { section: AccountSection; orderId?: number }) {
  const store = useStore();
  const identity = useIdentity();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const orders = useQuery({ queryKey: ["orders", identity], queryFn: () => api.myOrders(identity) });
  const account = useQuery({
    queryKey: ["account-profile", store.token],
    queryFn: () => api.getAccountProfile({ sessionToken: store.token ?? "" }),
    enabled: !!store.token,
  });
  const logout = useMutation({
    mutationFn: () => api.logout({ sessionToken: store.token ?? "" }),
    onSettled: () => {
      store.setSession(null, null);
      store.go({ name: "home" });
    },
  });

  // Guest order details (orders placed on this device without an account).
  if (!store.token && section === "order" && orderId) {
    return (
      <div className="mx-auto max-w-5xl px-5 pt-8 md:px-8">
        <OrderDetailsSection orderId={orderId} />
      </div>
    );
  }

  if (!store.token) {
    return (
      <div className="mx-auto max-w-2xl px-5 pt-8 md:px-8 md:pt-10">
        <AccountSectionHeading title="My Account" subtitle="Sign in to manage your orders, addresses and profile." />
        <section className={accountCardCls} aria-label="Sign in">
          <AccountEmptyState
            icon={<User size={28} strokeWidth={1.6} />}
            title="Sign in to see your account"
            message="Your orders placed as a guest on this device still appear below — or track any order by its reference."
            actionLabel="Sign In"
            onAction={() => store.go({ name: "login" })}
          />
          <button type="button" onClick={() => store.go({ name: "track" })} className={`${ghostBtnCls} mt-4 w-full`}>
            <Truck size={16} /> Track Order
          </button>
        </section>
        {(orders.data?.orders.length ?? 0) > 0 && (
          <div className="mt-8 space-y-4">
            <h2 className="text-[20px] font-semibold text-[#1d1a16]">Orders from this device</h2>
            {orders.data!.orders.map((o) => (
              <AccountOrderCard
                key={o.id}
                order={o}
                onViewDetails={() => store.go({ name: "account", section: "order", orderId: o.id })}
                onTrack={() => store.go({ name: "track" })}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (account.isPending || !account.data) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center md:px-8">
        {account.isError ? (
          <>
            <p role="alert" className="text-[15px] text-red-800">Could not load your account. Please try again.</p>
            <button type="button" onClick={() => account.refetch()} className={`${primaryBtnCls} mt-5`}>Try Again</button>
          </>
        ) : (
          <p className="text-[15px] text-[#7a6f61]">Loading your account…</p>
        )}
      </div>
    );
  }

  const { profile, addresses } = account.data;
  const orderList = orders.data?.orders ?? [];
  const activeSection: AccountSection = section === "order" ? "orders" : section;
  const initial = profile.name.trim().charAt(0).toUpperCase() || "L";

  // Observed Fabrilife nav order (affiliate/partner entries omitted).
  const navItems: Array<{ key: string; label: string; icon: ReactNode; active: boolean; onClick: () => void }> = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={20} />, active: activeSection === "dashboard", onClick: () => store.go(accountRoute("dashboard")) },
    { key: "orders", label: "My Orders", icon: <ClipboardList size={20} />, active: activeSection === "orders", onClick: () => store.go(accountRoute("orders")) },
    { key: "addresses", label: "Addresses", icon: <MapPin size={20} />, active: activeSection === "addresses", onClick: () => store.go(accountRoute("addresses")) },
    { key: "profile", label: "My Profile", icon: <User size={20} />, active: activeSection === "profile", onClick: () => store.go(accountRoute("profile")) },
    { key: "settings", label: "Settings", icon: <Settings size={20} />, active: activeSection === "settings", onClick: () => store.go(accountRoute("settings")) },
    { key: "shop", label: "Shop", icon: <ShoppingBag size={20} />, active: false, onClick: () => store.go({ name: "shop" }) },
    { key: "track", label: "Track Order", icon: <Truck size={20} />, active: activeSection === "track", onClick: () => store.go(accountRoute("track")) },
  ];

  const navRowCls = (active: boolean) =>
    `flex h-[52px] w-full items-center gap-3 rounded-[14px] px-4 text-left text-[16px] transition-colors ${
      active ? "bg-[#f1e8da] font-semibold text-[#1d1a16]" : "text-[#5c5347] hover:bg-[#f6efe2]"
    }`;

  return (
    <div className="mx-auto max-w-7xl px-5 pt-6 md:px-8 md:pt-8">
      <div className="grid items-start gap-8 lg:grid-cols-[272px_1fr]">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-24 hidden overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] shadow-[0_12px_32px_-20px_rgba(29,26,22,0.35)] lg:block">
          <div className="flex items-center gap-3 border-b border-[#e9dfcd] bg-[#f6efe2] px-5 py-5">
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1d1a16] text-[18px] font-semibold text-[#f8f3ec]">{initial}</span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-[#1d1a16]">{profile.name}</span>
              <span className="block truncate text-[13px] text-[#7a6f61]">{profile.email}</span>
            </span>
          </div>
          <nav aria-label="Account" className="space-y-1 p-3">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-current={item.active ? "page" : undefined}
                onClick={item.onClick}
                className={navRowCls(item.active)}
              >
                <span aria-hidden="true" className="flex w-6 shrink-0 justify-center">{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                {item.key === "orders" && orderList.length > 0 && (
                  <span className="rounded-full bg-[#f1e8da] px-2 py-0.5 text-[12px] font-semibold text-[#1d1a16]">{orderList.length}</span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              className={`${navRowCls(false)} disabled:opacity-50`}
            >
              <span aria-hidden="true" className="flex w-6 shrink-0 justify-center"><LogOut size={20} /></span>
              <span className="flex-1">{logout.isPending ? "Signing out…" : "Logout"}</span>
            </button>
          </nav>
        </aside>

        <div className="min-w-0">
          {/* Account bar (mobile + tablet): avatar initial + menu button
              opening the account navigation drawer. */}
          <div className={`mb-6 items-center gap-3 rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] px-4 py-3 shadow-[0_12px_32px_-20px_rgba(29,26,22,0.35)] lg:hidden ${section === "dashboard" ? "hidden" : "flex"}`}>
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1d1a16] text-[16px] font-semibold text-[#f8f3ec]">{initial}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-[#1d1a16]">{profile.name}</span>
              <span className="block truncate text-[13px] text-[#7a6f61]">{profile.email}</span>
            </span>
            <button
              type="button"
              aria-label="Open account menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f1e8da] text-[#1d1a16]"
            >
              <Menu size={20} />
            </button>
          </div>

          {drawerOpen && createPortal(
            <div className="drawer-in fixed inset-0 z-[80] flex flex-col bg-[#fffdf9] lg:hidden" role="dialog" aria-modal="true" aria-label="Account menu">
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#e9dfcd] px-5">
                <span className="font-display text-[22px] font-semibold tracking-wide text-[#1d1a16]">Lifey</span>
                <button
                  type="button"
                  aria-label="Close account menu"
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1e8da] text-[#1d1a16]"
                >
                  <X size={20} />
                </button>
              </div>
              <nav aria-label="Account" className="space-y-1 overflow-y-auto p-4 pb-safe">
                {navItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={item.active ? "page" : undefined}
                    onClick={() => { setDrawerOpen(false); item.onClick(); }}
                    className={navRowCls(item.active)}
                  >
                    <span aria-hidden="true" className="flex w-6 shrink-0 justify-center">{item.icon}</span>
                    <span className="flex-1">{item.label}</span>
                    {item.key === "orders" && orderList.length > 0 && (
                      <span className="rounded-full bg-[#f1e8da] px-2 py-0.5 text-[12px] font-semibold text-[#1d1a16]">{orderList.length}</span>
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => { setDrawerOpen(false); logout.mutate(); }}
                  disabled={logout.isPending}
                  className={`${navRowCls(false)} disabled:opacity-50`}
                >
                  <span aria-hidden="true" className="flex w-6 shrink-0 justify-center"><LogOut size={20} /></span>
                  <span className="flex-1">{logout.isPending ? "Signing out…" : "Logout"}</span>
                </button>
              </nav>
            </div>,
            document.body,
          )}

          {section === "dashboard" && (
            <DashboardSection profile={profile} orders={orderList} ordersLoading={orders.isPending} addressesCount={addresses.length} onOpenMenu={() => setDrawerOpen(true)} />
          )}
          {section === "profile" && <ProfileSection profile={profile} />}
          {section === "addresses" && <AddressesSection addresses={addresses} profile={profile} />}
          {section === "orders" && <OrdersSection orders={orderList} loading={orders.isPending} error={orders.isError} />}
          {section === "order" && orderId && <OrderDetailsSection orderId={orderId} />}
          {section === "track" && <AccountTrackSection profile={profile} />}
          {section === "settings" && <SettingsSection profile={profile} />}
        </div>
      </div>
    </div>
  );
}

function DashboardSection({ profile, orders, ordersLoading, addressesCount, onOpenMenu }: {
  profile: Profile; orders: Order[]; ordersLoading: boolean; addressesCount: number; onOpenMenu: () => void;
}) {
  const store = useStore();
  const initial = profile.name.trim().charAt(0).toUpperCase() || "L";
  const firstName = profile.name.trim().split(/\s+/)[0] ?? profile.name;
  const memberSince = new Date(profile.memberSince).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const latest = orders[0];
  const steps = ["Pending", "Confirmed", "Shipped", "Delivered"];
  const stepIndex = latest ? steps.indexOf(latest.status) : -1;

  const stats = [
    { label: "Orders", value: ordersLoading ? "—" : String(orders.length), icon: <ClipboardList size={16} />, onClick: () => store.go(accountRoute("orders")) },
    { label: "Saved", value: String(store.wishlistIds.length), icon: <Bookmark size={16} />, onClick: () => store.go({ name: "wishlist" }) },
    { label: "In Bag", value: String(store.cartCount), icon: <ShoppingCart size={16} />, onClick: () => store.openCart() },
    { label: "Addresses", value: String(addressesCount), icon: <MapPin size={16} />, onClick: () => store.go(accountRoute("addresses")) },
  ];

  const quickActions = [
    { label: "Edit Profile", hint: "Name, phone & personal details", icon: <Pencil size={20} />, onClick: () => store.go(accountRoute("profile")) },
    { label: "Manage Addresses", hint: "Your saved delivery places", icon: <MapPin size={20} />, onClick: () => store.go(accountRoute("addresses")) },
    { label: "Track Order", hint: "Follow your parcel to your door", icon: <Truck size={20} />, onClick: () => store.go(accountRoute("track")) },
    { label: "Settings", hint: "Alerts, privacy & security", icon: <Settings size={20} />, onClick: () => store.go(accountRoute("settings")) },
  ];

  return (
    <div>
      {/* Editorial welcome band */}
      <section aria-label="Welcome" className="reveal relative overflow-hidden rounded-[24px] bg-[#1d1a16] px-6 py-7 text-[#f8f3ec] md:px-9 md:py-9">
        <span aria-hidden="true" className="font-display pointer-events-none absolute -right-3 -bottom-14 text-[190px] leading-none font-medium text-[#f8f3ec]/[0.07] italic select-none md:text-[240px]">L</span>
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <p className="text-[11px] font-semibold tracking-[0.32em] text-[#cbbd9d] uppercase">Lifey Member</p>
            <button
              type="button"
              aria-label="Open account menu"
              onClick={onOpenMenu}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#f8f3ec]/25 text-[#f8f3ec] transition-colors active:bg-[#f8f3ec]/10 lg:hidden"
            >
              <Menu size={20} />
            </button>
          </div>
          <div className="mt-5 flex items-center gap-4 md:gap-5">
            <span aria-hidden="true" className="font-display flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#f1e8da] text-[28px] font-semibold text-[#1d1a16] ring-1 ring-[#cbbd9d] ring-offset-4 ring-offset-[#1d1a16] md:h-[72px] md:w-[72px] md:text-[32px]">
              {initial}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[30px] leading-[1.08] font-medium break-words md:text-[42px]">
                Welcome back, <span className="italic">{firstName}</span>
              </h1>
              <p className="mt-2 truncate text-[14px] text-[#d8cdb8]">{profile.email}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[#f8f3ec]/15 pt-4 text-[13px] text-[#cbbd9d]">
            <span>Member since {memberSince}</span>
            {profile.phone && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#cbbd9d]/60" />}
            {profile.phone && <span>{profile.phone}</span>}
          </div>
        </div>
      </section>

      {/* Real stats strip */}
      <section aria-label="Your Lifey at a glance" className="reveal mt-5 overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#e9dfcd]" style={{ animationDelay: "70ms" }}>
        <div className="grid grid-cols-2 gap-px md:grid-cols-4">
          {stats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={stat.onClick}
              aria-label={`${stat.label}: ${stat.value}`}
              className="group bg-[#fffdf9] px-5 py-5 text-left transition-colors hover:bg-[#f6efe2] active:bg-[#f1e8da]"
            >
              <span className="flex items-center justify-between text-[#a08c68]">
                <span aria-hidden="true">{stat.icon}</span>
                <ArrowRight size={14} aria-hidden="true" className="opacity-0 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="font-display mt-2 block text-[36px] leading-none font-medium text-[#1d1a16]">{stat.value}</span>
              <span className="mt-1.5 block text-[11px] font-semibold tracking-[0.18em] text-[#7a6f61] uppercase">{stat.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Latest order journey / empty invitation */}
      {ordersLoading && (
        <p className="reveal mt-5 rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] px-6 py-8 text-center text-[15px] text-[#7a6f61]" style={{ animationDelay: "130ms" }}>
          Loading your orders…
        </p>
      )}
      {!ordersLoading && !latest && (
        <section aria-label="Start shopping" className="reveal relative mt-5 overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#f6efe2] px-6 py-9 text-center md:py-11" style={{ animationDelay: "130ms" }}>
          <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1d1a16] text-[#f8f3ec]">
            <ShoppingBag size={24} strokeWidth={1.6} />
          </span>
          <h2 className="font-display mx-auto mt-5 max-w-md text-[28px] leading-tight font-medium text-[#1d1a16] md:text-[32px]">
            Your wardrobe story <span className="italic">begins here</span>
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-[#7a6f61]">
            No orders yet. When you place one, its journey to your door will appear right here.
          </p>
          <button type="button" onClick={() => store.go({ name: "shop" })} className={`${primaryBtnCls} mt-6`}>
            Start Shopping <ArrowRight size={16} />
          </button>
        </section>
      )}
      {!ordersLoading && latest && (
        <section aria-label="Latest order" className="reveal mt-5 rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] px-6 py-6 md:px-7" style={{ animationDelay: "130ms" }}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.24em] text-[#a08c68] uppercase">Latest Order</p>
              <h2 className="font-display mt-1.5 text-[24px] leading-tight font-medium text-[#1d1a16]">
                {latest.number} <span className="text-[17px] text-[#7a6f61] italic">· {taka(latest.total)}</span>
              </h2>
              <p className="mt-1 text-[13px] text-[#7a6f61]">Placed {fmtDate(latest.createdAt)} · {paymentLabel(latest)}</p>
            </div>
            <StatusPill status={latest.status} />
          </div>

          {latest.status === "Cancelled" ? (
            <p className="mt-5 rounded-[14px] bg-[#f6efe2] px-4 py-3.5 text-[14px] text-[#5c5347]">
              This order was cancelled. Anything you need, we are one tap away in Track Order.
            </p>
          ) : (
            <ol aria-label={`Order progress: ${latest.status}`} className="relative mt-7 flex justify-between">
              <span aria-hidden="true" className="absolute top-[13px] right-[12%] left-[12%] h-px bg-[#e2d5ba]" />
              <span
                aria-hidden="true"
                className="absolute top-[13px] left-[12%] h-[2px] bg-[#1d1a16] transition-all duration-700"
                style={{ width: `${stepIndex > 0 ? (stepIndex / (steps.length - 1)) * 76 : 0}%` }}
              />
              {steps.map((step, i) => {
                const done = i < stepIndex;
                const current = i === stepIndex;
                return (
                  <li key={step} className="relative flex w-1/4 flex-col items-center gap-2 text-center">
                    <span
                      aria-hidden="true"
                      className={`flex h-[27px] w-[27px] items-center justify-center rounded-full border text-[12px] ${
                        done || current
                          ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]"
                          : "border-[#ddd2bd] bg-[#fffdf9] text-[#b3a284]"
                      } ${current ? "ring-4 ring-[#f1e8da]" : ""}`}
                    >
                      {done ? <Check size={13} strokeWidth={2.6} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                    </span>
                    <span className={`text-[11px] leading-tight ${current ? "font-bold text-[#1d1a16]" : done ? "font-semibold text-[#5c5347]" : "text-[#a08c68]"}`}>
                      {step}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => store.go({ name: "account", section: "order", orderId: latest.id })}
              className={`${primaryBtnCls} min-h-[48px] flex-1 whitespace-nowrap sm:flex-none`}
            >
              <Eye size={16} /> View Details
            </button>
            <button
              type="button"
              onClick={() => store.go(accountRoute("track"))}
              className={`${ghostBtnCls} min-h-[48px] flex-1 whitespace-nowrap sm:flex-none`}
            >
              <Truck size={16} /> Track Order
            </button>
          </div>
        </section>
      )}

      {/* Quick actions */}
      <section aria-label="Quick actions" className="reveal mt-9" style={{ animationDelay: "190ms" }}>
        <div className="flex items-center gap-4">
          <h2 className="font-display text-[24px] font-medium whitespace-nowrap text-[#1d1a16] md:text-[28px]">
            Quick <span className="italic">actions</span>
          </h2>
          <span aria-hidden="true" className="h-px flex-1 bg-[#e2d5ba]" />
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2">
          {quickActions.map((item, i) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="group relative overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] p-5 text-left transition-colors duration-300 hover:border-[#1d1a16] hover:bg-[#1d1a16] active:scale-[0.99]"
            >
              <span aria-hidden="true" className="font-display absolute top-4 right-5 text-[15px] text-[#c9b992] italic transition-colors group-hover:text-[#cbbd9d]">
                0{i + 1}
              </span>
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1e8da] text-[#1d1a16] transition-colors duration-300 group-hover:bg-[#f8f3ec] group-hover:text-[#1d1a16]">
                {item.icon}
              </span>
              <span className="font-display mt-4 block text-[20px] leading-snug font-medium text-[#1d1a16] transition-colors duration-300 group-hover:text-[#f8f3ec]">
                {item.label}
              </span>
              <span className="mt-1 block text-[13px] text-[#7a6f61] transition-colors duration-300 group-hover:text-[#d8cdb8]">
                {item.hint}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent orders */}
      {!ordersLoading && orders.length > 0 && (
        <section aria-label="Recent orders" className="reveal mt-9" style={{ animationDelay: "250ms" }}>
          <div className="flex items-center gap-4">
            <h2 className="font-display text-[24px] font-medium whitespace-nowrap text-[#1d1a16] md:text-[28px]">
              Recent <span className="italic">orders</span>
            </h2>
            <span aria-hidden="true" className="h-px flex-1 bg-[#e2d5ba]" />
            <button
              type="button"
              onClick={() => store.go(accountRoute("orders"))}
              className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-[#1d1a16] underline-offset-4 hover:underline"
            >
              View All <ArrowRight size={15} />
            </button>
          </div>
          <div className="mt-5 overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9]">
            <ul className="divide-y divide-[#efe6d3]">
              {orders.slice(0, 3).map((order) => {
                const first = order.items[0];
                const qty = order.items.reduce((s, item) => s + item.qty, 0);
                return (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => store.go({ name: "account", section: "order", orderId: order.id })}
                      aria-label={`View order ${order.number}, ${order.status}, ${taka(order.total)}`}
                      className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f6efe2] active:bg-[#f1e8da] md:px-6"
                    >
                      {first?.imageKey ? (
                        <img src={cardPhoto(first.imageKey)} alt="" loading="lazy" className="h-[72px] w-[58px] shrink-0 rounded-[12px] bg-[#efe7d8] object-cover object-center" />
                      ) : (
                        <span aria-hidden="true" className="flex h-[72px] w-[58px] shrink-0 items-center justify-center rounded-[12px] bg-[#efe7d8] text-[#7a6f61]"><ShoppingBag size={20} /></span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-[#1d1a16]">
                          {first?.name ?? `Order ${order.number}`}
                          {order.items.length > 1 && <span className="font-normal text-[#7a6f61]"> +{order.items.length - 1} more</span>}
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] text-[#7a6f61]">
                          {order.number} · {fmtDate(order.createdAt)} · {qty} {qty === 1 ? "item" : "items"}
                        </span>
                        <span className="font-display mt-1 block text-[17px] font-medium text-[#1d1a16]">{taka(order.total)}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-2">
                        <StatusPill status={order.status} />
                        <ChevronRight size={17} aria-hidden="true" className="text-[#a08c68]" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[20px] bg-[#f1e8da] px-6 py-5">
            <p className="font-display text-[20px] leading-snug font-medium text-[#1d1a16]">
              New season, <span className="italic">new silhouettes.</span>
            </p>
            <button type="button" onClick={() => store.go({ name: "shop" })} className={`${primaryBtnCls} min-h-[48px]`}>
              Shop Now <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function ProfileSection({ profile }: { profile: Profile }) {
  const store = useStore();
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth);
  const [gender, setGender] = useState(profile.gender);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");

  const applyProfile = (next: Profile) => {
    queryClient.setQueryData<AccountData>(["account-profile", store.token], (old) =>
      old ? { ...old, profile: next } : old,
    );
    queryClient.invalidateQueries({ queryKey: ["account-profile"] });
  };

  const save = useMutation({
    mutationFn: () => api.updateProfile({
      sessionToken: store.token ?? "",
      name: name.trim(), email: email.trim(), dateOfBirth, gender,
    }),
    onSuccess: (res) => {
      setSaved(true);
      store.setSession(store.token, { name: res.profile.name, email: res.profile.email });
      applyProfile(res.profile);
      store.toast("Profile saved");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save your profile. Please try again."),
  });

  const changePhone = useMutation({
    mutationFn: () => api.changePhone({ sessionToken: store.token ?? "", phone: newPhone.trim() }),
    onSuccess: (res) => {
      applyProfile(res.profile);
      setPhoneModalOpen(false);
      setNewPhone("");
      setPhoneError("");
      store.toast("Phone number saved");
    },
    onError: (e) => setPhoneError(e instanceof Error ? e.message : "Could not save your phone number. Please try again."),
  });

  const dirty =
    name !== profile.name || email !== profile.email ||
    dateOfBirth !== profile.dateOfBirth || gender !== profile.gender;
  const initial = profile.name.trim().charAt(0).toUpperCase() || "L";

  return (
    <div>
      <AccountSectionHeading title="My Profile" subtitle="View and update your personal information." />

      <section className={`${accountCardCls} text-center`} aria-label="Account identity">
        <span aria-hidden="true" className="mx-auto flex h-[112px] w-[112px] items-center justify-center rounded-full bg-[#1d1a16] text-[44px] font-semibold text-[#f8f3ec]">
          {initial}
        </span>
        <h3 className="mt-4 text-[20px] font-semibold text-[#1d1a16]">{profile.name}</h3>
        <p className="mt-0.5 text-[15px] text-[#7a6f61]">{profile.email}</p>
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[15px] text-[#7a6f61]">
          <Phone size={15} /> {profile.phone || "No phone number added"}
        </p>
        <p className="mt-5 border-t border-[#e9dfcd] pt-4 text-[14px] text-[#7a6f61]">
          Member since {fmtDate(profile.memberSince)}
        </p>
      </section>

      <form
        className={`${accountCardCls} mt-6`}
        aria-label="Personal information"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          setSaved(false);
          if (name.trim().length < 2) { setError("Please enter your full name."); return; }
          if (!email.includes("@")) { setError("Please enter a valid email address."); return; }
          save.mutate();
        }}
      >
        <h3 className="text-[20px] font-semibold text-[#1d1a16]">Personal Information</h3>
        <div className="mt-5 space-y-5 border-t border-[#e9dfcd] pt-5">
          <div>
            <label htmlFor="profile-name" className={acctLabelCls}>Full Name<RequiredMark /></label>
            <input {...FIELDS.updateProfile.name} id="profile-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" className={acctInputCls} />
          </div>
          <div>
            <label htmlFor="profile-email" className={acctLabelCls}>Email Address<RequiredMark /></label>
            <input {...FIELDS.updateProfile.email} id="profile-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={acctInputCls} />
            <p className="mt-1.5 text-[13px] text-[#7a6f61]">This email is also your sign-in email.</p>
          </div>
          <div>
            <label htmlFor="profile-dob" className={acctLabelCls}>Date of Birth</label>
            <input {...FIELDS.updateProfile.dateOfBirth} id="profile-dob" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={acctInputCls} />
          </div>
          <div>
            <label htmlFor="profile-gender" className={acctLabelCls}>Gender</label>
            <select id="profile-gender" value={gender} onChange={(e) => setGender(e.target.value)} className={acctInputCls}>
              <option value="">Select gender</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
              <option value="Prefer not to say">Prefer not to say</option>
              {gender && !["Female", "Male", "Other", "Prefer not to say"].includes(gender) && (
                <option value={gender}>{gender}</option>
              )}
            </select>
          </div>
        </div>
        {error && <p role="alert" className="mt-5 text-[14px] text-red-800">{error}</p>}
        {saved && !dirty && (
          <p role="status" className="mt-5 inline-flex items-center gap-2 text-[14px] font-medium text-[#237a4b]">
            <Check size={16} /> Your profile has been saved.
          </p>
        )}
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#e9dfcd] pt-5">
          <button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setName(profile.name); setEmail(profile.email);
              setDateOfBirth(profile.dateOfBirth); setGender(profile.gender);
              setError(""); setSaved(false);
            }}
            className="text-[15px] font-semibold text-[#7a6f61] underline-offset-4 hover:underline disabled:opacity-40"
          >
            Reset
          </button>
          <button type="submit" disabled={save.isPending || !dirty} className={primaryBtnCls}>
            <Save size={17} /> {save.isPending ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>

      <section className={`${accountCardCls} mt-6`} aria-label="Phone number">
        <h3 className="text-[20px] font-semibold text-[#1d1a16]">Phone Number</h3>
        <div className="mt-5 border-t border-[#e9dfcd] pt-5">
          <p className="text-[15px] text-[#7a6f61]">
            This number is used for delivery updates and order confirmation calls.
          </p>
          <div className="mt-4 rounded-[12px] bg-[#f6efe2] px-4 py-3.5">
            <p className="text-[13px] text-[#7a6f61]">Current Phone Number</p>
            <p className="mt-0.5 text-[16px] font-semibold text-[#1d1a16]">{profile.phone || "Not added yet"}</p>
          </div>
          <button
            type="button"
            onClick={() => { setNewPhone(""); setPhoneError(""); setPhoneModalOpen(true); }}
            className={`${secondaryBtnCls} mt-4 w-full`}
          >
            <Phone size={17} /> {profile.phone ? "Change Phone Number" : "Add Phone Number"}
          </button>
        </div>
      </section>

      {phoneModalOpen && (
        <AccountModal
          title="Change Phone Number"
          onClose={() => setPhoneModalOpen(false)}
          footer={
            <>
              <button type="button" disabled={changePhone.isPending} onClick={() => setPhoneModalOpen(false)} className={`${ghostBtnCls} flex-1 whitespace-nowrap`}>
                Cancel
              </button>
              <button
                type="submit"
                form="change-phone-form"
                disabled={changePhone.isPending}
                className={`${primaryBtnCls} flex-[1.5] whitespace-nowrap`}
              >
                {changePhone.isPending ? "Saving…" : "Save Phone Number"}
              </button>
            </>
          }
        >
          <form
            id="change-phone-form"
            onSubmit={(e) => {
              e.preventDefault();
              setPhoneError("");
              if (newPhone.replace(/\D/g, "").length < 6) {
                setPhoneError("Please enter a valid phone number.");
                return;
              }
              changePhone.mutate();
            }}
          >
            <p className="text-[15px] text-[#7a6f61]">
              Enter your new phone number. It will be used for delivery updates and order confirmation calls.
            </p>
            <div className="mt-5">
              <label htmlFor="new-phone" className={acctLabelCls}>New Phone Number<RequiredMark /></label>
              <input
                {...FIELDS.changePhone.phone}
                id="new-phone"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                autoFocus
                className={acctInputCls}
              />
            </div>
            {phoneError && <p role="alert" className="mt-4 text-[14px] text-red-800">{phoneError}</p>}
          </form>
        </AccountModal>
      )}
    </div>
  );
}

/* Custom Lifey-themed dropdown for the address form — replaces the
   native <select>. The panel unrolls downward like a shutter (same
   motion as the Sort filter), options stagger in, the chosen one
   carries a tick, and long lists (64 districts, Dhaka's 55 thanas)
   get a search box. Outside click, Esc or Tab closes it; arrow keys
   move between options. It flips upward when the modal has no room
   below the field. */
interface AddressOption {
  value: string;
  label: string;
  group?: string;
}

function useShutterPanel() {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const close = useCallback(() => {
    setClosing((wasClosing) => {
      if (wasClosing) return wasClosing;
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 190);
      return true;
    });
  }, []);

  const openPanel = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setClosing(false);
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      setDropUp(below < 300 && rect.top > below);
    }
    setOpen(true);
  }, []);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  return { open, closing, dropUp, rootRef, openPanel, close };
}

function AddressSelect({ id, label, value, placeholder, options, onChange, disabled, hint, searchable, searchPlaceholder, required }: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  options: AddressOption[];
  onChange: (next: string) => void;
  disabled?: boolean;
  hint?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  required?: boolean;
}) {
  const { open, closing, dropUp, rootRef, openPanel, close } = useShutterPanel();
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const q = query.trim().toLowerCase();
  const visible = q
    ? options.filter((o) => o.label.toLowerCase().includes(q) || (o.group ?? "").toLowerCase().includes(q))
    : options;
  const selected = options.find((o) => o.value === value);

  const show = () => {
    setQuery("");
    openPanel();
    requestAnimationFrame(() => {
      if (searchable && window.matchMedia("(pointer: fine)").matches) {
        searchRef.current?.focus();
      } else {
        rootRef.current
          ?.querySelector<HTMLElement>('[data-selected="true"]')
          ?.scrollIntoView({ block: "nearest" });
      }
    });
  };
  const choose = (next: string) => {
    onChange(next);
    close();
    triggerRef.current?.focus();
  };
  const moveFocus = (delta: number) => {
    const current = optionRefs.current.findIndex((el) => el === document.activeElement);
    const next = current === -1
      ? (delta > 0 ? 0 : visible.length - 1)
      : (current + delta + visible.length) % visible.length;
    optionRefs.current[next]?.focus();
  };
  const onRootKeyDown = (e: ReactKeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(e.key === "ArrowDown" ? 1 : -1);
    }
  };

  let lastGroup: string | undefined;
  return (
    <div>
      <span id={`${id}-label`} className={acctLabelCls}>
        {label}
        {required && <RequiredMark />}
      </span>
      <div ref={rootRef} className="relative" onKeyDown={onRootKeyDown}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open && !closing}
          aria-labelledby={`${id}-label`}
          onClick={() => (open && !closing ? close() : show())}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              show();
            }
          }}
          className={`${acctInputCls} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:bg-[#f5efe3] disabled:text-[#9a8d78] ${
            open && !closing ? "border-[#1d1a16] ring-4 ring-[#1d1a16]/10" : ""
          }`}
        >
          <span className={`min-w-0 truncate ${selected ? "" : "text-[#9a8d78]"}`}>
            {selected ? selected.label : placeholder}
          </span>
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              open && !closing ? "rotate-180 bg-[#1d1a16] text-[#f8f3ec]" : "bg-[#f1e9db] text-[#5c5347]"
            }`}
          >
            <ChevronDown size={15} strokeWidth={2.2} />
          </span>
        </button>

        {open && (
          <div
            role="listbox"
            aria-labelledby={`${id}-label`}
            className={`absolute inset-x-0 z-50 overflow-hidden rounded-[10px] border border-[#ddd2bd] bg-[#fffdf9] shadow-none ${
              dropUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
            } ${closing ? "addr-shutter-out" : "addr-shutter-in"}`}
          >
            {searchable && (
              <div className="border-b border-[#e9dfcd] p-2">
                <div className="relative">
                  <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#9a8d78]" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder ?? "Search…"}
                    aria-label={searchPlaceholder ?? `Search ${label}`}
                    className="h-10 w-full rounded-[8px] border border-[#e9dfcd] bg-white pr-3 pl-9 text-[15px] text-[#1d1a16] outline-none placeholder:text-[#9a8d78] focus:border-[#1d1a16]"
                  />
                </div>
              </div>
            )}
            <div className="max-h-[272px] overflow-y-auto p-1.5">
              {visible.length === 0 && (
                <p className="px-3 py-3 text-[14px] text-[#7a6f61]">No matches found.</p>
              )}
              {visible.map((option, i) => {
                const heading = option.group && option.group !== lastGroup ? option.group : null;
                lastGroup = option.group;
                const isSelected = option.value === value;
                return (
                  <div key={option.value}>
                    {heading && (
                      <p className="px-3 pt-2.5 pb-1 text-[10px] font-semibold tracking-[0.24em] text-[#9a8d78] uppercase">
                        {heading}
                      </p>
                    )}
                    <button
                      ref={(el) => { optionRefs.current[i] = el; }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-selected={isSelected || undefined}
                      onClick={() => choose(option.value)}
                      style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                      className={`sort-option-in flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left transition-colors duration-150 hover:bg-[#f1e9db] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#a68a64] active:bg-[#e9dcc4] ${
                        isSelected ? "bg-[#f5efe3] font-semibold text-[#1d1a16]" : "text-[#1d1a16]"
                      }`}
                    >
                      <span className="min-w-0 truncate text-[15px]">{option.label}</span>
                      {isSelected && <Check size={17} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {hint && <p className="mt-1.5 text-[13px] text-[#7a6f61]">{hint}</p>}
    </div>
  );
}

/* Free-text field with shutter suggestion dropdown (block / road).
   Suggestions come from the selected thana/area where a real planned
   pattern exists; typing your own value always works. */
function SuggestInput({ id, label, value, onChange, placeholder, suggestions, inputProps, required }: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  suggestions: string[];
  inputProps: Record<string, unknown>;
  required?: boolean;
}) {
  const { open, closing, dropUp, rootRef, openPanel, close } = useShutterPanel();
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const q = value.trim().toLowerCase();
  const visible = suggestions.filter(
    (s) => s.toLowerCase() !== q && (!q || s.toLowerCase().includes(q)),
  );
  const showPanel = open && suggestions.length > 0 && visible.length > 0;

  const choose = (next: string) => {
    onChange(next);
    close();
    inputRef.current?.focus();
  };
  const onRootKeyDown = (e: ReactKeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const current = optionRefs.current.findIndex((el) => el === document.activeElement);
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const next = current === -1
        ? (delta > 0 ? 0 : visible.length - 1)
        : (current + delta + visible.length) % visible.length;
      optionRefs.current[next]?.focus();
    }
  };

  return (
    <div>
      <label htmlFor={id} className={acctLabelCls}>
        {label}
        {required && <RequiredMark />}
      </label>
      <div ref={rootRef} className="relative" onKeyDown={onRootKeyDown}>
        <input
          {...inputProps}
          ref={inputRef}
          id={id}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (suggestions.length > 0) openPanel();
          }}
          onFocus={() => { if (suggestions.length > 0) openPanel(); }}
          placeholder={placeholder}
          autoComplete="off"
          aria-expanded={showPanel && !closing}
          className={`${acctInputCls} ${suggestions.length > 0 ? "pr-11" : ""}`}
        />
        {suggestions.length > 0 && (
          <button
            type="button"
            aria-label={`Show ${label} suggestions`}
            aria-expanded={showPanel && !closing}
            onClick={() => {
              if (open && !closing) close();
              else { openPanel(); inputRef.current?.focus(); }
            }}
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[#f1e9db] text-[#5c5347]"
          >
            <ChevronDown
              size={15}
              strokeWidth={2.2}
              aria-hidden="true"
              className={`transition-transform duration-300 ${open && !closing ? "rotate-180" : ""}`}
            />
          </button>
        )}
        {showPanel && (
          <div
            role="listbox"
            aria-label={`${label} suggestions`}
            className={`absolute inset-x-0 z-50 overflow-hidden rounded-[10px] border border-[#ddd2bd] bg-[#fffdf9] shadow-none ${
              dropUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
            } ${closing ? "addr-shutter-out" : "addr-shutter-in"}`}
          >
            <div className="max-h-[240px] overflow-y-auto p-1.5">
              {visible.map((s, i) => (
                <button
                  key={s}
                  ref={(el) => { optionRefs.current[i] = el; }}
                  type="button"
                  role="option"
                  aria-selected={s === value}
                  onClick={() => choose(s)}
                  style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  className="sort-option-in flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-[15px] text-[#1d1a16] transition-colors duration-150 hover:bg-[#f1e9db] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#a68a64] active:bg-[#e9dcc4]"
                >
                  <span className="min-w-0 truncate">{s}</span>
                  {s === value && <Check size={17} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Mirror of the server's composeStreet: short codes get their keyword,
// fuller values are kept as typed.
function composeAddressLine(parts: { block: string; road: string; house: string; flat: string }): string {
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

interface AddressFormState {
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
}

function AddressesSection({ addresses, profile }: { addresses: Address[]; profile: Profile }) {
  const store = useStore();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AddressFormState | null>(null);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["account-profile"] });
  const save = useMutation({
    mutationFn: (f: AddressFormState) => api.saveAddress({ sessionToken: store.token ?? "", ...f }),
    onSuccess: () => { setForm(null); refresh(); store.toast("Address saved"); },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the address. Please try again."),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteAddress({ sessionToken: store.token ?? "", id }),
    onSuccess: () => { setConfirmDeleteId(null); refresh(); store.toast("Address deleted"); },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not delete the address."),
  });
  const makeDefault = useMutation({
    mutationFn: (id: number) => api.setDefaultAddress({ sessionToken: store.token ?? "", id }),
    onSuccess: () => { refresh(); store.toast("Default address updated"); },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not update the default address."),
  });

  const startNew = () => {
    setError("");
    setForm({
      label: "Home", addressType: "shipping",
      fullName: profile.name, phone: profile.phone,
      division: "Dhaka", district: "", area: "", street: "",
      block: "", road: "", house: "", flat: "",
      landmark: "", postalCode: "",
      isDefault: addresses.length === 0,
    });
  };
  const startEdit = (a: Address) => {
    setError("");
    setForm({
      id: a.id, label: a.label,
      addressType: a.addressType === "billing" ? "billing" : "shipping",
      fullName: a.fullName, phone: a.phone, division: a.division,
      district: a.district, area: a.area, street: a.street,
      block: a.block, road: a.road,
      // Legacy addresses saved before the structured fields carry the
      // whole line in `street`; prefill it into House so nothing is
      // lost and it saves back unchanged.
      house: a.house || (a.block || a.road || a.flat ? "" : a.street),
      flat: a.flat,
      landmark: a.landmark, postalCode: a.postalCode, isDefault: a.isDefault,
    });
  };
  const set = <K extends keyof AddressFormState>(key: K, value: AddressFormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  // District options grouped by division; a legacy saved district
  // outside the dataset stays selectable so editing never loses it.
  const districtOptions: AddressOption[] = BD_DISTRICTS.map((d) => ({
    value: d.name,
    label: d.name,
    group: `${d.division} Division`,
  }));
  if (form?.district && !BD_DISTRICTS.some((d) => d.name === form.district)) {
    districtOptions.unshift({ value: form.district, label: form.district, group: "Saved district" });
  }
  // Thana/upazila options for the chosen district only.
  const formDistrict = form ? BD_DISTRICTS.find((d) => d.name === form.district) : undefined;
  const areaOptions: AddressOption[] = (formDistrict?.areas ?? []).map((a) => ({
    value: a.name,
    label: a.name,
    group: a.kind === "thana" ? "Thana / Area" : "Upazila",
  }));
  if (form?.area && !areaOptions.some((o) => o.value === form.area)) {
    areaOptions.unshift({ value: form.area, label: form.area, group: "Saved area" });
  }
  const suggestions = form ? areaSuggestions(form.district, form.area) : {};
  const labelOptions: AddressOption[] = ["Home", "Office", "Other"].map((l) => ({ value: l, label: l }));
  if (form && !labelOptions.some((o) => o.value === form.label)) {
    labelOptions.push({ value: form.label, label: form.label });
  }

  return (
    <div>
      <AccountSectionHeading title="My Addresses" subtitle="Manage your saved delivery addresses." />
      <button type="button" onClick={startNew} className={`${primaryBtnCls} w-full lg:w-auto lg:min-w-56`}>
        <Plus size={18} /> Add Address
      </button>

      {addresses.length === 0 ? (
        <section className={`${accountCardCls} mt-6`} aria-label="Saved addresses">
          <AccountEmptyState
            icon={<MapPin size={28} strokeWidth={1.6} />}
            title="No addresses yet"
            message="Add your home or office address to keep it ready for delivery."
            actionLabel="Add New Address"
            onAction={startNew}
          />
        </section>
      ) : (
        <div className="mt-6 grid items-start gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <article key={a.id} className={accountCardCls}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[18px] font-semibold text-[#1d1a16]">{a.label}</h3>
                {a.isDefault && (
                  <span className="rounded-full bg-[#237a4b] px-2.5 py-0.5 text-[12px] font-semibold text-white">Default</span>
                )}
                {a.addressType === "billing" && (
                  <span className="rounded-full bg-[#f1e8da] px-2.5 py-0.5 text-[12px] font-semibold text-[#5c5347]">Billing</span>
                )}
              </div>
              <div className="mt-3 text-[15px] leading-relaxed">
                <p className="font-medium text-[#1d1a16]">{a.fullName}</p>
                <p className="text-[#5c5347]">
                  {a.street}, {a.area}, {a.district}, {a.division}
                  {a.postalCode ? ` — ${a.postalCode}` : ""}
                </p>
                {a.landmark && <p className="text-[#5c5347]">Landmark: {a.landmark}</p>}
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[#5c5347]"><Phone size={14} /> {a.phone}</p>
              </div>
              {confirmDeleteId === a.id ? (
                <div className="mt-5 border-t border-[#e9dfcd] pt-4">
                  <p className="text-[15px] text-[#1d1a16]">Delete this address?</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(a.id)}
                      className="inline-flex min-h-[48px] items-center justify-center rounded-[14px] bg-[#b42318] px-5 py-2.5 text-[15px] font-semibold text-white disabled:opacity-50"
                    >
                      {remove.isPending ? "Deleting…" : "Yes, Delete"}
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className={`${ghostBtnCls} min-h-[48px]`}>
                      Keep It
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-3 border-t border-[#e9dfcd] pt-4">
                  <button type="button" onClick={() => startEdit(a)} className={`${ghostBtnCls} min-h-[48px] px-5`}>
                    <Pencil size={15} /> Edit
                  </button>
                  {!a.isDefault && (
                    <button
                      type="button"
                      disabled={makeDefault.isPending}
                      onClick={() => makeDefault.mutate(a.id)}
                      className={`${secondaryBtnCls} min-h-[48px] px-5`}
                    >
                      Set as Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(a.id)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-[15px] font-semibold text-[#b42318]"
                  >
                    <Trash2 size={15} /> Delete
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {form && (
        <AccountModal
          title={form.id ? "Edit Address" : "Add New Address"}
          onClose={() => { setForm(null); setError(""); }}
          footer={
            <>
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => { setForm(null); setError(""); }}
                className={`${ghostBtnCls} flex-1`}
              >
                Cancel
              </button>
              <button type="submit" form="address-form" disabled={save.isPending} className={`${primaryBtnCls} flex-1`}>
                {save.isPending ? "Saving…" : "Save Address"}
              </button>
            </>
          }
        >
          <form
            id="address-form"
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              if (form.fullName.trim().length < 2) { setError("Please enter the full name for this address."); return; }
              if (form.phone.replace(/\D/g, "").length < 6) { setError("Please enter a valid phone number."); return; }
              if (!form.district) { setError("Please select your district."); return; }
              if (form.area.trim().length < 2) { setError("Please select your thana / area."); return; }
              if (!form.house.trim()) { setError("Please enter your house / holding number."); return; }
              save.mutate({ ...form, street: composeAddressLine(form) });
            }}
          >
            <div>
              <label htmlFor="addr-name" className={acctLabelCls}>Full Name<RequiredMark /></label>
              <input {...FIELDS.saveAddress.fullName} id="addr-name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Receiver's full name" className={acctInputCls} />
            </div>
            <div>
              <label htmlFor="addr-phone" className={acctLabelCls}>Phone Number<RequiredMark /></label>
              <input {...FIELDS.saveAddress.phone} id="addr-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="01XXXXXXXXX" className={acctInputCls} />
            </div>
            <AddressSelect
              id="addr-district"
              label="District"
              required
              value={form.district}
              placeholder="Select district"
              options={districtOptions}
              searchable
              searchPlaceholder="Search district…"
              onChange={(district) => {
                setError("");
                // Changing district resets the thana/area — it belongs
                // to the old district.
                setForm((f) => (f ? { ...f, district, division: divisionForDistrict(district), area: "" } : f));
              }}
            />
            <AddressSelect
              id="addr-area"
              label="Thana / Area"
              required
              value={form.area}
              placeholder={form.district ? "Select thana / area" : "Select district first"}
              options={areaOptions}
              disabled={!form.district}
              hint={!form.district ? "Select a district first, then choose your thana / area." : undefined}
              searchable={areaOptions.length > 8}
              searchPlaceholder="Search thana / area…"
              onChange={(area) => { setError(""); set("area", area); }}
            />
            <div>
              <p className={acctLabelCls}>Address Line</p>
              {(suggestions.block || suggestions.road) && (
                <p className="-mt-1 mb-3 text-[13px] text-[#7a6f61]">
                  Suggestions for {form.area} — pick one or type your own.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <SuggestInput
                  id="addr-block"
                  label="Block / Sector"
                  value={form.block}
                  onChange={(v) => set("block", v)}
                  placeholder="e.g. Block C"
                  suggestions={suggestions.block ?? []}
                  inputProps={{ ...FIELDS.saveAddress.block }}
                />
                <SuggestInput
                  id="addr-road"
                  label="Road"
                  value={form.road}
                  onChange={(v) => set("road", v)}
                  placeholder="e.g. Road 5"
                  suggestions={suggestions.road ?? []}
                  inputProps={{ ...FIELDS.saveAddress.road }}
                />
                <div>
                  <label htmlFor="addr-house" className={acctLabelCls}>House<RequiredMark /></label>
                  <input {...FIELDS.saveAddress.house} id="addr-house" value={form.house} onChange={(e) => set("house", e.target.value)} placeholder="House / holding no." className={acctInputCls} />
                </div>
                <div>
                  <label htmlFor="addr-flat" className={acctLabelCls}>Flat <span className="font-normal text-[#7a6f61]">(optional)</span></label>
                  <input {...FIELDS.saveAddress.flat} id="addr-flat" value={form.flat} onChange={(e) => set("flat", e.target.value)} placeholder="e.g. Flat 4B" className={acctInputCls} />
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="addr-landmark" className={acctLabelCls}>Landmark <span className="font-normal text-[#7a6f61]">(optional)</span></label>
              <input {...FIELDS.saveAddress.landmark} id="addr-landmark" value={form.landmark} onChange={(e) => set("landmark", e.target.value)} placeholder="Nearby well-known place" className={acctInputCls} />
            </div>
            <div>
              <label htmlFor="addr-postal" className={acctLabelCls}>Postal Code <span className="font-normal text-[#7a6f61]">(optional)</span></label>
              <input {...FIELDS.saveAddress.postalCode} id="addr-postal" value={form.postalCode} onChange={(e) => set("postalCode", e.target.value)} placeholder="e.g. 1216" className={acctInputCls} />
            </div>
            <AddressSelect
              id="addr-label"
              label="Address Label"
              value={form.label}
              placeholder="Select label"
              options={labelOptions}
              onChange={(label) => set("label", label)}
            />
            <label className="flex cursor-pointer items-center gap-3 text-[15px] text-[#1d1a16]">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => set("isDefault", e.target.checked)}
                className="h-5 w-5 accent-[#1d1a16]"
              />
              Set as default address
            </label>
            {error && <p role="alert" className="text-[14px] text-red-800">{error}</p>}
          </form>
        </AccountModal>
      )}
    </div>
  );
}

const ORDER_FILTERS = [
  { key: "all", label: "All Orders", statuses: null as string[] | null },
  { key: "pending", label: "Pending", statuses: ["Pending"] },
  { key: "processing", label: "Processing", statuses: ["Confirmed"] },
  { key: "shipped", label: "Shipped", statuses: ["Shipped"] },
  { key: "delivered", label: "Delivered", statuses: ["Delivered"] },
  { key: "cancelled", label: "Cancelled", statuses: ["Cancelled"] },
  { key: "returned", label: "Returned", statuses: ["Returned"] },
];

function OrdersSection({ orders, loading, error }: { orders: Order[]; loading: boolean; error: boolean }) {
  const store = useStore();
  const [filterKey, setFilterKey] = useState("all");
  const filter = ORDER_FILTERS.find((f) => f.key === filterKey) ?? { key: "all", label: "All Orders", statuses: null };
  const filterStatuses = filter.statuses;
  const visible = filterStatuses
    ? orders.filter((o) => filterStatuses.includes(o.status))
    : orders;
  return (
    <div>
      <AccountSectionHeading title="My Orders" subtitle="View your order history and delivery status." />
      <div
        className="-mx-5 overflow-x-auto px-5 pb-1 md:-mx-8 md:px-8 lg:mx-0 lg:px-0"
        style={{ scrollbarWidth: "none" }}
        role="group"
        aria-label="Filter orders by status"
      >
        <div className="flex w-max gap-2">
          {ORDER_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filterKey === f.key}
              onClick={() => setFilterKey(f.key)}
              className={`h-10 shrink-0 rounded-full px-4 text-[14px] whitespace-nowrap transition-colors ${
                filterKey === f.key
                  ? "bg-[#1d1a16] font-semibold text-[#f8f3ec]"
                  : "bg-[#f1e8da] text-[#5c5347] hover:bg-[#e9dfcd]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {loading && <p className="text-[15px] text-[#7a6f61]">Loading your orders…</p>}
        {error && <p role="alert" className="text-[15px] text-red-800">Could not load your orders. Please refresh the page.</p>}
        {!loading && !error && orders.length === 0 && (
          <section className={accountCardCls} aria-label="Order history">
            <AccountEmptyState
              icon={<Package size={28} strokeWidth={1.6} />}
              title="No orders yet"
              message="Your orders will appear here after checkout, with tracking for each one."
              actionLabel="Start Shopping"
              onAction={() => store.go({ name: "shop" })}
            />
          </section>
        )}
        {!loading && !error && orders.length > 0 && visible.length === 0 && (
          <section className={accountCardCls} aria-label="Filtered orders">
            <AccountEmptyState
              icon={<Package size={28} strokeWidth={1.6} />}
              title={`No ${filter.label.toLowerCase()} orders`}
              message="Orders with this status will appear here."
              actionLabel="View All Orders"
              onAction={() => setFilterKey("all")}
            />
          </section>
        )}
        <div className="space-y-4">
          {visible.map((o) => (
            <AccountOrderCard
              key={o.id}
              order={o}
              onViewDetails={() => store.go({ name: "account", section: "order", orderId: o.id })}
              onTrack={() => store.go(accountRoute("track"))}
            />
          ))}
        </div>
        <p className="mt-6 text-center text-[14px] text-[#7a6f61]">
          Ordered as a guest?{" "}
          <button
            type="button"
            onClick={() => store.go(accountRoute("track"))}
            className="font-semibold text-[#1d1a16] underline underline-offset-4"
          >
            Track it by reference
          </button>
        </p>
      </div>
    </div>
  );
}

const ORDER_TIMELINE = [
  { status: "Pending", title: "Order placed", hint: "We will call you to confirm your order." },
  { status: "Confirmed", title: "Order confirmed", hint: "Your items are being prepared for dispatch." },
  { status: "Shipped", title: "On its way", hint: "Your parcel has left our store with the delivery agent." },
  { status: "Delivered", title: "Delivered", hint: "Your order has been delivered. Thank you for shopping with Lifey." },
];

function OrderTimeline({ status }: { status: string }) {
  if (status === "Cancelled") {
    return (
      <p role="status" className="inline-flex items-center gap-2 rounded-[14px] bg-[#b42318] px-4 py-3 text-[15px] font-semibold text-white">
        <X size={16} /> This order was cancelled.
      </p>
    );
  }
  const current = ORDER_TIMELINE.findIndex((s) => s.status === status);
  return (
    <ol className="space-y-0" aria-label={`Order progress: ${status}`}>
      {ORDER_TIMELINE.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step.status} className="relative flex gap-4 pb-6 last:pb-0">
            {i < ORDER_TIMELINE.length - 1 && (
              <span aria-hidden="true" className={`absolute top-7 left-[13px] h-[calc(100%-24px)] w-0.5 ${done ? "bg-[#1d1a16]" : "bg-[#e7dccb]"}`} />
            )}
            <span
              aria-hidden="true"
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                done ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]"
                : active ? "border-amber-500 bg-amber-500 text-white"
                : "border-[#e7dccb] bg-[#fffdf9] text-[#7a6f61]"
              }`}
            >
              {done ? <Check size={13} strokeWidth={3} /> : i + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`text-[15px] ${active ? "font-bold text-[#8a5a12]" : done ? "font-semibold text-[#1d1a16]" : "text-[#7a6f61]"}`}>
                {step.title}
                {active && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-[#8a5a12]">CURRENT</span>}
              </p>
              <p className="mt-0.5 text-[13px] text-[#7a6f61]">{step.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function OrderDetailsSection({ orderId }: { orderId: number }) {
  const store = useStore();
  const identity = useIdentity();
  const detail = useQuery({
    queryKey: ["order-details", identity, orderId],
    queryFn: () => api.getOrderDetails({ ...identity, orderId }),
  });
  const order = detail.data?.order ?? null;

  return (
    <div>
      <button
        type="button"
        onClick={() => store.go(store.token ? accountRoute("orders") : { name: "account" })}
        className="mb-5 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#1d1a16] underline-offset-4 hover:underline"
      >
        <ChevronLeft size={17} /> Back to My Orders
      </button>
      {detail.isPending && <p className="text-[15px] text-[#7a6f61]">Loading order details…</p>}
      {detail.isError && <p role="alert" className="text-[15px] text-red-800">Could not load this order. Please try again.</p>}
      {detail.isSuccess && !order && (
        <section className={accountCardCls} aria-label="Order not found">
          <AccountEmptyState
            icon={<Package size={28} strokeWidth={1.6} />}
            title="Order not found"
            message="This order does not belong to your account, or it no longer exists."
            actionLabel="View My Orders"
            onAction={() => store.go(store.token ? accountRoute("orders") : { name: "account" })}
          />
        </section>
      )}
      {order && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <AccountSectionHeading title={`Order ${order.number}`} subtitle={`Placed on ${fmtDate(order.createdAt)}`} />
            <span className="pt-2"><StatusPill status={order.status} /></span>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              <section className={accountCardCls} aria-label="Ordered products">
                <h2 className="text-[20px] font-semibold text-[#1d1a16]">Ordered Products</h2>
                <ul className="mt-4 divide-y divide-[#e9dfcd]">
                  {order.items.map((item, i) => (
                    <li key={i} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                      {item.imageKey ? (
                        <img src={cardPhoto(item.imageKey)} alt={item.name} loading="lazy" className="h-16 w-[52px] shrink-0 rounded-[10px] bg-[#efe7d8] object-cover object-center" />
                      ) : (
                        <span aria-hidden="true" className="flex h-16 w-[52px] shrink-0 items-center justify-center rounded-[10px] bg-[#efe7d8] text-[#7a6f61]"><ShoppingBag size={20} /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium text-[#1d1a16]">{item.name}</p>
                        <p className="mt-0.5 text-[13px] text-[#7a6f61]">Size {item.size} · Qty {item.qty} · {taka(item.price)} each</p>
                      </div>
                      <span className="shrink-0 text-[15px] font-semibold text-[#1d1a16]">{taka(item.price * item.qty)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-5 space-y-2.5 border-t border-[#e9dfcd] pt-4 text-[15px]">
                  <div className="flex justify-between"><dt className="text-[#7a6f61]">Subtotal</dt><dd className="text-[#1d1a16]">{taka(order.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-[#7a6f61]">Delivery charge</dt><dd className="text-[#1d1a16]">{order.delivery === 0 ? "Free" : taka(order.delivery)}</dd></div>
                  <div className="flex justify-between border-t border-[#e9dfcd] pt-2.5 text-[16px] font-semibold text-[#1d1a16]"><dt>Total</dt><dd>{taka(order.total)}</dd></div>
                </dl>
              </section>

              <div className="grid gap-4 sm:grid-cols-2">
                <section className={accountCardCls} aria-label="Delivery address">
                  <h2 className="inline-flex items-center gap-2 text-[18px] font-semibold text-[#1d1a16]"><MapPin size={17} /> Delivery Address</h2>
                  <div className="mt-3 text-[15px] leading-relaxed">
                    <p className="font-semibold text-[#1d1a16]">{order.name}</p>
                    <p className="text-[#5c5347]">{order.address}, {order.city}</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[#5c5347]"><Phone size={14} /> {order.phone}</p>
                  </div>
                </section>
                <section className={accountCardCls} aria-label="Payment information">
                  <h2 className="inline-flex items-center gap-2 text-[18px] font-semibold text-[#1d1a16]"><CreditCard size={17} /> Payment</h2>
                  <div className="mt-3 text-[15px] leading-relaxed">
                    <p className="font-semibold text-[#1d1a16]">{order.payment === "cod" ? "Cash on Delivery" : "bKash"}</p>
                    <p className="text-[#5c5347]">{paymentLabel(order)}</p>
                    <p className="mt-1 text-[#5c5347]">Total {taka(order.total)}</p>
                  </div>
                </section>
              </div>
            </div>

            <section className={accountCardCls} aria-label="Order timeline">
              <h2 className="text-[20px] font-semibold text-[#1d1a16]">Order Timeline</h2>
              <div className="mt-5">
                <OrderTimeline status={order.status} />
              </div>
              {store.token && (
                <button type="button" onClick={() => store.go(accountRoute("track"))} className={`${ghostBtnCls} mt-6 w-full`}>
                  <Truck size={16} /> Track This Order
                </button>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function AccountTrackSection({ profile }: { profile: Profile }) {
  const store = useStore();
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState(profile.phone);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const track = useMutation({
    mutationFn: () => api.trackOrder({ number: number.trim(), phone: phone.trim() }),
    onSuccess: () => setSearched(true),
    onError: () => { setSearched(true); setError("Could not search right now. Please try again."); },
  });
  const order = track.data?.order ?? null;

  return (
    <div>
      <form
        className={`${accountCardCls} mx-auto max-w-xl text-center`}
        aria-label="Track your order"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          setSearched(false);
          if (number.trim().length < 3) { setError("Please enter your order reference, e.g. LF-1001."); return; }
          if (phone.replace(/\D/g, "").length < 6) { setError("Please enter the phone number used on the order."); return; }
          track.mutate();
        }}
      >
        <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#1d1a16] text-[#f8f3ec]">
          <Truck size={26} />
        </span>
        <h1 className="mt-4 text-[32px] leading-tight font-bold tracking-tight text-[#1d1a16]">Track Your Order</h1>
        <p className="mt-1 text-[16px] text-[#7a6f61]">Enter your order reference and phone number to see its delivery status.</p>
        <div className="mt-6 space-y-5 text-left">
          <div>
            <label htmlFor="acct-track-number" className="mb-2 block text-[12px] font-semibold tracking-[0.12em] text-[#5c5347] uppercase">Order Reference</label>
            <input {...FIELDS.trackOrder.number} id="acct-track-number" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="e.g. LF-1001" className={acctInputCls} />
          </div>
          <div>
            <label htmlFor="acct-track-phone" className="mb-2 block text-[12px] font-semibold tracking-[0.12em] text-[#5c5347] uppercase">Phone Number</label>
            <input {...FIELDS.trackOrder.phone} id="acct-track-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className={acctInputCls} />
          </div>
        </div>
        {error && <p role="alert" className="mt-5 text-left text-[14px] text-red-800">{error}</p>}
        <button type="submit" disabled={track.isPending} className={`${primaryBtnCls} mt-6 w-full`}>
          {track.isPending ? "Searching…" : "Track Order"}
        </button>
        <p className="mt-5 text-[14px] text-[#7a6f61]">
          Need help?{" "}
          <button type="button" onClick={() => store.go({ name: "info", page: "contact" })} className="font-semibold text-[#1d1a16] underline underline-offset-4">
            Contact us
          </button>
          {" · "}
          <button type="button" onClick={() => store.go(accountRoute("orders"))} className="font-semibold text-[#1d1a16] underline underline-offset-4">
            My Orders
          </button>
        </p>
      </form>

      {searched && !track.isPending && (
        <div className="mx-auto mt-6 max-w-xl">
          {order ? (
            <div className="space-y-4">
              <section className={accountCardCls} aria-label="Tracking status">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[20px] font-semibold text-[#1d1a16]">Order {order.number}</h2>
                  <StatusPill status={order.status} />
                </div>
                <p className="mt-1.5 text-[14px] text-[#7a6f61]">
                  Placed on {fmtDate(order.createdAt)} · Deliver to {order.name}, {order.address}, {order.city}
                </p>
                <div className="mt-6">
                  <OrderTimeline status={order.status} />
                </div>
              </section>
              <AccountOrderCard
                order={order}
                onViewDetails={() => store.go({ name: "account", section: "order", orderId: order.id })}
              />
            </div>
          ) : (
            !error && (
              <p role="alert" className="rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] p-6 text-center text-[15px] text-red-800">
                No order found with that reference and phone number. Please check both and try again.
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}

interface NotificationPrefs {
  emailNotifications: boolean;
  smsNotifications: boolean;
  orderNotifications: boolean;
  promotionalNotifications: boolean;
}

function SettingsCard({ title, subtitle, icon, children, footer }: {
  title: string; subtitle: string; icon: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <section
      className="overflow-hidden rounded-[20px] border border-[#e9dfcd] bg-[#fffdf9] shadow-[0_12px_32px_-20px_rgba(29,26,22,0.35)]"
      aria-label={title}
    >
      <div className="flex items-start justify-between gap-4 bg-[#f6efe2] px-6 py-5">
        <div>
          <h2 className="text-[20px] font-semibold text-[#1d1a16]">{title}</h2>
          <p className="mt-0.5 text-[14px] text-[#7a6f61]">{subtitle}</p>
        </div>
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fffdf9] text-[#7a6f61]">
          {icon}
        </span>
      </div>
      <div className="px-6 py-2">{children}</div>
      {footer && <div className="bg-[#f6efe2] px-6 py-4">{footer}</div>}
    </section>
  );
}

function SettingsSection({ profile }: { profile: Profile }) {
  const store = useStore();
  const queryClient = useQueryClient();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSaved, setPwSaved] = useState(false);
  const [securityMsg, setSecurityMsg] = useState("");

  const prefs = useMutation({
    mutationFn: (next: NotificationPrefs) =>
      api.updateNotificationPrefs({ sessionToken: store.token ?? "", ...next }),
    onSuccess: (res) => {
      queryClient.setQueryData<AccountData>(["account-profile", store.token], (old) =>
        old ? { ...old, profile: res.profile } : old,
      );
      queryClient.invalidateQueries({ queryKey: ["account-profile"] });
      store.toast("Preferences saved");
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not save your preferences."),
  });
  const changePassword = useMutation({
    mutationFn: () => api.changePassword({ sessionToken: store.token ?? "", currentPassword, newPassword }),
    onSuccess: () => {
      setPwSaved(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      store.toast("Password changed");
    },
    onError: (e) => setPwError(e instanceof Error ? e.message : "Could not change your password. Please try again."),
  });
  const signOutOthers = useMutation({
    mutationFn: () => api.signOutOtherSessions({ sessionToken: store.token ?? "" }),
    onSuccess: (res) => setSecurityMsg(
      res.signedOut > 0
        ? `Signed out on ${res.signedOut} other ${res.signedOut === 1 ? "device" : "devices"}.`
        : "You are only signed in on this device.",
    ),
    onError: (e) => setSecurityMsg(e instanceof Error ? e.message : "Could not sign out other devices."),
  });

  const currentPrefs: NotificationPrefs = {
    emailNotifications: profile.emailNotifications,
    smsNotifications: profile.smsNotifications,
    orderNotifications: profile.orderNotifications,
    promotionalNotifications: profile.promotionalNotifications,
  };

  const toggleRow = (label: string, hint: string, key: keyof NotificationPrefs) => {
    const checked = currentPrefs[key];
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#e9dfcd] py-4 last:border-b-0">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-[#1d1a16]">{label}</p>
          <p className="mt-0.5 text-[14px] text-[#7a6f61]">{hint}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          disabled={prefs.isPending}
          onClick={() => prefs.mutate({ ...currentPrefs, [key]: !checked })}
          className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-[#1d1a16]" : "bg-[#ddd0ba]"}`}
        >
          <span aria-hidden="true" className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? "left-[24px]" : "left-1"}`} />
        </button>
      </div>
    );
  };

  const infoRow = (label: string, value: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#e9dfcd] py-4 last:border-b-0">
      <dt className="text-[15px] text-[#7a6f61]">{label}</dt>
      <dd className="min-w-0 text-right text-[15px] font-semibold break-all text-[#1d1a16]">{value}</dd>
    </div>
  );

  return (
    <div>
      <AccountSectionHeading title="Account Settings" subtitle="Manage your account information, notifications and security." />
      <div className="space-y-6">
        <SettingsCard
          title="Account Information"
          subtitle="Your sign-in and membership details"
          icon={<User size={20} />}
          footer={
            <button type="button" onClick={() => store.go(accountRoute("profile"))} className={`${secondaryBtnCls} min-h-[48px]`}>
              <Pencil size={16} /> Edit Profile
            </button>
          }
        >
          <dl>
            {infoRow("Email", profile.email)}
            {infoRow("Phone", profile.phone || "Not added yet")}
            {infoRow("Member Since", fmtDate(profile.memberSince))}
            {infoRow(
              "Account Status",
              <span className="inline-flex items-center rounded-full bg-[#237a4b] px-3 py-1 text-[12px] font-semibold text-white">Active</span>,
            )}
          </dl>
        </SettingsCard>

        <SettingsCard
          title="Notification Preferences"
          subtitle="Choose how Lifey keeps you updated"
          icon={<Bell size={20} />}
        >
          {toggleRow("Email Notifications", `Account and order emails at ${profile.email}.`, "emailNotifications")}
          {toggleRow(
            "SMS Notifications",
            profile.phone ? `Text messages to ${profile.phone}.` : "Add a phone number in My Profile to receive SMS updates.",
            "smsNotifications",
          )}
          {toggleRow("Order Updates", "Confirmation, shipping and delivery updates for your orders.", "orderNotifications")}
          {toggleRow("Promotional Offers", "New arrivals, sales and special offers from Lifey.", "promotionalNotifications")}
        </SettingsCard>

        <SettingsCard
          title="Security"
          subtitle="Keep your account safe"
          icon={<ShieldCheck size={20} />}
        >
          <button
            type="button"
            aria-expanded={passwordOpen}
            onClick={() => { setPasswordOpen((open) => !open); setPwError(""); setPwSaved(false); }}
            className="flex w-full items-center gap-4 border-b border-[#e9dfcd] py-4 text-left"
          >
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#f1e8da] text-[#1d1a16]">
              <Lock size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-[#1d1a16]">Change Password</span>
              <span className="mt-0.5 block text-[14px] text-[#7a6f61]">Update the password you use to sign in.</span>
            </span>
            <ChevronRight size={18} className={`shrink-0 text-[#7a6f61] transition-transform ${passwordOpen ? "rotate-90" : ""}`} />
          </button>

          {passwordOpen && (
            <form
              className="border-b border-[#e9dfcd] py-5"
              aria-label="Change password"
              onSubmit={(e) => {
                e.preventDefault();
                setPwError("");
                setPwSaved(false);
                if (!currentPassword) { setPwError("Please enter your current password."); return; }
                if (newPassword.length < 6) { setPwError("New password must be at least 6 characters."); return; }
                if (newPassword !== confirmPassword) { setPwError("New password and confirmation do not match."); return; }
                changePassword.mutate();
              }}
            >
              <div className="space-y-5">
                <div>
                  <label htmlFor="settings-current-password" className={acctLabelCls}>Current Password<RequiredMark /></label>
                  <input {...FIELDS.changePassword.currentPassword} id="settings-current-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className={acctInputCls} />
                </div>
                <div>
                  <label htmlFor="settings-new-password" className={acctLabelCls}>New Password<RequiredMark /></label>
                  <input {...FIELDS.changePassword.newPassword} id="settings-new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className={acctInputCls} />
                </div>
                <div>
                  <label htmlFor="settings-confirm-password" className={acctLabelCls}>Confirm New Password<RequiredMark /></label>
                  <input id="settings-confirm-password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repeat new password" className={acctInputCls} />
                </div>
              </div>
              <p className="mt-3 text-[13px] text-[#7a6f61]">Changing your password signs you out on all other devices.</p>
              {pwError && <p role="alert" className="mt-4 text-[14px] text-red-800">{pwError}</p>}
              {pwSaved && (
                <p role="status" className="mt-4 inline-flex items-center gap-2 text-[14px] font-medium text-[#237a4b]">
                  <Check size={16} /> Your password has been changed.
                </p>
              )}
              <button type="submit" disabled={changePassword.isPending} className={`${primaryBtnCls} mt-5 w-full sm:w-auto`}>
                {changePassword.isPending ? "Changing…" : "Change Password"}
              </button>
            </form>
          )}

          <div className="flex w-full items-center gap-4 py-4">
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#f1e8da] text-[#1d1a16]">
              <LogOut size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-[#1d1a16]">Sign Out Other Devices</span>
              <span className="mt-0.5 block text-[14px] text-[#7a6f61]">Keep only this device signed in to your account.</span>
              {securityMsg && <span role="status" className="mt-1 block text-[14px] font-medium text-[#237a4b]">{securityMsg}</span>}
            </span>
            <button
              type="button"
              disabled={signOutOthers.isPending}
              onClick={() => signOutOthers.mutate()}
              className={`${secondaryBtnCls} min-h-[48px] shrink-0 px-5`}
            >
              {signOutOthers.isPending ? "Signing Out…" : "Sign Out"}
            </button>
          </div>
        </SettingsCard>
      </div>
    </div>
  );
}

function TrackPage() {
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [searched, setSearched] = useState(false);
  const track = useMutation({
    mutationFn: () => api.trackOrder({ number: number.trim(), phone: phone.trim() }),
    onSuccess: () => setSearched(true),
    onError: () => setSearched(true),
  });
  const order = track.data?.order ?? null;
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10 md:px-8">
      <SectionHeading kicker="WHERE IS MY ORDER?" title="Track Your Order" />
      <form
        className="mt-9 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          setSearched(false);
          if (number.trim().length >= 3 && phone.trim().length >= 6) track.mutate();
          else setSearched(true);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="track-number" className={labelCls}>ORDER NUMBER</label>
            <input {...FIELDS.trackOrder.number} id="track-number" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="e.g. LF-1001" className={inputCls} />
          </div>
          <div>
            <label htmlFor="track-phone" className={labelCls}>PHONE NUMBER</label>
            <input {...FIELDS.trackOrder.phone} id="track-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone used at checkout" className={inputCls} />
          </div>
        </div>
        <button type="submit" disabled={track.isPending} className="mt-6 w-full bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] disabled:opacity-50">
          {track.isPending ? "SEARCHING…" : "TRACK ORDER"}
        </button>
      </form>
      {searched && !track.isPending && (
        <div className="mt-8">
          {order ? (
            <OrderCard order={order} />
          ) : (
            <p role="alert" className="border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-red-800">
              No order found with that number and phone. Please check both and try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const INFO_CONTENT: Record<InfoPage, { title: string; kicker: string; body: string[] }> = {
  about: {
    kicker: "OUR STORY", title: "About Lifey",
    body: [
      "Lifey Clothing Co. began with a simple belief: timeless style should never be complicated. We design clothing in warm, honest fabrics — linen, cotton and denim — that feels as good as it looks, season after season.",
      "Every piece in our collection is chosen for fit, fabric and finish. From everyday shirts and tees to kurtas, dresses and jackets for the whole family, we keep our prices fair in Taka and our quality uncompromised.",
      "Dress better. Live better. That is the promise stitched into everything we make.",
    ],
  },
  careers: {
    kicker: "JOIN THE TEAM", title: "Careers",
    body: [
      "We are a small, growing team of designers, makers and customer-care specialists based in Dhaka. We look for people who care about craft, honesty and the small details that make clothing feel right.",
      "To apply for any open role, write to us through the Contact page with your CV and a few lines about the work you love. We read every application and reply to shortlisted candidates within two weeks.",
    ],
  },
  shipping: {
    kicker: "GOOD TO KNOW", title: "Shipping Policy",
    body: [
      "Orders are confirmed by phone and dispatched within 1–2 working days. Delivery inside Dhaka usually takes 1–2 days; other districts take 2–4 days.",
      `Delivery is free on all orders over ${taka(FREE_DELIVERY_OVER)}. For smaller orders a flat delivery fee of ${taka(DELIVERY_FEE)} applies, shown clearly at checkout before you place your order.`,
      "You can follow your order any time from the Track Order page using your order number and the phone number you checked out with.",
    ],
  },
  returns: {
    kicker: "GOOD TO KNOW", title: "Returns & Exchange",
    body: [
      "Changed your mind? You can return or exchange any unused item within 7 days of delivery, with its tags intact.",
      "To start a return, contact us with your order number and we will arrange the pickup or guide you to the nearest drop point. Refunds for prepaid orders are processed to the original payment method within 5 working days of receiving the item.",
      "For hygiene reasons, accessories that have been worn cannot be returned unless they arrived damaged or faulty — in which case we will always make it right.",
    ],
  },
  privacy: {
    kicker: "YOUR DATA", title: "Privacy Policy",
    body: [
      "We collect only what we need to run the store: your name, contact details, delivery address and order history. We never sell your personal information.",
      "Account passwords are stored only as secure one-way hashes. Cash on delivery payments are made directly to the delivery agent — no payment details are ever stored on this website.",
      "You may ask us at any time to see or delete the personal information we hold about you — write to us from the Contact page and we will respond within 7 days.",
    ],
  },
  terms: {
    kicker: "THE FINE PRINT", title: "Terms & Conditions",
    body: [
      "All prices on this website are in Bangladeshi Taka (৳) and include applicable taxes. Prices and stock are confirmed at checkout; if an item becomes unavailable after you order, we will call you before making any change.",
      "Orders are confirmed by phone before dispatch. Cash on delivery orders are payable to the delivery agent on receipt; please check your items in the agent's presence where possible.",
      "Product photos are representative of the actual garment; slight colour differences can occur due to screen settings and fabric dye lots.",
    ],
  },
  contact: {
    kicker: "WE ARE HERE", title: "Contact Us",
    body: [
      "Questions about an order, a size, or an exchange? Our support team replies within one working day.",
      "Email: hello@lifey.shop",
      "Store: Banani, Dhaka, Bangladesh — open Saturday to Thursday, 10am to 8pm.",
      "For order questions, the fastest route is the Track Order page with your order number and phone number.",
    ],
  },
};

function InfoPageView({ page }: { page: InfoPage }) {
  const content = INFO_CONTENT[page];
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 md:px-8">
      <SectionHeading kicker={content.kicker} title={content.title} />
      <div className="mt-9 space-y-5 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 leading-relaxed text-[#4c4438] md:p-10">
        {content.body.map((para, i) => (
          <p key={i} className={i === 0 ? "font-display text-xl leading-relaxed text-[#1d1a16]" : undefined}>
            {para}
          </p>
        ))}
      </div>
    </div>
  );
}

// ---------- admin ----------

type AdminProductForm = {
  id?: number;
  name: string;
  category: string;
  audience: Audience;
  price: string;
  compareAt: string;
  imageKey: string;
  description: string;
  sizes: string;
  stock: string;
  featured: boolean;
};

const emptyProductForm: AdminProductForm = {
  name: "", category: "Shirts", audience: "men", price: "", compareAt: "",
  imageKey: "cat-shirts", description: "", sizes: "S,M,L,XL", stock: "20", featured: false,
};

// Admin gate: if no PIN has ever been set, the owner creates their own
// here (first-run setup). Otherwise this is the normal PIN sign-in.
// There is no default PIN and no hint anywhere.
function AdminGate({ onUnlock }: { onUnlock: (pin: string) => void }) {
  const status = useQuery({ queryKey: ["admin-status"], queryFn: () => api.adminStatus({}) });
  const [pinInput, setPinInput] = useState("");
  const [confirmInput, setConfirmInput] = useState("");
  const [error, setError] = useState("");

  const verify = useMutation({
    mutationFn: () => api.adminVerifyPin({ pin: pinInput }),
    onSuccess: () => onUnlock(pinInput),
    onError: () => setError("Wrong PIN. Please try again."),
  });
  const setup = useMutation({
    mutationFn: () => api.adminSetupPin({ newPin: pinInput }),
    onSuccess: () => onUnlock(pinInput),
    onError: (e) => setError(e instanceof Error ? e.message : "Could not set up the admin PIN."),
  });

  if (status.isPending) {
    return <p className="py-20 text-center text-sm text-[var(--dim)]">Loading admin…</p>;
  }
  const needsSetup = status.data ? !status.data.configured : false;

  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <SectionHeading kicker="STORE OWNER" title={needsSetup ? "Set Up Admin" : "Admin Sign In"} />
      <form
        className="mt-9 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (needsSetup) {
            if (pinInput.length < 6) { setError("Please choose a PIN of at least 6 characters."); return; }
            if (pinInput !== confirmInput) { setError("The two PINs do not match."); return; }
            setup.mutate();
          } else {
            if (pinInput.length >= 4) verify.mutate();
            else setError("PIN must be at least 4 characters.");
          }
        }}
      >
        <label htmlFor="admin-pin" className={labelCls}>{needsSetup ? "CREATE YOUR ADMIN PIN" : "ADMIN PIN"}</label>
        {needsSetup ? (
          <input
            {...FIELDS.adminSetupPin.newPin}
            id="admin-pin"
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Choose a PIN only you know (6+ characters)"
            className={inputCls}
          />
        ) : (
          <input
            {...FIELDS.adminVerifyPin.pin}
            id="admin-pin"
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter your PIN"
            className={inputCls}
          />
        )}
        {needsSetup && (
          <div className="mt-4">
            <label htmlFor="admin-pin-confirm" className={labelCls}>CONFIRM PIN</label>
            <input
              {...FIELDS.adminSetupPin.newPin}
              id="admin-pin-confirm"
              type="password"
              inputMode="numeric"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="Type the same PIN again"
              className={inputCls}
            />
            <p className="mt-2 text-[13px] text-[var(--dim)]">This store has no admin PIN yet. Create one now — you will use it every time you open admin, and you can change it later in Admin Settings.</p>
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <button type="submit" disabled={verify.isPending || setup.isPending} className="mt-5 w-full bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] disabled:opacity-50">
          {verify.isPending || setup.isPending ? "PLEASE WAIT…" : needsSetup ? "CREATE PIN & OPEN ADMIN" : "OPEN ADMIN"}
        </button>
      </form>
    </div>
  );
}

function AdminPage() {
  const store = useStore();
  const queryClient = useQueryClient();
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem("lifey_admin_pin"));
  const [tab, setTab] = useState<"products" | "orders" | "settings">("products");
  const [form, setForm] = useState<AdminProductForm | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [newPin, setNewPin] = useState("");
  const [pinChanged, setPinChanged] = useState(false);

  const overview = useQuery({
    queryKey: ["admin", pin],
    queryFn: () => api.adminOverview({ pin: pin! }),
    enabled: !!pin,
    retry: false,
  });

  useEffect(() => {
    if (overview.isError) {
      sessionStorage.removeItem("lifey_admin_pin");
      setPin(null);
    }
  }, [overview.isError]);

  const invalidateAdmin = () => {
    queryClient.invalidateQueries({ queryKey: ["admin"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product"] });
  };

  const saveProduct = useMutation({
    mutationFn: () => {
      if (!form || !pin) throw new Error("Form unavailable.");
      return api.adminSaveProduct({
        pin,
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        category: form.category,
        audience: form.audience,
        price: Number(form.price),
        compareAt: form.compareAt ? Number(form.compareAt) : null,
        imageKey: form.imageKey,
        description: form.description.trim(),
        sizes: form.sizes.trim(),
        stock: Number(form.stock),
        featured: form.featured,
      });
    },
    onSuccess: (res) => {
      store.toast(`${res.product.name} saved`);
      setForm(null);
      invalidateAdmin();
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not save the product."),
  });

  const deleteProduct = useMutation({
    mutationFn: (id: number) => api.adminDeleteProduct({ pin: pin!, id }),
    onSuccess: () => {
      store.toast("Product deleted");
      setConfirmDeleteId(null);
      invalidateAdmin();
    },
    onError: () => store.toast("Could not delete the product."),
  });

  const setStatus = useMutation({
    mutationFn: (args: { orderId: number; status: "Pending" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled" }) =>
      api.adminSetOrderStatus({ pin: pin!, ...args }),
    onSuccess: () => {
      store.toast("Order status updated");
      invalidateAdmin();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not update the order."),
  });

  const changePin = useMutation({
    mutationFn: () => api.adminChangePin({ pin: pin!, newPin }),
    onSuccess: () => {
      sessionStorage.setItem("lifey_admin_pin", newPin);
      setPin(newPin);
      setNewPin("");
      setPinChanged(true);
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not change the PIN."),
  });

  if (!pin) {
    return (
      <AdminGate
        onUnlock={(p) => {
          sessionStorage.setItem("lifey_admin_pin", p);
          setPin(p);
        }}
      />
    );
  }

  const data = overview.data;
  const setF = (key: keyof AdminProductForm) => (e: { target: { value: string; checked?: boolean; type: string } }) =>
    setForm((f) => (f ? { ...f, [key]: e.target.type === "checkbox" ? !!e.target.checked : e.target.value } : f));

  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.34em] text-[var(--dim)]">STORE OWNER</p>
          <h1 className="font-display mt-2 text-3xl font-medium md:text-4xl">Admin Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={() => { sessionStorage.removeItem("lifey_admin_pin"); setPin(null); }}
          className="border border-[#1d1a16] px-5 py-2.5 text-[12px] tracking-[0.16em]"
        >
          LOCK ADMIN
        </button>
      </div>

      {overview.isPending && <p className="py-14 text-center text-sm text-[var(--dim)]">Loading dashboard…</p>}
      {data && (
        <>
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: "PRODUCTS", value: String(data.stats.productCount) },
              { label: "ORDERS", value: String(data.stats.orderCount) },
              { label: "REVENUE", value: taka(data.stats.revenue) },
              { label: "LOW STOCK (≤5)", value: String(data.stats.lowStock) },
            ].map((stat) => (
              <div key={stat.label} className="rounded-[6px] bg-[#f3ecdf] p-5">
                <p className="font-display text-3xl font-medium">{stat.value}</p>
                <p className="mt-1 text-[11px] font-medium tracking-[0.2em] text-[var(--dim)]">{stat.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-9 flex gap-2" role="tablist" aria-label="Admin sections">
            {(["products", "orders", "settings"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`border px-5 py-2.5 text-[11px] font-medium tracking-[0.16em] ${tab === t ? "border-[#1d1a16] bg-[#1d1a16] text-[#f8f3ec]" : "border-[var(--border)] bg-[var(--surface)]"}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>

          {tab === "products" && (
            <div className="mt-6">
              {!form && (
                <button type="button" onClick={() => setForm(emptyProductForm)} className="bg-[#1d1a16] px-6 py-3 text-[12px] tracking-[0.18em] text-[#f8f3ec]">
                  + ADD PRODUCT
                </button>
              )}
              {form && (
                <form
                  className="border border-[var(--border)] bg-[var(--surface)] p-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (form.name.trim().length < 2) { store.toast("Please enter a product name."); return; }
                    if (!Number.isFinite(Number(form.price)) || Number(form.price) < 1) { store.toast("Please enter a valid price in Taka."); return; }
                    saveProduct.mutate();
                  }}
                >
                  <h2 className="font-display text-2xl">{form.id ? `Edit ${form.name}` : "New Product"}</h2>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label htmlFor="pf-name" className={labelCls}>NAME</label>
                      <input {...FIELDS.adminSaveProduct.name} id="pf-name" value={form.name} onChange={setF("name")} className={inputCls} placeholder="Product name" />
                    </div>
                    <div>
                      <label htmlFor="pf-category" className={labelCls}>CATEGORY</label>
                      <select id="pf-category" value={form.category} onChange={setF("category")} className={inputCls} aria-label="Product category">
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pf-audience" className={labelCls}>AUDIENCE</label>
                      <select id="pf-audience" value={form.audience} onChange={setF("audience")} className={inputCls} aria-label="Product audience">
                        <option value="men">Men</option>
                        <option value="women">Women</option>
                        <option value="kids">Kids</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pf-price" className={labelCls}>PRICE (৳)</label>
                      <input {...FIELDS.adminSaveProduct.price} id="pf-price" type="number" value={form.price} onChange={setF("price")} className={inputCls} placeholder="1599" />
                    </div>
                    <div>
                      <label htmlFor="pf-compare" className={labelCls}>COMPARE-AT PRICE (৳, OPTIONAL)</label>
                      <input {...FIELDS.adminSaveProduct.compareAt} id="pf-compare" type="number" value={form.compareAt} onChange={setF("compareAt")} className={inputCls} placeholder="2199" />
                    </div>
                    <div>
                      <label htmlFor="pf-stock" className={labelCls}>STOCK</label>
                      <input {...FIELDS.adminSaveProduct.stock} id="pf-stock" type="number" value={form.stock} onChange={setF("stock")} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor="pf-image" className={labelCls}>PHOTO</label>
                      <select id="pf-image" value={form.imageKey} onChange={setF("imageKey")} className={inputCls} aria-label="Product photo">
                        {PHOTO_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pf-sizes" className={labelCls}>SIZES (COMMA-SEPARATED)</label>
                      <input {...FIELDS.adminSaveProduct.sizes} id="pf-sizes" value={form.sizes} onChange={setF("sizes")} className={inputCls} />
                    </div>
                    <div className="flex items-end pb-1">
                      <img src={cardPhoto(form.imageKey)} alt="Selected product photo preview" className="h-20 w-16 bg-[#efe7d8] object-cover object-center" />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label htmlFor="pf-desc" className={labelCls}>DESCRIPTION</label>
                      <textarea {...FIELDS.adminSaveProduct.description} id="pf-desc" value={form.description} onChange={setF("description")} rows={3} className={inputCls} placeholder="Fabric, fit and care details" />
                    </div>
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                      <input type="checkbox" checked={form.featured} onChange={setF("featured")} className="h-4 w-4 accent-[#1d1a16]" />
                      Show in Best Sellers on the homepage
                    </label>
                  </div>
                  <div className="mt-6 flex gap-3">
                    <button type="submit" disabled={saveProduct.isPending} className="bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.18em] text-[#f8f3ec] disabled:opacity-50">
                      {saveProduct.isPending ? "SAVING…" : "SAVE PRODUCT"}
                    </button>
                    <button type="button" onClick={() => setForm(null)} className="border border-[var(--border)] px-7 py-3 text-[12px] tracking-[0.18em]">
                      CANCEL
                    </button>
                  </div>
                </form>
              )}

              <ul className="mt-6 divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)]">
                {data.products.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-4 p-4">
                    <img src={cardPhoto(p.imageKey)} alt="" className="h-16 w-13 bg-[#efe7d8] object-cover object-center" />
                    <div className="min-w-40 flex-1">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-[13px] text-[var(--dim)]">{p.category} · {p.audience} {p.featured ? "· Best Seller" : ""}</p>
                    </div>
                    <p className="text-sm font-medium">{taka(p.price)}</p>
                    <p className={`text-sm ${p.stock <= 5 ? "font-semibold text-red-800" : "text-[var(--dim)]"}`}>Stock {p.stock}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-label={`Edit ${p.name}`}
                        onClick={() => setForm({
                          id: p.id, name: p.name, category: p.category, audience: p.audience as Audience,
                          price: String(p.price), compareAt: p.compareAt ? String(p.compareAt) : "",
                          imageKey: p.imageKey, description: p.description, sizes: p.sizes.join(","),
                          stock: String(p.stock), featured: p.featured,
                        })}
                        className="border border-[var(--border)] px-4 py-2 text-[12px] tracking-[0.12em]"
                      >
                        EDIT
                      </button>
                      {confirmDeleteId === p.id ? (
                        <button
                          type="button"
                          aria-label={`Confirm delete ${p.name}`}
                          onClick={() => deleteProduct.mutate(p.id)}
                          className="bg-red-800 px-4 py-2 text-[12px] tracking-[0.12em] text-white"
                        >
                          CONFIRM DELETE
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="border border-[var(--border)] px-4 py-2 text-[12px] tracking-[0.12em] text-red-800"
                        >
                          DELETE
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "orders" && (
            <div className="mt-6 space-y-4">
              {data.orders.length === 0 && <p className="border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--dim)]">No orders yet.</p>}
              {data.orders.map((order) => (
                <div key={order.id} className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-semibold">
                      {order.number} <span className="ml-2 text-sm font-normal text-[var(--dim)]">{order.name} · {order.phone} · {order.address}, {order.city}</span>
                    </p>
                    <label className="flex items-center gap-2 text-sm">
                      <span className="text-[var(--dim)]">Status</span>
                      <select
                        value={order.status}
                        aria-label={`Status for order ${order.number}`}
                        onChange={(e) => setStatus.mutate({ orderId: order.id, status: e.target.value as "Pending" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled" })}
                        className="border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                      >
                        {["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <ul className="mt-3 space-y-1 text-sm text-[#5c5347]">
                    {order.items.map((item, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span>{item.name} · Size {item.size} × {item.qty}</span>
                        <span>{taka(item.price * item.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 border-t border-[var(--border)] pt-3 text-right text-sm font-semibold">
                    Total {taka(order.total)} <span className="font-normal text-[var(--dim)]">({order.payment === "cod" ? "Cash on Delivery" : "bKash"})</span>
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === "settings" && (
            <form
              className="mt-6 max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6"
              onSubmit={(e) => {
                e.preventDefault();
                if (newPin.length >= 4) { setPinChanged(false); changePin.mutate(); }
                else store.toast("New PIN must be at least 4 characters.");
              }}
            >
              <h2 className="font-display text-2xl">Change Admin PIN</h2>
              <div className="mt-5">
                <label htmlFor="new-pin" className={labelCls}>NEW PIN</label>
                <input
                  {...FIELDS.adminChangePin.newPin}
                  id="new-pin"
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="At least 4 characters"
                  className={inputCls}
                />
              </div>
              {pinChanged && <p role="status" className="mt-3 text-sm font-medium">PIN changed. Use the new PIN next time you sign in.</p>}
              <button type="submit" disabled={changePin.isPending} className="mt-5 bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.18em] text-[#f8f3ec] disabled:opacity-50">
                {changePin.isPending ? "SAVING…" : "CHANGE PIN"}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
