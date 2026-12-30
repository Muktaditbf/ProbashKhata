import assert from "node:assert/strict";
import test from "node:test";
import { glance, paperLines } from "../src/source.js";

test("typing hints find pay, pressure and a late receipt", () => {
  assert.deepEqual(
    glance("বেতন ৩৪৫ ডলার। আজই ৫০ হাজার টাকা পাঠান। রসিদ পরে দেব।"),
    {
      pay: 345,
      rush: true,
      late: true,
    },
  );
  assert.deepEqual(glance("Good job abroad"), {
    pay: null,
    rush: false,
    late: false,
  });
});

test("the drawn paper keeps every marked line, in order", () => {
  const text =
    "line\n".repeat(20) +
    "A long first part of one line Basic USD 345/month\nPay today";
  const lines = paperLines(text, 345, [
    { kind: "pay_now", quote: "Pay today" },
  ]);
  assert.equal(lines.length, 7);
  assert.deepEqual(
    lines.slice(-2).map((l) => l.kind),
    ["pay", "pay_now"],
  );
  assert.match(lines[5].text, /^….*345/);
  assert.deepEqual(paperLines("", null, []), []);
});
