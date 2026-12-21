import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WebFold — your bookmarks, organised",
  description:
    "A personal bookmark organiser: nested folders, colour-coded link squares and a theme that is entirely yours.",
  applicationName: "WebFold",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1020",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
