"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowRight, Baby, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Flame, Flower2, Home, Layers, LayoutGrid, Lock,
LogOut, Minus, MoreVertical, Package, PersonStanding, Plus, Scissors, Search, Shirt,
ShoppingBag, ShoppingCart, Snowflake, Sparkles, Star, Tag, Trash2, Truck, User, Watch, X,
} from "lucide-react";
import { api, type CartLine, type Order, type Product } from "../lib/api";
import { PHOTO_KEYS, cardPhoto, photo } from "../lib/images";
import { AccountPage, TrackOrderPage } from "./Account";
type Audience = "men" | "women" | "kids";
type InfoPage = "about" | "shipping" | "returns" | "privacy" | "terms" | "contact" | "careers";

type Route =
  | { name: "home" }
  | { name: "shop"; category?: string; audience?: Audience; query?: string }
  | { name: "product"; slug: string }
  | { name: "cart" }
  | { name: "checkout" }
  | { name: "wishlist" }
  | { name: "account" }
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

// URL for a route (deep-link query params, same scheme the app parses
// on load). Checkout / success / info live at "/" — their exact state
// travels in history.state, so the back button still restores them.
function routeUrl(next: Route): string {
  const params = new URLSearchParams();
  if (next.name === "product") params.set("product", next.slug);
  else if (next.name === "shop") {
    params.set("page", "shop");
    if (next.category) params.set("category", next.category);
    if (next.audience) params.set("audience", next.audience);
    if (next.query) params.set("q", next.query);
  } else if (next.name !== "home" && next.name !== "cart" && next.name !== "success" && next.name !== "checkout" && next.name !== "info") {
    params.set("page", next.name);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

type LifeyHistory = { route: Route; cart: boolean };

// ---------- store context ----------

interface Store {
  route: Route;
  go: (route: Route) => void;
  guest: string;
  token: string | null;
  user: { name: string; email: string } | null;
  setSession: (token: string | null, user: { name: string; email: string } | null) => void;
  cartCount: number;
  wishlistIds: number[];
  toast: (msg: string) => void;
}

const StoreCtx = createContext<Store | null>(null);

function useStore(): Store {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("store context missing");
  return ctx;
}

export function App() {
  const queryClient = useQueryClient();
  const [route, setRoute] = useState<Route>({ name: "home" });
  const [cartOpen, setCartOpen] = useState(false);
  const [guest, setGuest] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const routeRef = useRef<Route>({ name: "home" });
  const cartOpenRef = useRef(false);
  // True only when the open cart came from a pushed history entry, so
  // closing it can step back through history (a ?page=cart deep link
  // has no in-app entry behind it and just closes).
  const cartFromHistoryRef = useRef(false);
  useEffect(() => {
    setGuest(guestId());
    setToken(localStorage.getItem("lifey_token"));
    // Deep links: /?product=<slug>, /?page=shop|cart|wishlist|account|track|admin|login|register,
    // /?category=<name>, /?audience=men|women|kids, /?q=<search>
    const params = new URLSearchParams(window.location.search);
    const productSlug = params.get("product");
    const page = params.get("page");
    const category = params.get("category") ?? undefined;
    const audienceParam = params.get("audience");
    const audience = audienceParam === "men" || audienceParam === "women" || audienceParam === "kids" ? audienceParam : undefined;
    const query = params.get("q") ?? undefined;
    let initial: Route = { name: "home" };
    let initialCart = false;
    if (productSlug) initial = { name: "product", slug: productSlug };
    else if (page === "shop" || category || audience || query) initial = { name: "shop", category, audience, query };
    else if (page === "cart") initialCart = true;
    else if (page === "wishlist") initial = { name: "wishlist" };
    else if (page === "account") initial = { name: "account" };
    else if (page === "track") initial = { name: "track" };
    else if (page === "admin") initial = { name: "admin" };
    else if (page === "login") initial = { name: "login" };
    else if (page === "register") initial = { name: "register" };
    routeRef.current = initial;
    cartOpenRef.current = initialCart;
    setRoute(initial);
    setCartOpen(initialCart);
    // Seed this entry so the back button can always return here.
    window.history.replaceState(
      { lifey: { route: initial, cart: initialCart } satisfies LifeyHistory },
      "",
      window.location.pathname + window.location.search,
    );
  }, []);

  // Back / forward: restore the exact route (and cart drawer) saved in
  // the history entry — no reload, no lost page.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const saved = (e.state as { lifey?: LifeyHistory } | null)?.lifey;
      const next: LifeyHistory = saved ?? { route: { name: "home" }, cart: false };
      routeRef.current = next.route;
      cartOpenRef.current = next.cart;
      cartFromHistoryRef.current = next.cart;
      setRoute(next.route);
      setCartOpen(next.cart);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const go = useCallback((next: Route) => {
    // The cart never navigates: it slides in as a full-screen drawer
    // from the right, over the current page. Going anywhere else
    // (checkout, continue shopping) slides it back out. Every move
    // pushes a real history entry, so the phone/browser back button
    // steps back page by page (and closes the cart drawer first).
    if (next.name === "cart") {
      if (cartOpenRef.current) return;
      cartOpenRef.current = true;
      cartFromHistoryRef.current = true;
      setCartOpen(true);
      window.history.pushState(
        { lifey: { route: routeRef.current, cart: true } satisfies LifeyHistory },
        "",
        window.location.pathname + window.location.search,
      );
      return;
    }
    const wasCart = cartOpenRef.current;
    cartOpenRef.current = false;
    cartFromHistoryRef.current = false;
    setCartOpen(false);
    if (!wasCart && JSON.stringify(next) === JSON.stringify(routeRef.current)) {
      setRoute(next); // same page: just scroll back to the top, no duplicate entry
      return;
    }
    routeRef.current = next;
    setRoute(next);
    window.history.pushState(
      { lifey: { route: next, cart: false } satisfies LifeyHistory },
      "",
      routeUrl(next),
    );
  }, []);

  const closeCart = useCallback(() => {
    const saved = (window.history.state as { lifey?: LifeyHistory } | null)?.lifey;
    if (cartFromHistoryRef.current && saved?.cart) {
      window.history.back(); // popstate closes the drawer; back stays in sync
      return;
    }
    cartOpenRef.current = false;
    setCartOpen(false);
  }, []);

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
          {route.name === "cart" && <CartPage />}
          {route.name === "checkout" && <CheckoutPage />}
          {route.name === "wishlist" && <WishlistPage />}
          {route.name === "account" && (<AccountPage user={store.user} token={store.token} guestId={store.guest} onShop={() => store.go({ name: "shop" })} onLogin={() => store.go({ name: "login" })} onLoggedOut={() => { store.setSession(null, null); store.go({ name: "home" }); }} onUserChange={(u) => store.setSession(store.token, u)} toast={store.toast} onWishlist={() => store.go({ name: "wishlist" })} onBag={() => store.go({ name: "cart" })} />)}
          {route.name === "login" && <AuthPage mode="login" />}
          {route.name === "register" && <AuthPage mode="register" />}
          {route.name === "track" && <TrackOrderPage onShop={() => store.go({ name: "shop" })} />}
          {route.name === "info" && <InfoPageView page={route.page} />}
          {route.name === "admin" && <AdminPage />}
          {route.name === "success" && <SuccessPage number={route.number} total={route.total} />}
        </main>
        <Footer />
        <MobileBottomNav />
        <CartDrawer open={cartOpen} onClose={closeCart} />
        {toastMsg && (
          <div role="status" className="toast-in fixed bottom-safe-offset-24 left-1/2 z-[70] -translate-x-1/2 rounded-[6px] bg-[#1d1a16] px-5 py-3 text-sm whitespace-nowrap text-[#f8f3ec] shadow-xl lg:bottom-safe-offset-6">
            {toastMsg}
          </div>
        )}
      </div>
    </StoreCtx.Provider>
  );
}

// Cart drawer: the cart is not a page navigation — a full-screen panel
// slides in from the right over whatever page is underneath (which stays
// exactly as it was, scroll included) and slides back out on close.
// Transform-only motion, so it stays smooth on mobile.
function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  const [inPlace, setInPlace] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setInPlace(true)));
      return () => cancelAnimationFrame(raf);
    }
    setInPlace(false);
    const t = setTimeout(() => setMounted(false), 500);
    return () => clearTimeout(t);
  }, [open]);

  // While open: lock body scroll (the page underneath keeps its exact
  // scroll position), Escape closes.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      className="fixed inset-0 z-[90] bg-[var(--bg)] shadow-[-24px_0_48px_-24px_rgba(29,26,22,0.5)] transition-transform duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none"
      style={{ transform: inPlace ? "translateX(0)" : "translateX(100%)" }}
    >
      <div className="h-full overflow-y-auto overscroll-contain pb-16">
        <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--bg)]">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-8">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="flex items-center gap-1 text-[12px] font-medium tracking-[0.16em] hover:text-[#a68a64]"
            >
              <ChevronLeft size={18} /> BACK
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shopping bag"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[#f1e9db]"
            >
              <X size={18} />
            </button>
          </div>
        </div>
        <CartPage />
      </div>
    </div>
  );
}

// ---------- mobile bottom navigation (mobile only, liquid-glass dock) ----------

function MobileBottomNav() {
  const store = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const r = store.route.name;
  const activeKey =
    searchOpen ? "search" :
    r === "home" ? "home" :
    r === "shop" || r === "product" ? "shop" :
    r === "wishlist" ? "saved" :
    r === "account" || r === "login" || r === "register" ? "account" : "";

  // One shared black bubble glides between icons (iOS liquid-glass
  // feel): measured from the real buttons, moved by transform only.
  const dockRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const [bubble, setBubble] = useState<{ x: number; w: number } | null>(null);
  const [bubbleReady, setBubbleReady] = useState(false);
  useLayoutEffect(() => {
    const measure = () => {
      const el = activeKey ? itemRefs.current.get(activeKey) : undefined;
      if (!el || el.offsetWidth === 0) { setBubble(null); return; }
      setBubble({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    const raf = requestAnimationFrame(() => setBubbleReady(true));
    const dock = dockRef.current;
    const ro = typeof ResizeObserver !== "undefined" && dock ? new ResizeObserver(measure) : null;
    if (dock && ro) ro.observe(dock);
    window.addEventListener("resize", measure);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [activeKey]);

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
        className="mobile-dock fixed inset-x-0 bottom-safe-offset-3 z-[60] mx-auto w-[calc(100%-24px)] max-w-[430px] lg:hidden"
      >
        <div ref={dockRef} className="relative flex items-stretch justify-between gap-1 rounded-full border border-white/60 bg-[#fffaf1]/85 p-1.5 shadow-[0_18px_38px_-12px_rgba(29,26,22,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md">
          {bubble && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 will-change-transform"
              style={{
                width: bubble.w,
                transform: `translateX(${bubble.x}px)`,
                transition: bubbleReady
                  ? "transform 540ms cubic-bezier(0.34, 1.25, 0.36, 1), width 540ms cubic-bezier(0.34, 1.25, 0.36, 1)"
                  : "none",
              }}
            >
              <span key={activeKey} className="dock-bubble block h-full w-full rounded-full bg-[#1d1a16] shadow-[0_8px_18px_-8px_rgba(29,26,22,0.7),inset_0_1px_0_rgba(255,255,255,0.22)]" />
            </span>
          )}
          {items.map((item) => {
            const isActive = item.key === activeKey;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                ref={(el) => { if (el) itemRefs.current.set(item.key, el); else itemRefs.current.delete(item.key); }}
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
                className={`relative z-10 flex min-h-[52px] min-w-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-all duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] active:scale-90 ${isActive ? "text-[#f8f3ec]" : "text-[#5c5347] hover:text-[#1d1a16]"}`}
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
                  <img src={photo(p.imageKey)} alt="" className="h-11 w-9 shrink-0 bg-[#efe7d8] object-cover object-top" />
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
              maxLength={80}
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

function Header() {
  const store = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);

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

  // Sidebar row in the reference style: a distinct icon on the left, the
  // label beside it, and an optional chevron for collection rows.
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
      className="flex w-full items-center gap-3.5 px-5 py-3 text-left hover:bg-[#f1e9db]"
    >
      <span
        className="flex w-6 shrink-0 items-center justify-center text-[#5c5347]"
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
      {opts.chevron && <ChevronRight size={17} className="shrink-0 text-[var(--dim)]" />}
    </button>
  );

  return (
    <>
    <header className={`sticky top-0 border-b border-[var(--border)] bg-[var(--bg)] shadow-[0_6px_24px_-16px_rgba(29,26,22,0.35)] ${menuOpen ? "z-[70]" : "z-50"}`}>
      <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 pt-3 pb-2 md:px-8">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="p-2"
          >
            <MoreVertical size={21} />
          </button>
          {/* Tablet/PC: the Lifey logo sits on the left beside the
              three-dot sidebar button; on PC it is nudged just a
              little further right (lg:ml-5) so it breathes. */}
          <div className="ml-2 hidden md:block lg:ml-5">
            <Logo onClick={() => nav({ name: "home" })} />
          </div>
        </div>
        {/* Tablet: the same category/nav names appear in the header
            (slightly tighter so logo, names and cart never overlap),
            alongside the bottom dock. PC: exact middle, as before. */}
        <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-4 md:flex lg:absolute lg:top-1/2 lg:left-1/2 lg:flex-none lg:-translate-x-1/2 lg:-translate-y-1/2 lg:gap-7">
          {NAV.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => nav(item.route)}
              className="text-[11px] font-medium tracking-[0.12em] whitespace-nowrap hover:text-[#a68a64] lg:text-[12px] lg:tracking-[0.18em]"
            >
              {item.label}
            </button>
          ))}
        </nav>
        {/* Mobile only: logo centred as before — three-dot on the
            left, logo in the middle, cart on the right. */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 md:hidden">
          <Logo onClick={() => nav({ name: "home" })} />
        </div>
        <div className="flex items-center gap-1 md:gap-2">
          <button
            type="button"
            aria-label="Search products"
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen((v) => !v)}
            className="hidden p-2 md:block"
          >
            <Search size={21} />
          </button>
          <button type="button" aria-label={`Shopping cart, ${store.cartCount} items`} onClick={() => nav({ name: "cart" })} className="relative p-2">
            <ShoppingCart size={21} />
            {store.cartCount > 0 && (
              <span key={store.cartCount} className="badge-pop absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#1d1a16] text-[10px] text-[#f8f3ec]">
                {store.cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="absolute inset-x-0 top-0 h-[100dvh]">
          <div aria-hidden="true" className="fade-in absolute inset-0 cursor-pointer bg-black/40" onClick={() => setMenuOpen(false)} />
          <aside aria-label="Menu" className="drawer-in absolute inset-y-0 left-0 flex w-[300px] max-w-[85vw] flex-col overflow-y-auto bg-[var(--bg)] shadow-[24px_0_48px_-24px_rgba(29,26,22,0.5)]">
            {/* Dark welcome panel, like the reference: greeting, close
                button, and Login / Register side by side. Signed-in
                customers see their name with account shortcuts instead. */}
            <div className="bg-[#1d1a16] px-5 pt-5 pb-5 text-[#f8f3ec]">
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-[22px] leading-snug font-semibold">Welcome to Lifey</p>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMenuOpen(false)}
                  className="flex shrink-0 items-center justify-center rounded-full bg-white/10 p-2 text-[#f8f3ec]"
                >
                  <X size={17} />
                </button>
              </div>
              {store.user ? (
                <div className="mt-1.5">
                  <p className="truncate text-[15px] font-semibold">{store.user.name}</p>
                  <p className="truncate text-[13px] text-[#f8f3ec]/60">{store.user.email}</p>
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => nav({ name: "account" })}
                      className="flex-1 bg-[#f8f3ec] py-2.5 text-sm font-semibold text-[#1d1a16]"
                    >
                      My Account
                    </button>
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex flex-1 items-center justify-center gap-1.5 border border-[#f8f3ec]/35 py-2.5 text-sm font-semibold text-[#f8f3ec]"
                    >
                      <LogOut size={15} /> Sign Out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => nav({ name: "login" })}
                    className="flex-1 bg-[#f8f3ec] py-2.5 text-sm font-semibold text-[#1d1a16]"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => nav({ name: "register" })}
                    className="flex-1 border border-[#f8f3ec]/35 py-2.5 text-sm font-semibold text-[#f8f3ec]"
                  >
                    Register
                  </button>
                </div>
              )}
            </div>
            <nav aria-label="Sidebar" className="py-2 pb-4">
              {sideRow({ label: "Home", icon: <Home size={20} />, onClick: () => nav({ name: "home" }) })}
              {sideRow({ label: "Shop All", icon: <LayoutGrid size={20} />, onClick: () => nav({ name: "shop" }) })}

              <div aria-hidden="true" className="mx-5 my-2 border-t border-[var(--border)]" />
              <p className="px-5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.24em] text-[var(--dim)]">COLLECTIONS</p>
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
                  className="flex w-full items-center gap-3.5 px-5 py-3 text-left hover:bg-[#f1e9db]"
                >
                  <span className="flex w-6 shrink-0 items-center justify-center text-[#5c5347]">
                    <Tag size={20} />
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
                          className="flex w-full items-center gap-3.5 px-5 py-2.5 text-left hover:bg-[#f1e9db]"
                        >
                          <span className="flex w-6 shrink-0 items-center justify-center text-[#5c5347]">
                            {CATEGORY_ICONS[cat] ?? <Tag size={17} />}
                          </span>
                          <span className="flex-1 text-sm text-[#5c5347]">{cat}</span>
                          <ChevronRight size={15} className="shrink-0 text-[var(--dim)]" />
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
          </aside>
        </div>
      )}
    </header>
    <SearchShutter open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={nav} />
    </>
  );
}

function Footer() {
  const store = useStore();

  const linkCls = "block py-0.5 text-[13px] text-[#5c5347] hover:text-[#1d1a16]";
  // mt-36 / md:mt-48: big breathing gap between page content and
  // footer on every page — ~144px on phones, ~192px on larger screens.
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
  // otherwise the first listed size). Feedback lives in the button
  // itself — Adding… then a green Added ✓ for ~1.4s. No toast, no popup.
  const defaultSize = product.sizes.includes("M") ? "M" : product.sizes[0] ?? "M";
  const [addPhase, setAddPhase] = useState<"idle" | "adding" | "added">("idle");
  const addTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(addTimer.current), []);

  const addToCart = useMutation({
    mutationFn: () => api.addToCart({ ...identity, productId: product.id, size: defaultSize, qty: 1 }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      setAddPhase("added");
      window.clearTimeout(addTimer.current);
      addTimer.current = window.setTimeout(() => setAddPhase("idle"), 1400);
    },
    onError: () => setAddPhase("idle"),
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
          disabled={product.stock <= 0 || addPhase !== "idle"}
          onClick={() => { setAddPhase("adding"); addToCart.mutate(); }}
          className={`absolute bottom-0 left-1/2 h-[30px] min-h-0 min-w-[94px] -translate-x-1/2 rounded-t-[6px] rounded-b-none px-3.5 py-0 text-[12px] leading-none font-semibold whitespace-nowrap text-white transition duration-200 active:scale-95 ${addPhase === "added" ? "bg-[#2e7d4f]" : "bg-black"} ${product.stock <= 0 ? "opacity-50" : ""}`}
        >
          {addPhase === "adding" ? "Adding…" : addPhase === "added" ? "Added ✓" : "Add to Cart"}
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
      onMouseEnter={() => { hovered.current = true; }}
      onMouseLeave={() => { hovered.current = false; }}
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
      <div ref={trackRef} className="flex w-max gap-4 px-1 py-1 will-change-transform select-none md:gap-6">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onPick(cat)}
            className="group flex w-[104px] shrink-0 flex-col items-center gap-2 rounded-[6px] sm:w-32 md:gap-3 lg:w-40"
            aria-label={`Shop ${cat}`}
          >
            <span className="block w-full overflow-hidden rounded-full">
              <img
                src={photo(CATEGORY_PHOTOS[cat] ?? "cat-shirts")}
                alt={cat}
                loading="lazy"
                decoding="async"
                draggable={false}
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

// --- Hero slider: Lifey's inset card, banner-over-banner clip reveal
// (stacked layers, no track). The incoming banner sits in its final
// position on top and is revealed by a sharp vertical clip edge
// sweeping right-to-left for next/autoplay/wrap (mirrored for prev),
// with a 2px light edge line riding the boundary. The outgoing banner
// stays completely clear — no blur, no dim — and only drifts 12% in
// the direction of travel underneath, so the reveal has depth and no
// gap can open at either edge (the incoming cover always exceeds the
// drift). No scale anywhere: banners never stretch or zoom.
// Timing (2026-12-17 evening): manual slides are quick (~520ms),
// autoplay keeps the graceful 1150ms reveal, every 5000ms
// start-to-start, pausing on hover / focus / offscreen / hidden tab /
// drag and resuming with its remaining time. Wrap last->first is the
// same forward reveal (no rewind, no clones).
// Drag is finger-tracked: the clip edge follows the finger 1:1 and
// freezes exactly where it is held; on release it completes the slide
// (past 20% or a flick) or glides back, in time proportional to the
// distance left. Rapid input during a timed slide queues at most one
// step, which runs only after full coverage — no sliver, no lockout.
const HERO_AUTOPLAY_SLIDE_MS = 1150;
const HERO_MANUAL_MS = 520;
const HERO_AUTOPLAY_MS = 5000;
const HERO_DRIFT = 12; // % the outgoing banner drifts under the reveal
// Fast-off-the-mark easing: the reveal is visibly moving the instant a
// slide starts (no dead slow start), then lands smoothly.
const HERO_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

type HeroLayer = {
  key: number; index: number; dir: 1 | -1;
  role: "settled" | "entering" | "leaving";
  ms: number; drag?: boolean;
};

// Clip for the entering banner at reveal progress p (0 = hidden).
function heroClip(dir: 1 | -1, p: number): string {
  const hidden = `${((1 - p) * 100).toFixed(3)}%`;
  return dir === 1 ? `inset(0 0 0 ${hidden})` : `inset(0 ${hidden} 0 0)`;
}

function HeroSlider({ onShop }: { onShop: () => void }) {
  const count = SLIDES.length;
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const [layers, setLayers] = useState<HeroLayer[]>([{ key: 0, index: 0, dir: 1, role: "settled", ms: HERO_MANUAL_MS }]);
  const layersRef = useRef<HeroLayer[]>(layers);
  const layerEls = useRef(new Map<number, HTMLDivElement>());
  const layerEdges = useRef(new Map<number, HTMLSpanElement>());
  const animsRef = useRef(new Map<number, Animation[]>());
  // Keyed by layer+role: a banner that entered earlier must still get
  // its leaving drift when it later slides out.
  const startedRef = useRef(new Set<string>());
  const keyRef = useRef(1);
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
    visual: boolean; locked: boolean; width: number;
    lastX: number; lastT: number; velocity: number; // px/ms, for flicks
  } | null>(null);
  // Live finger-tracked drag, if any.
  const dragRef = useRef<{
    dir: 1 | -1; target: number; from: number;
    enteringKey: number; leavingKey: number; progress: number;
  } | null>(null);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const updateLayers = useCallback((next: HeroLayer[]) => {
    layersRef.current = next;
    setLayers(next);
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

  // Preload the other banners so a reveal never waits on decode.
  useEffect(() => {
    for (const s of SLIDES) {
      const img = new Image();
      img.src = photo(s.image);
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

  const cancelLayerAnims = useCallback((key: number) => {
    for (const a of animsRef.current.get(key) ?? []) a.cancel();
    animsRef.current.delete(key);
    startedRef.current.delete(`${key}:entering`);
    startedRef.current.delete(`${key}:leaving`);
  }, []);

  // A transition landed: the entering banner is at exact full coverage,
  // so the outgoing layer is removed outright — nothing partial can
  // linger at an edge. Then the one queued step, if any, runs.
  const settleTransition = useCallback((key: number) => {
    if (!busyRef.current) return;
    const top = layersRef.current[layersRef.current.length - 1];
    if (!top || top.key !== key) return;
    busyRef.current = false;
    for (const l of layersRef.current) {
      if (l.key !== key) cancelLayerAnims(l.key);
    }
    updateLayers([{ ...top, role: "settled", drag: false }]);
    const q = queuedRef.current;
    queuedRef.current = null;
    if (q && q.target !== activeRef.current) navigateRef.current?.(q.target, q.dir, true);
  }, [cancelLayerAnims, updateLayers]);

  const navigate = useCallback((target: number, dir: 1 | -1, manual = false) => {
    if (busyRef.current) {
      // A transition always runs its full measured duration. Manual
      // input queues at most one next step for after the settle
      // (repeat clicks overwrite it, never stack or accelerate); an
      // autoplay tick mid-transition is simply dropped.
      if (manual) queuedRef.current = target === activeRef.current ? null : { target, dir };
      else resetAutoplay(); // dropped tick must still reschedule autoplay
      return;
    }
    if (target === activeRef.current) {
      resetAutoplay();
      return;
    }
    const top = layersRef.current[layersRef.current.length - 1];
    if (!top) return;
    busyRef.current = true;
    resetAutoplay();
    const key = keyRef.current++;
    const ms = manual ? HERO_MANUAL_MS : HERO_AUTOPLAY_SLIDE_MS;
    updateLayers([
      { ...top, dir, role: "leaving", ms, drag: false },
      { key, index: target, dir, role: "entering", ms },
    ]);
    activeRef.current = target;
    setActive(target);
  }, [resetAutoplay, updateLayers]);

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

  // Paint the live drag: clip edge under the finger, outgoing banner
  // drifted proportionally, edge line on the boundary. Direct style
  // writes only — no React renders while the finger moves.
  const applyDragStyles = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const entering = layerEls.current.get(d.enteringKey);
    const leaving = layerEls.current.get(d.leavingKey);
    if (entering) entering.style.clipPath = heroClip(d.dir, d.progress);
    if (leaving) leaving.style.transform = `translateX(${(-d.dir * HERO_DRIFT * d.progress).toFixed(3)}%)`;
    const edge = layerEdges.current.get(d.enteringKey);
    if (edge) {
      edge.style.left = d.dir === 1 ? `${((1 - d.progress) * 100).toFixed(3)}%` : `${(d.progress * 100).toFixed(3)}%`;
      edge.style.opacity = d.progress > 0.01 && d.progress < 0.99 ? "1" : "0";
    }
  }, []);

  // Start each layer's motion the moment it mounts, driven by the Web
  // Animations API with the reference's exact durations and easings —
  // compositor-timed, no per-frame React renders.
  useLayoutEffect(() => {
    for (const layer of layers) {
      if (layer.role === "settled") continue;
      if (layer.drag) { applyDragStyles(); continue; }
      const startId = `${layer.key}:${layer.role}`;
      if (startedRef.current.has(startId)) continue;
      const el = layerEls.current.get(layer.key);
      if (!el) continue;
      startedRef.current.add(startId);
      const anims: Animation[] = [];
      const canAnimate = typeof el.animate === "function";
      if (layer.role === "entering") {
        if (reducedMotion) {
          if (canAnimate) {
            anims.push(el.animate(
              [{ opacity: 0 }, { opacity: 1 }],
              { duration: 300, easing: "ease", fill: "both" },
            ));
          }
          const fade = anims[0];
          if (fade) fade.onfinish = () => settleTransition(layer.key);
          else window.setTimeout(() => settleTransition(layer.key), 0);
        } else if (canAnimate) {
          const clip = el.animate(
            [
              { clipPath: layer.dir === 1 ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)" },
              { clipPath: "inset(0 0 0 0)" },
            ],
            { duration: layer.ms, easing: HERO_EASE, fill: "both" },
          );
          anims.push(clip);
          const edge = layerEdges.current.get(layer.key);
          if (edge) {
            anims.push(edge.animate(
              [
                { left: layer.dir === 1 ? "100%" : "0%", opacity: 0, offset: 0 },
                { opacity: 1, offset: 0.12 },
                { opacity: 1, offset: 0.85 },
                { left: layer.dir === 1 ? "0%" : "calc(100% - 2px)", opacity: 0, offset: 1 },
              ],
              { duration: layer.ms, easing: HERO_EASE, fill: "both" },
            ));
          }
          clip.onfinish = () => settleTransition(layer.key);
          // Watchdog: if frames were throttled (hidden tab) and the
          // reveal somehow hasn't landed shortly after its duration,
          // force the exact settled state instead of leaving a
          // partial clip behind.
          window.setTimeout(() => settleTransition(layer.key), layer.ms + 300);
        } else {
          window.setTimeout(() => settleTransition(layer.key), 0);
        }
      } else if (layer.role === "leaving" && !reducedMotion && canAnimate) {
        // Clear (no blur/dim), drifting 12% in the direction of travel.
        anims.push(el.animate(
          [
            { transform: "translateX(0%)" },
            { transform: `translateX(${-layer.dir * HERO_DRIFT}%)` },
          ],
          { duration: layer.ms, easing: HERO_EASE, fill: "both" },
        ));
      }
      if (anims.length) {
        animsRef.current.set(layer.key, [...(animsRef.current.get(layer.key) ?? []), ...anims]);
      }
    }
  }, [layers, reducedMotion, settleTransition, applyDragStyles]);

  useEffect(() => () => {
    queuedRef.current = null;
    for (const key of [...animsRef.current.keys()]) cancelLayerAnims(key);
  }, [cancelLayerAnims]);

  // Drag/swipe: finger-tracked. The clip edge follows the finger 1:1
  // and freezes wherever it is held; release completes or returns.
  // A drag never triggers the slide's Shop click; a plain tap does.
  const finishDrag = (commit: boolean) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const entering = layerEls.current.get(d.enteringKey);
    const leaving = layerEls.current.get(d.leavingKey);
    const p = d.progress;
    if (commit) {
      activeRef.current = d.target;
      setActive(d.target);
      resetAutoplay();
    }
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      if (commit) {
        settleTransition(d.enteringKey);
      } else {
        // Glide-back landed: exact original banner, no partial clip.
        busyRef.current = false;
        queuedRef.current = null;
        if (leaving) leaving.style.transform = "";
        cancelLayerAnims(d.enteringKey);
        cancelLayerAnims(d.leavingKey);
        updateLayers([{ key: d.leavingKey, index: d.from, dir: d.dir, role: "settled", ms: HERO_MANUAL_MS }]);
      }
    };
    if (!entering || typeof entering.animate !== "function") { land(); return; }
    // Time proportional to the distance left, from the 520ms manual slide.
    const ms = Math.max(140, (commit ? 1 - p : p) * HERO_MANUAL_MS);
    const clip = entering.animate(
      [{ clipPath: heroClip(d.dir, p) }, { clipPath: heroClip(d.dir, commit ? 1 : 0) }],
      { duration: ms, easing: HERO_EASE, fill: "both" },
    );
    const anims: Animation[] = [clip];
    if (leaving) {
      anims.push(leaving.animate(
        [
          { transform: `translateX(${(-d.dir * HERO_DRIFT * p).toFixed(3)}%)` },
          { transform: `translateX(${commit ? -d.dir * HERO_DRIFT : 0}%)` },
        ],
        { duration: ms, easing: HERO_EASE, fill: "both" },
      ));
    }
    const edge = layerEdges.current.get(d.enteringKey);
    if (edge) {
      anims.push(edge.animate(
        [{ opacity: edge.style.opacity || "0" }, { opacity: 0 }],
        { duration: ms, easing: "ease-out", fill: "both" },
      ));
    }
    animsRef.current.set(d.enteringKey, [...(animsRef.current.get(d.enteringKey) ?? []), ...anims]);
    clip.onfinish = land;
    window.setTimeout(land, ms + 250); // watchdog: never a partial clip
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest?.("[data-hero-control]")) return;
    swipeRef.current = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0,
      visual: false,
      // Finger down mid-transition: this gesture must not interrupt
      // or speed up the slide already in flight (one step may queue).
      locked: busyRef.current,
      width: e.currentTarget.clientWidth || 1,
      lastX: e.clientX, lastT: performance.now(), velocity: 0,
    };
    suppressClickRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && !swipeRef.current?.visual) {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      setHoverSide(ratio < 0.2 ? "left" : ratio > 0.8 ? "right" : null);
    }
    const s = swipeRef.current;
    if (!s || e.pointerId !== s.pointerId) return;
    s.dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    const now = performance.now();
    if (now > s.lastT) {
      s.velocity = (e.clientX - s.lastX) / (now - s.lastT);
      s.lastX = e.clientX;
      s.lastT = now;
    }
    const d = dragRef.current;
    if (d) {
      // 1:1 with the finger; pulling back past the start simply
      // returns the edge to zero. Holding still freezes it exactly.
      d.progress = Math.min(1, Math.max(0, (d.dir === 1 ? -s.dx : s.dx) / s.width));
      applyDragStyles();
      return;
    }
    if (s.locked) {
      if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
      // Swipe during a timed slide: at most one step queues and runs
      // only after the current banner settles at full coverage.
      if (!s.visual && Math.abs(s.dx) > 24 && Math.abs(s.dx) > Math.abs(dy)) {
        s.visual = true;
        if (s.dx < 0) goNext();
        else goPrev();
      }
      return;
    }
    if (Math.abs(s.dx) > 8 && Math.abs(s.dx) > Math.abs(dy)) {
      s.visual = true;
      suppressClickRef.current = true;
      setDragging(true);
      if (reducedMotion) {
        if (Math.abs(s.dx) > 24) {
          s.locked = true;
          if (s.dx < 0) goNext();
          else goPrev();
        }
        return;
      }
      const top = layersRef.current[layersRef.current.length - 1];
      if (!top) return;
      const dir: 1 | -1 = s.dx < 0 ? 1 : -1;
      const target = (activeRef.current + dir + count) % count;
      const key = keyRef.current++;
      busyRef.current = true;
      dragRef.current = {
        dir, target, from: activeRef.current,
        enteringKey: key, leavingKey: top.key,
        progress: Math.min(1, Math.abs(s.dx) / s.width),
      };
      updateLayers([
        { ...top, dir, role: "leaving", ms: HERO_MANUAL_MS, drag: true },
        { key, index: target, dir, role: "entering", ms: HERO_MANUAL_MS, drag: true },
      ]);
    }
  };

  const endSwipe = (cancelled: boolean, pointerId?: number) => {
    const s = swipeRef.current;
    if (!s) return;
    if (pointerId !== undefined && pointerId !== s.pointerId) return;
    swipeRef.current = null;
    if (s.visual) setDragging(false);
    const d = dragRef.current;
    if (d) {
      suppressClickRef.current = true;
      // A held finger has ~no velocity, so a freeze-then-release is
      // judged on distance alone; a real flick commits from 3%.
      if (performance.now() - s.lastT > 80) s.velocity = 0; // held still
      const flick = Math.abs(s.velocity) > 0.35 && (d.dir === 1 ? s.velocity < 0 : s.velocity > 0);
      finishDrag(!cancelled && (d.progress >= 0.2 || (flick && d.progress > 0.03)));
      return;
    }
    if (s.locked) return;
    if (Math.abs(s.dx) > 10) suppressClickRef.current = true;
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
        className="group relative h-[250px] overflow-hidden bg-[#a08e76] shadow-[0_24px_48px_-24px_rgba(29,26,22,0.45)] select-none sm:h-[340px] md:h-[460px] lg:h-[530px]"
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
        {layers.map((layer, li) => {
          const s = SLIDES[layer.index];
          if (!s) return null;
          const isTop = li === layers.length - 1;
          return (
            <div
              key={layer.key}
              ref={(el) => {
                if (el) layerEls.current.set(layer.key, el);
                else layerEls.current.delete(layer.key);
              }}
              data-hero-layer
              data-slide-index={layer.index}
              data-hero-role={layer.role}
              className="absolute inset-0"
              style={{
                zIndex: li + 1,
                pointerEvents: isTop ? "auto" : "none",
                // First paint of the entering banner is fully clipped;
                // the animation takes over in the layout effect.
                clipPath: layer.role === "entering" && !reducedMotion
                  ? (layer.dir === 1 ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)")
                  : undefined,
                opacity: layer.role === "entering" && reducedMotion ? 0 : undefined,
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${layer.index + 1} of ${count}`}
              aria-hidden={!isTop}
            >
              <button
                type="button"
                aria-label={`Shop the ${s.title}`}
                tabIndex={isTop ? undefined : -1}
                className="block h-full w-full cursor-pointer touch-pan-y"
              >
                <img
                  src={photo(s.image)}
                  alt={isTop ? `Lifey ${s.title}` : ""}
                  decoding="async"
                  className="absolute inset-0 h-full w-full rounded-none object-cover object-[72%_50%] will-change-transform md:object-[62%_50%]"
                  draggable={false}
                />
              </button>
              {/* 2px light edge riding the sweeping clip boundary,
                  fading in by 12% and out after 85% of the reveal. */}
              {layer.role === "entering" && !reducedMotion && (
                <span
                  ref={(el) => {
                    if (el) layerEdges.current.set(layer.key, el);
                    else layerEdges.current.delete(layer.key);
                  }}
                  aria-hidden="true"
                  data-hero-seam
                  className="pointer-events-none absolute inset-y-0 w-[2px]"
                  style={{
                    zIndex: 3,
                    left: layer.dir === 1 ? "100%" : "0%",
                    opacity: 0,
                    background: "linear-gradient(180deg, transparent, rgba(255,255,255,0.85) 30%, rgba(255,255,255,0.85) 70%, transparent)",
                  }}
                />
              )}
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
  const tiles: Array<{ label: string; image: string; audience: Audience }> = [
    { label: "MEN", image: "tile-men", audience: "men" },
    { label: "WOMEN", image: "tile-women", audience: "women" },
    { label: "KIDS", image: "tile-kids", audience: "kids" },
  ];
  return (
    <div>
      <HeroSlider onShop={() => store.go({ name: "shop" })} />

      {/* Audience tiles — three horizontal ovals in one row: the photo fills
          the pill, the name sits on the left over a soft scrim */}
      <section className="mx-auto max-w-7xl px-2 pt-4 md:px-8 md:pt-8" aria-label="Shop by audience">
        <div className="grid grid-cols-3 gap-1.5 md:gap-4">
          {tiles.map((tile, i) => (
            <Reveal key={tile.label} delay={i * 90} className="overflow-hidden rounded-full shadow-[0_10px_24px_-12px_rgba(29,26,22,0.4)]">
              <button
                type="button"
                onClick={() => store.go({ name: "shop", audience: tile.audience })}
                className="relative block h-14 w-full overflow-hidden rounded-full sm:h-24 md:h-40 lg:h-32"
                aria-label={`Open ${tile.label.toLowerCase()} collection page`}
              >
                <img src={photo(tile.image)} alt={`${tile.label} collection`} loading="lazy" className="absolute inset-0 h-full w-full rounded-none object-cover object-top" />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/50 via-black/15 to-transparent" />
                <span className="absolute inset-y-0 left-2.5 flex items-center text-left text-xs font-semibold tracking-[0.08em] text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.5)] sm:left-4 sm:text-base md:left-7 md:text-3xl">{tile.label}</span>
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
        className={`flex h-10 w-[212px] max-w-[calc(100vw-6rem)] items-center justify-between gap-2 border bg-[var(--surface)] pr-2.5 pl-3.5 text-left text-sm transition-colors duration-200 ${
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
          className={`absolute inset-x-0 top-[calc(100%+8px)] z-40 overflow-hidden border border-[var(--border)] bg-[var(--surface)] ${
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
      {/* No heading block: header, then straight to Max price / count /
          Sort and the products. */}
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
      store.go({ name: "cart" });
    },
    onError: (e) => store.toast(e instanceof Error ? e.message : "Could not add to bag."),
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
        <div className="relative overflow-hidden rounded-[6px] bg-[#efe7d8]">
          <img
            src={photo(product.imageKey)}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-125 rounded-none object-cover opacity-70 blur-xl"
          />
          <img
            src={photo(product.imageKey)}
            alt={product.name}
            className="relative aspect-[2/3] w-full object-contain object-center md:aspect-[3/4]"
          />
        </div>
        <div>
          <p className="text-[11px] font-medium tracking-[0.3em] text-[var(--dim)]">{product.category.toUpperCase()} · {product.audience.toUpperCase()}</p>
          <h1 className="font-display mt-1.5 text-2xl leading-tight font-medium md:mt-2 md:text-[28px]">{product.name}</h1>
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
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] font-semibold tracking-[0.18em]">
                SELECT SIZE {size && <span className="ml-2 font-normal tracking-normal text-[var(--dim)]">— {size}</span>}
              </p>
              {/* Saved: small icon only, far right of the size line */}
              <button
                type="button"
                aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
                aria-pressed={saved}
                onClick={() => toggleWish.mutate()}
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border)] bg-[var(--surface)] transition duration-200 active:scale-90"
              >
                <Bookmark size={16} className={saved ? "fill-[#1d1a16] text-[#1d1a16]" : ""} />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Sizes">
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
            {sizeError && <p role="alert" className="mt-2 text-sm text-red-800">{sizeError}</p>}
          </div>

          <p className="mt-4 text-sm md:mt-5" role="status">
            {out ? <span className="font-medium text-red-800">Out of stock</span> : product.stock <= 5 ? <span className="font-medium text-[#8a5a13]">Only {product.stock} left in stock</span> : <span className="text-[var(--dim)]">In stock, ready to ship</span>}
          </p>

          <div className="mt-4 flex flex-wrap items-stretch gap-3 md:mt-5">
            <div className="flex items-center border border-[var(--border)] bg-[var(--surface)]">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2">
                <Minus size={15} />
              </button>
              <span className="w-8 text-center text-sm font-medium" aria-label={`Quantity ${qty}`}>{qty}</span>
              <button type="button" aria-label="Increase quantity" onClick={() => setQty((q) => Math.min(product.stock, q + 1))} className="px-3 py-2">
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
              className="flex flex-1 items-center justify-center gap-2 bg-[#1d1a16] px-6 py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec] disabled:opacity-40 md:flex-none md:px-10"
            >
              <ShoppingCart size={17} /> ADD TO CART
            </button>
          </div>

          <p className="mt-5 max-w-[520px] text-[15px] leading-relaxed text-[#5c5347] md:mt-6 md:text-base">{product.description}</p>

        </div>
      </div>

      {related.length > 0 && (
        <section className="pt-10 md:pt-16">
          <SectionHeading kicker="YOU MAY ALSO LIKE" title="More From This Category" />
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-9 lg:grid-cols-4">
            {related.map((p, i) => (
              <ProductCard key={p.id} product={p} revealDelay={(i % 4) * 60} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- cart / checkout ----------

function CartPage() {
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

  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 md:px-8">
      <SectionHeading kicker="YOUR BAG" title="Shopping Bag" />
      {cart.isPending && <p className="py-14 text-center text-sm text-[var(--dim)]">Loading your bag…</p>}
      {cart.isSuccess && lines.length === 0 && (
        <div className="py-14 text-center">
          <ShoppingBag size={40} className="mx-auto text-[var(--dim)]" strokeWidth={1.4} />
          <p className="font-display mt-4 text-2xl">Your bag is empty</p>
          <p className="mt-2 text-sm text-[var(--dim)]">Beautiful things are waiting in the collection.</p>
          <button type="button" onClick={() => store.go({ name: "shop" })} className="mt-6 bg-[#1d1a16] px-7 py-3 text-[12px] tracking-[0.2em] text-[#f8f3ec]">
            START SHOPPING
          </button>
        </div>
      )}
      {lines.length > 0 && (
        <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
          <ul className="divide-y divide-[var(--border)]">
            {lines.map((line) => (
              <li key={line.id} className="flex gap-4 py-5">
                <img src={photo(line.imageKey)} alt={line.name} className="h-28 w-22 shrink-0 bg-[#efe7d8] object-cover object-top" />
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
              onClick={() => store.go({ name: "checkout" })}
              className="mt-6 w-full bg-[#1d1a16] py-3.5 text-[12px] font-medium tracking-[0.2em] text-[#f8f3ec]"
            >
              PROCEED TO CHECKOUT
            </button>
            <button type="button" onClick={() => store.go({ name: "shop" })} className="mt-3 w-full py-2 text-[12px] tracking-[0.16em] underline underline-offset-4">
              CONTINUE SHOPPING
            </button>
          </aside>
        </div>
      )}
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
        ...identity, ...form, payment: "cod", clientOrderKey: orderKey.current,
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
              <input required maxLength={60} id="co-name" value={form.name} onChange={set("name")} placeholder="Your full name" className={inputCls} />
            </div>
            <div>
              <label htmlFor="co-phone" className={labelCls}>PHONE NUMBER</label>
              <input required maxLength={20} id="co-phone" value={form.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-address" className={labelCls}>DELIVERY ADDRESS</label>
              <input required maxLength={300} id="co-address" value={form.address} onChange={set("address")} placeholder="House, road, area" className={inputCls} />
            </div>
            <div>
              <label htmlFor="co-city" className={labelCls}>CITY</label>
              <input required maxLength={60} id="co-city" value={form.city} onChange={set("city")} placeholder="City" className={inputCls} />
            </div>
          </div>

          <h2 className="mt-9 text-[12px] font-semibold tracking-[0.22em]">PAYMENT METHOD</h2>
          <div className="mt-4">
            {/* Cash on Delivery is the only payment method. */}
            <label className="flex items-start gap-3 border border-[#1d1a16] bg-[var(--surface)] p-4">
              <input type="radio" name="payment" value="cod" checked readOnly className="mt-1 accent-[#1d1a16]" />
              <span>
                <span className="block text-sm font-semibold">Cash on Delivery</span>
                <span className="mt-0.5 block text-sm text-[var(--dim)]">Pay in cash when your order arrives at your door.</span>
              </span>
            </label>
          </div>
          {error && <p role="alert" className="mt-5 text-sm text-red-800">{error}</p>}
        </div>

        <aside className="h-fit rounded-[6px] bg-[#f3ecdf] p-6">
          <h2 className="text-[12px] font-semibold tracking-[0.22em]">YOUR ORDER</h2>
          <ul className="mt-5 space-y-3">
            {lines.map((line) => (
              <li key={line.id} className="flex items-center gap-3 text-sm">
                <img src={photo(line.imageKey)} alt="" className="h-14 w-11 bg-[#efe7d8] object-cover object-top" />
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

function OrderCard({ order }: { order: Order }) {
  const steps = ["Pending", "Confirmed", "Shipped", "Delivered"];
  const stepIndex = order.status === "Cancelled" ? -1 : steps.indexOf(order.status);
  const productCount = order.items.length;
  const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  return (
    <article className="overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_14px_30px_-20px_rgba(29,26,22,0.45)]">
      {/* Warm header strip: order number, date and a clear status pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[#f3ecdf] px-5 py-4">
        <div>
          <p className="font-display text-[17px] leading-tight font-semibold tracking-[0.02em]">Order {order.number}</p>
          <p className="mt-0.5 text-[12px] text-[var(--dim)]">
            {new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            {" · "}
            {productCount} {productCount === 1 ? "product" : "products"} · {itemCount} {itemCount === 1 ? "item" : "items"}
          </p>
        </div>
        <span className={`rounded-[6px] px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] ${order.status === "Cancelled" ? "bg-red-100 text-red-800" : order.status === "Pending" ? "bg-[#1d1a16] text-[#f8f3ec]" : "bg-[#e7dccb] text-[#1d1a16]"}`}>
          {order.status.toUpperCase()}
        </span>
      </div>
      <div className="p-5">
        {order.status !== "Cancelled" && (
          <div className="flex items-center gap-1" aria-label={`Order progress: ${order.status}`}>
            {steps.map((step, i) => (
              <div key={step} className="flex flex-1 flex-col gap-1.5">
                <span className={`h-1.5 rounded-full ${i <= stepIndex ? "bg-[#1d1a16]" : "bg-[#e7dccb]"}`} />
                <span className={`text-[10px] tracking-wide ${i <= stepIndex ? "font-semibold" : "text-[var(--dim)]"}`}>{step}</span>
              </div>
            ))}
          </div>
        )}
        {/* Every ordered product with its photo, size and quantity */}
        <ul className="mt-5 divide-y divide-[var(--border)]">
          {order.items.map((item, i) => (
            <li key={i} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
              <span className="relative shrink-0">
                <img
                  src={cardPhoto(item.imageKey ?? "")}
                  alt={item.name}
                  loading="lazy"
                  className="h-[70px] w-14 rounded-[6px] border border-[var(--border)] bg-[#efe7d8] object-cover object-top"
                />
                <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1d1a16] px-1 text-[10px] font-bold text-[#f8f3ec]">
                  ×{item.qty}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="mt-0.5 block text-[12px] text-[var(--dim)]">
                  Size {item.size} · {item.qty} {item.qty === 1 ? "piece" : "pieces"}
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium">{taka(item.price * item.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 text-sm">
          <span className="text-[var(--dim)]">Cash on Delivery · Deliver to {order.city}</span>
          <span className="text-[15px] font-semibold">Total {taka(order.total)}</span>
        </div>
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
            <input required maxLength={60} id="auth-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter username" className={inputCls} />
          </div>
        )}
        <div className="mb-4">
          <label htmlFor="auth-email" className={labelCls}>EMAIL ADDRESS</label>
          {mode === "login" ? (
            <input type="email" required maxLength={120} id="auth-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={inputCls} />
          ) : (
            <input type="email" required maxLength={120} id="auth-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email" className={inputCls} />
          )}
        </div>
        <div>
          <label htmlFor="auth-password" className={labelCls}>PASSWORD</label>
          {mode === "login" ? (
            <input required maxLength={72} id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={inputCls} />
          ) : (
            <input required maxLength={72} id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={inputCls} />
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
      "To start a return, contact us with your order number and we will arrange the pickup or guide you to the nearest drop point. Refunds are processed within 5 working days of receiving the item.",
      "For hygiene reasons, accessories that have been worn cannot be returned unless they arrived damaged or faulty — in which case we will always make it right.",
    ],
  },
  privacy: {
    kicker: "YOUR DATA", title: "Privacy Policy",
    body: [
      "We collect only what we need to run the store: your name, contact details, delivery address and order history. We never sell your personal information.",
      "Account passwords are stored only as secure one-way hashes. Orders are cash on delivery, so no payment details are ever stored on this website.",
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
            required minLength={6} maxLength={12}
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
            required minLength={4} maxLength={12}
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
              required minLength={6} maxLength={12}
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
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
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
      setPinError("That PIN is no longer valid. Please sign in again.");
    }
  }, [overview.isError]);

  const verify = useMutation({
    mutationFn: () => api.adminVerifyPin({ pin: pinInput }),
    onSuccess: () => {
      sessionStorage.setItem("lifey_admin_pin", pinInput);
      setPin(pinInput);
      setPinInput("");
      setPinError("");
    },
    onError: () => setPinError("Wrong PIN. Please try again."),
  });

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
                      <input required maxLength={80} id="pf-name" value={form.name} onChange={setF("name")} className={inputCls} placeholder="Product name" />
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
                      <input required min={1} max={1000000} id="pf-price" type="number" value={form.price} onChange={setF("price")} className={inputCls} placeholder="1599" />
                    </div>
                    <div>
                      <label htmlFor="pf-compare" className={labelCls}>COMPARE-AT PRICE (৳, OPTIONAL)</label>
                      <input min={0} max={1000000} id="pf-compare" type="number" value={form.compareAt} onChange={setF("compareAt")} className={inputCls} placeholder="2199" />
                    </div>
                    <div>
                      <label htmlFor="pf-stock" className={labelCls}>STOCK</label>
                      <input required min={0} max={100000} id="pf-stock" type="number" value={form.stock} onChange={setF("stock")} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor="pf-image" className={labelCls}>PHOTO</label>
                      <select id="pf-image" value={form.imageKey} onChange={setF("imageKey")} className={inputCls} aria-label="Product photo">
                        {PHOTO_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pf-sizes" className={labelCls}>SIZES (COMMA-SEPARATED)</label>
                      <input required maxLength={60} id="pf-sizes" value={form.sizes} onChange={setF("sizes")} className={inputCls} />
                    </div>
                    <div className="flex items-end pb-1">
                      <img src={photo(form.imageKey)} alt="Selected product photo preview" className="h-20 w-16 bg-[#efe7d8] object-cover object-top" />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label htmlFor="pf-desc" className={labelCls}>DESCRIPTION</label>
                      <textarea maxLength={600} id="pf-desc" value={form.description} onChange={setF("description")} rows={3} className={inputCls} placeholder="Fabric, fit and care details" />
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
                    <img src={photo(p.imageKey)} alt="" className="h-16 w-13 bg-[#efe7d8] object-cover object-top" />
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
                    Total {taka(order.total)} <span className="font-normal text-[var(--dim)]">(Cash on Delivery)</span>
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
                  required minLength={4} maxLength={12}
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
