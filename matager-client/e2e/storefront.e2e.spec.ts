import { test, expect } from "@playwright/test";

test.describe("Matager Customer Storefront E2E", () => {
  test("renders /store/[storeSlug] homepage with header, catalog, and footer", async ({
    page,
  }) => {
    await page.goto("/store/peacock_store");
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
  });

  test("navigates to legacy /storefront, live order tracking, and customer account routes", async ({
    page,
  }) => {
    await page.goto("/storefront?storeId=peacock_store");
    await expect(page.locator("header")).toBeVisible();

    await page.goto("/store/peacock_store/track");
    await expect(page.locator("form")).toBeVisible();

    await page.goto("/store/peacock_store/account");
    await expect(page.locator("form")).toBeVisible();
  });

  test("renders informational store policy pages", async ({ page }) => {
    await page.goto("/store/peacock_store/pages/about");
    await expect(page.locator("h1")).toBeVisible();

    await page.goto("/store/peacock_store/pages/shipping");
    await expect(page.locator("h1")).toBeVisible();
  });
});
