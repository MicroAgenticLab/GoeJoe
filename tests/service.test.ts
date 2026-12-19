import { expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/explore/route";
import { defaults } from "@/lib/model";
const base = "http://localhost/api/explore";
const post = (body: unknown) =>
  POST(new Request(base, { method: "POST", body: JSON.stringify(body) }));
it("rejects unsupported categories, unsafe radii and points outside coverage", async () => {
  const config = { category: "coffee_shop", radius: 1, weights: defaults };
  expect((await post({ ...config, category: "unknown" })).status).toBe(400);
  expect((await post({ ...config, radius: 30 })).status).toBe(400);
  expect(
    (await post({ ...config, locations: [{ name: "Outside", point: [0, 0] }] }))
      .status,
  ).toBe(422);
});
it("returns real records through name search, address search and ID lookup", async () => {
  const search = await (await GET(new Request(base + "?search=coffee"))).json();
  expect(search.length).toBeGreaterThan(0);
  const place = await (
    await GET(new Request(base + "?id=" + search[0].id))
  ).json();
  expect(place.id).toBe(search[0].id);
  const addresses = await (await GET(new Request(base + "?search=100"))).json();
  expect(addresses.some((r: { addressOnly?: boolean }) => r.addressOnly)).toBe(
    true,
  );
  expect(
    await (await GET(new Request(base + "?search=zzzzzzzzzzzzzzzz"))).json(),
  ).toEqual([]);
});
it("recomputes a partial model when optional infrastructure files are absent", async () => {
  vi.resetModules();
  vi.doMock("node:fs", async (importOriginal) => {
    const fs = await importOriginal<typeof import("node:fs")>();
    return {
      ...fs,
      existsSync: (path: import("node:fs").PathLike) =>
        !String(path).includes("/infrastructure.") && fs.existsSync(path),
    };
  });
  try {
    const { analyze } = await import("@/lib/analysis");
    const r = analyze("coffee_shop", 0.25, defaults).zones[0];
    expect(r.score).not.toBeNull();
    expect(r.components.slice(3)).toEqual([null, null]);
    expect(r.quality).toContain("Partial");
  } finally {
    vi.doUnmock("node:fs");
    vi.resetModules();
  }
});
it("isolates simultaneous datasets, rankings, map points and release metadata", async () => {
  const ids = ["austin", "round-rock", "georgetown"];
  const responses = await Promise.all(
    ids.map(async (id) =>
      (await GET(new Request(base + "?city=" + id))).json(),
    ),
  );
  expect(responses.map((r) => r.manifest.city)).toEqual([
    "Austin",
    "Round Rock",
    "Georgetown",
  ]);
  for (const r of responses) {
    expect(r.initial.zones.length).toBeGreaterThan(0);
    const [w, s, e, n] = r.manifest.bounds;
    for (const z of r.initial.zones) {
      expect(z.point[0]).toBeGreaterThanOrEqual(w);
      expect(z.point[0]).toBeLessThanOrEqual(e);
      expect(z.point[1]).toBeGreaterThanOrEqual(s);
      expect(z.point[1]).toBeLessThanOrEqual(n);
    }
  }
  expect((await GET(new Request(base + "?city=miami"))).status).toBe(404);
});
