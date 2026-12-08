import { signIn } from "@/auth";

const MESSAGES: Record<string, string> = {
  AccessDenied: "This Google account doesn't have access to the app.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? (MESSAGES[error] ?? "Sign-in failed. Try again.") : null;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-semibold">Food Tracker</h1>
      <p className="text-neutral-500">Log what you eat. See your calories.</p>
      {message && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-700">
          {message}
        </p>
      )}
      <form
        action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/" });
        }}
      >
        <button className="rounded-xl bg-green-600 px-6 py-3 text-lg font-medium text-white active:bg-green-700">
          Sign in with Google
        </button>
      </form>
    </main>
  );
}
