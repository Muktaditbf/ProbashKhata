import { useState } from "react";
type Fields = Record<
  string,
  { value: number; currency: string | null; quote: string; page: number }
>;
type Preview = { fields: Fields; invalid: string[] };
export default function Payslip({
  en,
  text,
  update,
  apply,
  api,
  contractPay,
}: {
  en: boolean;
  text: string;
  update: (s: string) => void;
  apply: (s: { base: string; cut: string; additional: string }) => void;
  api: (path: string, data: object) => Promise<any>;
  contractPay: { currency: string; amount: number } | null;
}) {
  const t = (bn: string, eg: string) => (en ? eg : bn);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(false);
  const [checked, check] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  function reset() {
    setErr(false);
    setPreview(null);
    check(false);
    setPages([]);
  }
  async function parse(file?: File) {
    reset();
    setBusy(true);
    try {
      if (file && file.size > 12582912) throw Error();
      const raw = file ? await api("read", file) : null;
      const source = raw?.pages ?? [text];
      if (raw) update(raw.text);
      setPages(source);
      setPreview(await api("payslip", { pages: source }));
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }
  const complete =
    preview &&
    preview.invalid.length === 0 &&
    ["basic", "net", "deductions", "allowance", "overtime"].every(
      // A slip without a currency is read in the contract's own.
      (k) => preview.fields[k] && [null, contractPay?.currency ?? preview.fields.basic?.currency].includes(preview.fields[k].currency),
    );
  async function confirm() {
    if (!contractPay || !checked || !complete) return;
    setBusy(true);
    try {
      const result = await api("payslip", {
        pages,
        check: {
          confirmed: true,
          same_job: true,
          full_month: true,
          no_absence: true,
          monthly_basic: contractPay.amount,
          currency: contractPay.currency,
        },
      });
      if (result.comparison?.change == null) throw Error();
      const f: Fields = result.fields;
      apply({
        base: String(f.basic.value),
        cut: String(f.deductions.value),
        additional: (f.allowance.value + f.overtime.value + (f.bonus?.value ?? 0)).toFixed(2),
      });
      reset();
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="import">
      <summary>{t("স্লিপ থেকে অঙ্ক নিন", "Import payslip figures")}</summary>
      <fieldset disabled={busy}>
        <label className="field">
          {t("স্লিপের ছবি বা পিডিএফ", "Payslip image or PDF")}
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) parse(f);
              e.target.value = "";
            }}
          />
        </label>
        <label className="field">
          {t(
            "প্রতি লাইনে একটি খাত ও অঙ্ক লিখুন।",
            "Write one labelled amount per line.",
          )}
          <textarea
            rows={6}
            value={text}
            maxLength={16000}
            placeholder={
              "Basic salary: USD 280\nOvertime: USD 0\nAllowance: USD 0\nDeductions: USD 20\nNet pay: USD 260"
            }
            onChange={(e) => {
              reset();
              update(e.target.value);
            }}
          />
        </label>
        <button onClick={() => parse()} disabled={!text.trim()}>
          {t("অঙ্ক দেখুন", "Preview figures")}
        </button>
        {preview && (
          <>
            {Object.entries(preview.fields).map(([key, f]) => (
              <p key={key}>
                {pages.length > 1 && t("পৃষ্ঠা ", "Page ")}
                {pages.length > 1 && f.page + " · "}
                {f.quote}
              </p>
            ))}
            {!complete ? (
              <p>
                {t(
                  "পাঁচটি খাতের প্রতিটি একবার, চুক্তির মুদ্রায় দিন।",
                  "Enter each of the five amounts once, in the contract's currency.",
                )}
              </p>
            ) : !contractPay ? (
              <p>
                {t(
                  "আগে একই কাজের চুক্তির মূল বেতন যাচাই করুন।",
                  "Check a contract with monthly basic pay first.",
                )}
              </p>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => check(e.target.checked)}
                  />
                  {t(
                    "একই কাজ ও কর্মীর পূর্ণ মাস, কোনো অনুপস্থিতি নেই। অঙ্কগুলো মিলিয়েছি।",
                    "Same worker and job, full month, no absence. I checked the amounts.",
                  )}
                </label>
                <button
                  className="button"
                  disabled={!checked}
                  onClick={confirm}
                >
                  {t("অঙ্ক বসান", "Use confirmed figures")}
                </button>
              </>
            )}
          </>
        )}
      </fieldset>
      <div role="status">
        {busy
          ? t("অপেক্ষা করুন…", "Please wait…")
          : err
            ? t(
                "ফাইল, অঙ্ক ও মোট মিলিয়ে দেখুন।",
                "Check the file, figures and net total.",
              )
            : ""}
      </div>
    </details>
  );
}
