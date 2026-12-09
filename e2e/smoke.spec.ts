import { expect, test } from "@playwright/test";

test("add a meal, see it in today's total, then delete it", async ({ page }) => {
  await page.goto("/");
  const total = page.getByTestId("day-total");
  const before = Number((await total.innerText()).replace(/\D/g, ""));

  await page.fill("#meal-text", "1 cup of water, 2 eggs");
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByTestId("meal-total")).toContainText("kcal");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(total).not.toHaveText(new RegExp(`^${before.toLocaleString()}$`));
  const after = Number((await total.innerText()).replace(/\D/g, ""));
  expect(after).toBeGreaterThan(before);

  // Clean up: open the meal just saved and delete it.
  await page.getByTestId("saved-meal").filter({ hasText: "eggs" }).first().click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete meal" }).click();
  await expect(total).toHaveText(new RegExp(`^${before.toLocaleString()}$`));
});

test("usage page loads", async ({ page }) => {
  await page.goto("/usage");
  await expect(page.getByTestId("usage-total")).toContainText("calls");
});
