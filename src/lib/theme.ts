import "server-only";
import { cookies } from "next/headers";

export type Theme = "light" | "dark";

/** The theme this browser chose in Profile; light unless dark was picked. */
export async function getTheme(): Promise<Theme> {
  return (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";
}
