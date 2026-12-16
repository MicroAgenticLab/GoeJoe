import { performance } from "node:perf_hooks";
import { analyze } from "@/lib/analysis";
import { defaults } from "@/lib/model";
function measure(label: string, runs: number, call: () => unknown) {
  const times = Array.from({ length: runs }, () => {
    const started = performance.now();
    call();
    return performance.now() - started;
  }).sort((a, b) => a - b);
  const at = (p: number) => times[Math.ceil(p * times.length) - 1].toFixed(1);
  console.log(
    label + " | " + runs + " | " + at(0.5) + " ms | " + at(0.95) + " ms",
  );
}
measure("First five-mile bakery ranking", 1, () =>
  analyze("bakery", 5, defaults),
);
measure("Five-mile bakery ranking, cached", 25, () =>
  analyze("bakery", 5, defaults),
);
const locations = [
  {
    point: [-97.7405, 30.272] as [number, number],
    name: "Central Austin benchmark point",
  },
];
measure("First one-mile point analysis including index load", 1, () =>
  analyze("coffee_shop", 1, defaults, locations),
);
measure("One-mile point analysis, warm", 25, () =>
  analyze("coffee_shop", 1, defaults, locations),
);
measure("Five-mile point analysis, warm", 10, () =>
  analyze("coffee_shop", 5, defaults, locations),
);
