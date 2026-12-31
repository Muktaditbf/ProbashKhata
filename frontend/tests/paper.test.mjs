import assert from "node:assert/strict";
import test from "node:test";
import { glance } from "../src/source.js";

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
