import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findAmount } from "../src/source.js";
const sample = JSON.parse(
  readFileSync(new URL("../../shared/sample.json", import.meta.url)),
);
test("quotes the words around the salary, not the advance payment", () => {
  const hit = findAmount(sample.offer, 345);
  assert.equal(hit.quote, "Basic USD 345/month");
  assert.equal(sample.offer.slice(hit.start, hit.end), "345");
  assert.equal(findAmount(sample.contract, 300).quote, "Basic USD 300/month");
});
test("follows a changed amount, Bengali digits and grouping commas", () => {
  assert.equal(findAmount(sample.offer.replace("345", "300"), 345), null);
  assert.equal(
    findAmount("মূল বেতন ৩৪৫ ডলার। খাবার ফ্রি", 345).quote,
    "মূল বেতন ৩৪৫ ডলার",
  );
  assert.equal(
    findAmount("Pay $1,200.50 monthly", 1200.5).quote,
    "Pay $1,200.50 monthly",
  );
});
test("never quotes a number without its currency", () => {
  assert.equal(findAmount("RL 345, room 345", 345), null);
  assert.equal(findAmount("USD 3450", 345), null);
  assert.equal(findAmount("", 345), null);
  assert.equal(findAmount("USD 345", null), null);
});
test("shortens a long line around the amount", () => {
  const { quote } = findAmount(
    "word ".repeat(80) + "USD 345 " + "tail ".repeat(80),
    345,
  );
  assert.match(quote, /^….*USD 345.*…$/);
  assert.ok(quote.length < 140);
});
