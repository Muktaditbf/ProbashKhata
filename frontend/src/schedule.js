import { toDigits } from "./source.js";

/** Each line repeats the same principal, interest and fee for a block of months.
 * @param {string} borrowed
 * @param {string} text
 */
export function financing(borrowed, text) {
  if (!borrowed.trim() && !text.trim()) return null;
  const valid = /^\d{1,11}(?:\.\d{1,2})?$/;
  const amount = toDigits(borrowed.trim());
  if (!valid.test(amount) || !text.trim()) throw new Error("invalid loan");
  const schedule = [];
  for (const line of text.trim().split(/\n/)) {
    const cells = toDigits(line.trim()).split(/\s+/);
    const [count, principal, interest, fee] = cells;
    if (
      cells.length !== 4 ||
      !cells.slice(1).every((x) => valid.test(x)) ||
      !/^\d{1,3}$/.test(count) ||
      +count < 1 ||
      schedule.length + Number(count) > 600
    )
      throw new Error("invalid instalment");
    for (let i = 0; i < Number(count); i++)
      schedule.push({ month: schedule.length + 1, principal, interest, fee });
  }
  return { borrowed: amount, schedule };
}
