# Lifey Fashion

Lifey clothing e-commerce storefront — shirts, T-shirts, jeans, dresses,
kurtas, jackets and accessories for men, women and kids, with prices in
Taka (৳), cash on delivery + bKash checkout, free delivery on orders over
৳2,000 (otherwise ৳60), wishlist, accounts, order tracking and a
PIN-gated admin.

Built with Next.js (App Router, TypeScript) + Tailwind CSS v4.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Deploy on Vercel

Import this repository in Vercel and deploy — no environment variables
are required. Framework preset: **Next.js** (auto-detected), build
command `npm run build`, output handled by Vercel.

## How data works (no backend yet)

- The 93-product catalog is seeded in code: `src/lib/catalog.ts`.
- Product/hero/category photos live in `public/images/` (197 files).
- Cart, wishlist, accounts, orders, admin product edits/stock and the
  admin PIN are stored in the visitor's browser `localStorage`
  (`src/lib/api.ts`). Each browser therefore has its own store state —
  orders placed on one device are not visible on another, and admin is
  per-browser. To go fully live, replace `src/lib/api.ts` with calls to
  a real backend/database; the UI already talks to it through one
  typed `api` object.

## Admin

Open **Admin** (footer link, or `/?page=admin`). On first run you create
your admin PIN (6+ characters); after that, sign in with it to manage
products, order statuses and the PIN itself.

## Deep links

The store is a single-page app with shareable URLs, e.g.
`/?product=linen-shirt`, `/?page=shop&category=Dresses`,
`/?audience=women`, `/?q=kurta`, `/?page=cart`, `/?page=track`.
