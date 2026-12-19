import {
  openingLines,
  monthlyLines,
  costScenarios,
  type Costs,
} from "@/lib/discovery/finance";
export default function CostScenarios({
  costs,
  budget,
  onChange,
}: {
  costs: Costs;
  budget: string;
  onChange?: (next: Costs) => void;
}) {
  const plans = costScenarios(costs, budget);
  const money = (n: number | null) =>
    n === null
      ? "Needs inputs"
      : n.toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        });
  return (
    <div className="scenario-sheet">
      <p>
        Enter low, base and high quotes in USD. A zero marks an expense you have
        ruled out. Reserve months and contingency use the assumptions in your
        local worksheet.
      </p>
      <table>
        <thead>
          <tr>
            <th>Expense</th>
            {plans.map((p) => (
              <th key={p.scenario}>{p.scenario}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            ["Opening expenses", openingLines],
            ["Monthly expenses", monthlyLines],
          ].map(([title, lines]) => (
            <ScenarioRows
              key={String(title)}
              title={String(title)}
              lines={lines as readonly string[]}
              costs={costs}
              onChange={onChange}
            />
          ))}
          {(
            [
              ["Monthly total", "monthly"],
              ["Working capital", "reserve"],
              ["Opening capital with contingency", "capital"],
              ["Budget remaining (negative is a shortfall)", "remaining"],
            ] as const
          ).map(([label, key]) => (
            <tr key={key}>
              <th>{label}</th>
              {plans.map((p) => (
                <td key={p.scenario}>{money(p[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function ScenarioRows({
  title,
  lines,
  costs,
  onChange,
}: {
  title: string;
  lines: readonly string[];
  costs: Costs;
  onChange?: (next: Costs) => void;
}) {
  return (
    <>
      <tr>
        <th colSpan={4}>{title}</th>
      </tr>
      {lines.map((line) => (
        <tr key={line}>
          <td>{line}</td>
          {["low", "base", "high"].map((s) => {
            const k = s === "base" ? line : s + "." + line;
            return (
              <td key={s}>
                {onChange ? (
                  <input
                    type="number"
                    aria-label={line + " " + s}
                    min={s === "high" ? costs[line] || 0 : 0}
                    max={s === "low" ? costs[line] || undefined : undefined}
                    value={costs[k] ?? ""}
                    onChange={(e) =>
                      onChange({ ...costs, [k]: e.target.value })
                    }
                  />
                ) : (
                  costs[k] || "Unknown"
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
