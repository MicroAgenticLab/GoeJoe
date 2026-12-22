import { expect, it } from "vitest";
import { POST as cities, GET as search } from "@/app/api/cities/route";
import { POST as explore } from "@/app/api/explore/route";
import { POST as discover } from "@/app/api/discover/route";
import { POST as simulate } from "@/app/api/simulate/route";

for (const [name, handler] of Object.entries({ cities, explore, discover, simulate })) {
  it(name + " rejects malformed JSON and enforces the byte limit without a length header", async () => {
    for (const [body, status] of [["{", 400], [JSON.stringify("é".repeat(6100)), 413]] as const) {
      const response = await handler(new Request("http://localhost", { method: "POST", body }));
      expect(response.status).toBe(status);
      expect(await response.json()).toHaveProperty("error");
    }
  });
}
it("rejects malformed city pagination", () => {
  expect(search(new Request("http://localhost/?offset=1abc")).status).toBe(400);
});
