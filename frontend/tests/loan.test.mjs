import { test } from "node:test";
import assert from "node:assert/strict";
import { evenSchedule } from "../src/loan.js";
const total = (rows, key) =>
  Math.round(rows.reduce((a, r) => a + r[key] * 100, 0)) / 100;
test("splits equal instalments without inventing a rate", () => {
  const rows = evenSchedule(240000, 10550, 24, 1);
  assert.equal(rows.length, 24);
  assert.deepEqual(rows[0], {
    month: 1,
    principal: 10000,
    interest: 550,
    fee: 0,
  });
  assert.equal(total(rows, "principal"), 240000);
});
test("principal always adds up exactly and never exceeds an instalment", () => {
  for (const [loan, pay, count] of [
    [100000, 14285.72, 7],
    [100, 33.34, 3],
    [99999.99, 5000, 23],
  ]) {
    const rows = evenSchedule(loan, pay, count, 1);
    assert.equal(total(rows, "principal"), loan);
    for (const r of rows) {
      assert.ok(r.interest >= 0);
      assert.equal(
        Math.round((r.principal + r.interest) * 100),
        Math.round(pay * 100),
      );
    }
  }
});
test("months before the first instalment are explicit zeroes", () => {
  const rows = evenSchedule(1000, 600, 2, 3);
  assert.deepEqual(
    rows.map((r) => [r.month, r.principal + r.interest]),
    [
      [1, 0],
      [2, 0],
      [3, 600],
      [4, 600],
    ],
  );
});
test("refuses instalments that do not repay the loan or bad counts", () => {
  assert.equal(evenSchedule(1000, 499.99, 2, 1), null);
  for (const bad of [
    [0, 1, 1, 1],
    [10, 10, 1.5, 1],
    [10, 10, 1, 0],
    [10, 10, 600, 2],
    [10.001, 11, 1, 1],
  ])
    assert.equal(evenSchedule(...bad), null, String(bad));
});
