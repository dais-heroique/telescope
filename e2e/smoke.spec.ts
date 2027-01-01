import { expect, test } from "@playwright/test";

const CODE = process.env.ACCESS_CODE;

test("la carte se charge et la recherche cadastrale propose la parcelle", async ({ page }) => {
  test.skip(!CODE, "ACCESS_CODE n'est pas défini");
  await page.goto("/");
  expect((await page.request.post("/api/auth/login", { data: { code: CODE }, headers: { Origin: new URL(page.url()).origin } })).ok()).toBe(true);
  await page.goto("/carte");
  await expect(page.getByTestId("map")).toBeVisible();
  await page.getByTestId("search-input").fill("74010 000 DN 0055");
  await expect(page.getByRole("option", { name: /74010000DN0055/ })).toBeVisible({ timeout: 15_000 });
});
