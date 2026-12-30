import { useEffect, useRef, useState, type ReactNode } from "react";
import { evenLines, readEven } from "./schedule.js";

/** Two plain questions that write the same schedule text the case stores. */
export default function EvenLoan({
  borrowed,
  loan,
  change,
  field,
  t,
}: {
  borrowed: string;
  loan: string;
  change: (lines: string) => void;
  field: (
    label: string,
    value: string,
    onChange: (x: string) => void,
  ) => ReactNode;
  t: (bn: string, en: string) => string;
}) {
  const [even, setEven] = useState({ pay: "", count: "" });
  const written = useRef("");
  // Text typed or saved elsewhere keeps its own interest and fee split.
  const ours = useRef(false);
  function update(next: typeof even) {
    setEven(next);
    ours.current = true;
    written.current = evenLines(borrowed, next.pay, next.count);
    change(written.current);
  }
  useEffect(() => {
    if (loan === written.current) return;
    written.current = loan;
    ours.current = false;
    setEven(readEven(loan));
  }, [loan]);
  useEffect(() => {
    if (ours.current && even.pay && even.count) update(even);
  }, [borrowed]);
  const failed = even.pay && even.count && !loan;
  return (
    <>
      {field(t("মাসে কিস্তি (৳)", "Monthly instalment (৳)"), even.pay, (pay) =>
        update({ ...even, pay }),
      )}
      {field(
        t("মোট কয়টি কিস্তি", "Number of instalments"),
        even.count,
        (count) => update({ ...even, count }),
      )}
      {failed && (
        <p role="status">
          {t(
            "সব কিস্তি মিলিয়ে ঋণ শোধ হয় না। টাকা ও সংখ্যা আবার দেখুন।",
            "These instalments do not repay the loan. Check the amount and number.",
          )}
        </p>
      )}
    </>
  );
}
