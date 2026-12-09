import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { requireEmail } from "@/lib/auth/server";
import { localTime } from "@/lib/dates";
import { getMeal } from "@/lib/meals-repo";
import { MealEntry } from "../../meal-entry";

export default async function EditMeal({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const email = await requireEmail();
  if (!email) redirect("/login");
  const id = Number((await params).id);
  const meal = Number.isInteger(id) && id > 0 ? await getMeal(email, id) : null;
  if (!meal) notFound();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">
          Edit meal · {meal.localDate} {localTime(meal.eatenAt)}
        </h1>
        <Link href={`/?date=${meal.localDate}`} className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-green-700 shadow-sm dark:bg-neutral-900 dark:text-green-400">
          Cancel
        </Link>
      </header>
      <MealEntry
        meal={{ id: meal.id, rawText: meal.rawText, mealType: meal.mealType, localDate: meal.localDate, items: meal.items }}
      />
    </main>
  );
}
