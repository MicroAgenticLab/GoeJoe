import { test, expect } from "@playwright/test";
test("an entrepreneur explores, compares, saves and exports a site", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("geojeo:building-mode", "2d"),
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?coverage=study");
  await expect(
    page.getByRole("heading", { name: "Location explorer" }),
  ).toBeVisible();
  await expect(page.getByLabel("Choose city")).toContainText("Austin");
  await page
    .getByLabel("Business type", { exact: true })
    .selectOption("coffee_shop");
  await page.getByRole("button", { name: "Find opportunities" }).click();
  await expect(page.locator(".rank")).toHaveCount(6);
  await expect(page.locator(".rankings")).toHaveAttribute("aria-busy", "false");
  // Project a real ranked cell into the map's reset extent and click its native layer.
  await expect(page.locator('.mapframe[data-ready="true"]')).toBeVisible();
  const response = await page.request.get("/api/explore");
  const { manifest, initial } = await response.json();
  const canvas = page.locator("canvas.maplibregl-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw Error("Map did not render");
  const mercator = (lng: number, lat: number) => [
    (lng + 180) / 360,
    (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
  ];
  const [west, south, east, north] = manifest.bounds;
  const [x0, y0] = mercator(west, north),
    [x1, y1] = mercator(east, south);
  const scale = Math.min(
    (box.width - 72) / (x1 - x0),
    (box.height - 72) / (y1 - y0),
    512 * 2 ** 13,
  );
  const chosen = initial.zones[2];
  const [mx, my] = mercator(chosen.point[0], chosen.point[1]);
  const position = {
    x: box.width / 2 + (mx - (x0 + x1) / 2) * scale,
    y: box.height / 2 + (my - (y0 + y1) / 2) * scale,
  };
  await expect(async () => {
    await canvas.click({ position });
    await expect(page.locator(".overview h2")).toContainText(chosen.name, {
      timeout: 1500,
    });
  }).toPass({ timeout: 10000 });
  await page.locator(".rank").nth(1).click();
  await expect(page.locator(".rank.picked")).toHaveCount(1);
  await page.getByRole("button", { name: "View analysis" }).click();
  await expect(
    page.getByRole("heading", { name: "Nearby businesses" }),
  ).toBeVisible();
  await expect(page.locator(".listrow").first()).toBeVisible();
  await page.locator(".listrow").first().click();
  await expect(
    page.getByRole("heading", { name: "Business details" }),
  ).toBeVisible();
  await page.getByLabel("Close dialog").click();
  await page.getByRole("button", { name: "0.5", exact: true }).click();
  await page.getByRole("button", { name: "Scoring weights" }).click();
  await page.locator("dialog select").selectOption("Competition focused");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".rankings")).toHaveAttribute("aria-busy", "false");
  await page
    .locator(".station-toolbar")
    .getByRole("button", { name: "Compare location", exact: true })
    .click();
  await page
    .locator("nav")
    .getByRole("button", { name: /Compare/ })
    .click();
  await page.locator(".choice-list button").first().click();
  await expect(page.locator("dialog thead th")).toHaveCount(3);
  await page.getByLabel("Close dialog").click();
  await page
    .locator(".station-toolbar")
    .getByRole("button", { name: "Save location", exact: true })
    .click();
  await page.getByLabel("Location name").fill("First site visit");
  await page.getByLabel("Notes").fill("Review streets on foot");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save location", exact: true })
    .click();
  await expect(page.getByText("Review streets on foot")).toBeVisible();
  await page.getByLabel("Close dialog").click();
  await page.getByRole("button", { name: "Export report" }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download CSV/ }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.csv$/);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-report")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByLabel("Close dialog").click();
  await page.reload();
  await page.getByRole("button", { name: "Saved locations" }).click();
  await expect(page.getByText("First site visit")).toBeVisible();
  expect(errors).toEqual([]);
});
test("map layers, local search, drawn areas and mobile controls", async ({
  page,
}) => {
  await page.goto("/?coverage=study");
  await page.getByLabel("Map layers").click();
  await page.getByLabel("Building footprints").check();
  await page.getByLabel("Map layers").click();
  await page.getByLabel("Search businesses or addresses").fill("coffee");
  await page.locator(".searchresults button").first().click();
  await expect(
    page.getByRole("heading", { name: "Business details" }),
  ).toBeVisible();
  await page.getByLabel("Close dialog").click();
  await page.getByLabel("Reset map extent").click();
  await page.getByLabel("Draw analysis area").click();
  const canvas = page.locator("canvas.maplibregl-canvas");
  for (const p of [
    { x: 220, y: 150 },
    { x: 480, y: 160 },
    { x: 345, y: 320 },
  ])
    await canvas.click({ position: p });
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(
    page.getByText("Custom area", { exact: false }).first(),
  ).toBeVisible();
  await page.getByLabel("Clear drawn area").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Toggle controls").click();
  await expect(page.getByLabel("Business type", { exact: true })).toBeVisible();
  await page.getByLabel("Toggle controls").click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("switches real cities, restores shared settings and expands the map", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(
    "/?coverage=study&city=round-rock&category=bakery&radius=0.5&weights=40,20,20,10,10",
  );
  await expect(page.getByLabel("Choose city")).toContainText("Round Rock");
  await expect(page.getByLabel("Business type")).toHaveValue("bakery");
  await page.getByLabel("Choose city").click();
  await page.getByLabel("Search city or state").fill("Miami");
  await expect(
    page.getByRole("button", { name: /Miami, FL/ }).first(),
  ).toBeEnabled();
  await page.getByLabel("Search city or state").fill("Georgetown");
  await page.getByRole("button", { name: /Georgetown, TX/ }).click();
  await expect(page.getByLabel("Choose city")).toContainText("Georgetown");
  await page.getByRole("link", { name: "Open central study area" }).click();
  await expect(page.locator(".rank").first()).toBeVisible();
  await expect(page.getByLabel("Business type")).toHaveValue("bakery");
  await page.locator(".rank").first().click();
  await expect(page.locator(".rankings")).toHaveAttribute("aria-busy", "false");
  await page.getByLabel("Share workspace").click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toContain("point=");
  await page.goto(url);
  await expect(page.getByLabel("Choose city")).toContainText("Georgetown");
  const before = await page.locator(".map-panel").boundingBox();
  await page.getByLabel("Toggle controls").click();
  await page.getByLabel("Toggle results").click();
  const after = await page.locator(".map-panel").boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width + 200);
  await page.getByLabel("Fullscreen map", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Location explorer" }),
  ).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Location explorer" }),
  ).toBeVisible();
  const stale = new URL(url);
  stale.searchParams.set("release", "old-release");
  await page.goto(stale.href);
  await expect(page.getByText(/Confirm before recalculating/)).toBeVisible();
  await page.getByRole("button", { name: /Use release/ }).click();
  await expect(page.locator(".overview")).toBeVisible();
});

test("discovers a business, inspects its building and financial evidence and exports its report", async ({
  page,
}) => {
  await page.goto("/discover?coverage=study");
  await page
    .getByRole("button", { name: "Discover opportunities", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Why this opportunity?" }),
  ).toBeVisible();
  await page.getByText(/Neighborhood Twins \(/).click();
  await page.getByRole("button", { name: "Inspect peer maps" }).click();
  const twins = page.getByRole("dialog", { name: "Neighborhood Twins" });
  await twins.getByLabel("Peer market").selectOption("1");
  await expect(twins.locator(".dna-canvas")).toHaveCount(2);
  await twins.getByLabel("Close dialog").click();
  await page.getByRole("button", { name: "Buildings", exact: true }).click();
  await page.getByLabel("Inspect a structure").selectOption({ index: 1 });
  await expect(page.getByText(/Overture ID/)).toBeVisible();
  await page.getByRole("button", { name: "Costs", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Startup capital" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Austin");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Report & exports" }).click();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  expect((await file).suggestedFilename()).toContain("opportunity.json");
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByText("GeoJeo Business Opportunity Intelligence Report", {
      exact: true,
    }),
  ).toBeVisible();
});

test("workspace navigation keeps the city and theme on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?city=round-rock");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await nav.getByRole("button", { name: "Discover Opportunities" }).click();
  await expect(page.getByLabel("Choose city")).toContainText("Round Rock");
  await expect(
    page.getByRole("button", { name: "Toggle theme" }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const button of await nav.getByRole("button").all()) {
    await expect(button).toBeInViewport();
  }
  await nav.getByRole("button", { name: "Explore", exact: true }).click();
  await expect(page.getByLabel("Choose city")).toContainText("Round Rock");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("selects and detects a US city outside the detailed study areas", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ longitude: -80.1918, latitude: 25.7617 });
  await page.goto("/");
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByLabel("Choose city").click();
  const buildingTile = page.waitForResponse(
    (r) =>
      r.url().startsWith("https://tiles.openfreemap.org/planet/") &&
      r.url().endsWith(".pbf") &&
      r.ok(),
  );
  await page.getByRole("button", { name: "Detect my city" }).click();
  await expect(page.getByRole("heading", { name: "Miami, FL" })).toBeVisible();
  await buildingTile;
  await expect(
    page.getByRole("button", { name: "3D", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Miami-Dade County · 2023/)).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Discover Opportunities" })
    .click();
  await expect(page).toHaveURL(/discover\?city=miami/);
  await page.getByLabel("Choose city").click();
  await page.getByLabel("Search city or state").fill("Portland Maine");
  await page
    .getByRole("button", { name: /Portland, ME/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Portland, ME" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "3D", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("recalculates and saves a hypothetical competitor in the simulator", async ({
  page,
}) => {
  await page.goto("/?coverage=study&city=round-rock&radius=0.25");
  await page.getByRole("button", { name: "Market Simulator" }).click();
  const dialog = page.getByRole("dialog", { name: "Market Simulator" });
  const row = dialog.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: "Competitors", exact: true }),
  });
  await expect(row).toBeVisible();
  await dialog.getByRole("button", { name: "Add change" }).click();
  await dialog.getByRole("button", { name: "Run simulation" }).click();
  await expect(row.locator("td").last()).toHaveText("+1");
  await dialog.getByRole("button", { name: "Save scenario" }).click();
  await dialog.getByLabel("Compare saved scenario").selectOption("0");
  await expect(dialog.getByText(/Saved site /)).toBeVisible();
  await dialog.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(row.locator("td").last()).toHaveText("0");
});

test("simulator reports a failed request and recovers on retry", async ({
  page,
}) => {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/simulate",
    async (route) => {
      await pending;
      await route.fulfill({
        status: 503,
        json: { error: "Regional dataset unavailable." },
      });
    },
    { times: 1 },
  );
  await page.goto("/?coverage=study&city=georgetown");
  await page.getByLabel("Market Simulator").click();
  const dialog = page.getByRole("dialog", { name: "Market Simulator" });
  await expect(dialog.getByRole("status")).toContainText("Calculating");
  release();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Regional dataset unavailable.",
  );
  await dialog.getByRole("button", { name: "Run simulation" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Scenario results" }),
  ).toBeVisible({ timeout: 15000 });
});

test("opens the whole city and inspects businesses beyond its boundary", async ({
  page,
}) => {
  await page.goto("/?city=austin");
  await expect(page.getByLabel("Coverage", { exact: true })).toHaveValue(
    "combined",
  );
  await page.getByLabel("Coverage", { exact: true }).selectOption("outskirts");
  const areas = page.getByLabel("Market area", { exact: true });
  await areas.selectOption({ index: 1 });
  await expect(page.locator(".area-explorer [aria-live]")).toContainText(
    "in this area",
  );
  await page.getByRole("button", { name: "Market Simulator" }).click();
  await expect(page.getByRole("dialog")).toContainText("Selected market area");
  await page.getByLabel("Close dialog").click();
  await page.getByRole("button", { name: "Show whole city" }).click();
  await expect(areas).toHaveValue("");
  await page
    .getByRole("link", { name: "Open central study area", exact: true })
    .click();
  await expect(page.locator(".rank").first()).toBeVisible();
});

test("loads real 3D buildings across cities and preserves viewing mode", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const city of ["austin", "georgetown", "round-rock"]) {
    await page.goto("/?city=" + city);
    const buttons = page.locator(".building-control");
    await expect(
      buttons.getByRole("button", { name: "3D", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const tile = page.waitForResponse(
      (r) =>
        r.url().includes("/city-models/" + city + "/") && r.status() === 200,
    );
    await buttons.getByRole("button", { name: "Street view" }).click();
    await tile;
    await buttons.getByText("Building controls", { exact: true }).click();
    await expect(async () => {
      await buttons
        .getByRole("button", { name: "Inspect visible building" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Building information" }),
      ).toBeVisible({ timeout: 800 });
    }).toPass({ timeout: 15000 });
    const dialog = page.getByRole("dialog", { name: "Building information" });
    await expect(dialog).toContainText("Overture building");
    await expect(dialog).toContainText(/mapped|estimated|illustrative/);
    await dialog.getByRole("button", { name: "Save building" }).click();
    await dialog.getByRole("button", { name: "Compare building" }).click();
    await expect(dialog).toContainText("Building comparison");
    await dialog.getByLabel("Close dialog").click();
  }
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "2D", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
