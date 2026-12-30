const MAX_MONTHS = 600;

/**
 * Turns equal instalments into the month-by-month rows the API needs. What is
 * paid above the loan is reported as charges. No interest rate is assumed.
 * @param {number} borrowed
 * @param {number} instalment
 * @param {number} count
 * @param {number} first month of the first instalment, starting at 1
 * @returns {{ month: number, principal: number, interest: number, fee: number }[] | null}
 */
export function evenSchedule(borrowed, instalment, count, first) {
  // Work in whole poisha so the principal adds up exactly.
  const loan = Math.round(borrowed * 100);
  const pay = Math.round(instalment * 100);
  const exact = [borrowed * 100 - loan, instalment * 100 - pay].every(
    (gap) => Math.abs(gap) < 0.001,
  );
  if (
    !exact ||
    !Number.isInteger(count) ||
    !Number.isInteger(first) ||
    loan <= 0 ||
    count < 1 ||
    first < 1 ||
    first - 1 + count > MAX_MONTHS ||
    pay * count < loan
  )
    return null;
  const base = Math.floor(loan / count);
  const spare = loan - base * count;
  return Array.from({ length: first - 1 + count }, (_, i) => {
    const paying = i - (first - 1);
    const principal = paying < 0 ? 0 : base + (paying < spare ? 1 : 0);
    return {
      month: i + 1,
      principal: principal / 100,
      interest: paying < 0 ? 0 : (pay - principal) / 100,
      fee: 0,
    };
  });
}
