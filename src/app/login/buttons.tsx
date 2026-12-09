"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export function GoogleButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await authClient.signIn.social({ provider: "google", callbackURL: "/" });
          } catch {
            setError("Sign-in failed. Try again.");
            setBusy(false);
          }
        }}
        className="rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 px-6 py-3 text-lg font-semibold text-white shadow-md shadow-green-600/25 transition active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? "Opening Google…" : "Sign in with Google"}
      </button>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </>
  );
}

export function SignOutButton({ label = "Sign out", className }: { label?: string; className?: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut().catch(() => {});
        router.replace("/login");
        router.refresh();
      }}
      className={className ?? "text-sm text-neutral-500 underline"}
    >
      {label}
    </button>
  );
}
