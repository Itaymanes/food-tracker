import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { ServiceWorkerRegister } from "./sw-register";
import "./globals.css";

// Rubik covers both Hebrew and Latin.
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "hebrew"] });

export const metadata: Metadata = {
  title: "Food Tracker",
  description: "Log what you eat, see your calories.",
  appleWebApp: { capable: true, title: "Food Tracker", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${rubik.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
