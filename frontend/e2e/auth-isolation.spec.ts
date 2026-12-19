import { expect, test, type BrowserContext, type Page, type Cookie } from "@playwright/test";

const api = "http://127.0.0.1:5100";
const password = "IsolationBrowser1!";
const cookies: Record<string, Cookie[]> = {};
const ids: Record<string, number> = {};

test.beforeAll(async ({ playwright }) => {
  for (const name of ["admin", "alice", "bob"]) {
    const client = await playwright.request.newContext();
    const response = await client.post(`${api}/auth/login`, { data: { email: `isolation-${name}@example.invalid`, password } });
    expect(response.status()).toBe(200);
    ids[name] = (await response.json()).user.id;
    cookies[name] = (await client.storageState()).cookies;
    await client.dispose();
  }
});

async function useAccount(context: BrowserContext, name: string) {
  await context.clearCookies();
  await context.addCookies(cookies[name]);
}

async function signalAccountChange(page: Page) {
  await page.evaluate(() => {
    const channel = new BroadcastChannel("sql-copilot-auth");
    channel.postMessage("session-changed");
    channel.close();
  });
}

async function generate(page: Page, question: string) {
  await page.locator("textarea").first().fill(question);
  await page.getByRole("button", { name: "Generate SQL", exact: true }).click();
  await expect(page.getByRole("button", { name: "Delete chat", exact: true }).last()).toBeVisible({ timeout: 45_000 });
}

test("unowned legacy chat never renders and only shell preferences survive migration", async ({ page, context }) => {
  await useAccount(context, "alice");
  await page.addInitScript(() => {
    localStorage.setItem("sql-copilot-ui", JSON.stringify({ version: 0, state: {
      theme: "light", sidebarCollapsed: false,
      history: [{ query: "LEGACY ADMIN SECRET", sql: "SELECT admin_only;", insights: { confidence: 98, valid: true } }],
      activeResponse: { query: "LEGACY ADMIN SECRET", sql: "SELECT admin_only;" },
      pinnedQueries: [{ query: "LEGACY ADMIN BOOKMARK", sql: "SELECT admin_only;" }]
    }}));
  });
  await page.goto("/copilot");
  await expect(page.locator("textarea").first()).toBeVisible();
  await expect(page.getByText("LEGACY ADMIN SECRET")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete chat", exact: true })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("sql-copilot-ui")!));
  expect(saved).toEqual({ version: 1, state: { theme: "light", sidebarCollapsed: false } });
});

test("a validated session keeps its own chat on reload and discards it on account switch", async ({ page, context }) => {
  await useAccount(context, "admin");
  await page.goto("/copilot");
  await generate(page, "List private_isolation_demo");
  await page.getByRole("button", { name: "Bookmark query", exact: true }).first().click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Delete chat", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove bookmark", exact: true })).toBeVisible();
  await useAccount(context, "bob");
  await signalAccountChange(page);
  await expect.poll(async () => page.evaluate(() => JSON.parse(sessionStorage.getItem("sql-copilot-session-workspace") ?? "null")?.identity)).toMatch(new RegExp(`^${ids.bob}:user:`));
  await expect(page.getByRole("button", { name: "Delete chat", exact: true })).toHaveCount(0);
  await expect(page.getByText("private_isolation_demo", { exact: false })).toHaveCount(0);
  const state = await page.evaluate(() => JSON.parse(sessionStorage.getItem("sql-copilot-session-workspace")!));
  expect(state.history).toEqual([]);
  expect(state.pinnedQueries).toEqual([]);
  expect(state.activeResponse).toBeUndefined();
});

test("admin schema cache cannot appear after switching to a regular account", async ({ page, context }) => {
  await useAccount(context, "admin");
  await page.goto("/schema-explorer");
  await expect(page.getByText("private_isolation_demo", { exact: true }).first()).toBeVisible();
  await useAccount(context, "bob");
  await signalAccountChange(page);
  await expect.poll(async () => page.evaluate(() => JSON.parse(sessionStorage.getItem("sql-copilot-session-workspace") ?? "null")?.identity)).toMatch(new RegExp(`^${ids.bob}:user:`));
  await expect(page.getByText("private_isolation_demo", { exact: true })).toHaveCount(0);
  expect((await context.request.get(`${api}/admin/private-schema`)).status()).toBe(403);
  expect((await context.request.post(`${api}/sql`, { data: { query: "List employees" } })).status()).toBe(403);
});

test("a delayed SQL response from the old session cannot populate the next account", async ({ page, context }) => {
  await useAccount(context, "admin");
  await page.goto("/copilot");
  let release!: () => void;
  let ready!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { ready = resolve; });
  await page.route(`${api}/sql`, async (route) => {
    const response = await route.fetch();
    ready();
    await held;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await page.locator("textarea").first().fill("List private_isolation_demo");
  await page.getByRole("button", { name: "Generate SQL", exact: true }).click();
  await started;
  await useAccount(context, "bob");
  await signalAccountChange(page);
  await expect.poll(async () => page.evaluate(() => JSON.parse(sessionStorage.getItem("sql-copilot-session-workspace") ?? "null")?.identity)).toMatch(new RegExp(`^${ids.bob}:user:`));
  const delivered = page.waitForResponse(`${api}/sql`).catch(() => undefined);
  release();
  await delivered;
  await expect(page.getByRole("button", { name: "Delete chat", exact: true })).toHaveCount(0);
  await expect(page.getByText("private_isolation_demo", { exact: false })).toHaveCount(0);
  const saved = await page.evaluate(() => sessionStorage.getItem("sql-copilot-session-workspace"));
  expect(saved).not.toContain("private_isolation_demo");
});

test("logout clears other tabs and an ordinary login starts with an empty chat", async ({ page, context }) => {
  await useAccount(context, "alice");
  await page.goto("/copilot");
  await generate(page, "List employees");
  const otherTab = await context.newPage();
  await otherTab.goto("/copilot");
  await expect(otherTab.locator("textarea").first()).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(otherTab).toHaveURL(/\/login/);
  expect(await page.evaluate(() => sessionStorage.getItem("sql-copilot-session-workspace"))).toBeNull();
  await page.getByLabel("Email", { exact: true }).fill("isolation-bob@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // The login redirect deliberately preserves ?next=/copilot from logout.
  await expect(page).toHaveURL(/\/copilot$/);
  await page.goto("/copilot");
  await expect(page.locator("textarea").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete chat", exact: true })).toHaveCount(0);
  await otherTab.close();
});

test("a revoked session discards conversation state before returning to login", async ({ page, context }) => {
  await useAccount(context, "admin");
  await page.goto("/copilot");
  await generate(page, "List private_isolation_demo");
  const csrf = (await context.cookies(api)).find((cookie) => cookie.name === "sql_copilot_csrf")!.value;
  expect((await context.request.post(`${api}/auth/logout`, { headers: { "X-CSRF-Token": csrf } })).status()).toBe(200);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => sessionStorage.getItem("sql-copilot-session-workspace"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("sql-copilot-ui"))).not.toContain("private_isolation_demo");
});
