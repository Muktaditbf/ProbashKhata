import test from "node:test";
import assert from "node:assert/strict";
import { financing } from "../src/schedule.js";
test("guest budgets stay unfinanced until both fields supplied", () => {
  assert.equal(financing("", ""), null);
  for (const args of [
    ["10", ""],
    ["", "1 10 0 0"],
    ["10", "1 10 0"],
    ["10", "601 10 0 0"],
    ["10", "1 10 0 -5"],
  ])
    assert.throws(() => financing(...args));
});
test("monthly breakdown preserves amounts and Bengali numerals", () => {
  const loan = financing("১০০", "২ ০ ৩ ০\n1 100 0.25 0");
  assert.equal(loan.borrowed, "100");
  assert.deepEqual(loan.schedule.at(-1), {
    month: 3,
    principal: "100",
    interest: "0.25",
    fee: "0",
  });
});
