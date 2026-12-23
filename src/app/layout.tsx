import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Unopened",
  description: "Sealed until the day.",
  metadataBase: new URL(process.env.APP_URL || "https://unopened-six.vercel.app"),
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-pin="document">
      <body data-pin="body">{children}</body>
    </html>
  );
}
