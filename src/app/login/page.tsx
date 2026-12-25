import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isSignedIn, requireEmail } from "@/lib/auth/server";
import { GoogleButton, SignOutButton } from "./buttons";

export default async function LoginPage() {
  await connection(); // per-request: reads the session cookie
  if (await requireEmail()) redirect("/");
  const deniedAccount = await isSignedIn();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-semibold">Food Tracker</h1>
      <p className="text-neutral-500 dark:text-neutral-400">Log what you eat. See your calories.</p>
      {deniedAccount ? (
        <>
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-700 dark:text-red-400 dark:bg-red-950">
            This Google account doesn&apos;t have access to the app.
          </p>
          <SignOutButton label="Use a different account" />
        </>
      ) : (
        <GoogleButton />
      )}
    </main>
  );
}
