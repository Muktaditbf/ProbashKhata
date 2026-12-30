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

/** Equal instalments as schedule lines. What exceeds the loan counts as interest.
 * Returns "" when the instalments cannot repay the loan.
 * @param {string} borrowed
 * @param {string} instalment
 * @param {string} count
 */
export function evenLines(borrowed, instalment, count) {
  const money = [borrowed, instalment].map((x) => toDigits(x.trim()));
  const months = toDigits(count.trim());
  if (
    !money.every((x) => /^\d{1,10}(?:\.\d{1,2})?$/.test(x)) ||
    !/^\d{1,3}$/.test(months)
  )
    return "";
  // Whole poisha keep the principal exact.
  const [loan, pay] = money.map((x) => Math.round(Number(x) * 100));
  const total = Number(months);
  if (!loan || !total || total > 600 || pay * total < loan) return "";
  const base = Math.floor(loan / total);
  const extra = loan - base * total;
  return [
    [extra, base + 1],
    [total - extra, base],
  ]
    .filter(([rows]) => rows)
    .map(([rows, part]) => `${rows} ${part / 100} ${(pay - part) / 100} 0`)
    .join("\n");
}

/** Reads back an equal schedule. Uneven or unfinished text gives empty fields.
 * @param {string} text
 */
export function readEven(text) {
  try {
    const rows = financing("1", text)?.schedule || [];
    const pays = rows.map((x) =>
      Math.round(
        (Number(x.principal) + Number(x.interest) + Number(x.fee)) * 100,
      ),
    );
    if (rows.length && pays.every((x) => x === pays[0]))
      return { pay: String(pays[0] / 100), count: String(rows.length) };
  } catch {
    // Shown in the free text field instead.
  }
  return { pay: "", count: "" };
}
