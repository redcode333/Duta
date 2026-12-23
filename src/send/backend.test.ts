import { expect, test } from "vitest";
import { sendLetter } from "./backend";

test("claims nothing was delivered while there is no backend", async () => {
  expect(await sendLetter("Delivery is Saturday, not Friday.")).toEqual({ kind: "not-connected" });
});
