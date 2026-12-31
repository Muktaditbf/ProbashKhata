import { useEffect, useState } from "react";
import { Globe2 } from "lucide-react";
import { toDigits } from "./source";

type Country = {
  code: string;
  en: string;
  bn: string;
  currency: string;
  guidance?: [string, string, string][];
  placements?: Record<string, number>;
  remittances?: Record<string, number>;
  survey?: { cost: number; monthlyEarnings: number; costRatio: number };
  thresholds?: Record<string, number>;
};
type Catalogue = {
  countries: Country[];
  sources: Record<string, [string, string]>;
  checked: string;
};

export function useCatalogue() {
  const [data, set] = useState<Catalogue | null | undefined>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fetch("/api/destinations", { method: "GET", headers: {} })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return {
    data,
    reload: () => {
      set(undefined);
      retry((a) => a + 1);
    },
  };
}

function WageCheck({ country, en }: { country: Country; en: boolean }) {
  const [metric, select] = useState("");
  const [text, update] = useState("");
  const t = (bn: string, eg: string) => (en ? eg : bn);
  const labels: Record<string, string> = {
    basic: t("মাসিক মূল বেতন", "Monthly basic pay"),
    housing: t(
      "উপযুক্ত বাসস্থান না পেলে মাসিক ভাতা",
      "Monthly allowance if adequate housing is absent",
    ),
    food: t(
      "খাবার না পেলে মাসিক ভাতা",
      "Monthly allowance if meals are absent",
    ),
    ntsFixed: t(
      "শুধু এনটিএস তালিকায় নির্ধারিত মাসিক বেতন",
      "Fixed monthly pay on the NTS Occupation List route only",
    ),
    hourly: t("ঘণ্টাপ্রতি মজুরি", "Hourly pay"),
    daily4: t("দৈনিক মজুরি · সপ্তাহে ৪ দিন", "Daily pay · 4 days/week"),
    daily5: t("দৈনিক মজুরি · সপ্তাহে ৫ দিন", "Daily pay · 5 days/week"),
    daily6: t("দৈনিক মজুরি · সপ্তাহে ৬ দিন", "Daily pay · 6 days/week"),
  };
  if (!country.thresholds) return null;
  const floor = country.thresholds[metric];
  const shortfall = Math.round(floor * 100) - Math.round(Number(text) * 100);
  const fmt = (amount: number) =>
    country.currency + " " + amount.toLocaleString(en ? "en" : "bn");
  return (
    <details className="wage">
      <summary>
        {t(
          "শর্ত প্রযোজ্য হলে অঙ্ক মিলিয়ে দেখুন",
          "Compare pay if the conditions apply",
        )}
      </summary>
      <label className="field">
        {t(
          "উপরের শর্ত পড়ে একই ধরনের অঙ্ক বাছুন",
          "Read the conditions above and confirm the pay basis",
        )}
        <select
          value={metric}
          onChange={(e) => {
            select(e.target.value);
            update("");
          }}
        >
          <option value="">{t("নিশ্চিত নই", "Unsure")}</option>
          {Object.keys(country.thresholds).map((k) => (
            <option key={k} value={k}>
              {labels[k]}
            </option>
          ))}
        </select>
      </label>
      {floor && (
        <>
          <label className="field">
            {t("চুক্তির অঙ্ক", "Contract amount")} ({country.currency})
            <input
              inputMode="decimal"
              value={text}
              onChange={(e) => {
                const v = toDigits(e.target.value);
                if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) update(v);
              }}
            />
          </label>
          <div aria-live="polite">
            {t("নির্বাচিত ন্যূনতম অঙ্ক", "Selected minimum")} {fmt(floor)}
            {/^\d+(\.\d{1,2})?$/.test(text) && (
              <strong>
                {shortfall > 0
                  ? t(" · ঘাটতি ", " · Shortfall ") + fmt(shortfall / 100)
                  : t(" · এই অঙ্কে ঘাটতি নেই", " · No shortfall on this figure")}
              </strong>
            )}
          </div>
        </>
      )}
    </details>
  );
}

export default function Destinations({
  en,
  guide,
  code,
}: {
  en: boolean;
  guide: ReturnType<typeof useCatalogue>;
  code?: string;
}) {
  const { data, reload } = guide;
  const [chosen, choose] = useState("");
  const t = (bn: string, eg: string) => (en ? eg : bn);
  const n = (v: number) =>
    v.toLocaleString(en ? "en-US" : "bn-BD", { maximumFractionDigits: 2 });
  const name = (c: Country) => (en ? c.en : c.bn);
  const c = data?.countries.find((item) => item.code === (code || chosen));
  function source(id: string) {
    const [title, url] = data!.sources[id];
    return (
      <a key={id} target="_blank" rel="noreferrer" href={url}>
        {title} ↗
      </a>
    );
  }
  function timeline(
    values: Record<string, number>,
    label: string,
    sources: string[],
  ) {
    return (
      <details>
        <summary>{label}</summary>
        <dl>
          {Object.keys(values)
            .sort()
            .reverse()
            .map((k) => (
              <div key={k}>
                <dt>
                  {k === "2026-H1"
                    ? t("জানুয়ারি–জুন ২০২৬ (আংশিক)", "Jan–Jun 2026 (partial)")
                    : k}
                </dt>
                <dd>{n(values[k])}</dd>
              </div>
            ))}
        </dl>
        {sources.map(source)}
      </details>
    );
  }
  return (
    <section className="card destinations">
      <div className="dest-head">
        <Globe2 aria-hidden="true" />
        <strong>{t("গন্তব্যের তথ্য", "Destination guide")}</strong>
        {code && c ? (
          <strong>
            {name(c)} · {c.currency}
          </strong>
        ) : (
          data && (
            <select
              aria-label={t("গন্তব্য", "Destination")}
              value={chosen}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{t("দেশ বাছুন", "Choose a country")}</option>
              {data.countries.map((item) => (
                <option key={item.code} value={item.code}>
                  {name(item)} · {item.currency}
                </option>
              ))}
            </select>
          )
        )}
      </div>
      {data === null && (
        <button type="button" onClick={reload}>
          {t("তথ্য আসেনি। আবার চেষ্টা করুন", "Guide unavailable. Retry")}
        </button>
      )}
      {data && c && (
        <div key={c.code}>
          <small>
            {t("তথ্য সংগ্রহ", "Sources reviewed")} {data.checked} ·{" "}
            {t(
              "এগুলো দিয়ে চাকরির সত্যতা বা আপনার আয় নিশ্চিত করা যায় না।",
              "These figures cannot verify a job or predict your income.",
            )}
          </small>
          {c.guidance?.map(([id, eg, bn]) => (
            <p key={id}>
              {t(bn, eg)} {source(id)}
            </p>
          ))}
          <WageCheck country={c} en={en} />
          {c.placements &&
            timeline(
              c.placements,
              t(
                "বাংলাদেশ থেকে বিদেশে কর্মসংস্থান · জন",
                "Overseas placements from Bangladesh · people",
              ),
              c.placements["2026-H1"] !== undefined
                ? ["bmet", "employment"]
                : ["bmet"],
            )}
          {c.remittances &&
            timeline(
              c.remittances,
              t(
                "বাংলাদেশে মোট রেমিট্যান্স · অর্থবছর · মিলিয়ন USD",
                "Total remittances to Bangladesh · fiscal year · million USD",
              ),
              ["transfers"],
            )}
          {c.survey && (
            <details>
              <summary>
                {t("২০২০ সালের অভিবাসন ব্যয় জরিপ", "2020 migration cost survey")}
              </summary>
              <p>
                {t("গড় নিয়োগ ব্যয়", "Mean recruitment cost")} ৳{n(c.survey.cost)}{" "}
                · {t("মাসিক গড় আয়", "Mean monthly earnings")} ৳
                {n(c.survey.monthlyEarnings)} ·{" "}
                {t("ব্যয় ও আয়ের অনুপাত", "Cost / earnings")}{" "}
                {n(c.survey.costRatio)} {t("মাস", "months")}
              </p>
              <small>
                {t(
                  "ঐতিহাসিক তথ্য। বর্তমান ফি, বেতন বা সঞ্চয় থেকে খরচ ওঠার সময় বোঝায় না।",
                  "Historical only. Current fees, wages and payback from savings may differ.",
                )}
              </small>
              {source("costs")}
            </details>
          )}
        </div>
      )}
    </section>
  );
}
