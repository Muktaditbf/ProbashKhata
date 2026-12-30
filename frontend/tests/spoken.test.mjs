import test from "node:test";
import assert from "node:assert/strict";
import { spokenCost } from "../src/spoken.js";
test("explicit cost suggestions only", () => {
  assert.equal(spokenCost("পাঁচ লাখ টাকা"), 500000);
  assert.equal(spokenCost("৫০ হাজার"), 50000);
  assert.equal(spokenCost("five lakh"), 500000);
  for (const text of [
    "পাঁচ লাখ পঞ্চাশ হাজার",
    "পাঁচ লাখ পাঠান",
    "five lakh or six lakh",
    "not five thousand",
  ])
    assert.equal(spokenCost(text), null);
});
