import { expect, test } from "@playwright/test";
import { gotoApp } from "./helpers/gotoApp";
import { SAMPLE_XML } from "./helpers/tauriMock";

test("loads native filters and shows the editor", async ({ page }) => {
  await gotoApp(page);
  await expect(page.locator(".status-badge")).toContainText("Natively loaded mailFilters.xml");
  await expect(page.getByText("From: alice@example.com")).toBeVisible();
  await expect(page.getByText("Desktop App")).toBeVisible();
  await page.locator("#filter-card-0").click();
  await expect(page.getByText(/Filter #1 Configuration/)).toBeVisible();
  await expect(page.getByText("Active Filters:")).toContainText("2");
});

test("edits a filter, searches, and toggles compact sort", async ({ page }) => {
  await gotoApp(page);
  await page.locator("#filter-card-0").click();
  await page.getByPlaceholder("Sender address, domain, or query...").fill("team@corp.com");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".status-badge")).toContainText("Unsaved changes present");
  await expect(page.getByText("From: team@corp.com")).toBeVisible();

  await page.getByPlaceholder(/Search filters/).fill("invoice");
  await page.getByPlaceholder(/Search filters/).press("Enter");
  await expect(page.getByText("From: team@corp.com")).toHaveCount(0);
  await expect(page.getByText("Subj: Invoice 2026")).toBeVisible();
  await page.getByTitle("Clear search").click();
  await expect(page.getByTestId("recent-searches")).toBeVisible();
  await expect(page.getByText("Recent searches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Recent search: invoice" }).click();
  await expect(page.getByPlaceholder(/Search filters/)).toHaveValue("invoice");
  await page.getByTitle("Clear search").click();
  await page.getByRole("button", { name: "Clear recent searches" }).click();
  await expect(page.getByText("None yet")).toBeVisible();

  await page.getByRole("button", { name: /Compact Sort/ }).click();
  await expect(page.locator(".list-panel")).toHaveClass(/sort-view/);
  await page.getByRole("button", { name: /Edit Details/ }).click();
  await expect(page.locator(".list-panel")).toHaveClass(/edit-view/);
});

test("adds, duplicates, reorders, and deletes a filter", async ({ page }) => {
  await gotoApp(page);
  await page.getByRole("button", { name: /Add New Filter/ }).click();
  await expect(page.getByText("Active Filters:")).toContainText("3");
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByTitle("Duplicate Filter").first().click();
  await expect(page.getByText("Active Filters:")).toContainText("4");
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByTitle("Move Down").first().click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByTitle("Delete Filter").first().click();
  await expect(page.locator(".status-badge")).toContainText("Unsaved changes present");
});

test("saves changes, saves as, and copies a report", async ({ page }) => {
  await gotoApp(page);
  await expect(page.getByRole("button", { name: /Save Changes/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Save As/ })).toBeDisabled();

  await page.locator("#filter-card-0").click();
  await page.getByPlaceholder("Sender address, domain, or query...").fill("team@corp.com");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: /Save Changes/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Save As/ })).toBeEnabled();

  await page.getByRole("button", { name: /Save Changes/ }).click();
  await expect(page.locator(".status-badge")).toContainText("Successfully saved mailFilters.xml");
  await expect(page.getByText(/Written to mailFilters.xml/)).toBeVisible();

  await page.locator("#filter-card-0").click();
  await page.getByPlaceholder("Sender address, domain, or query...").fill("team2@corp.com");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: /Save As/ }).click();
  await expect(page.locator(".status-badge")).toContainText("Successfully saved as saved.xml");

  await page.getByRole("button", { name: /Copy Report/ }).click();
  await expect(page.locator(".status-badge")).toContainText("report copied to clipboard");
  await expect(page.locator(".toast-notification")).toContainText("Report saved");
  await expect(page.locator(".toast-notification")).toContainText("Find the report at");
});

test("opens a custom file", async ({ page }) => {
  await gotoApp(page, { xml: SAMPLE_XML, selectPath: "C:\\\\data\\\\custom.xml" });
  await page.getByRole("button", { name: /Open File/ }).click();
  await expect(page.locator(".status-badge")).toContainText("Loaded custom.xml");
  await expect(page.getByText("📍 custom.xml")).toBeVisible();
});

test("shows a load error when the backend fails", async ({ page }) => {
  await gotoApp(page, { fail: { read_filters_file: "missing file" } });
  await expect(page.locator(".status-badge")).toContainText("Failed to load: missing file");
  await expect(page.getByText("No Active Filter Data Loaded")).toBeVisible();
});

test("cancels an open-file dialog without changing the loaded filters", async ({ page }) => {
  await gotoApp(page, { xml: SAMPLE_XML, selectPath: null });
  await page.getByRole("button", { name: /Open File/ }).click();
  await expect(page.locator(".status-badge")).toContainText("Natively loaded mailFilters.xml");
  await expect(page.getByText("From: alice@example.com")).toBeVisible();
});

test("shows web preview mode without a native backend", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".status-badge")).toContainText("web preview mode");
  await expect(page.getByText("Web Browser")).toBeVisible();
  await expect(page.getByText("No Active Filter Data Loaded")).toBeVisible();
});

test("unifies active file and unsaved status for custom files", async ({ page }) => {
  await gotoApp(page, { xml: SAMPLE_XML, selectPath: "C:\\\\data\\\\custom.xml" });
  await page.getByRole("button", { name: /Open File/ }).click();
  await expect(page.locator(".status-badge")).toContainText("📍 custom.xml");

  await page.locator("#filter-card-0").click();
  await page.getByPlaceholder("Sender address, domain, or query...").fill("user@example.com");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".status-badge")).toContainText("📍 custom.xml");
  await expect(page.locator(".status-badge")).toContainText("Unsaved changes present");
  await expect(page.locator(".file-path-badge")).toHaveCount(0);
});

test("opens full-height sort modal on hamburger press and reorders filters", async ({ page }) => {
  await gotoApp(page);
  // Press hamburger button on filter card 0
  await page.locator("#filter-card-0 .drag-handle").click();
  await expect(page.locator(".modal-container.sort-modal")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Reorder Filters/ })).toBeVisible();

  // Move filter #1 down inside the sort modal
  await page.getByRole("button", { name: "Move filter #1 down" }).click();

  // Click Done to close the sort modal
  await page.locator(".modal-container.sort-modal").getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".modal-container.sort-modal")).not.toBeVisible();

  // Verify status is modified and order is swapped in main view
  await expect(page.locator(".status-badge")).toContainText("Unsaved changes present");
  await expect(page.locator("#filter-card-0")).toContainText("Subj: Invoice 2026");
  await expect(page.locator("#filter-card-1")).toContainText("From: alice@example.com");
});

test("optimizes layout and maximizes vertical space in portrait half-screen viewport", async ({ page }) => {
  // Set half-screen portrait viewport (e.g. 600x1000)
  await page.setViewportSize({ width: 600, height: 1000 });
  await gotoApp(page);

  // In portrait / half-screen, header is compact with 2-tier layout and compact labels
  await expect(page.locator(".app-header")).toBeVisible();
  const headerBox = await page.locator(".app-header").boundingBox();
  expect(headerBox).not.toBeNull();
  // Header should be compact (under 95px tall), leaving plenty of vertical space
  expect(headerBox!.height).toBeLessThan(95);

  // Compact button labels are visible
  await expect(page.locator(".header-actions .btn-label-compact").first()).toBeVisible();
  await expect(page.locator(".header-actions .btn-label-full").first()).not.toBeVisible();

  // Filter list should start high up on screen (under 160px from the top)
  const listScrollBox = await page.locator(".entries-list-scroll").boundingBox();
  expect(listScrollBox).not.toBeNull();
  expect(listScrollBox!.y).toBeLessThan(160);

  // Filters are immediately visible
  await expect(page.locator("#filter-card-0")).toBeVisible();
  await expect(page.locator("#filter-card-1")).toBeVisible();
});

test("scrolls a long from field horizontally in the filter list", async ({ page }) => {
  const longFrom = Array.from(
    { length: 12 },
    (_, i) => `sender-${i}@very-long-corporate-subdomain.example.com`,
  ).join(" OR ");
  const xml = SAMPLE_XML.replace("alice@example.com", longFrom);
  await gotoApp(page, { xml });

  const fromValue = page.locator("#filter-card-0 .badge-from-value");
  await expect(fromValue).toBeVisible();
  await expect(fromValue).toHaveText(`From: ${longFrom}`);

  const overflowed = await fromValue.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(overflowed).toBe(true);

  await fromValue.evaluate((el) => {
    el.scrollLeft = 120;
  });
  await expect.poll(async () => fromValue.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

  await page.getByRole("button", { name: /Compact Sort/ }).click();
  const compactFrom = page.locator(".sort-view #filter-card-0 .badge-from-value");
  await expect(compactFrom).toBeVisible();
  const compactOverflowed = await compactFrom.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(compactOverflowed).toBe(true);
});

test("abandons unwanted changes when clicking Cancel in edit filter modal", async ({ page }) => {
  await gotoApp(page);
  await page.locator("#filter-card-0").click();
  await expect(page.getByText(/Filter #1 Configuration/)).toBeVisible();

  const fromInput = page.getByPlaceholder("Sender address, domain, or query...");
  await fromInput.fill("unwanted-edits@example.com");

  // Click Cancel to abandon changes
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/Filter #1 Configuration/)).not.toBeVisible();

  // Filter should still have original alice@example.com
  await expect(page.getByText("From: alice@example.com")).toBeVisible();
  await expect(page.getByText("From: unwanted-edits@example.com")).toHaveCount(0);
});
