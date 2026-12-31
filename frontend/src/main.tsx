import React, { useState as state, useEffect, useRef } from "react";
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
  Square,
  ArrowLeft,
  TriangleAlert,
} from "lucide-react";
import sample from "../../shared/sample.json";
import Destinations, { useCatalogue } from "./Destinations";
import Travel from "./Travel";
import { findAmount, toDigits } from "./source";
import { layoutDraft } from "./draft";
import {
  canHear,
  hear,
  readableLines,
  speakLines,
  type HearFailure,
} from "./voice";
import Cases, { type Snapshot, type RecordKey } from "./Cases";
import Payslip from "./Payslip";
import { financing } from "./schedule.js";
import {
  Compare,
  ReceiptImport,
  ReadQuality,
  type Terms,
  type Quality,
} from "./Review";
import { spokenCost } from "./spoken.js";
import "./style.css";

type Anchor = { page: number; kind: string; quote: string };
type Row = [string, string, number];
type LocalAmount = { currency: string; amount: number };
type Report = {
  destination: string | null;
  mixedDestinations: boolean;
  localPay: LocalAmount | null;
  localContractPay: LocalAmount | null;
  rl: string;
  sample: boolean;
  license: boolean;
  agencyStatus: string;
  directory: {
    checked: string;
    validity: string | null;
    url: string;
    stale: boolean;
  } | null;
  fee: { limit: number; pages: number[]; clause: string } | null;
  alternatives: Row[];
  terms: Terms;
  counts: Record<string, number>;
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
  missingRL: boolean;
};
/** Bengali text, English text, and "info" when nothing went wrong. */
type Note = [string, string, "info"?];
type Entry = {
  amount: number;
  receipt: boolean;
  title: string;
  include: boolean;
};
type Evidence = "offer" | "contract" | "check" | "slip";
type Summary = {
  scenarios: { percent: number; months: number | null; balance: number }[];
  months: number | null;
  balance: number;
  limit: number;
  left: number;
  flow?: {
    month: number;
    payment: number;
    available: number;
    cash: number;
    outstanding: number;
  }[];
  fees?: number;
  interest?: number;
  remaining_due?: number;
};
const hearing: Record<HearFailure, Note> = {
  unsupported: [
    "এখানে কণ্ঠে লেখা যাচ্ছে না। টাইপ করুন।",
    "Voice input unavailable. Please type.",
  ],
  denied: [
    "মাইক্রোফোনের অনুমতি নেই। ব্রাউজারের সেটিংস থেকে অনুমতি দিন অথবা টাইপ করুন।",
    "Microphone is blocked. Allow it in browser settings, or type instead.",
  ],
  silent: [
    "কিছু শোনা যায়নি। আবার চেষ্টা করুন অথবা টাইপ করুন।",
    "Nothing was heard. Try again, or type instead.",
  ],
  "no-mic": [
    "মাইক্রোফোন পাওয়া যায়নি। টাইপ করুন।",
    "No microphone found. Please type.",
  ],
  offline: [
    "কণ্ঠসেবায় সংযোগ হয়নি। ইন্টারনেট দেখুন অথবা টাইপ করুন।",
    "The speech service could not be reached. Check internet, or type instead.",
  ],
  failed: ["কথা লেখা যায়নি। টাইপ করুন।", "Dictation did not work. Please type."],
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
const currencies = ["USD", "SAR", "QAR", "MYR", "SGD", "AED"];
function App() {
  const guide = useCatalogue();
  const [currency, setCurrency] = state("USD");
  const [en, setEn] = state(localStorage.lang === "en"),
    [screen, setScreen] = state<Screen>("home");
  const [active, setActive] = state<RecordKey | null>(null);
  const [loan, setLoan] = state(""),
    [borrowed, setBorrowed] = state(""),
    [payslip, setPayslip] = state("");
  const [generation, bump] = state(0);
  const [anchors, setAnchors] = state<{
    offer?: Anchor[];
    contract?: Anchor[];
  }>({});
  const [offer, setOffer] = state(""),
    [contract, setContract] = state(""),
    [r, result] = state<Report | null>(null);
  const [busy, setBusy] = state(false),
    [err, error] = state<Note | null>(null),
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
    [listening, setListening] = state(false),
    [speaking, setSpeaking] = state(false);
  const stopHearing = useRef(() => {}),
    // Bumped when inputs change, so a late reply cannot describe old text.
    version = useRef(0),
    sums = useRef(0),
    opened = useRef(false);
  const [quality, setQuality] = state<{ offer?: Quality; contract?: Quality }>(
    {},
  );
  const [suggestion, suggest] = state<number | null>(null);
  const [date, setDate] = state(""),
    [amount, setAmount] = state(""),
    [rc, setRc] = state(false);
  const fixing = useRef<{ id: string; start: number; end: number } | null>(
    null,
  );
  const [omitted, setOmitted] = state<Evidence[]>([]),
    [month, setMonth] = state<"" | "full" | "part">(""),
    [stale, setStale] = state(false);
  const t = (bn: string, eng: string) => (en ? eng : bn);
  const n = (v: number) =>
    v.toLocaleString(en ? "en-IN" : "bn-BD", { maximumFractionDigits: 2 });
  const tk = (v: number) => "৳" + n(v);
  const home = screen === "home";
  const title = t("প্রবাসখাতা", "ProbashKhata");
  const demo = t("নমুনা তথ্য", "Sample data");
  const invalid: Note = [
    "তথ্যগুলো পরীক্ষা করে আবার চেষ্টা করুন।",
    "Check the values and try again.",
  ];
  const hint = t(
    "এটি পরীক্ষামূলক। কেবল কাল্পনিক বা পরিচয় মুছে দেওয়া নথি দিন।",
    "Pilot only. Use fictional or anonymised documents.",
  );
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "bn";
    localStorage.lang = en ? "en" : "bn";
    document.title = title;
    // Speech already running is in the previous language.
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    stopHearing.current();
  }, [en]);
  useEffect(() => {
    const at = fixing.current;
    fixing.current = null;
    const box = at && document.querySelector<HTMLTextAreaElement>("#" + at.id);
    if (!box) {
      const heading = document.querySelector<HTMLElement>("#read h1, #read h2");
      if (heading && opened.current) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      opened.current = true;
      return;
    }
    box.focus();
    box.setSelectionRange(at.start, at.end);
    // Browsers do not reliably scroll to a selection, so measure a cut copy.
    const copy = box.cloneNode() as HTMLTextAreaElement;
    box.after(copy);
    copy.value = box.value.slice(0, at.end);
    box.scrollTop = copy.scrollHeight - box.clientHeight / 2;
    copy.remove();
  }, [screen]);
  function go(s: Screen) {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    stopHearing.current();
    setScreen(s);
    error(null);
    window.scrollTo(0, 0);
  }
  /** Evidence changed: keep the worker's wording but ask for a fresh review. */
  function changed() {
    setStale(true);
    confirm(false);
  }
  function clearDerived() {
    suggest(null);
    version.current++;
    sums.current++;
    setMonth("");
    result(null);
    setIncome("");
    summary(null);
    changed();
  }
  function restore(x: Snapshot) {
    clear();
    setOffer(x.offer);
    setContract(x.contract);
    pay(x.payments);
    setIncome(x.income);
    setCurrency(x.currency || "USD");
    setMoney(x.money);
    setSlip(x.slip);
    setMonth(x.month);
    setOmitted(x.omitted);
    setLoan(x.loan);
    setBorrowed(x.borrowed);
    setPayslip(x.payslip);
    write(x.draft);
    setStale(!!x.draft);
    edit(true);
    if (x.offer.trim()) {
      const at = version.current;
      go("offer");
      setBusy(true);
      api("check", { offer: x.offer, contract: x.contract })
        .then((report) => {
          if (at === version.current) {
            result(report);
            go("report");
          }
        })
        .catch(() => error(invalid))
        .finally(() => setBusy(false));
    } else
      go(
        x.payments.length || x.draft || x.payslip || x.slip.base
          ? "evidence"
          : "budget",
      );
  }
  function clear() {
    sums.current++;
    bump((g) => g + 1);
    setAnchors({});
    setQuality({});
    setActive(null);
    setCurrency("USD");
    setLoan("");
    setBorrowed("");
    setPayslip("");
    setOffer("");
    setContract("");
    pay([]);
    clearDerived();
    write("");
    setOmitted([]);
    setMonth("");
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
      return error(["আগে অফারের লেখা দিন।", "Enter an offer first."]);
    setBusy(true);
    error(null);
    try {
      const now = version.current;
      const x: Report = await api("check", { offer: a, contract: b });
      if (now !== version.current) return;
      result(x);
      const usd = (x.contractMonthly && x.contractPay) || (x.monthly && x.pay);
      const local = x.localPay?.currency;
      // Preserve an existing budget's unit. A changed unit requires a new rate.
      if (local && !money.rate && !income && !Number(money.extra))
        setCurrency(local);
      setIncome(usd && (currency === "USD" || x.sample) ? String(usd) : "");
      summary(null);
      go("report");
    } catch {
      error([
        "যাচাই করা যায়নি। সার্ভার চালু আছে কি দেখুন।",
        "Could not verify. Check the server.",
      ]);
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
      const now = version.current;
      // Textareas count CRLF as one character, so offsets need plain newlines.
      const doc = await api("read", file);
      const text = doc.text.replace(/\r\n?/g, "\n");
      if (now !== version.current) return;
      clearDerived();
      setQuality((prev) => ({
        ...prev,
        [second ? "contract" : "offer"]: doc.quality,
      }));
      setAnchors((prev) => ({
        ...prev,
        [second ? "contract" : "offer"]: doc.findings,
      }));
      if (second) {
        setContract(text);
        edit(true);
      } else setOffer(text);
      error([
        "নথি থেকে পাওয়া লেখা মিলিয়ে নিন।",
        "Review the extracted text.",
        "info",
      ]);
    } catch (e) {
      error([
        "ফাইল পড়া যায়নি। ৫ এমবি ও ৫ পাতার মধ্যে রাখুন অথবা লিখুন।",
        "Could not read. Use up to 5 MB and 5 pages, or type instead.",
      ]);
    } finally {
      setBusy(false);
    }
  }
  function speak() {
    if (speaking) {
      window.speechSynthesis.cancel();
      return setSpeaking(false);
    }
    const root = document.querySelector("#read");
    if (!root) return;
    error(null);
    setSpeaking(true);
    speakLines(readableLines(root, en), en, (failure) => {
      setSpeaking(false);
      if (failure === "unsupported")
        error(["এই ব্রাউজারে শোনার সুবিধা নেই।", "Speech unavailable here."]);
      else if (failure)
        error([
          "এই ডিভাইসে এই ভাষার কণ্ঠ পাওয়া যায়নি। লেখা পড়ে নিন।",
          "No voice for this language on this device. Please read the text.",
        ]);
    });
  }
  function dictate() {
    if (listening) return stopHearing.current();
    if (!canHear())
      return error([
        "এখানে কণ্ঠে লেখা যাচ্ছে না। টাইপ করুন।",
        "Voice input unavailable. Please type.",
      ]);
    if (
      !window.confirm(
        t(
          "কথা লিখতে ব্রাউজার অডিও তার সেবায় পাঠাতে পারে। চালু করবেন?",
          "Your browser may send audio to its speech service. Continue?",
        ),
      )
    )
      return;
    window.speechSynthesis?.cancel();
    error(null);
    setListening(true);
    stopHearing.current = hear(
      en,
      (text) => {
        clearDerived();
        setQuality((prev) => ({ ...prev, offer: [] }));
        setAnchors((a) => ({ ...a, offer: [] }));
        suggest(spokenCost(text));
        setOffer((s) => (s + " " + text).trim());
        error([
          "যা শোনা গেছে তা নিচে লেখা হয়েছে। মিলিয়ে নিন।",
          "Your words are written below. Please check them.",
          "info",
        ]);
      },
      (failure) => {
        setListening(false);
        if (failure) error(hearing[failure]);
      },
    );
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
            const v = toDigits(e.target.value);
            if (/^\d{0,10}(\.\d{0,4})?$/.test(v)) {
              onChange(v);
              sums.current++;
              summary(null);
              changed();
            }
          }}
        />
      </label>
    );
  }
  async function recalc(w = income) {
    summary(null);
    error(null);
    if (!w || Object.values(money).some((v) => !v)) return error(invalid);
    try {
      const now = ++sums.current;
      const schedule = financing(borrowed, loan);
      const x = await api(schedule ? "budget/schedule" : "budget", {
        ...money,
        wage: w,
        ...schedule,
      });
      if (now === sums.current) summary(x);
    } catch {
      error(
        loan || borrowed
          ? [
              "ঋণের আসল, মাসসংখ্যা ও কিস্তির যোগফল যাচাই করুন।",
              "Check the loan amount, months and principal totals.",
            ]
          : invalid,
      );
    }
  }
  const total = payments.reduce((a, b) => a + b.amount, 0),
    noReceipt = payments.reduce((a, b) => a + (b.receipt ? 0 : b.amount), 0);
  // Only a full month on the same contract basis is comparable.
  const slipReady = month === "full" && Object.values(slip).every(Boolean);
  const takeHome = +slip.base - +slip.cut + +slip.additional;
  const diff =
    slipReady && r?.contractMonthly && r.contractPay
      ? +slip.base - r.contractPay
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
    paid_housing: t("থাকার খরচ কর্মীর", "Worker pays for housing"),
    fixed_overtime: t(
      "ওভারটাইম নিশ্চিত বলা হয়েছে",
      "Overtime described as guaranteed",
    ),
    medical: t("চিকিৎসার খরচ কত জানতে চান", "Ask how much medical care costs"),
    return_ticket: t(
      "ফেরার টিকিটের খরচ জানতে চান",
      "Ask about return ticket costs",
    ),
    probation: t(
      "পরীক্ষাকালে বেতন ও সময় জেনে নিন",
      "Confirm pay and probation length",
    ),
    termination: t(
      "নোটিশ ছাড়া চাকরি শেষ করার শর্ত জেনে নিন",
      "Ask about termination without notice",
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
  function pageNote(a: Anchor, i: number) {
    const labels: Record<string, string> = {
      leave_year: t("বার্ষিক ছুটি", "Annual leave"),
      hours_day: t("দৈনিক ঘণ্টা", "Hours/day"),
      hours_week: t("সাপ্তাহিক ঘণ্টা", "Hours/week"),
      months: t("মাস", "Months"),
    };
    return (
      <small key={i} className="anchor">
        {t("পৃষ্ঠা ", "Page ")}
        {n(a.page)} · {labels[a.kind] || clauses[a.kind]} · {a.quote}
      </small>
    );
  }
  const costLabels = {
    cost: t("যাওয়ার খরচ (৳)", "Migration cost (৳)"),
    rate: t("১ " + currency + " এ কত টাকা", "BDT per " + currency),
    living: t("নিজের মাসিক খরচ (৳)", "Monthly living cost (৳)"),
    family: t("পরিবারের বরাদ্দ (৳)", "Monthly family budget (৳)"),
    months: t("চুক্তি কত মাস", "Contract months"),
    extra: t("বাড়তি আয় (" + currency + "/মাস)", "Extra " + currency + "/month"),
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
  function fixAmount(
    id: "offer-text" | "contract-text",
    text: string,
    v: number | null,
  ) {
    fixing.current = { id, ...(findAmount(text, v) || { start: 0, end: 0 }) };
    edit(!!contract);
    go("offer");
  }
  function localSource(id: "offer-text" | "contract-text", text: string) {
    return (
      <div className="source">
        <small>
          {t(
            "বেতনের সময়কাল ও ধরন যাচাই করুন।",
            "Confirm the pay period and basis.",
          )}
        </small>
        <button onClick={() => fixAmount(id, text, null)}>
          <PencilLine />
          {t("লেখা ঠিক করুন", "Fix text")}
        </button>
      </div>
    );
  }
  function sourceOf(
    id: "offer-text" | "contract-text",
    text: string,
    v: number | null,
  ) {
    const hit = findAmount(text, v);
    return (
      <div className="source">
        <small>
          {hit
            ? t("যা লেখা আছে", "As written") + " — “" + hit.quote + "”"
            : t(
                "একটি স্পষ্ট ডলারের অঙ্ক পাওয়া যায়নি।",
                "No single clear USD amount found.",
              )}
        </small>
        <button onClick={() => fixAmount(id, text, v)}>
          <PencilLine />
          {hit ? t("অঙ্ক ঠিক করুন", "Fix amount") : t("লেখা ঠিক করুন", "Fix text")}
        </button>
      </div>
    );
  }
  function gaps(x: Report) {
    const list: string[] = [];
    if (x.missingRL)
      list.push(
        t(
          "এজেন্সির আরএল নম্বর লেখা নেই। এজেন্সির কাছে নম্বরটি চান।",
          "No agency RL number is written. Ask the agency for it.",
        ),
      );
    else if (!x.rl)
      list.push(
        t(
          "একাধিক আরএল নম্বর আছে। যে এজেন্সি আপনাকে পাঠাবে শুধু সেটি রাখুন।",
          "Several RL numbers found. Keep only the agency sending you.",
        ),
      );
    else if (!x.license)
      list.push(
        t(
          "এই আরএল বা এজেন্সির নাম আমাদের সীমিত তালিকার সঙ্গে মেলেনি। এতে অফার ভুয়া প্রমাণ হয় না। সরকারি তালিকায় দেখুন।",
          "This RL or agency name does not match our limited list. That does not prove the offer is false. Check the official list.",
        ),
      );
    else if (!x.reference)
      list.push(
        t(
          "কোম্পানি, পদ, দেশ, স্মারক নম্বর ও তারিখ অনুমতিপত্রে যেমন আছে তেমন লিখুন। না জানলে এজেন্সির কাছে অনুমতির কপি চান।",
          "Enter the company, job title, country, memo number and date exactly as on the permission. If unknown, ask the agency for a copy.",
        ),
      );
    if (x.mixedDestinations)
      list.push(
        t(
          "একাধিক দেশ পাওয়া গেছে। একই গন্তব্যের নথি দিন।",
          "Several destinations found. Use documents for one destination.",
        ),
      );
    else if (x.destination && !x.pay)
      list.push(
        t(
          "চুক্তিতে মুদ্রা, বেতনের ধরন ও সময়কাল নিশ্চিত করুন।",
          "Confirm the currency, pay basis and pay period in the contract.",
        ),
      );
    else if (!x.pay)
      list.push(
        t(
          "ডলারে একটি বেতন লিখুন। একাধিক অঙ্ক বা অন্য মুদ্রা মেলানো যায় না।",
          "Enter one salary in USD. Several amounts or other currencies cannot be compared.",
        ),
      );
    else if (!x.monthly)
      list.push(
        t(
          "এটি মাসিক মূল বেতন কি না লেখা নেই। এজেন্সির কাছে লিখিত জানতে চান।",
          "It does not say whether this is basic monthly pay. Ask the agency in writing.",
        ),
      );
    else if (x.reference)
      list.push(
        t(
          "সরকারি সারিতে বেতনের সময়কাল নিশ্চিত নয়। তাই অঙ্ক দুটি শুধু পাশাপাশি দেখানো হয়েছে।",
          "The government row does not confirm the pay period, so the amounts are only shown side by side.",
        ),
      );
    return list;
  }
  function clauseLine(c: Report["clauses"][number], i: number) {
    return (
      <div className="line" key={i}>
        <b>{clauses[c.kind]}</b>
        <small>
          {c.source === "offer" ? t("অফার", "Offer") : t("চুক্তি", "Contract")} ·
          “{c.quote}”
        </small>
      </div>
    );
  }
  const isPayment = (c: Report["clauses"][number]) =>
    c.kind === "pay_now" || c.kind === "receipt";
  function deltaText(x: Report) {
    if (x.delta == null) return "";
    if (x.delta === 0)
      return t(
        "অফার আর এই পদের অনুমতিতে একই বেতন লেখা।",
        "The offer and this job's permission state the same pay.",
      );
    return x.delta > 0
      ? t(
          `অনুমতির চেয়ে অফারে $${n(x.delta)} বেশি বলা হয়েছে।`,
          `The offer promises $${n(x.delta)} more than the permission.`,
        )
      : t(
          `অনুমতির চেয়ে অফারে $${n(-x.delta)} কম বলা হয়েছে।`,
          `The offer states $${n(-x.delta)} less than the permission.`,
        );
  }
  function slipLines() {
    if (!slipReady) return [];
    return [
      diff == null
        ? t(
            "তুলনা করার মতো চুক্তির মাসিক মূল বেতন নেই।",
            "There is no comparable monthly basic pay in the contract.",
          )
        : diff === 0
          ? t("মূল বেতন চুক্তির সমান।", "Basic pay equals the contract.")
          : diff < 0
            ? t(
                `মূল বেতন চুক্তির চেয়ে $${n(-diff)} কম।`,
                `Basic pay is $${n(-diff)} below the contract.`,
              )
            : t(
                `মূল বেতন চুক্তির চেয়ে $${n(diff)} বেশি।`,
                `Basic pay is $${n(diff)} above the contract.`,
              ),
      +slip.cut
        ? t(
            `কাটা হয়েছে $${n(+slip.cut)}। কারণ লিখিত জানতে চান।`,
            `$${n(+slip.cut)} was deducted. Ask for the reason in writing.`,
          )
        : "",
      t(
        `এই হিসাবে হাতে থাকে $${n(takeHome)}।`,
        `That leaves $${n(takeHome)} in hand.`,
      ),
    ].filter(Boolean);
  }
  const evidence: [Evidence, boolean, string][] = [
    ["offer", !!offer.trim(), t("অফারের লেখা", "Offer text")],
    ["contract", !!contract.trim(), t("চুক্তির লেখা", "Contract text")],
    ["check", !!r, t("মিলিয়ে পাওয়া ফল", "Comparison result")],
    [
      "slip",
      slipReady && takeHome >= 0,
      t("পে-স্লিপের হিসাব", "Payslip figures"),
    ],
  ];
  const available = evidence.filter(([, ready]) => ready);
  const uses = (k: Evidence) =>
    !omitted.includes(k) && available.some(([key]) => key === k);
  function generate() {
    if (
      draft &&
      !window.confirm(
        t(
          "নতুন খসড়া আগেরটির জায়গায় বসবে। আপনার লেখা মুছে যাবে। চালাবেন?",
          "The new draft replaces this one, including your edits. Continue?",
        ),
      )
    )
      return;
    const paid = payments.filter((p) => p.include);
    const sum = (list: Entry[]) => tk(list.reduce((a, p) => a + p.amount, 0));
    write(
      layoutDraft(
        [
          t("অভিযোগের খসড়া", "Complaint draft") +
            (r?.sample ? " (" + demo + ")" : ""),
          t("প্রাপক — সংশ্লিষ্ট কর্তৃপক্ষ", "To the relevant authority"),
          t(
            "বিষয় — বিদেশে চাকরির শর্ত ও অর্থ পর্যালোচনার আবেদন",
            "Subject — Request to review an overseas offer and payments",
          ),
        ],
        [
          {
            title: t("আমার বক্তব্য", "My account"),
            lines: [
              t(
                "[কবে, কোথায়, কে কী বলেছেন এখানে লিখুন]",
                "[Write when, where and who said what]",
              ),
            ],
          },
          {
            title: t("নথিতে যা লেখা আছে", "What the documents say"),
            lines: [
              uses("offer") ? t("অফার", "Offer") + " — " + offer.trim() : "",
              uses("contract")
                ? "\n" + t("চুক্তি", "Contract") + " — " + contract.trim()
                : "",
            ],
          },
          {
            title: t(
              "মিলিয়ে যা পাওয়া গেছে (অ্যাপের হিসাব, প্রমাণিত ক্ষতি নয়)",
              "Comparison (calculated by the app, not proven loss)",
            ),
            lines: [
              ...(uses("check") && r
                ? [
                    statuses[r.status],
                    deltaText(r),
                    r.reference
                      ? t("অনুমতিতে এই পদ", "This job in the permission") +
                        " — " +
                        `${r.reference[0]}, ${r.reference[1]}, $${n(r.reference[2])}`
                      : "",
                    r.url ? t("উৎস", "Source") + " — " + r.url : "",
                  ]
                : []),
              ...(uses("slip") ? slipLines() : []),
            ],
          },
          {
            title: t("যে টাকা দিয়েছি", "Payments I made"),
            lines: paid.length
              ? [
                  ...paid.map(
                    (p) =>
                      `${p.title} — ${tk(p.amount)} — ` +
                      (p.receipt
                        ? t("রসিদ আছে", "receipt held")
                        : t("রসিদ নেই", "no receipt")),
                  ),
                  t("মোট", "Total") +
                    ` ${sum(paid)}, ` +
                    t("রসিদ নেই", "without receipt") +
                    ` ${sum(paid.filter((p) => !p.receipt))}`,
                ]
              : [],
          },
          {
            title: t("সংযুক্তি", "Attachments to include"),
            lines: [
              uses("offer") ? t("অফারের কপি", "Copy of the offer") : "",
              uses("contract") ? t("চুক্তির কপি", "Copy of the contract") : "",
              uses("slip") ? t("পে-স্লিপ", "Payslip") : "",
              paid.some((p) => p.receipt)
                ? t("টাকার রসিদ", "Payment receipts")
                : "",
            ],
          },
        ],
        t(
          "অনুগ্রহ করে তথ্য যাচাই করে করণীয় জানাবেন।",
          "Please investigate and advise on next steps.",
        ),
        n,
      ),
    );
    setStale(false);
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
          <Cases
            en={en}
            active={active}
            setActive={setActive}
            clear={clear}
            disabled={busy || listening}
            restore={restore}
            snapshot={{
              offer,
              contract,
              payments,
              income,
              currency,
              money,
              draft,
              slip,
              month,
              omitted,
              loan,
              borrowed,
              payslip,
            }}
          />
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
        {active && (
          <div className="active-case">
            {t("কেস", "Case")} · {active.title} ·{" "}
            {t("পরিবর্তন নিজে সংরক্ষণ করুন", "Save changes manually")}
          </div>
        )}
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
              {speaking ? <Square /> : <Volume2 />}
              {speaking ? t("থামান", "Stop") : t("শুনুন", "Listen")}
            </button>
          </div>
        )}
        {busy && (
          <p role="status">
            {t("পড়ছি, একটু অপেক্ষা করুন…", "Reading, please wait…")}
          </p>
        )}
        {err && (
          <p role={err[2] ? "status" : "alert"} className={err[2] && "info"}>
            {t(err[0], err[1])}
          </p>
        )}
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
                    {speaking ? <Square /> : <Volume2 />}
                    {speaking ? t("থামান", "Stop") : t("শুনুন", "Listen")}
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
            <Destinations en={en} guide={guide} />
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
                  <button className="outline button" onClick={dictate}>
                    {listening ? <Square /> : <Mic />}
                    {listening
                      ? t("শুনছি… থামান", "Listening… stop")
                      : t("মুখে বলুন", "Dictate")}
                  </button>
                </div>
                {suggestion !== null && (
                  <div className="info">
                    {t(
                      "এটা কি যাওয়ার মোট খরচ?",
                      "Is this your total migration cost?",
                    )}{" "}
                    {tk(suggestion)}
                    <div className="row">
                      <button
                        onClick={() => {
                          setMoney({ ...money, cost: String(suggestion) });
                          suggest(null);
                          go("budget");
                        }}
                      >
                        {t("হিসাবে নিন", "Use in budget")}
                      </button>
                      <button onClick={() => suggest(null)}>
                        {t("বাদ দিন", "Dismiss")}
                      </button>
                    </div>
                  </div>
                )}
                <ReadQuality t={t} quality={quality.offer} />
                <label className="field">
                  {t("বিজ্ঞাপন বা অফারের লেখা", "Advert or offer text")}
                  <textarea
                    id="offer-text"
                    readOnly={busy}
                    value={offer}
                    maxLength={16000}
                    onChange={(e) => {
                      clearDerived();
                      setQuality((prev) => ({ ...prev, offer: [] }));
                      setAnchors((a) => ({ ...a, offer: [] }));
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
                    <ReadQuality t={t} quality={quality.contract} />
                    <label className="field">
                      {t("চুক্তির লেখা", "Contract text")}
                      <textarea
                        id="contract-text"
                        readOnly={busy}
                        value={contract}
                        maxLength={16000}
                        onChange={(e) => {
                          clearDerived();
                          setQuality((prev) => ({ ...prev, contract: [] }));
                          setAnchors((a) => ({ ...a, contract: [] }));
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
                      : t("সরকারি তালিকার কপি", "Registry snapshot") +
                        " · " +
                        r.directory?.checked}
                  </small>
                  <button onClick={() => action("offer")}>
                    <PencilLine />
                    {t("সম্পাদনা", "Edit")}
                  </button>
                </div>
                <h2>{statuses[r.status]}</h2>
                {r.delta == null ? (
                  <>
                    <p>
                      {t(
                        "মেলানোর মতো তথ্য পাওয়া যায়নি। যা করতে পারেন —",
                        "Not enough to compare yet. What you can do:",
                      )}
                    </p>
                    <ul>
                      {gaps(r).map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p>{deltaText(r)}</p>
                )}
                <div className="data">
                  <span>{t("অফার", "Offer")}</span>
                  <b>
                    {r.localPay
                      ? r.localPay.currency + " " + n(r.localPay.amount)
                      : r.pay
                        ? "$" + n(r.pay)
                        : "—"}
                  </b>
                </div>
                {r.localPay
                  ? localSource("offer-text", offer)
                  : sourceOf("offer-text", offer, r.pay)}
                {anchors.offer?.map(pageNote)}
                {r.reference && (
                  <div className="data match">
                    <span>
                      <small>
                        {t("অনুমতিতে এই পদ", "This job in the permission")}
                      </small>
                      {r.reference[0]} · {r.reference[1]}
                    </span>
                    <b>${n(r.reference[2])}</b>
                  </div>
                )}
                {r.cross && (
                  <div className="data warn">
                    <span>
                      <small>
                        {t(
                          "একই অঙ্ক অন্য চাকরির পাশে",
                          "Same amount, but for another job",
                        )}
                      </small>
                      {r.cross[0]} · {r.cross[1]}
                    </span>
                    <b>${n(r.cross[2])}</b>
                  </div>
                )}
                {r.alternatives.length > 1 && (
                  <div className="info">
                    {t(
                      "একই অঙ্ক একাধিক পদের পাশে আছে",
                      "Several jobs list this amount",
                    )}
                    {r.alternatives.map(([company, role, amount]) => (
                      <p key={company}>
                        {company} · {role} · USD {n(amount)}
                      </p>
                    ))}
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
                  <>
                    <div className="data">
                      <span>
                        {t("চুক্তি", "Contract")}
                        {r.change ? (
                          <small>
                            {r.change < 0
                              ? t(
                                  `অফারের চেয়ে $${n(-r.change)} কম`,
                                  `$${n(-r.change)} less than the offer`,
                                )
                              : t(
                                  `অফারের চেয়ে $${n(r.change)} বেশি`,
                                  `$${n(r.change)} more than the offer`,
                                )}
                          </small>
                        ) : null}
                      </span>
                      <b>
                        {r.localContractPay
                          ? r.localContractPay.currency +
                            " " +
                            n(r.localContractPay.amount)
                          : r.contractPay
                            ? "$" + n(r.contractPay)
                            : "—"}
                      </b>
                    </div>
                    {r.localContractPay
                      ? localSource("contract-text", contract)
                      : sourceOf("contract-text", contract, r.contractPay)}
                    {anchors.contract?.map(pageNote)}
                  </>
                )}
                {contract && (
                  <Compare terms={r.terms} counts={r.counts} t={t} n={n} />
                )}
                {r.destination && (
                  <Destinations en={en} code={r.destination} guide={guide} />
                )}
                <h3>{t("টাকা দেওয়ার আগে", "Before you pay")}</h3>
                {r.clauses.filter(isPayment).map(clauseLine)}
                <p>
                  {r.agencyStatus === "cancelled"
                    ? t("তালিকায় বাতিল", "Listed as cancelled")
                    : r.agencyStatus === "suspended"
                      ? t("তালিকায় স্থগিত", "Listed as suspended")
                      : r.agencyStatus === "server_locked"
                        ? t("তালিকায় লক করা আছে", "Directory entry locked")
                        : r.agencyStatus === "conflict"
                          ? t("এজেন্সির নাম মেলেনি", "Agency name mismatch")
                          : r.agencyStatus === "expired"
                            ? t(
                                "তালিকাভুক্ত মেয়াদ শেষ",
                                "Listed validity has ended",
                              )
                            : r.license
                              ? r.company +
                                " · " +
                                r.rl +
                                " · " +
                                t("তালিকায় সক্রিয়", "Listed active") +
                                (r.directory?.validity
                                  ? " · " + r.directory.validity
                                  : "")
                              : t(
                                  "এজেন্সির লাইসেন্স নিশ্চিত হয়নি।",
                                  "Agency licence unverified.",
                                )}
                </p>
                {r.directory && (
                  <p>
                    <a href={r.directory.url} target="_blank" rel="noreferrer">
                      RAIMS ↗
                    </a>{" "}
                    · {t("তথ্য নেওয়া হয়েছে", "Snapshot")} {r.directory.checked}
                    {r.directory.stale &&
                      t(
                        " · মেয়াদ ও অবস্থা আবার যাচাই করুন",
                        " · Recheck the current licence status",
                      )}
                  </p>
                )}
                {r.fee && r.url && (
                  <div className="info">
                    {t(
                      "এই অনুমতিতে ভিসা ও ফ্লাইট নিশ্চিত হলে এজেন্সি চেক, ব্যাংক ড্রাফট বা পে-অর্ডারে নিতে পারে সর্বোচ্চ",
                      "Under this permission, after visa and flight confirmation the agency may collect by cheque, bank draft or pay order up to",
                    )}{" "}
                    {tk(r.fee.limit)}.{" "}
                    <a href={r.url} target="_blank" rel="noreferrer">
                      {t("ধারা", "Clause")} {r.fee.clause} · {t("পৃষ্ঠা", "p.")}{" "}
                      {r.fee.pages.join("–")} ↗
                    </a>
                  </div>
                )}
                <aside>
                  <TriangleAlert />
                  <div>
                    {advice}
                    <br />
                    {official}
                  </div>
                </aside>
                {r.clauses.some((c) => !isPayment(c)) && (
                  <>
                    <h3>{t("কথা ও শর্ত", "Promises and terms")}</h3>
                    {r.clauses.filter((c) => !isPayment(c)).map(clauseLine)}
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
                    "নিশ্চিত মাসিক আয় ও বর্তমান বিনিময় হার দিন। সুদ ও ফি থাকলে কিস্তি যোগ করুন।",
                    "Use confirmed monthly pay and your current exchange rate. Include interest and fees in the schedule.",
                  )}
                </p>
                <label className="field">
                  {t("আয়ের মুদ্রা", "Pay currency")}
                  <select
                    value={currency}
                    onChange={(e) => {
                      if (
                        (income || money.rate || Number(money.extra)) &&
                        !window.confirm(
                          t(
                            "মুদ্রা বদলালে আয় ও বিনিময় হার মুছে যাবে। চালিয়ে যাবেন?",
                            "Changing currency clears pay and the exchange rate. Continue?",
                          ),
                        )
                      )
                        return;
                      setCurrency(e.target.value);
                      setIncome("");
                      setMoney({ ...money, rate: "", extra: "0" });
                      sums.current++;
                      summary(null);
                      changed();
                    }}
                  >
                    {currencies.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                {r?.localPay && (
                  <small>
                    {t("অফারে পাওয়া অঙ্ক", "Amount in offer")}{" "}
                    {r.localPay.currency} {n(r.localPay.amount)} ·{" "}
                    {t(
                      "মাসিক আয় নিশ্চিত করে লিখুন।",
                      "Confirm monthly income before entering it.",
                    )}
                  </small>
                )}
                <div className="row">
                  {currency === "USD" &&
                    (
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
                    t(
                      "আয় (" + currency + "/মাস)",
                      "Pay (" + currency + "/month)",
                    ),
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
                <details
                  className="import"
                  open={!!(borrowed || loan) || undefined}
                >
                  <summary>
                    {t("ঋণের কিস্তি (ঐচ্ছিক)", "Loan repayments (optional)")}
                  </summary>
                  <p>
                    {t(
                      "যাওয়ার খরচে ঋণের আসল একবার রাখুন। সুদ ও ফি শুধু নিচে দিন।",
                      "Include principal once in migration cost. Enter interest and fees only here.",
                    )}
                  </p>
                  {field(
                    t("ঋণের আসল (৳)", "Borrowed (৳)"),
                    borrowed,
                    setBorrowed,
                  )}
                  <label className="field">
                    {t(
                      "প্রতি লাইনে মাসসংখ্যা, মাসিক আসল, সুদ, ফি। ফাঁকা দিয়ে আলাদা করুন।",
                      "Each line gives months, monthly principal, interest and fee. Separate with spaces.",
                    )}
                    <textarea
                      value={loan}
                      rows={3}
                      maxLength={24000}
                      placeholder="24 10000 500 50"
                      onChange={(e) => {
                        sums.current++;
                        summary(null);
                        setLoan(e.target.value);
                      }}
                    />
                  </label>
                  <small>
                    {t(
                      "যেমন ২৪ ১০০০০ ৫০০ ৫০ অর্থ ২৪ মাসে প্রতি মাসে ১০,৫৫০ টাকা। ঋণের আসল ২,৪০,০০০।",
                      "Example: 24 10000 500 50 means 24 payments of ৳10,550 on ৳240,000 principal.",
                    )}
                  </small>
                </details>
                {r?.fee && (
                  <p className="info">
                    {t(
                      "এই অনুমতিতে এজেন্সির আদায়ের সীমা",
                      "Agency collection limit in this permission",
                    )}{" "}
                    {tk(r.fee.limit)}.{" "}
                    {t(
                      "ব্যক্তিগত বাজেটের হিসাব আলাদা।",
                      "Personal budgeting is separate.",
                    )}
                  </p>
                )}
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
                    {calc.flow ? (
                      <>
                        <p>
                          {t("সুদ ও ফি", "Interest and fees")}{" "}
                          {tk((calc.interest ?? 0) + (calc.fees ?? 0))}
                        </p>
                        <p>
                          {t("চুক্তির পরে বাকি কিস্তি", "Payments after contract")}{" "}
                          {tk(calc.remaining_due ?? 0)}
                        </p>
                        <p>
                          {t(
                            "চুক্তি শেষে বাকি কিস্তিও বাদ দেওয়া হয়েছে। খরচ ওঠার সময় স্থির আয় ধরে হিসাব করা।",
                            "End balance reserves future payments. Break-even assumes continuing income.",
                          )}
                        </p>
                        <details>
                          <summary>
                            {t("মাসিক হিসাব", "Monthly cash flow")}
                          </summary>
                          <div className="flow">
                            <table>
                              <thead>
                                <tr>
                                  <th>{t("মাস", "Month")}</th>
                                  <th>{t("কিস্তি", "Payment")}</th>
                                  <th>{t("অবশিষ্ট", "Available")}</th>
                                  <th>{t("বাকি আসল", "Principal left")}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {calc.flow.map((row) => (
                                  <tr key={row.month}>
                                    <td>{n(row.month)}</td>
                                    <td>{tk(row.payment)}</td>
                                    <td>{tk(row.available)}</td>
                                    <td>{tk(row.outstanding)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </details>
                      </>
                    ) : (
                      <p>
                        {t("প্রতি মাসে থাকবে", "Monthly remainder")}{" "}
                        {tk(calc.left)}
                      </p>
                    )}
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
                    <details className="rates">
                      <summary>
                        {t(
                          "বিনিময় হার বদলালে কী হবে?",
                          "What if the exchange rate changes?",
                        )}
                      </summary>
                      <p>
                        {t(
                          "শুধু বিনিময় হার বদলে হিসাব দেখানো হয়েছে। টাকায় খরচ ও কিস্তি স্থির। এটি পূর্বাভাস নয়।",
                          "These scenarios vary only the exchange rate. BDT expenses and instalments stay fixed. Actual rates may differ.",
                        )}
                      </p>
                      {calc.scenarios.map((row) => (
                        <p key={row.percent}>
                          <b>
                            {t(
                              "প্রতি " + currency + " এর দর",
                              "BDT per " + currency,
                            )}{" "}
                            {row.percent > 0 ? "+" : ""}
                            {n(row.percent)}%
                          </b>
                          {" · "}
                          {row.months === null
                            ? t("খরচ উঠবে না", "No break-even")
                            : n(row.months) + t(" মাস", " months")}
                          {" · "}
                          {t("চুক্তি শেষে", "At contract end")} {tk(row.balance)}
                        </p>
                      ))}
                    </details>
                  </section>
                )}
              </>
            )}
            {screen === "evidence" && (
              <>
                <h2>{actions[1][2]}</h2>
                <p>
                  {t(
                    "রিফ্রেশের আগে আমার কেস থেকে সংরক্ষণ করুন।",
                    "Save through My cases before refreshing.",
                  )}
                </p>
                <h3>{t("টাকা দিয়েছি", "Payments made")}</h3>
                <ReceiptImport
                  key={generation}
                  api={api}
                  t={t}
                  apply={(title, value) => {
                    if (
                      (date || amount) &&
                      !window.confirm(
                        t("ফর্মের তথ্য বদলাবেন?", "Replace the payment form?"),
                      )
                    )
                      return;
                    setDate(title);
                    setAmount(value);
                    setRc(true);
                  }}
                />
                <div className="grid">
                  <label className="field">
                    {t("তারিখ ও খাত", "Date and purpose")}
                    <input
                      maxLength={250}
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
                      if (
                        !date.trim() ||
                        payments.length >= 200 ||
                        !(Number(amount) > 0) ||
                        Number(amount) > 1e10
                      )
                        return error(invalid);
                      if (
                        payments.some(
                          (p) =>
                            p.amount === Number(amount) &&
                            date.trim().toLowerCase() ===
                              p.title.trim().toLowerCase(),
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
                        {
                          amount: Number(amount),
                          title: date.trim(),
                          receipt: rc,
                          include: true,
                        },
                      ]);
                      setAmount("");
                      setDate("");
                      setRc(false);
                      changed();
                      error(null);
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
                        changed();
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
                {!!money.cost && (
                  <p>
                    {+money.cost >= total
                      ? t("বাজেট বাকি", "Remaining budget")
                      : t("বাজেট ছাড়িয়েছে", "Over budget")}{" "}
                    {tk(Math.abs(+money.cost - total))}
                  </p>
                )}
                <h3>{t("পে-স্লিপ (ডলার)", "Payslip (USD)")}</h3>
                <Payslip
                  key={generation}
                  api={api}
                  en={en}
                  text={payslip}
                  update={(v) => {
                    setPayslip(v);
                    setMonth("");
                    changed();
                  }}
                  contractPay={r?.contractMonthly ? r.contractPay : null}
                  apply={(v) => {
                    setSlip(v);
                    setMonth("full");
                    changed();
                  }}
                />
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
                <fieldset>
                  <legend>
                    {t(
                      "স্লিপটি কি পুরো মাসের?",
                      "Is this payslip for a full month?",
                    )}
                  </legend>
                  {(["full", "part"] as const).map((k) => (
                    <label key={k}>
                      <input
                        type="radio"
                        name="month"
                        checked={month === k}
                        onChange={() => {
                          setMonth(k);
                          changed();
                        }}
                      />
                      {k === "full"
                        ? t("হ্যাঁ, পুরো মাস", "Yes, a full month")
                        : t("না, বা ছুটি ছিল", "No, or I had absences")}
                    </label>
                  ))}
                </fieldset>
                <div aria-live="polite">
                  {month === "part" ? (
                    <p>
                      {t(
                        "আংশিক মাস চুক্তির সঙ্গে সরাসরি মেলানো যায় না। কত দিনের বেতন এবং কেন কাটা হয়েছে, লিখিত জানতে চান।",
                        "A partial month cannot be compared directly. Ask in writing which days were paid and why anything was deducted.",
                      )}
                    </p>
                  ) : slipReady ? (
                    takeHome < 0 ? (
                      <p>{t(invalid[0], invalid[1])}</p>
                    ) : (
                      slipLines().map((x) => <p key={x}>{x}</p>)
                    )
                  ) : slip.base || month ? (
                    <p>
                      {t(
                        "তিনটি অঙ্ক দিন আর পুরো মাস কি না জানান। কিছু না কাটলে ০ লিখুন।",
                        "Fill all three amounts and answer the question. Enter 0 if nothing was deducted.",
                      )}
                    </p>
                  ) : null}
                </div>
                <h3>{t("অভিযোগ প্রস্তুত করুন", "Prepare a complaint")}</h3>
                {available.length + payments.length > 0 && (
                  <fieldset>
                    <legend>
                      {t(
                        "খসড়ায় কী কী থাকবে?",
                        "What should the draft include?",
                      )}
                    </legend>
                    {available.map(([k, , label]) => (
                      <label key={k}>
                        <input
                          type="checkbox"
                          checked={uses(k)}
                          onChange={(e) => {
                            setOmitted(
                              e.target.checked
                                ? omitted.filter((x) => x !== k)
                                : [...omitted, k],
                            );
                            changed();
                          }}
                        />
                        {label}
                      </label>
                    ))}
                    {payments.map((p, i) => (
                      <label key={"p" + i}>
                        <input
                          type="checkbox"
                          checked={p.include}
                          onChange={(e) => {
                            pay(
                              payments.map((x, j) =>
                                i === j
                                  ? { ...x, include: e.target.checked }
                                  : x,
                              ),
                            );
                            changed();
                          }}
                        />
                        {p.title} · {tk(p.amount)}
                      </label>
                    ))}
                  </fieldset>
                )}
                <div className="row space">
                  <button className="button primary" onClick={generate}>
                    <FileText />
                    {t("খসড়া তৈরি", "Create draft")}
                  </button>
                </div>
                {draft && (
                  <>
                    {stale && (
                      <p role="status" className="info">
                        {t(
                          "এই খসড়ার পর তথ্য বদলেছে। আপনার লেখা রাখা আছে। মিলিয়ে নিন অথবা নতুন খসড়া তৈরি করুন।",
                          "Your information changed after this draft. Your wording is kept. Check it, or create a new draft.",
                        )}
                      </p>
                    )}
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
                    "এখানে দুটি অনুমতির সাতটি চাকরির সারি ও এজেন্সি তালিকার সংরক্ষিত তথ্য আছে। সব চাকরি এতে নেই।",
                    "Coverage includes seven job rows from two permissions and a dated agency directory.",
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
            if (
              window.confirm(
                t(
                  "বর্তমান কাজ সরাবেন? সেভ করা কেস থাকবে।",
                  "Clear current work? Saved cases will remain.",
                ),
              )
            )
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
