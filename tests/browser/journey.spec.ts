import { test, expect } from "@playwright/test";
test("an entrepreneur explores, compares, saves and exports a site", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Location explorer" }),
  ).toBeVisible();
  await page.getByLabel("Study area", { exact: true }).selectOption("Austin");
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
    await expect(page.locator(".summary h2")).toContainText(chosen.name, {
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
    .locator(".summary")
    .getByRole("button", { name: "Compare", exact: true })
    .click();
  await page
    .locator("nav")
    .getByRole("button", { name: /Compare/ })
    .click();
  await page.locator(".choice-list button").first().click();
  await expect(page.locator("dialog thead th")).toHaveCount(3);
  await page.getByLabel("Close dialog").click();
  await page
    .locator(".summary")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByLabel("Location name").fill("First site visit");
  await page.getByLabel("Notes").fill("Review streets on foot");
  await page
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
  await page.goto("/");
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
