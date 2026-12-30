import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpenCheck,
  ArrowRight,
  Volume2,
  FileText,
  Calculator,
  BookOpen,
  ShieldCheck,
  CircleHelp,
  Mic,
  ArrowUpFromLine,
  ChevronRight,
  Trash2,
  Printer,
  X,
  PencilLine,
  ArrowLeft,
  TriangleAlert,
} from "lucide-react";
import sample from "../../shared/sample.json";
import Travel from "./Travel";
import "./style.css";

type Row = [string, string, number];
type Report = {
  rl: string;
  sample: boolean;
  license: boolean;
  company: string | null;
  status: string;
  pay: number | null;
  reference: Row | null;
  cross: Row | null;
  delta: number | null;
  contractPay: number | null;
  change: number | null;
  clauses: { kind: string; quote: string; source: string }[];
  url: string | null;
  monthly: boolean;
  contractMonthly: boolean;
};
type Entry = { amount: number; receipt: boolean; title: string };
type Summary = {
  months: number | null;
  balance: number;
  limit: number;
  left: number;
};
type Screen = "home" | "offer" | "report" | "budget" | "evidence" | "help";
async function api(path: string, data: object) {
  const file = data instanceof File;
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": file ? "application/octet-stream" : "application/json",
    },
    body: file ? data : JSON.stringify(data),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
function App() {
  const [en, setEn] = state(localStorage.lang === "en"),
    [screen, setScreen] = state<Screen>("home");
  const [offer, setOffer] = state(""),
    [contract, setContract] = state(""),
    [r, result] = state<Report | null>(null);
  const [busy, setBusy] = state(false),
    [err, error] = state(""),
    [editing, edit] = state(false);
  const [payments, pay] = state<Entry[]>([]),
    [draft, write] = state(""),
    [confirmed, confirm] = state(false);
  const [income, setIncome] = state(""),
    [calc, summary] = state<Summary | null>(null);
  const [money, setMoney] = state({
    cost: "",
    living: "",
    family: "",
    months: "",
    rate: "",
    extra: "0",
  });
  const [slip, setSlip] = state({ base: "", cut: "", additional: "" }),
    [listening, setListening] = state(false);
  const [date, setDate] = state(""),
    [amount, setAmount] = state(""),
    [rc, setRc] = state(false);
  const [selected, setSelected] = state(true);
  const t = (bn: string, eng: string) => (en ? eng : bn);
  const n = (v: number) =>
    v.toLocaleString(en ? "en-IN" : "bn-BD", { maximumFractionDigits: 2 });
  const tk = (v: number) => "৳" + n(v);
  const home = screen === "home";
  const digits = (s: string) =>
    s
      .replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c)))
      .replace(/,/g, "");
  const title = t("প্রবাসখাতা", "ProbashKhata");
  const demo = t("নমুনা তথ্য", "Sample data");
  const invalid = t(
    "তথ্যগুলো পরীক্ষা করে আবার চেষ্টা করুন।",
    "Check the values and try again.",
  );
  const hint = t(
    "এটি পরীক্ষামূলক। কেবল কাল্পনিক বা পরিচয় মুছে দেওয়া নথি দিন।",
    "Pilot only. Use fictional or anonymised documents.",
  );
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "bn";
    localStorage.lang = en ? "en" : "bn";
    document.title = title;
  }, [en]);
  function go(s: Screen) {
    window.speechSynthesis?.cancel();
    setScreen(s);
    error("");
    window.scrollTo(0, 0);
  }
  function clearDerived() {
    result(null);
    setIncome("");
    summary(null);
    write("");
    confirm(false);
  }
  function clear() {
    setOffer("");
    setContract("");
    pay([]);
    clearDerived();
    edit(false);
    setSlip({ base: "", cut: "", additional: "" });
    setMoney({
      cost: "",
      living: "",
      family: "",
      months: "",
      rate: "",
      extra: "0",
    });
    setAmount("");
    setDate("");
    setRc(false);
    go("home");
  }
  async function check(a = offer, b = contract) {
    if (!a.trim())
      return error(t("আগে অফারের লেখা দিন।", "Enter an offer first."));
    setBusy(true);
    error("");
    try {
      const x: Report = await api("check", { offer: a, contract: b });
      result(x);
      setIncome(
        String(
          (x.contractMonthly && x.contractPay) || (x.monthly && x.pay) || "",
        ),
      );
      summary(null);
      write("");
      confirm(false);
      go("report");
    } catch {
      error(
        t(
          "যাচাই করা যায়নি। সার্ভার চালু আছে কি দেখুন।",
          "Could not verify. Check the server.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function trySample() {
    if (
      (offer || payments.length || income || contract) &&
      !window.confirm(
        t("আগের কেস সরিয়ে নমুনা খুলবেন?", "Replace this case with the sample?"),
      )
    )
      return;
    clear();
    setOffer(sample.offer);
    setContract(sample.contract);
    edit(true);
    setMoney({
      cost: "480000",
      rate: "120",
      months: "24",
      living: "15000",
      family: "6000",
      extra: "0",
    });
    check(sample.offer, sample.contract);
  }
  async function loadFile(file?: File, second = false) {
    if (!file) return;
    go("offer");
    setBusy(true);
    try {
      if (file.size > 5242880) throw new Error("413");
      const res = await api("read", file);
      clearDerived();
      if (second) {
        setContract(res.text);
        edit(true);
      } else setOffer(res.text);
      error(t("নথি থেকে পাওয়া লেখা মিলিয়ে নিন।", "Review the extracted text."));
    } catch (e) {
      error(
        t(
          "ফাইল পড়া যায়নি। ৫ এমবি ও ৫ পাতার মধ্যে রাখুন অথবা লিখুন।",
          "Could not read. Use up to 5 MB and 5 pages, or type instead.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function speak() {
    if (!window.speechSynthesis)
      return error(
        t("এই ব্রাউজারে শোনার সুবিধা নেই।", "Speech unavailable here."),
      );
    const synth = window.speechSynthesis;
    if (synth.speaking) {
      synth.cancel();
      return;
    }
    const txt = document.querySelector<HTMLElement>("#read")?.innerText || "";
    const u = new SpeechSynthesisUtterance(txt.slice(0, 900));
    u.lang = t("bn-BD", "en-US");
    u.onerror = (e) => {
      if (!["canceled", "interrupted"].includes(e.error))
        error(
          t(
            "এই ডিভাইসে বাংলা কণ্ঠ পাওয়া যায়নি।",
            "Speech failed on this device.",
          ),
        );
    };
    synth.speak(u);
  }
  function dictate() {
    const W = window as any,
      Speech = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Speech)
      return error(
        t(
          "এখানে কণ্ঠে লেখা যাচ্ছে না। টাইপ করুন।",
          "Voice input unavailable. Please type.",
        ),
      );
    if (
      !window.confirm(
        t(
          "কথা লিখতে ব্রাউজার অডিও তার সেবায় পাঠাতে পারে। চালু করবেন?",
          "Your browser may send audio to its speech service. Continue?",
        ),
      )
    )
      return;
    const m = new Speech();
    m.lang = t("bn-BD", "en-US");
    m.onend = () => setListening(false);
    m.onerror = () =>
      error(t("কথা শুনতে পাইনি। টাইপ করুন।", "Could not hear you. Try typing."));
    m.onresult = (e: any) => {
      clearDerived();
      setOffer((s) => (s + " " + e.results[0][0].transcript).trim());
    };
    m.start();
    setListening(true);
  }
  function fileButton(second = false, main = false) {
    const id = second ? "contract-file" : "ad-file";
    return (
      <>
        <input
          className="file"
          disabled={busy}
          id={id}
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          onChange={(e) => {
            loadFile(e.target.files?.[0], second);
            e.target.value = "";
          }}
        />
        <label
          className={main ? "button primary" : "button outline"}
          htmlFor={id}
        >
          <ArrowUpFromLine />
          {second
            ? t("চুক্তি আপলোড", "Upload contract")
            : t("ছবি বা পিডিএফ দিন", "Upload photo or PDF")}
        </label>
      </>
    );
  }
  function action(s: Screen) {
    if (s === "offer") edit(!!contract);
    go(s);
  }
  function field(label: string, value: string, onChange: (x: string) => void) {
    return (
      <label className="field">
        {label}
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            let v = digits(e.target.value);
            if (/^\d{0,10}(\.\d{0,4})?$/.test(v)) {
              onChange(v);
              summary(null);
              write("");
            }
          }}
        />
      </label>
    );
  }
  async function recalc(w = income) {
    summary(null);
    error("");
    if (!w || Object.values(money).some((v) => !v)) return error(invalid);
    try {
      summary(await api("budget", { ...money, wage: w }));
    } catch {
      error(invalid);
    }
  }
  const total = payments.reduce((a, b) => a + b.amount, 0),
    noReceipt = payments.reduce((a, b) => a + (b.receipt ? 0 : b.amount), 0);
  const diff =
    slip.base && r?.contractMonthly && r?.contractPay
      ? Number(slip.base) - r.contractPay
      : null;
  const statuses: Record<string, string> = {
    matched: t("বেতন মিলেছে", "Salary matches"),
    mismatch: t("বেতনে অমিল", "Salary mismatch"),
    missing: t("বেতন লেখা নেই", "Salary missing"),
    unverified: t("বেতন যাচাই করা যায়নি", "Salary unverified"),
  };
  const clauses: Record<string, string> = {
    food: t("খাবার বিনা মূল্যে", "Meals included"),
    paid_food: t("খাবার নিজের খরচে", "You pay for food"),
    housing: t(
      "আবাসনের ব্যবস্থা আছে। খরচ জেনে নিন।",
      "Housing provided. Ask about charges.",
    ),
    overtime: t("ওভারটাইম নিশ্চিত নয়", "Overtime is not guaranteed"),
    passport: t(
      "পাসপোর্ট রাখার শর্ত যাচাই করুন",
      "Check passport retention terms",
    ),
    deductions: t("কী কী টাকা কাটা হবে জিজ্ঞেস করুন", "Ask about deductions"),
    pay_now: t("দ্রুত টাকা পাঠাতে চাপ", "Pressure to pay now"),
    receipt: t("পরে রসিদ দেওয়ার কথা", "Receipt promised later"),
  };
  const costLabels = {
    cost: t("যাওয়ার খরচ (৳)", "Migration cost (৳)"),
    rate: t("১ ডলারে কত টাকা", "BDT per USD"),
    living: t("নিজের মাসিক খরচ (৳)", "Monthly living cost (৳)"),
    family: t("পরিবারের বরাদ্দ (৳)", "Monthly family budget (৳)"),
    months: t("চুক্তি কত মাস", "Contract months"),
    extra: t("বাড়তি আয় (ডলার/মাস)", "Extra USD/month"),
  };
  const actions: [Screen, typeof Calculator, string, string][] = [
    [
      "budget",
      Calculator,
      t("খরচের হিসাব", "Plan your budget"),
      t("কত মাসে খরচ উঠবে", "Find your break-even month"),
    ],
    [
      "evidence",
      BookOpen,
      t("আমার খাতা", "My records"),
      t("রসিদ, বেতন ও অভিযোগ", "Payments, payslip & complaint"),
    ],
    [
      "help",
      CircleHelp,
      t("কীভাবে যাচাই করব?", "How do I check?"),
      t("ধাপে ধাপে সহায়তা", "Get step-by-step help"),
    ],
  ];
  const official = (
    <a
      href="https://raims.oep.gov.bd/agencies"
      target="_blank"
      rel="noreferrer"
    >
      {t("সরকারি তালিকায় অফিস খুঁজুন ↗", "Find the official agency contact ↗")}
    </a>
  );
  const advice = t(
    "এজেন্সির তালিকাভুক্ত অফিসে জিজ্ঞেস করুন, এই ব্যক্তি কি আপনার প্রতিনিধি? এই প্রাপককে টাকা দেওয়ার লিখিত অনুমতি আছে? রসিদ কে দেবে? নিশ্চিত না হওয়া পর্যন্ত টাকা পাঠাবেন না।",
    "Ask the listed office whether the broker represents them and who may collect payment and issue a receipt. Wait for written confirmation before paying.",
  );
  function generate() {
    const lines = [
      t("অভিযোগের খসড়া", "Complaint draft"),
      t("প্রাপক — সংশ্লিষ্ট কর্তৃপক্ষ", "To the relevant authority"),
      t(
        "বিষয় — বিদেশে চাকরির শর্ত ও অর্থ পর্যালোচনার আবেদন",
        "Subject — Request to review an overseas offer and payments",
      ),
      t("ঘটনার বিবরণ ও তারিখ — ", "Dates and account of events — "),
    ];
    if (selected && r)
      lines.push(
        r.sample ? demo : "",
        t("অফারের দাবি", "Offer") + " — " + offer,
        t("চুক্তি", "Contract") + " — " + contract,
        statuses[r.status],
        r.reference ? r.reference.join(" / ") : "",
        r.url || "",
        diff != null
          ? t("স্লিপে মূল বেতনের পরিবর্তন", "Payslip basic pay change") +
              " USD " +
              n(diff)
          : "",
      );
    lines.push(
      ...payments.map(
        (p) =>
          p.title +
          " — " +
          tk(p.amount) +
          " " +
          (p.receipt ? t("রসিদ আছে", "Receipt") : t("রসিদ নেই", "No receipt")),
      ),
      t("মোট পরিশোধ", "Total paid") + " " + tk(total),
      t(
        "অনুগ্রহ করে তথ্য যাচাই করে করণীয় জানাবেন।",
        "Please investigate and advise on next steps.",
      ),
    );
    write(lines.filter(Boolean).join("\n\n"));
    confirm(false);
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => go("home")}>
            <span>
              <BookOpenCheck />
            </span>
            {title}
          </button>
          <nav>
            {(["home", "budget", "evidence"] as Screen[]).map((s, i) => (
              <button
                key={s}
                aria-current={
                  screen === s ||
                  (s === "home" && ["report", "offer"].includes(screen))
                    ? "page"
                    : undefined
                }
                onClick={() => action(s)}
              >
                {
                  [
                    t("অফার যাচাই", "Check offer"),
                    actions[0][2],
                    actions[1][2],
                  ][i]
                }
              </button>
            ))}
          </nav>
          <div className="lang">
            <button aria-pressed={!en} onClick={() => setEn(false)}>
              বাংলা
            </button>
            <button aria-pressed={en} onClick={() => setEn(true)}>
              English
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {!home && (
          <div className="top">
            <button
              onClick={() => go(screen !== "report" && r ? "report" : "home")}
            >
              <ArrowLeft />
              {screen !== "report" && r
                ? t("ফলাফলে ফিরুন", "Back to results")
                : t("শুরুতে ফিরুন", "Home")}
            </button>
            <button onClick={speak}>
              <Volume2 />
              {t("শুনুন", "Listen")}
            </button>
          </div>
        )}
        {busy && (
          <p role="status">
            {t("পড়ছি, একটু অপেক্ষা করুন…", "Reading, please wait…")}
          </p>
        )}
        {err && <p role="alert">{err}</p>}
        {home && (
          <>
            <section className="hero" id="read">
              <div className="intro">
                <div className="eyebrow">
                  <span />
                  {t("নিরাপদ বিদেশযাত্রা", "Safer migration")}
                </div>
                <h1>
                  {t("বিদেশের চাকরি,", "Working abroad?")}
                  <br />
                  <em>{t("আগে যাচাই করুন", "Check the offer first")}</em>
                </h1>
                <p>
                  {t(
                    "অফারের ছবি দিন। বেতন, কাজের শর্ত আর টাকা দেওয়ার আগে কী জানা দরকার, সহজ ভাষায় বুঝে নিন।",
                    "Upload a job offer. Check the pay, understand the terms and see what to ask before sending money.",
                  )}
                </p>
                <div className="row">
                  {fileButton(false, true)}
                  <button
                    className="button outline"
                    onClick={() => action("offer")}
                  >
                    <PencilLine />
                    {t("লিখে দিন", "Enter text")}
                  </button>
                </div>
                <div className="row sub">
                  <button onClick={trySample}>
                    {t("নমুনা দিয়ে দেখুন", "Try a sample")} <ArrowRight />
                  </button>
                  <button onClick={speak}>
                    <Volume2 />
                    {t("শুনুন", "Listen")}
                  </button>
                </div>
              </div>
              <Travel />
            </section>
            {r && (
              <button className="resume" onClick={() => go("report")}>
                <FileText />
                {t("আগের ফলাফল দেখুন", "Resume your check")}
                <ArrowRight />
              </button>
            )}
            <div className="quick">
              {actions.map(([s, I, a, b]) => (
                <button key={s} onClick={() => go(s)}>
                  <span>
                    <I />
                  </span>
                  <div>
                    <strong>{a}</strong>
                    <small>{b}</small>
                  </div>
                  <ChevronRight />
                </button>
              ))}
            </div>
            <div className="privacy">
              <ShieldCheck />
              {hint}
            </div>
          </>
        )}
        {!home && (
          <article id="read">
            {screen === "offer" && (
              <>
                <h2>{t("অফারে কী লেখা আছে?", "What does the offer say?")}</h2>
                <p>{hint}</p>
                <div className="row">
                  {fileButton()}
                  <button
                    className="outline button"
                    disabled={listening}
                    onClick={dictate}
                  >
                    <Mic />
                    {listening
                      ? t("শুনছি…", "Listening…")
                      : t("মুখে বলুন", "Dictate")}
                  </button>
                </div>
                <label className="field">
                  {t("বিজ্ঞাপন বা অফারের লেখা", "Advert or offer text")}
                  <textarea
                    value={offer}
                    maxLength={16000}
                    onChange={(e) => {
                      clearDerived();
                      setOffer(e.target.value);
                    }}
                    placeholder={t(
                      "এখানে লিখুন বা কপি করে দিন…",
                      "Type or paste here…",
                    )}
                  />
                </label>
                <small>
                  {t(
                    "ছবি বা পিডিএফ সর্বোচ্চ ৫ এমবি, ৫ পাতা। নাম, পদ ও অঙ্ক মিলিয়ে নিন।",
                    "Up to 5 MB and 5 pages. Confirm names, roles and figures.",
                  )}
                </small>
                {!editing ? (
                  <button className="text" onClick={() => edit(true)}>
                    + {t("চুক্তি যোগ করুন", "Add a contract")}
                  </button>
                ) : (
                  <>
                    <label className="field">
                      {t("চুক্তির লেখা", "Contract text")}
                      <textarea
                        value={contract}
                        maxLength={16000}
                        onChange={(e) => {
                          clearDerived();
                          setContract(e.target.value);
                        }}
                      />
                    </label>
                    {fileButton(true)}
                  </>
                )}
                <div className="row space">
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() => check()}
                  >
                    {t("যাচাই করুন", "Check offer")}
                    <ArrowRight />
                  </button>
                  <button onClick={trySample}>
                    {t("নমুনা দেখুন", "Try sample")}
                  </button>
                </div>
              </>
            )}
            {screen === "report" && r && (
              <>
                <div className="between">
                  <small>
                    {r.sample
                      ? demo
                      : t(
                          "সীমিত সরকারি তথ্য • ৩১ ডিসেম্বর ২০২৬",
                          "Limited snapshot • 31 Dec 2026",
                        )}
                  </small>
                  <button onClick={() => action("offer")}>
                    <PencilLine />
                    {t("সম্পাদনা", "Edit")}
                  </button>
                </div>
                <h2>{statuses[r.status]}</h2>
                <p>
                  {r.delta != null
                    ? t(
                        "অফার ও নির্দিষ্ট পদের বেতনের পার্থক্য",
                        "Absolute difference from this job row",
                      ) +
                      " — $" +
                      n(Math.abs(r.delta))
                    : t(
                        "একই কাজ ও একই ধরনের বেতনের যথেষ্ট তথ্য মেলেনি।",
                        "Not enough evidence for a like-for-like comparison.",
                      )}
                </p>
                <div className="data">
                  <span>{t("অফার", "Offer")}</span>
                  <b>{r.pay ? "$" + n(r.pay) : "—"}</b>
                </div>
                {r.reference && (
                  <div className="data match">
                    <span>
                      {r.reference[0]} · {r.reference[1]}
                    </span>
                    <b>${n(r.reference[2])}</b>
                  </div>
                )}
                {r.cross && (
                  <div className="data warn">
                    <span>
                      {t("অন্য চাকরি", "Other job")} · {r.cross[0]} ·{" "}
                      {r.cross[1]}
                    </span>
                    <b>${n(r.cross[2])}</b>
                  </div>
                )}
                {r.url && (
                  <p>
                    <a href={r.url} target="_blank" rel="noreferrer">
                      {t("মূল অনুমতি • পৃষ্ঠা ১ ↗", "Original permission • p. 1 ↗")}
                    </a>
                  </p>
                )}
                {contract && (
                  <div className="data">
                    <span>
                      {t("চুক্তি", "Contract")}
                      {r.change != null ? " (" + n(r.change) + " USD)" : ""}
                    </span>
                    <b>{r.contractPay ? "$" + n(r.contractPay) : "—"}</b>
                  </div>
                )}
                <h3>{t("টাকা দেওয়ার আগে", "Before you pay")}</h3>
                <p>
                  {r.license
                    ? r.company +
                      " · " +
                      r.rl +
                      " · " +
                      t("তালিকায় সক্রিয়", "Listed active") +
                      (r.sample ? "" : " · 31/05/2028")
                    : t(
                        "এজেন্সির লাইসেন্স নিশ্চিত হয়নি।",
                        "Agency licence unverified.",
                      )}
                </p>
                <aside>
                  <TriangleAlert />
                  <div>
                    {advice}
                    <br />
                    {official}
                  </div>
                </aside>
                {r.clauses.length > 0 && (
                  <>
                    <h3>{t("কথা ও শর্ত", "Promises and terms")}</h3>
                    {r.clauses.map((c, i) => (
                      <div className="line" key={i}>
                        <b>{clauses[c.kind]}</b>
                        <small>
                          {c.source === "offer"
                            ? t("অফার", "Offer")
                            : t("চুক্তি", "Contract")}{" "}
                          · “{c.quote}”
                        </small>
                      </div>
                    ))}
                  </>
                )}
                <div className="row space">
                  <button
                    className="button primary"
                    onClick={() => go("budget")}
                  >
                    {actions[0][2]}
                    <ArrowRight />
                  </button>
                  <button
                    className="button outline"
                    onClick={() => {
                      go("offer");
                      edit(true);
                    }}
                  >
                    {t("চুক্তি দিন", "Add contract")}
                  </button>
                  <button onClick={() => go("evidence")}>
                    {actions[1][2]}
                  </button>
                </div>
              </>
            )}
            {screen === "budget" && (
              <>
                <h2>{t("কত মাসে খরচ উঠবে?", "When will you break even?")}</h2>
                <p>
                  {r?.sample ? demo + " · " : ""}
                  {t(
                    "মাসিক আয় ডলারে দিন। সুদ, কর ও অপ্রত্যাশিত খরচ ধরা হয়নি।",
                    "Enter monthly pay in USD. Excludes interest, taxes and unexpected costs.",
                  )}
                </p>
                <div className="row">
                  {(
                    [
                      ["offer", r?.monthly && r.pay],
                      ["contract", r?.contractMonthly && r.contractPay],
                    ] as const
                  ).map(([k, v]) =>
                    v ? (
                      <button
                        key={k}
                        className="button outline"
                        aria-pressed={Number(income) === v}
                        onClick={() => {
                          setIncome(String(v));
                          recalc(String(v));
                        }}
                      >
                        {k === "offer"
                          ? t("অফার", "Offer")
                          : t("চুক্তি", "Contract")}{" "}
                        ${n(v)}
                      </button>
                    ) : null,
                  )}
                </div>
                <div className="grid">
                  {field(
                    t("আয় (ডলার/মাস)", "Pay (USD/month)"),
                    income,
                    setIncome,
                  )}
                  {Object.keys(money).map((k) => (
                    <React.Fragment key={k}>
                      {field(
                        costLabels[k as keyof typeof money],
                        money[k as keyof typeof money],
                        (v) => setMoney({ ...money, [k]: v }),
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <button className="button primary" onClick={() => recalc()}>
                  <Calculator />
                  {t("হিসাব করুন", "Calculate")}
                </button>
                {calc && (
                  <section className="summary" aria-live="polite">
                    <h2>
                      {calc.months === null
                        ? t("খরচ উঠবে না", "No break-even")
                        : n(calc.months) + t(" মাস", " months")}
                    </h2>
                    <p>
                      {t("প্রতি মাসে থাকবে", "Monthly remainder")}{" "}
                      {tk(calc.left)}
                    </p>
                    <p>
                      {t("চুক্তি শেষে", "At contract end")}{" "}
                      {calc.balance < 0
                        ? t("ঘাটতি", "shortfall")
                        : t("উদ্বৃত্ত", "surplus")}{" "}
                      {tk(Math.abs(calc.balance))}
                    </p>
                    <p>
                      {t(
                        "এই সময়ের মধ্যে খরচের সীমা",
                        "Break-even spending limit",
                      )}{" "}
                      {tk(calc.limit)}
                    </p>
                  </section>
                )}
              </>
            )}
            {screen === "evidence" && (
              <>
                <h2>{actions[1][2]}</h2>
                <p>
                  {t(
                    "এই ট্যাবে তথ্য থাকবে। রিফ্রেশের আগে খসড়া সেভ করুন।",
                    "This tab only. Save your draft before refreshing.",
                  )}
                </p>
                <h3>{t("টাকা দিয়েছি", "Payments made")}</h3>
                <div className="grid">
                  <label className="field">
                    {t("তারিখ ও খাত", "Date and purpose")}
                    <input
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                  {field(t("পরিমাণ (৳)", "Amount (৳)"), amount, setAmount)}
                </div>
                <div className="row">
                  <label>
                    <input
                      type="checkbox"
                      checked={rc}
                      onChange={(e) => setRc(e.target.checked)}
                    />
                    {t("রসিদ আছে", "Have receipt")}
                  </label>
                  <button
                    className="button outline"
                    onClick={() => {
                      if (!date.trim() || !(Number(amount) > 0))
                        return error(invalid);
                      if (
                        payments.some(
                          (p) =>
                            p.amount === Number(amount) && date === p.title,
                        ) &&
                        !window.confirm(
                          t(
                            "একই তথ্য আছে। আবার যোগ করবেন?",
                            "Possible duplicate. Add again?",
                          ),
                        )
                      )
                        return;
                      pay([
                        ...payments,
                        { amount: Number(amount), title: date, receipt: rc },
                      ]);
                      setAmount("");
                      setDate("");
                      setRc(false);
                      write("");
                      error("");
                    }}
                  >
                    + {t("যোগ করুন", "Add payment")}
                  </button>
                </div>
                {payments.map((p, i) => (
                  <div className="data" key={i}>
                    <span>
                      {p.title} · {tk(p.amount)}
                    </span>
                    <button
                      aria-label={t("সরান", "Remove")}
                      onClick={() => {
                        pay(payments.filter((_, j) => i !== j));
                        write("");
                      }}
                    >
                      <X />
                    </button>
                  </div>
                ))}
                <p>
                  {t("মোট", "Total")} {tk(total)} ·{" "}
                  {t("রসিদ নেই", "No receipt")} {tk(noReceipt)}
                </p>
                <h3>
                  {t("পূর্ণ মাসের বেতন (ডলার)", "Full month payslip (USD)")}
                </h3>
                <div className="grid">
                  {(["base", "cut", "additional"] as const).map((k, i) => (
                    <React.Fragment key={k}>
                      {field(
                        [
                          t("মূল বেতন", "Basic pay"),
                          t("কর্তন", "Deductions"),
                          t("বাড়তি আয়", "Extras"),
                        ][i],
                        slip[k],
                        (v) => setSlip({ ...slip, [k]: v }),
                      )}
                    </React.Fragment>
                  ))}
                </div>
                {slip.base && (
                  <p>
                    {diff != null
                      ? t("চুক্তি থেকে পরিবর্তন", "Change vs contract") +
                        " $" +
                        n(diff)
                      : t("তুলনাযোগ্য চুক্তি নেই", "No comparable contract")}{" "}
                    · {t("হাতে পাওয়া", "Take-home")}{" "}
                    {Object.values(slip).every(Boolean)
                      ? "$" + n(+slip.base - +slip.cut + +slip.additional)
                      : "—"}
                  </p>
                )}
                <h3>{t("অভিযোগ প্রস্তুত করুন", "Prepare a complaint")}</h3>
                {r && (
                  <label>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(e) => {
                        setSelected(e.target.checked);
                        write("");
                      }}
                    />
                    {t(
                      "এই অফার ও চুক্তি যুক্ত করুন",
                      "Include this offer and contract",
                    )}
                  </label>
                )}
                <div className="row space">
                  <button className="button primary" onClick={generate}>
                    <FileText />
                    {t("খসড়া তৈরি", "Create draft")}
                  </button>
                </div>
                {draft && (
                  <>
                    <textarea
                      className="draft"
                      aria-label={t("খসড়া", "Draft")}
                      value={draft}
                      onChange={(e) => {
                        write(e.target.value);
                        confirm(false);
                      }}
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => confirm(e.target.checked)}
                      />
                      {t("আমি পড়ে দেখেছি", "I reviewed the draft")}
                    </label>
                    <div className="row space">
                      <button
                        disabled={!confirmed}
                        className="button outline"
                        onClick={() => window.print()}
                      >
                        <Printer />
                        {t("প্রিন্ট বা পিডিএফ", "Print or PDF")}
                      </button>
                      <a
                        href="https://www.grs.gov.bd/"
                        rel="noreferrer"
                        target="_blank"
                      >
                        {t("সরকারি পোর্টাল ↗", "Government portal ↗")}
                      </a>
                    </div>
                  </>
                )}
              </>
            )}
            {screen === "help" && (
              <>
                <h2>{actions[2][2]}</h2>
                <p>{hint}</p>
                <p>
                  {t(
                    "১. ছবি দিন। ঠিকভাবে পড়েছে কি না দেখুন। ভুল হলে বদলান।",
                    "1. Upload the offer and correct any reading errors.",
                  )}
                </p>
                <p>
                  {t(
                    "২. নমুনায় একই অনুমতির দুটি চাকরির বেতন মিলিয়ে দেখুন। একটি লাইসেন্স চাকরির নিশ্চয়তা দেয় না।",
                    "2. Compare two salaries in the sample. A licence alone does not confirm your job.",
                  )}
                </p>
                <p>
                  {t(
                    "৩. চুক্তি যোগ করুন। আয় বদলালে কত মাসে খরচ ওঠে দেখুন।",
                    "3. Add the contract. Compare how long it takes to recover costs.",
                  )}
                </p>
                <aside>
                  <ShieldCheck />
                  <div>
                    {advice}
                    <br />
                    {official}
                  </div>
                </aside>
                <p>
                  {t(
                    "এই পরীক্ষায় একটি অনুমতির দুটি সারি ও একটি লাইসেন্সের সংরক্ষিত তথ্য আছে। সব চাকরি এতে নেই।",
                    "Pilot coverage is two rows from one permission and one licence snapshot.",
                  )}
                </p>
                <button className="button primary" onClick={trySample}>
                  {t("নমুনা দিয়ে দেখুন", "Try sample")}
                  <ArrowRight />
                </button>
              </>
            )}
          </article>
        )}
      </main>
      <footer className="wrap">
        <a href="/docs" target="_blank" rel="noreferrer">
          {t("উৎস ও সীমাবদ্ধতা", "Sources and limitations")} ↗
        </a>
        <button
          onClick={() => {
            if (window.confirm(t("এই কেস মুছে ফেলবেন?", "Clear this case?")))
              clear();
          }}
        >
          <Trash2 />
          {t("তথ্য মুছুন", "Clear case")}
        </button>
      </footer>
      <pre className="print">
        {confirmed && screen === "evidence" ? draft : ""}
      </pre>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
