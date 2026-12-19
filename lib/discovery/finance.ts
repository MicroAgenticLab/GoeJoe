import type { Concept } from "./market";
export const financialVersion = "2026-12-17.1";
const guide =
  "https://coffeeshopstartups.com/wp-content/uploads/2022/07/The-Cost-of-Starting-a-Coffee-Shop-Special-Insert-2022.pdf";
export function benchmark(
  category: Concept,
  model: string,
  size: string,
  property: string,
) {
  if (property === "purchase") return null;
  if (model === "franchise")
    return category === "coffee_shop" && size !== "large"
      ? {
          name: "Scooter’s Coffee endcap",
          low: 658898,
          high: 1068525,
          source:
            "https://franchising.scooterscoffee.com/coffee-franchise-cost/",
          date: "Undated franchisor estimate",
          scope: "US franchise endcap only",
        }
      : null;
  if (category === "bakery")
    return {
      name: "Café and bakery",
      low: 120000,
      high: 350000,
      source: guide,
      date: "2022 guide, p. 3",
      scope: "US concept estimate including café service",
    };
  return {
    name:
      size === "large"
        ? "Large seated coffee shop"
        : "Small seated coffee shop",
    low: size === "large" ? 75000 : 40000,
    high: size === "large" ? 350000 : 200000,
    source: guide,
    date: "2022 guide, p. 3",
    scope: "US urban planning range, unadjusted for inflation",
  };
}
export const openingLines = [
  "Property and deposits",
  "Build-out",
  "Equipment",
  "Licenses and permits",
  "Furniture",
  "Opening inventory",
  "Technology",
  "Staff training",
  "Opening marketing",
] as const;
export const monthlyLines = [
  "Rent",
  "Payroll",
  "Utilities",
  "Insurance",
  "Inventory",
  "Software",
  "Maintenance",
  "Marketing",
  "Other recurring expenses",
] as const;
export type Costs = Record<string, string>;
export function amount(value: string | undefined) {
  if (!value?.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function calculate(costs: Costs) {
  const total = (lines: readonly string[]) =>
    lines.every((k) => amount(costs[k]) !== null)
      ? lines.reduce((v, k) => v + amount(costs[k])!, 0)
      : null;
  const monthly = total(monthlyLines),
    opening = total(openingLines),
    months = amount(costs.reserveMonths),
    rate = amount(costs.contingency);
  const reserve = monthly !== null && months !== null ? monthly * months : null;
  const capital =
    opening !== null && reserve !== null && rate !== null
      ? opening * (1 + rate / 100) + reserve
      : null;
  const sale = amount(costs.sale),
    margin = amount(costs.margin),
    fixed = amount(costs.fixed);
  const transactions =
    fixed !== null && sale && margin && margin <= 100
      ? Math.ceil(fixed / ((sale * margin) / 100))
      : null;
  return { monthly, opening, reserve, capital, transactions };
}

export const regionalCosts = {
  rent: {
    annualPerSqFt: 27.1,
    source:
      "https://excelcres.com/wp-content/uploads/2026/02/2026-Outlook-Market-Report-Mainfile.pdf#page=30",
    date: "Q4 2025",
    scope: "Austin retail market, asking base rent, NNN",
  },
  wage: {
    hourly: 13.83,
    source: "https://www.bls.gov/oes/2023/May/oes_12420.htm",
    date: "May 2023",
    scope:
      "Austin–Round Rock metro counter worker mean hourly wage, excludes employer on-costs",
  },
};
export function regionalEstimate(unitFt: string, hours: string) {
  const area = amount(unitFt),
    staffHours = amount(hours);
  return {
    rent: area === null ? null : (area * regionalCosts.rent.annualPerSqFt) / 12,
    payroll:
      staffHours === null ? null : staffHours * regionalCosts.wage.hourly,
  };
}

// Published Item 7 component ranges for the endcap format only (USD).
export const endcapCosts = [
  ["Franchise fee", 40000, 40000],
  ["Opening support", 20000, 20000],
  ["Site improvements", 234448, 500000],
  ["Design and engineering", 28400, 42725],
  ["Equipment and furnishings", 186500, 194750],
  ["Signage", 52050, 63500],
  ["Technology", 34500, 41000],
  ["Deposits and licenses", 1200, 7750],
  ["Training travel", 5000, 8000],
  ["Opening supplies", 27800, 31800],
  ["Three-month reserve", 29000, 119000],
] as const;

export function costScenarios(costs: Costs, budget: string) {
  const lines = [...openingLines, ...monthlyLines];
  return (["low", "base", "high"] as const).map((scenario) => {
    const inputs = { ...costs };
    for (const line of lines) {
      const base = amount(costs[line]),
        value = amount(costs[scenario + "." + line]);
      if (scenario !== "base")
        inputs[line] = value === null ? "" : String(value);
      if (
        base !== null &&
        value !== null &&
        ((scenario === "low" && value > base) ||
          (scenario === "high" && value < base))
      )
        inputs[line] = "";
    }
    const totals = calculate(inputs),
      available = amount(budget);
    return {
      scenario,
      items: Object.fromEntries(lines.map((k) => [k, amount(inputs[k])])),
      ...totals,
      remaining:
        available !== null && totals.capital !== null
          ? available - totals.capital
          : null,
    };
  });
}
