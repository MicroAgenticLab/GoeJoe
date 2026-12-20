"use client";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import catalog from "@/config/cities.json";
import { categories } from "@/config/categories";
import { defaults, factors, type XY } from "@/lib/model";
import type { Preferences } from "@/lib/workspace-link";
import {
  scenarioInput,
  type Edit,
  type Outcome,
  type Scenario,
} from "@/lib/scenario";
import { downloadReport } from "@/lib/report";
import { Dialog } from "./Dialog";
import DiscoveryMap from "./discover/DiscoveryMap";
import "./discover/discovery.css";

const labels = {
  competitor: "Open competing businesses",
  close: "Close a mapped competitor",
  residential: "Add residential buildings",
  complementary: "Add complementary businesses",
  commercial: "Add commercial buildings",
  category: "Change business category",
};
type SavedRun = { input: Scenario; output: Outcome };
type Props = {
  city: string;
  prefs?: Preferences;
  point?: XY;
  onClose: () => void;
};
export default function Simulator({ city, prefs, point, onClose }: Props) {
  const region = catalog.find((c) => c.id === city);
  return createPortal(
    <Dialog title="Market Simulator" wide onClose={onClose}>
      {region ? (
        <Study
          region={region}
          point={point ?? (region.center as XY)}
          prefs={
            prefs ?? { category: "coffee_shop", radius: 1, weights: defaults }
          }
        />
      ) : (
        <>
          <p>
            Site simulations need mapped buildings, businesses and roads. Choose
            a published study area to model a change.
          </p>
          {catalog
            .filter((c) =>
              ["austin", "round-rock", "georgetown"].includes(c.id),
            )
            .map((c) => (
              <p key={c.id}>
                <a href={"/?coverage=study&city=" + c.id}>
                  {c.name}, {c.state}
                </a>
              </p>
            ))}
        </>
      )}
    </Dialog>,
    document.body,
  );
}
function Study({
  region,
  point,
  prefs,
}: {
  region: (typeof catalog)[number];
  point: XY;
  prefs: Preferences;
}) {
  const initial: Scenario = useMemo(
    () => ({
      city: region.id,
      ...prefs,
      point,
      target: prefs.category,
      edits: [],
    }),
    [region.id, prefs, point],
  );
  const [draft, setDraft] = useState(initial);
  const [kind, type] = useState<keyof typeof labels>("competitor");
  const [pin, place] = useState(point),
    [count, quantity] = useState(1),
    [footprint, size] = useState(200);
  const [closeId, chooseClose] = useState(""),
    [target, chooseTarget] = useState(prefs.category);
  const [run, setRun] = useState<SavedRun | null>(null),
    [busy, loading] = useState(true),
    [error, fail] = useState("");
  const [before, showBefore] = useState(false),
    [saved, save] = useState<SavedRun[]>([]),
    [comparison, compare] = useState("");
  const [history, remember] = useState<Scenario[]>([]),
    [requested, request] = useState(initial);
  const key = "geojeo:scenarios:1:" + region.id;
  useEffect(() => {
    try {
      setStored();
    } catch {}
    function setStored() {
      const entries = JSON.parse(localStorage.getItem(key) || "[]");
      save(
        entries.filter(
          (x: SavedRun) =>
            scenarioInput.safeParse(x.input).success &&
            x.output?.release === region.release,
        ),
      );
    }
  }, [key, region.release]);
  useEffect(() => {
    const abort = new AbortController();
    loading(true);
    fail("");
    fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requested),
      signal: abort.signal,
    })
      .then(async (res) => {
        const output = await res.json();
        if (!res.ok) throw Error(output.error || "Simulation failed.");
        return output as Outcome;
      })
      .then((output) => {
        if (!abort.signal.aborted) setRun({ input: requested, output });
      })
      .catch((e) => {
        if (!abort.signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) loading(false);
      });
    return () => abort.abort();
  }, [requested]);
  const area = useMemo(
    () => ({ point, radius: prefs.radius }),
    [point, prefs.radius],
  );
  const output = run?.output;
  const dirty = !run || JSON.stringify(run.input) !== JSON.stringify(draft);
  const nearby = output?.nearby ?? [];
  const scenarioPins =
    run?.input.target === draft.target
      ? (output?.simulatedNearby ?? nearby)
      : nearby;
  const closures = scenarioPins.filter(
    (p) =>
      p.role === "Competitor" &&
      !p.id.startsWith("scenario-") &&
      !draft.edits.some((e) => e.id === p.id),
  );
  const selectedClose = closures.find((p) => p.id === closeId) ?? closures[0];
  function update(next: Scenario) {
    remember((h) => [...h, draft]);
    setDraft(next);
  }
  function add() {
    if (kind === "category") {
      update({ ...draft, target, edits: [] });
      return;
    }
    const edit: Edit = {
      kind,
      count,
      footprint,
      point: kind === "close" && selectedClose ? selectedClose.point : pin,
    };
    if (kind === "close") edit.id = selectedClose?.id;
    update({ ...draft, edits: [...draft.edits, edit] });
    showBefore(false);
  }
  function storeRun() {
    if (!run) return;
    try {
      const items = [run, ...saved].slice(0, 8);
      localStorage.setItem(key, JSON.stringify(items));
      save(items);
      compare("");
    } catch {
      fail("Could not save this scenario in browser storage.");
    }
  }
  function exportJson() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }),
    );
    a.download = "GeoJeo-scenario.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const prior = comparison === "" ? undefined : saved[Number(comparison)];
  const rows: [string, number | null, number | null][] = output
    ? [
        ["Opportunity score", output.before.score, output.after.score],
        [
          "Competitors",
          output.before.metrics.competitors,
          output.after.metrics.competitors,
        ],
        [
          "Complementary businesses",
          output.before.metrics.partners,
          output.after.metrics.partners,
        ],
        [
          "Mapped buildings",
          output.before.metrics.raw[3] === null
            ? null
            : output.before.metrics.buildings,
          output.after.metrics.raw[3] === null
            ? null
            : output.after.metrics.buildings,
        ],
        ...factors.map((name, i): [string, number | null, number | null] => [
          name + " percentile",
          output.before.components[i],
          output.after.components[i],
        ]),
      ]
    : [];
  return (
    <div className="scenario">
      <p>
        <strong>
          {region.name} · {categories[prefs.category].label}
        </strong>{" "}
        · {prefs.radius} mi around {point[1].toFixed(4)}, {point[0].toFixed(4)}
      </p>
      <div className="scenario-grid">
        <section>
          <label>
            Scenario type
            <select
              value={kind}
              onChange={(e) => type(e.target.value as typeof kind)}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {kind === "category" ? (
            <label>
              New category (starts a fresh scenario)
              <select
                value={target}
                onChange={(e) => chooseTarget(e.target.value)}
              >
                {Object.entries(categories).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          ) : kind === "close" ? (
            <label>
              Mapped competitor
              <select
                value={selectedClose?.id ?? ""}
                onChange={(e) => chooseClose(e.target.value)}
              >
                {closures.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                Number to add
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={count}
                  onChange={(e) => quantity(Number(e.target.value))}
                />
              </label>
              {["residential", "commercial"].includes(kind) && (
                <label>
                  Footprint per building (m²)
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={footprint}
                    onChange={(e) => size(Number(e.target.value))}
                  />
                </label>
              )}
              <p>
                {kind === "complementary"
                  ? "Modeled use: " +
                    categories[draft.target].partners[0].replaceAll("_", " ") +
                    ". "
                  : ""}
                Click the map to place the change, or use the study center.
              </p>
            </>
          )}
          <button
            className="outline"
            disabled={
              draft.edits.length >= 12 ||
              (kind === "close" &&
                (!selectedClose || draft.target !== run?.input.target)) ||
              !Number.isInteger(count) ||
              count < 1 ||
              count > 30 ||
              footprint < 1 ||
              footprint > 100000
            }
            onClick={add}
          >
            Add change
          </button>
          <p>
            {categories[draft.target].label} · {draft.edits.length} geographic
            changes
          </p>
          <ol>
            {draft.edits.map((e, i) => (
              <li key={i}>
                {labels[e.kind]} · {e.kind === "close" ? 1 : e.count}
              </li>
            ))}
          </ol>
          <div className="actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() => request({ ...draft })}
            >
              Run simulation
            </button>
            <button
              className="outline"
              disabled={!history.length}
              onClick={() => {
                setDraft(history.at(-1)!);
                remember(history.slice(0, -1));
              }}
            >
              Undo
            </button>
            <button
              className="outline"
              onClick={() => {
                update(initial);
                request({ ...initial });
                place(point);
                showBefore(false);
              }}
            >
              Reset
            </button>
          </div>
        </section>
        <section>
          {output && (
            <>
              <div className="actions">
                <button
                  className="outline"
                  aria-pressed={before}
                  onClick={() => showBefore(true)}
                >
                  Before
                </button>
                <button
                  className="outline"
                  aria-pressed={!before}
                  onClick={() => showBefore(false)}
                >
                  Scenario map
                </button>
              </div>
              <DiscoveryMap
                compact
                city={{
                  ...region,
                  center: region.center as XY,
                  revision: output.revision,
                  areas: [],
                }}
                area={area}
                result={null}
                building=""
                onBuilding={() => {}}
                onArea={(a) => {
                  place(a.point);
                  showBefore(false);
                }}
                pins={[
                  ...(before
                    ? nearby
                    : scenarioPins.filter(
                        (p) =>
                          !p.id.startsWith("scenario-") &&
                          !draft.edits.some((e) => e.id === p.id),
                      )),
                  ...(before
                    ? []
                    : [
                        { point: pin, role: "Selected" },
                        ...draft.edits.map((e) => ({
                          point: e.point,
                          role: "Hypothetical",
                        })),
                      ]),
                ]}
              />
              <small>
                Orange · mapped competitor　Blue · complementary
                business　Purple · proposed change
              </small>
            </>
          )}
        </section>
      </div>
      {busy && <p role="status">Calculating geographic indicators…</p>}
      {error && <p role="alert">{error}</p>}
      {output && (
        <section>
          <h3>{dirty ? "Last calculated results" : "Scenario results"}</h3>
          <p>
            {dirty ? "Run the simulation to apply your changes. " : ""}Scores
            use the original category’s fixed city percentiles. Business edits
            update competition, complementary activity or commercial mix within
            the radius. Development changes building count and footprint only.
            Road infrastructure stays fixed.
          </p>
          <table>
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Original</th>
                <th>Simulated</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, a, b]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{a ?? "—"}</td>
                  <td>{b ?? "—"}</td>
                  <td>
                    {a === null || b === null
                      ? "—"
                      : b - a > 0
                        ? "+" + (b - a)
                        : b - a}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <details>
            <summary>Updated opportunity rankings</summary>
            <ol>
              {output.rankings.map((r) => (
                <li key={r.id}>
                  {r.name} · {r.score}/100
                </li>
              ))}
            </ol>
          </details>
          <div className="actions">
            <button className="outline" disabled={dirty} onClick={storeRun}>
              Save scenario
            </button>
            <button className="outline" disabled={dirty} onClick={exportJson}>
              Export JSON
            </button>
            <button
              className="outline"
              disabled={dirty}
              onClick={() =>
                downloadReport([
                  ["GeoJeo simulation", region.name, output.release],
                  ["Indicator", "Before", "After"],
                  ...rows.map((r) => r.map((v) => v ?? "Unavailable")),
                ])
              }
            >
              Export CSV
            </button>
            <button
              className="outline"
              disabled={dirty}
              onClick={() => window.print()}
            >
              Print / PDF
            </button>
          </div>
          {!!saved.length && (
            <label>
              Compare saved scenario
              <select
                value={comparison}
                onChange={(e) => compare(e.target.value)}
              >
                <option value="">Choose saved run</option>
                {saved.map((r, i) => (
                  <option key={i} value={i}>
                    {categories[r.input.target].label} · {r.input.edits.length}{" "}
                    changes · score {r.output.after.score ?? "unavailable"} (#
                    {saved.length - i})
                  </option>
                ))}
              </select>
            </label>
          )}
          {prior && (
            <p>
              Saved site {prior.input.point.join(", ")} · {prior.input.radius}{" "}
              mi · score {prior.output.after.score ?? "—"} ·{" "}
              {prior.output.after.metrics.competitors} competitors. Current run
              · score {output.after.score ?? "—"} ·{" "}
              {output.after.metrics.competitors} competitors.
            </p>
          )}
          <small>
            Overture release {output.release}. Geographic scenario only. Verify
            occupancy, demand and availability independently.
          </small>
        </section>
      )}
    </div>
  );
}
