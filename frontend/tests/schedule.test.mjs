import test from "node:test";
import assert from "node:assert/strict";
import { toDigits } from "../src/source.js";
import { evenLines, financing, readEven } from "../src/schedule.js";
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

test("equal instalments repay the exact loan and keep every payment equal", () => {
  assert.equal(evenLines("240000", "10550", "24"), "24 10000 550 0");
  for (const [loan, pay, count] of [
    ["100000", "14285.72", "7"],
    ["100", "33.34", "3"],
    ["99999.99", "5000", "23"],
    ["৫০০০০", "৫০০০", "১২"],
  ]) {
    const rows = financing(loan, evenLines(loan, pay, count)).schedule;
    const sum = rows.reduce((a, r) => a + Math.round(r.principal * 100), 0);
    assert.equal(sum, Math.round(toDigits(loan) * 100));
    for (const r of rows)
      assert.equal(
        Math.round((+r.principal + +r.interest) * 100),
        Math.round(toDigits(pay) * 100),
      );
  }
  for (const bad of [
    ["1000", "499", "2"],
    ["", "5", "2"],
    ["10", "10", "0"],
    ["10", "10", "601"],
    ["10", "1", ""],
  ])
    assert.equal(evenLines(...bad), "");
});
test("a saved schedule fills the simple fields only when it is equal", () => {
  assert.deepEqual(readEven("24 10000 500 50"), { pay: "10550", count: "24" });
  for (const text of ["", "5 100 0 0\n5 50 0 0", "24 10000"])
    assert.deepEqual(readEven(text), { pay: "", count: "" });
});
