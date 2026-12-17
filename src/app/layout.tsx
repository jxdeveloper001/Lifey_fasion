import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lifey — Fashion for Every Occasion",
  description:
    "Lifey clothing: shirts, T-shirts, jeans, dresses, kurtas, jackets and accessories for men, women and kids. Cash on delivery, free delivery on orders over ৳2,000.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: false,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
