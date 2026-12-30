import type { ReactNode } from "react";
import { evenSchedule } from "./loan.js";

export type LoanInput = {
  borrowed: string;
  instalment: string;
  count: string;
  first: string;
};
export const noLoan: LoanInput = {
  borrowed: "",
  instalment: "",
  count: "",
  first: "1",
};
export type LoanResult = {
  interest: number;
  fees: number;
  remaining_due: number;
  flow: { month: number; payment: number; available: number; cash: number }[];
};
type Say = (bn: string, eng: string) => string;

/** Returns rows for the API, or the reason they cannot be made. */
export function loanSchedule(x: LoanInput, cost: string) {
  if (Object.values(x).some((v) => !v)) return "missing";
  if (+x.borrowed > +cost) return "above-cost";
  const rows = evenSchedule(+x.borrowed, +x.instalment, +x.count, +x.first);
  return rows || "not-repaid";
}

export function LoanFields(props: {
  value: LoanInput | null;
  change: (x: LoanInput | null) => void;
  field: (
    label: string,
    value: string,
    onChange: (x: string) => void,
  ) => ReactNode;
  t: Say;
}) {
  const { value, change, field, t } = props;
  const labels: Record<keyof LoanInput, string> = {
    borrowed: t("মোট ঋণ (৳)", "Amount borrowed (৳)"),
    instalment: t("মাসে কিস্তি (৳)", "Monthly instalment (৳)"),
    count: t("মোট কয়টি কিস্তি", "Number of instalments"),
    first: t("কোন মাসে প্রথম কিস্তি", "Month of first instalment"),
  };
  return (
    <fieldset>
      <label>
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => change(e.target.checked ? noLoan : null)}
        />
        {t("এই খরচের জন্য ঋণ নিয়েছি", "I borrowed money for this cost")}
      </label>
      {value && (
        <>
          <div className="grid loan">
            {(Object.keys(labels) as (keyof LoanInput)[]).map((k) => (
              <div key={k}>
                {field(labels[k], value[k], (v) =>
                  change({ ...value, [k]: v }),
                )}
              </div>
            ))}
          </div>
          <small>
            {t(
              "যাওয়ার মাস ধরে ১ থেকে গুনুন। ঋণের টাকা যাওয়ার মোট খরচের মধ্যেই ধরুন। প্রতি মাসে সমান কিস্তি হলে এই হিসাব চলবে।",
              "Count from 1, your first month abroad. The loan must already be part of the migration cost. This works for equal monthly instalments.",
            )}
          </small>
        </>
      )}
    </fieldset>
  );
}

export function LoanSummary(props: {
  result: LoanResult;
  t: Say;
  n: (v: number) => string;
  tk: (v: number) => string;
}) {
  const { result, t, n, tk } = props;
  const worst = Math.min(...result.flow.map((m) => m.available));
  return (
    <>
      <p>
        {t("ঋণের জন্য বাড়তি দিতে হবে", "Extra paid because of the loan")}{" "}
        {tk(result.interest + result.fees)}
      </p>
      {worst < 0 && (
        <p>
          <strong>
            {t(
              `কিস্তির মাসে ${tk(-worst)} পর্যন্ত কম পড়বে।`,
              `You could be short by up to ${tk(-worst)} in an instalment month.`,
            )}
          </strong>
        </p>
      )}
      {result.remaining_due > 0 && (
        <p>
          <strong>
            {t(
              `চুক্তি শেষ হওয়ার পরও ${tk(result.remaining_due)} কিস্তি বাকি থাকবে।`,
              `${tk(result.remaining_due)} of instalments remain after the contract ends.`,
            )}
          </strong>
        </p>
      )}
      <details>
        <summary>
          {t("মাসে মাসে হিসাব (টাকায়)", "Month by month (BDT)")}
        </summary>
        <div className="scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("মাস", "Month")}</th>
                <th scope="col">{t("কিস্তি", "Instalment")}</th>
                <th scope="col">{t("মাসে থাকে", "Left that month")}</th>
                <th scope="col">
                  {t("খরচ বাদে মোট", "Running total after costs")}
                </th>
              </tr>
            </thead>
            <tbody>
              {result.flow.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{n(m.month)}</th>
                  <td>{n(m.payment)}</td>
                  <td>{n(m.available)}</td>
                  <td>{n(m.cash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
