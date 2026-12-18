import { expect, test, type Page } from "@playwright/test";

let browserErrors: string[] = [];
let createdEmail: string | null = null;
const fallbackPassword = "BrowserPass1!";

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      browserErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
});

test.afterEach(() => {
  expect(browserErrors).toEqual([]);
});

async function ensureSignedIn(page: Page) {
  const email = createdEmail ?? "dash-867367761dacb@local.test";
  const password = createdEmail ? fallbackPassword : "StrongPass1";

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 5_000 }).catch(() => null);

  if (!/\/dashboard/.test(page.url())) {
    createdEmail = `ui-shared-${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Name").fill("UI Tester Shared");
    await page.getByLabel("Email").fill(createdEmail);
    await page.getByLabel("Password", { exact: true }).fill(fallbackPassword);
    await page.getByLabel("Confirm password").fill(fallbackPassword);
    await page.getByLabel("Your answer").fill("Pune");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  }

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

test("command palette keyboard shortcuts, notifications popover, and theme toggle work", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ensureSignedIn(page);

  await page.keyboard.press("Control+k");
  const paletteDialog = page.getByRole("dialog", { name: "Command palette" });
  await expect(paletteDialog).toBeVisible();
  await page.getByPlaceholder("Search commands, pages, or schema tables...").fill("SQL Repair");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sql-repair$/);
  await expect(page.getByRole("heading", { name: "SQL Repair" })).toBeVisible();

  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText("Recent activity")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("schema graph auto layout, highlight join paths, and node inspector work", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ensureSignedIn(page);
  await page.goto("/schema-graph");

  await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 20_000 });

  const highlightBtn = page.getByRole("button", { name: "Highlight join paths" });
  await expect(highlightBtn).toHaveAttribute("aria-pressed", "false");
  await highlightBtn.click();
  await expect(highlightBtn).toHaveAttribute("aria-pressed", "true");

  const autoLayoutBtn = page.getByRole("button", { name: /Auto layout/ });
  await autoLayoutBtn.click();
  await expect(page.getByRole("button", { name: /Auto layout \(Grid\)/ })).toBeVisible();

  await page.locator(".react-flow__node").first().click();
  await expect(page.getByRole("button", { name: "Close table inspector" })).toBeVisible();
});

test("settings switches, test connection, execution preview, and sql repair presets work", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ensureSignedIn(page);
  await page.goto("/settings");

  const joinToggle = page.getByRole("switch", { name: "Require join path explanation" });
  await expect(joinToggle).toHaveAttribute("aria-checked", "true");
  await joinToggle.click();
  await expect(joinToggle).toHaveAttribute("aria-checked", "false");

  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByRole("main").getByText(/Backend healthy/)).toBeVisible({ timeout: 15_000 });

  await page.goto("/execution");
  await page.getByRole("button", { name: "Preview results" }).click();
  await expect(page.getByText("Preview ready")).toBeVisible();
  await page.getByRole("button", { name: "Run on connected database" }).click();
  await expect(page.getByRole("heading", { name: "Run on connected database" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.goto("/sql-repair");
  await page.getByRole("button", { name: "ORA-12541 Listener" }).click();
  await page.getByRole("button", { name: "Check and correct" }).click();
  await expect(page.getByText("Corrected statement")).toBeVisible({ timeout: 15_000 });
});
