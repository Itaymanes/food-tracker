import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { getTheme } from "@/lib/theme";
import { ServiceWorkerRegister } from "./sw-register";
import "./globals.css";

// Rubik covers both Hebrew and Latin.
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "hebrew"] });

export const metadata: Metadata = {
  title: "Food Tracker",
  description: "Log what you eat, see your calories.",
  appleWebApp: { capable: true, title: "Food Tracker", statusBarStyle: "default" },
};

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: "#f97316",
    // The theme is chosen in Profile (light by default). Declaring it stops phone browsers
    // (Chrome's "auto dark mode", Samsung Internet) from darkening the page on their own.
    colorScheme: await getTheme(),
    width: "device-width",
    initialScale: 1,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${rubik.variable} h-full antialiased ${(await getTheme()) === "dark" ? "dark" : ""}`}>
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
