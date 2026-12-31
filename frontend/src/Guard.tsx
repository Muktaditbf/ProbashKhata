import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleHelp } from "lucide-react";
import { useCatalogue } from "./Destinations";
import { toDigits } from "./source";

type T = (bn: string, en: string) => string;
type N = (v: number) => string;
export type Need = "country" | "employer" | "job" | "pay" | "licence";
type Read = { value: string; quote: string; other: string | null; agreed: boolean };
type Found = Partial<Record<Need | "agency" | "currency", Read>>;

async function post(path: string, body: object, signal?: AbortSignal) {
  const raw = body instanceof Blob;
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": raw ? "application/octet-stream" : "application/json" },
    body: raw ? body : JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** Redraw the photo. It gets smaller, and the hidden place and phone details are dropped. */
async function lighter(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(Error("image"))), "image/jpeg", 0.88),
  );
}

/** Asks only for what the paper did not give, one thing at a time. */
export function Missing({
  needs,
  paper,
  offer,
  destination,
  save,
  t,
  n,
}: {
  needs: Need[];
  paper: File | null;
  offer: string;
  destination: string | null;
  save: (lines: string[], asked: Need[]) => void;
  t: T;
  n: N;
}) {
  // The list stays as it was when the questions began.
  const [list] = useState(needs);
  const [at, go] = useState(-1);
  const [ai, setAi] = useState<"off" | "ready" | "wait" | "failed" | Found>("off");
  const [text, type] = useState("");
  const [money, setMoney] = useState("");
  const [lines, keep] = useState<Partial<Record<Need, string>>>({});
  const [wrong, warn] = useState(false);
  const [photo, setPhoto] = useState("");
  const { data } = useCatalogue();
  const head = useRef<HTMLHeadingElement>(null);
  const stop = useRef<AbortController>(undefined);
  const canRead = !!paper || offer.trim().length >= 40;
  useEffect(() => {
    if (canRead)
      fetch("/api/voice")
        .then((r) => r.json())
        .then((x) => x.on && setAi((old) => (old === "off" ? "ready" : old)))
        .catch(() => {});
    return () => stop.current?.abort();
  }, []);
  useEffect(() => {
    if (!paper || paper.type === "application/pdf") return;
    const url = URL.createObjectURL(paper);
    setPhoto(url);
    return () => URL.revokeObjectURL(url);
  }, [paper]);
  const names: Record<Need, string> = {
    country: t("দেশ", "country"),
    employer: t("কোম্পানি", "company"),
    job: t("কাজ", "job"),
    pay: t("বেতন", "pay"),
    licence: t("এজেন্সির লাইসেন্স", "agency licence"),
  };
  const ask: Record<Need, [string, string]> = {
    country: [t("কোন দেশে কাজ?", "Which country?"), t("দেশ", "Country")],
    employer: [t("কোম্পানির নাম কী?", "What is the company's name?"), t("কাগজে যেমন লেখা", "As written on the paper")],
    job: [t("কী কাজ?", "What is the job?"), t("কাজের নাম", "Job title")],
    pay: [t("মাসে মূল বেতন কত?", "What is the basic monthly pay?"), t("ওভারটাইম বাদে", "Without overtime")],
    licence: [t("এজেন্সির লাইসেন্স নম্বর কত?", "What is the agency's licence number?"), t("আরএল (RL) নম্বর", "RL number")],
  };
  const found = typeof ai === "object" ? ai : null;
  const need = list[at];
  const hint = need && found?.[need];
  const countries = data?.countries ?? [];
  const place = countries.find((c) => (lines.country ? lines.country.endsWith(": " + c.en) : c.code === destination));
  // Two readings that differ are doubt, so the number is left for the person to read.
  const filled = (next: Need, from = found) => {
    const hit = from?.[next];
    if (!hit || (next === "pay" && !hit.agreed)) return "";
    if (next !== "country") return hit.value;
    return countries.find((c) => c.en.toLowerCase() === hit.value.toLowerCase())?.en ?? "";
  };
  function open(i: number, from = found) {
    go(i);
    warn(false);
    type(filled(list[i], from));
    setMoney("");
    setTimeout(() => head.current?.focus(), 0);
  }
  async function readIt() {
    setAi("wait");
    stop.current = new AbortController();
    try {
      const body = paper ? await lighter(paper) : { offer };
      const got: Found = (await post(paper ? "assist" : "assist/text", body, stop.current.signal)).found;
      setAi(got);
      open(0, got);
    } catch {
      if (!stop.current.signal.aborted) setAi("failed");
    }
  }
  const unit = money || found?.currency?.value || place?.currency || "USD";
  const units = [...new Set([unit, place?.currency, "USD", "SAR", "QAR", "AED", "MYR", "SGD"].filter(Boolean))] as string[];
  function next(value?: string) {
    const all = { ...lines };
    delete all[need];
    if (value !== undefined) {
      const clean = need === "pay" || need === "licence" ? toDigits(value).replace(/[^\d.]/g, "") : value.replace(/\s+/g, " ").trim();
      if (!clean || (need !== "country" && need !== "employer" && need !== "job" && !(+clean > 0))) return warn(true);
      all[need] = {
        country: "Country: " + clean,
        employer: "Employer: " + clean,
        job: "Position: " + clean,
        pay: `Confirmed pay: monthly basic salary ${unit} ${clean}`,
        licence: "RL " + clean,
      }[need];
    }
    keep(all);
    if (at + 1 < list.length) return open(at + 1);
    save(Object.values(all), list);
  }
  if (at < 0)
    return (
      <section className="card missing">
        <h3>
          {t(`${n(list.length)}টি তথ্য কাগজে পাইনি`, `${list.length} ${list.length > 1 ? "facts were" : "fact was"} not found on the paper`)}
        </h3>
        <p>{list.map((x) => names[x]).join(", ")}</p>
        {ai === "wait" ? (
          <div role="status">
            <p>{t("এআই কাগজ পড়ছে। আধা মিনিট লাগতে পারে।", "AI is reading the paper. It can take half a minute.")}</p>
            <div className="track">
              <i />
            </div>
          </div>
        ) : (
          <>
            {ai === "failed" && (
              <p className="note wait" role="alert">
                {t("এআই এখন পড়তে পারছে না। নিজে লিখে দিন।", "AI cannot read it right now. Please type it.")}
              </p>
            )}
            {ai === "ready" && (
              <small>
                {paper
                  ? t(
                      "এআই দিয়ে পড়লে কাগজের ছবি গুগলের কাছে যায়, গুগল তা রাখতে পারে। পাসপোর্ট বা এনআইডি থাকলে দেবেন না।",
                      "To read it with AI, the photo goes to Google, which may keep it. Do not send a passport or ID card.",
                    )
                  : t(
                      "এআই দিয়ে পড়লে লেখাটা গুগলের কাছে যায়, গুগল তা রাখতে পারে। ফোন ও পাসপোর্ট নম্বর আমরা আগে মুছে দিই।",
                      "To read it with AI, the text goes to Google, which may keep it. We remove phone and passport numbers first.",
                    )}
              </small>
            )}
            <div className="row">
              {ai === "ready" && (
                <button className="button primary" onClick={readIt}>
                  {t("এআই দিয়ে খুঁজুন", "Find with AI")}
                </button>
              )}
              <button className={"button" + (ai === "ready" ? "" : " primary")} onClick={() => open(0)}>
                {t("নিজে লিখে দিই", "Type it myself")}
              </button>
            </div>
          </>
        )}
      </section>
    );
  return (
    <form
      className="card missing"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        next(text);
      }}
    >
      <small>{t(`প্রশ্ন ${n(at + 1)}/${n(list.length)}`, `Question ${at + 1} of ${list.length}`)}</small>
      <h3 ref={head} tabIndex={-1}>
        {ask[need][0]}
      </h3>
      {found && (
        <p className={"note " + (hint?.agreed ? "nil" : "wait")}>
          {!hint
            ? t("এআই-ও এটা পায়নি।", "AI could not find it either.")
            : need === "pay" && !hint.agreed
              ? t("এআই বেতনের অঙ্ক নিশ্চিত পড়তে পারেনি। কাগজ দেখে লিখুন।", "AI could not read the pay with certainty. Look at the paper and type it.")
              : t(`এআই পড়েছে “${hint.quote}”। কাগজের সঙ্গে মিলিয়ে নিন।`, `AI read “${hint.quote}”. Check it against the paper.`)}
        </p>
      )}
      {photo && (
        <a href={photo} target="_blank" rel="noreferrer" className="shot">
          <img src={photo} alt={t("আপনার কাগজের ছবি, বড় করে দেখতে চাপুন", "Your paper. Press to enlarge")} />
        </a>
      )}
      {need === "country" ? (
        <label className="field">
          {ask.country[1]}
          <select value={text} onChange={(e) => type(e.target.value)} aria-invalid={wrong}>
            <option value="">{t("বেছে নিন", "Choose")}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.en}>
                {t(c.bn, c.en)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="pair">
          <label className="field">
            {ask[need][1]}
            <input
              value={text}
              maxLength={80}
              autoComplete="off"
              inputMode={need === "pay" ? "decimal" : need === "licence" ? "numeric" : "text"}
              aria-invalid={wrong}
              onChange={(e) => {
                type(e.target.value);
                warn(false);
              }}
            />
          </label>
          {need === "pay" && (
            <label className="field">
              {t("মুদ্রা", "Currency")}
              <select value={unit} onChange={(e) => setMoney(e.target.value)}>
                {units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {wrong && (
        <p className="note bad" role="alert">
          {t("লিখে দিন। না জানলে “জানি না” চাপুন।", "Please fill this in, or press “I don't know”.")}
        </p>
      )}
      <div className="row">
        <button className="button primary" type="submit">
          {t("ঠিক আছে", "This is right")}
        </button>
        <button className="button" type="button" onClick={() => next()}>
          {t("জানি না", "I don't know")}
        </button>
        {at > 0 && (
          <button className="text" type="button" onClick={() => open(at - 1)}>
            {t("আগেরটা", "Back")}
          </button>
        )}
      </div>
    </form>
  );
}

type Seen = { kind: "phone" | "agency"; name: string; people: number; backed: number; licences: number; mine: boolean; reasons: string[] };
export type Signs = {
  on: boolean;
  flags: { kind: string; quote: string }[];
  seen: Seen[];
  licence: string | null;
  level: "strong" | "some" | "none";
};
type Story = { url: string; title: string; source: string; date: string; label: string };
type News = { state: string; results: { name: string; agency: boolean; state: string; stories: Story[] }[] };
const reasons: [string, string, string][] = [
  ["cash_now", "আগেই নগদ টাকা চেয়েছে", "Asked for cash first"],
  ["no_receipt", "রসিদ দেয়নি", "Gave no receipt"],
  ["no_job", "টাকা নিয়ে কাজ দেয়নি", "Took money, gave no job"],
  ["pay_changed", "বেতন বা কাজ বদলে দিয়েছে", "Changed the pay or job"],
  ["passport", "পাসপোর্ট আটকে রেখেছে", "Kept a passport"],
  ["no_refund", "টাকা ফেরত দেয়নি", "Refused a refund"],
  ["threat", "ভয় দেখিয়েছে", "Made threats"],
];

/** Warning signs, other people's reports and public news about the names on this paper. */
export function Watch({
  offer,
  sample,
  heard,
  t,
  n,
}: {
  offer: string;
  sample: boolean;
  heard: (level: Signs["level"]) => void;
  t: T;
  n: N;
}) {
  const [signs, set] = useState<Signs | "wait" | "failed">("wait");
  const [news, setNews] = useState<News | "wait" | null>("wait");
  const [phone, setPhone] = useState("");
  const [asked, setAsked] = useState("");
  const [form, show] = useState(false);
  const [picked, pick] = useState<string[]>([]);
  const [note, say] = useState<[string, string, boolean] | null>(null);
  const [busy, work] = useState(false);
  function take(x: Signs) {
    set(x);
    heard(x.level);
  }
  useEffect(() => {
    const stop = new AbortController();
    post("watch", { offer }, stop.signal).then(take, () => stop.signal.aborted || set("failed"));
    post("news", { offer }, stop.signal).then(setNews, () => stop.signal.aborted || setNews(null));
    return () => stop.abort();
  }, []);
  async function send(path: string, extra: object, done?: [string, string]) {
    work(true);
    say(null);
    try {
      take(await post(path, { offer, phone: asked, ...extra }));
      if (done) {
        say([...done, true]);
        show(false);
      }
      return true;
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      say(
        code === "422"
          ? ["মোবাইল নম্বরটি ১১ সংখ্যার হতে হবে, যেমন 01700000000।", "Use an 11-digit mobile number, such as 01700000000.", false]
          : code === "429"
            ? ["অনেকবার চেষ্টা হয়েছে। পরে আবার করুন।", "Too many tries. Please try again later.", false]
            : ["এখন কাজ হচ্ছে না। একটু পরে আবার চেষ্টা করুন।", "This is not working right now. Try again shortly.", false],
      );
    } finally {
      work(false);
    }
  }
  if (signs === "wait")
    return (
      <section className="card watch" role="status">
        <p>{t("দালাল ও এজেন্সির খোঁজ নিচ্ছি…", "Looking up the broker and agency…")}</p>
      </section>
    );
  if (signs === "failed") return null;
  const words: Record<string, string> = {
    cash_now: t("এখনই টাকা চাইছে", "Wants money right now"),
    no_receipt: t("রসিদ দিতে চাইছে না", "Avoids giving a receipt"),
    wallet: t("বিকাশ বা নগদে টাকা চাইছে", "Wants money by mobile wallet"),
    pay_first: t("চাকরির আগে টাকা চাইছে", "Asks for money before the job"),
    no_interview: t("ইন্টারভিউ ছাড়াই চাকরির কথা বলছে", "Offers a job without an interview"),
    guarantee: t("নিশ্চিত ভিসা বা চাকরির কথা বলছে", "Promises a guaranteed visa or job"),
    visit_visa: t("ভিজিট বা ফ্রি ভিসার কথা বলছে", "Talks of a visit or free visa"),
    secret: t("কাউকে বলতে মানা করছে", "Tells you to keep it secret"),
    passport: t("পাসপোর্ট রেখে দিতে চাইছে", "Wants to hold your passport"),
  };
  const licences: Record<string, string> = {
    cancelled: t("লাইসেন্স বাতিল", "Licence cancelled"),
    suspended: t("লাইসেন্স স্থগিত", "Licence suspended"),
    expired: t("লাইসেন্সের মেয়াদ শেষ", "Licence has expired"),
    server_locked: t("লাইসেন্স লক করা", "Licence is locked"),
    unlisted: t("এই লাইসেন্স নম্বর সরকারি তালিকায় নেই", "This licence number is not on the government list"),
    conflict: t("লাইসেন্স নম্বরের সঙ্গে এজেন্সির নাম মেলে না", "The agency name does not fit its licence number"),
  };
  const labels: Record<string, string> = {
    accused: t("অভিযোগ বা মামলার খবর", "Reported case or complaint"),
    licence_action: t("লাইসেন্স বাতিল বা স্থগিতের খবর", "Reported licence action"),
    cleared: t("অভিযোগ থেকে মুক্তির খবর", "Reported as cleared"),
  };
  const number = signs.seen.find((x) => x.kind === "phone");
  const reported = signs.seen.filter((x) => x.people || x.licences > 1);
  const mine = signs.seen.some((x) => x.mine);
  const stories = news && news !== "wait" ? news.results.flatMap((r) => r.stories.map((s) => ({ ...s, name: r.name }))) : [];
  stories.sort((a, b) => Number(!labels[a.label]) - Number(!labels[b.label]));
  const story = (s: Story & { name: string }) => (
    <div className={"line" + (s.label === "accused" || s.label === "licence_action" ? " bad" : "")} key={s.url + s.name}>
      <b>{s.name} · {labels[s.label] ?? t("খবরে নাম আছে", "Named in the news")}</b>
      <a href={s.url} target="_blank" rel="noreferrer">
        {s.title} ↗
      </a>
      <small>
        {s.source} · {s.date}
      </small>
    </div>
  );
  const clear = signs.level === "none";
  return (
    <section className={"card watch " + signs.level} aria-label={t("দালাল ও এজেন্সি", "Broker and agency")}>
      <h3 aria-live="polite">
        {clear ? <CircleHelp /> : <CircleAlert />}
        {signs.level === "strong"
          ? t("প্রতারণার জোরালো লক্ষণ আছে", "Strong signs of fraud")
          : signs.level === "some"
            ? t("প্রতারণার কিছু লক্ষণ আছে", "Some signs of fraud")
            : t("প্রতারণার লক্ষণ পাইনি", "No signs of fraud found")}
      </h3>
      {clear && (
        <p>{t("তবু নিরাপদ ধরে নেবেন না। নতুন দালালের নামে রিপোর্ট না-ও থাকতে পারে।", "That does not make it safe. A new broker may have no reports yet.")}</p>
      )}
      {signs.licence && (
        <div className="line bad">
          <b>{licences[signs.licence]}</b>
        </div>
      )}
      {reported.map((x) => (
        <div className="line bad" key={x.kind}>
          <b>
            {x.people > 0 &&
              t(`${n(x.people)} জন ${x.name} নিয়ে রিপোর্ট করেছেন`, `${x.people} ${x.people > 1 ? "people" : "person"} reported ${x.name}`)}
            {x.people > 0 && x.licences > 1 && " · "}
            {x.licences > 1 && t(`একই নম্বর ${n(x.licences)}টি লাইসেন্সের নামে চলছে`, `One number used with ${x.licences} licences`)}
          </b>
          <small>
            {x.reasons.slice(0, 3).map((k) => { const r = reasons.find((y) => y[0] === k)!; return t(r[1], r[2]); }).join(", ")}
            {" · "}
            {t("ব্যবহারকারীর রিপোর্ট, আমরা প্রমাণ দেখিনি", "User reports. We have not seen proof")}
          </small>
        </div>
      ))}
      {signs.flags.map((f) => (
        <div className="line bad" key={f.kind}>
          <b>{words[f.kind]}</b>
          <small>“{f.quote}”</small>
        </div>
      ))}
      {news === "wait" && <small role="status">{t("খবরে নাম খুঁজছি…", "Searching the news…")}</small>}
      {stories.slice(0, 1).map(story)}
      {stories.length > 1 && (
        <details>
          <summary>{t(`আরও ${n(stories.length - 1)}টি খবর`, `${stories.length - 1} more in the news`)}</summary>
          {stories.slice(1).map(story)}
        </details>
      )}
      {news && news !== "wait" && !stories.length && news.results.length > 0 && (
        <small>
          {news.results.every((r) => r.state === "offline")
            ? t("খবর এখন খোঁজা যাচ্ছে না।", "The news search is not answering now.")
            : t(`খবরে ${news.results.map((r) => r.name).join(", ")} নামে কিছু পাইনি।`, `No news found for ${news.results.map((r) => r.name).join(", ")}.`)}
        </small>
      )}
      {signs.on && !sample && !number && (
        <form
          className="pair"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const value = phone.trim();
            send("watch", { phone: value || "-" }).then((ok) => ok && setAsked(value));
          }}
        >
          <label className="field">
            {t("দালালের মোবাইল নম্বর", "Broker's mobile number")}
            <input type="tel" value={phone} maxLength={20} autoComplete="off" onChange={(e) => setPhone(e.target.value)} />
          </label>
          <button className="button" disabled={busy}>
            {t("খোঁজ নিন", "Look up")}
          </button>
        </form>
      )}
      {form ? (
        <fieldset>
          <legend>
            {t("কী হয়েছে?", "What happened?")} <small>{signs.seen.map((x) => x.name).join(", ")}</small>
          </legend>
          {reasons.map(([id, bn, en]) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={picked.includes(id)}
                onChange={() => pick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])}
              />
              {t(bn, en)}
            </label>
          ))}
          <small>
            {t(
              "শুধু সত্যি ঘটনা জানান। আপনার নাম বা কাগজ রাখা হয় না। নম্বরটি গোপন কোড হিসেবে থাকে।",
              "Report only what really happened. We keep no name or paper, and the number is stored as a secret code.",
            )}
          </small>
          <div className="row">
            <button
              className="button primary"
              disabled={busy || !picked.length}
              onClick={() => send("watch/report", { reasons: picked }, ["রিপোর্ট জমা হয়েছে। অন্যরা সতর্ক হতে পারবে।", "Report saved. It will warn others."])}
            >
              {t("রিপোর্ট জমা দিন", "Send report")}
            </button>
            <button className="button" onClick={() => show(false)}>
              {t("বাদ দিন", "Cancel")}
            </button>
          </div>
        </fieldset>
      ) : (
        signs.on && !sample && signs.seen.length > 0 && (
          <div className="row">
            {mine ? (
              <button className="button" disabled={busy} onClick={() => send("watch/undo", {}, ["আপনার রিপোর্ট মুছে গেছে।", "Your report was removed."])}>
                {t("আমার রিপোর্ট মুছুন", "Remove my report")}
              </button>
            ) : (
              <button className="button" onClick={() => show(true)}>
                {t("রিপোর্ট করুন, অন্যদের বাঁচান", "Report and warn others")}
              </button>
            )}
          </div>
        )
      )}
      {note && (
        <p className={"note " + (note[2] ? "ok" : "bad")} role={note[2] ? "status" : "alert"}>
          {t(note[0], note[1])}
        </p>
      )}
    </section>
  );
}
