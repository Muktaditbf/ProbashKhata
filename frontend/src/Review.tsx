import { useState } from "react";

type Translator = (bn: string, en: string) => string;
export type Terms = Record<
  string,
  { status: string; offer: string[]; contract: string[] }
>;
export type Quality = {
  page: number;
  method: string;
  review: { word: string; score: number }[];
}[];

export function ReadQuality({
  quality,
  t,
}: {
  quality?: Quality;
  t: Translator;
}) {
  if (!quality?.some((x) => x.method === "ocr")) return null;
  return (
    <div className="info">
      {t(
        "ছবির লেখা মিলিয়ে নিন। বিশেষ করে নাম ও অঙ্ক।",
        "Check the scan against the original, especially names and amounts.",
      )}
      {quality
        // Stray marks and letters are not words anyone can check.
        .map((x) => ({ page: x.page, words: x.review.map((y) => y.word).filter((y) => /[\p{L}\p{M}\d]{3}/u.test(y)).slice(0, 8) }))
        .filter((x) => x.words.length)
        .map((row) => (
          <p key={row.page}>
            {t("পৃষ্ঠা ", "Page ")}
            {row.page} · {t("কম স্পষ্ট শব্দ", "Low OCR confidence")} —{" "}
            {row.words.join(" · ")}
          </p>
        ))}
    </div>
  );
}

export function Compare({
  terms,
  counts,
  t,
  n,
}: {
  terms: Terms;
  counts: Record<string, number>;
  t: Translator;
  n: (v: number) => string;
}) {
  const headings: Record<string, string> = {
    hours: t("কর্মঘণ্টা", "Working hours"),
    months: t("মেয়াদ", "Duration"),
    food: t("খাবার", "Meals"),
    leave: t("বার্ষিক ছুটি", "Annual leave"),
    housing: t("আবাসন", "Housing"),
    overtime: t("ওভারটাইম", "Overtime"),
  };
  const labels: Record<string, string> = {
    matched: t("মিলেছে", "Matched"),
    mismatch: t("অমিল", "Different"),
    missing: t("অনুল্লিখিত", "Missing"),
    unverified: t("অনিশ্চিত", "Unverified"),
  };
  return (
    <details className="import terms">
      <summary>
        {t("অফার ও চুক্তির শর্ত", "Offer and contract terms")} ·{" "}
        {n(counts.mismatch)} {t("অমিল", "different")}
      </summary>
      <p>
        {Object.entries(counts)
          .map(([k, v]) => labels[k] + " " + n(v))
          .join(" · ")}
      </p>
      <small>
        {t(
          "এগুলো শুধু চেনা বাক্যের তুলনা। অনুল্লিখিত বা বদলে যাওয়া শর্ত লিখিতভাবে জেনে নিন।",
          "Only recognized phrases are compared. Ask for missing or changed terms in writing.",
        )}
      </small>
      {Object.entries(terms).map(([name, row]) => (
        <div className="line" key={name}>
          <b>
            {headings[name]} · {labels[row.status]}
          </b>
          <small>
            {t("অফার", "Offer")} — {row.offer.join(" / ") || "—"}
          </small>
          <small>
            {t("চুক্তি", "Contract")} — {row.contract.join(" / ") || "—"}
          </small>
        </div>
      ))}
    </details>
  );
}

type ReceiptResult = {
  fields: Record<string, { page: number; quote: string; value: string }>;
  invalid: string[];
};
export function ReceiptImport({
  t,
  apply,
  api,
}: {
  t: Translator;
  apply: (title: string, amount: string) => void;
  api: (path: string, data: object) => Promise<any>;
}) {
  const [text, setText] = useState(""),
    [result, setResult] = useState<ReceiptResult | null>(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    [quality, setQuality] = useState<Quality>([]);
  async function preview(file?: File) {
    setBusy(true);
    setFailed(false);
    setResult(null);
    setQuality([]);
    try {
      if (file && file.size > 12582912) throw Error();
      const doc = file ? await api("read", file) : null;
      if (doc) {
        setText(doc.text);
        setQuality(doc.quality);
      }
      setResult(await api("receipt", { pages: doc?.pages ?? [text] }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const f = result?.fields;
  return (
    <details className="import">
      <summary>{t("রসিদ থেকে তথ্য নিন", "Read a receipt")}</summary>
      <fieldset disabled={busy}>
        <label className="field">
          {t("রসিদের ছবি বা পিডিএফ", "Receipt image or PDF")}
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) preview(file);
              e.target.value = "";
            }}
          />
        </label>
        <ReadQuality quality={quality} t={t} />
        <label className="field">
          {t("রসিদের লেখা", "Receipt text")}
          <textarea
            rows={4}
            value={text}
            maxLength={16000}
            placeholder={
              "Date: 31/12/2026\nPurpose: Medical\nRecipient: Clinic\nAmount paid: BDT 10000"
            }
            onChange={(e) => {
              setText(e.target.value);
              setQuality([]);
              setResult(null);
              setFailed(false);
            }}
          />
        </label>
        <button onClick={() => preview()} disabled={!text.trim()}>
          {t("তথ্য দেখুন", "Preview receipt")}
        </button>
        {f &&
          Object.entries(f).map(([key, item]) => (
            <p key={key}>
              {t("পৃষ্ঠা ", "Page ")}
              {item.page} · {item.quote}
            </p>
          ))}
        {f?.amount && (
          <>
            <small>
              {t(
                "আপনি সত্যিই দিয়ে থাকলে তথ্য মিলিয়ে নিচে যোগ করুন।",
                "Only add this payment after verifying that you paid it.",
              )}
            </small>
            <button
              className="button"
              onClick={() => {
                apply(
                  [f.date, f.purpose, f.recipient]
                    .filter(Boolean)
                    .map((x) => x.value)
                    .join(" · "),
                  f.amount.value,
                );
                setResult(null);
                setText("");
                setQuality([]);
              }}
            >
              {t("ফর্ম পূরণ করুন", "Fill payment form")}
            </button>
          </>
        )}
        <div role="status">
          {busy
            ? t("পড়ছি…", "Reading…")
            : failed || (result && (!f?.amount || result.invalid.length))
              ? t(
                  "অস্পষ্ট বা একাধিক তথ্য বাদ গেছে। টাকার অঙ্কসহ যাচাই করে লিখুন।",
                  "Ambiguous fields were omitted. Check the amount and enter missing details manually.",
                )
              : ""}
        </div>
      </fieldset>
    </details>
  );
}
