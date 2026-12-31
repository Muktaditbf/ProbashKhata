import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Volume2,
  FileText,
  FileCheck,
  Calculator,
  CalendarDays,
  Camera,
  ReceiptText,
  Mic,
  ArrowUpFromLine,
  Trash2,
  Printer,
  X,
  PencilLine,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  Plus,
} from "lucide-react";
import sample from "../../shared/sample.json";
import {
  Duel,
  Graph,
  Slips,
  calm,
  type Cell,
  type Pay,
  type Row as Fact,
  type Tone,
} from "./Desk";
import Destinations, { useCatalogue } from "./Destinations";
import { findAmount, glance, toDigits } from "./source";
import { layoutDraft } from "./draft";
import {
  canHear,
  hear,
  readableLines,
  speakLines,
  hush,
  type HearFailure,
} from "./voice";
import Cases, { type Snapshot, type RecordKey } from "./Cases";
import Payslip from "./Payslip";
import EvenLoan from "./EvenLoan";
import { Missing, Watch, type Need } from "./Guard";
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
type Live = {
  state: "found" | "none" | "offline" | "off";
  at: string | null;
  count: number | null;
  circular: Report["circular"];
  agency: { rl: string; name: string | null; at: string; status: string } | null;
  notice?: { title: string; date: string; url: string; sameFile: boolean } | null;
};
type Report = {
  destination: string | null;
  mixedDestinations: boolean;
  notice: string | null;
  localPay: LocalAmount | null;
  stated: { employer: string | null; jobs: string[]; boesl: boolean };
  circular: {
    notice: string;
    date: string | null;
    closes: string;
    closed: boolean;
    employer: string;
    jobs: string[];
    currency: string;
    pay: number;
    high?: number;
    period?: string;
    fee?: string;
    otherName?: boolean;
    paperPay?: number | null;
    url: string;
    sameJobs: boolean | null;
    samePay: boolean | null;
  } | null;
  localContractPay: LocalAmount | null;
  rl: string;
  sample: boolean;
  license: boolean;
  agencyStatus: string;
  directory: {
    checked: string;
    name: string | null;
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
  permission: {
    memo: string;
    date: string;
    country: [string, string];
    currency: string;
    low: number;
    high: number;
    basis: string;
  } | null;
  gap: number | null;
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
type Note = [string, string, "info"?, [string, string, () => void]?];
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
type Screen = "home" | "report" | "budget" | "evidence" | "help";
const Bars = () => (
  <span className="bars" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);
/** Follow-up money questions, in both languages. */
const questions: [string, string][] = [
  [
    "আপনি কি এই এজেন্সির লোক? কাগজ দেখান।",
    "Do you work for this agency? Please show me proof.",
  ],
  [
    "আমার কাছ থেকে টাকা নেওয়ার লিখিত অনুমতি কোথায়?",
    "Where is the written permission to take money from me?",
  ],
  ["টাকা দেওয়ার সময়ই রসিদ দেবেন তো?", "Will you give me a receipt when I pay?"],
];
const newMoney = {
  cost: "",
  living: "",
  family: "",
  months: "24",
  rate: "120",
  extra: "0",
};
const samples: [string, string, string][] = [
  ["বেতন বাড়িয়ে লেখা", "Overstated pay", sample.offer],
  [
    "বেতন মিলে যায়",
    "Matching pay",
    sample.offer.split("\n").slice(0, 3).join("\n").replace("345", "300") +
      "\nটাকা নিলে রসিদ দেব।",
  ],
  [
    "বেতন লেখা নেই",
    "No pay written",
    sample.offer.replace("Basic USD 345/month | ", ""),
  ],
];
const currencies = [
  "USD", "SAR", "AED", "QAR", "KWD", "OMR", "BHD", "JOD", "MYR", "SGD", "BND",
  "EUR", "GBP", "KRW", "JPY", "MUR", "IQD", "LYD", "AUD",
];
/** One part of a page at a time, so nobody has to scroll to find it. */
function Parts<K extends string>({
  list,
  at,
  set,
  label,
}: {
  list: (readonly [K, string, number?] | false)[];
  at: K;
  set: (k: K) => void;
  label: string;
}) {
  return (
    <div className="parts" role="group" aria-label={label}>
      {list.map(
        (x) =>
          x && (
            <button key={x[0]} data-part={x[0]} aria-pressed={at === x[0]} onClick={() => set(x[0])}>
              {x[1]}
              {!!x[2] && <i>{x[2]}</i>}
            </button>
          ),
      )}
    </div>
  );
}
/** Correct a misread amount. Only the digits in the offer change. */
function PayFix({
  pay,
  apply,
  against,
  worth,
  t,
  n,
}: {
  pay: number;
  apply: (from: number, to: number) => void;
  /** The pay on the other paper, when both state it the same way. */
  against: { name: string; low: number; high: number } | null;
  worth: (difference: number) => string;
  t: (bn: string, en: string) => string;
  n: (v: number) => string;
}) {
  const written = useRef(pay);
  // Fixed while the thumb moves, or the scale would run away from it.
  const [[from, till]] = state(() => {
    const all = [pay, against?.low ?? pay, against?.high ?? pay];
    return [
      Math.floor((Math.min(...all) * 0.7) / 50) * 50,
      Math.ceil((Math.max(...all) * 1.25) / 50) * 50,
    ];
  });
  const [text, setText] = state(String(pay));
  const current = useRef(pay);
  useEffect(() => {
    if (pay === current.current) return;
    current.current = pay;
    setText(String(pay));
  }, [pay]);
  function to(value: string) {
    const v = toDigits(value);
    if (!/^\d{0,6}(\.\d{0,2})?$/.test(v)) return;
    setText(v);
    if (!(+v > 0) || +v === current.current) return;
    apply(current.current, +v);
    current.current = +v;
  }
  const now = +text > 0 ? +text : pay;
  const share = (v: number) =>
    (Math.max(from, Math.min(till, v)) - from) / (till - from);
  const x = (v: number) => `calc(15px + (100% - 30px) * ${share(v)})`;
  const flag = (v: number) => ({
    left: `clamp(66px, ${x(v)}, calc(100% - 66px))`,
  });
  const near = against && Math.min(Math.max(now, against.low), against.high);
  return (
    <>
      {against && near && (
        <>
          <div className="rule" aria-hidden="true">
            <span className="bed" />
            <span
              className="gap"
              style={{
                left: x(Math.min(near, now)),
                width: `calc((100% - 30px) * ${Math.abs(share(now) - share(near))})`,
              }}
            />
            <span className="flag up" style={flag(near)}>
              {against.name} {n(near)}
            </span>
            <input
              type="range"
              tabIndex={-1}
              min={from}
              max={till}
              step={5}
              value={now}
              onChange={(e) => to(e.target.value)}
            />
            <span className="flag dn" style={flag(now)}>
              {t("দালাল", "Offer")} {n(now)}
            </span>
          </div>
          <p className={"note " + (now === near ? "ok" : "bad")}>
            {now === near
              ? t("দুই কাগজের বেতন এক।", "Both papers state the same pay.")
              : worth(now - near)}
          </p>
        </>
      )}
      <div className="fix">
        <label htmlFor="fix">{t("বেতন ভুল পড়েছে?", "Pay read wrongly?")}</label>
      <button
        className="step"
        aria-label={t("৫ ডলার কমান", "Take off 5 dollars")}
        onClick={() => to(String(current.current - 5))}
      >
        −
      </button>
      <input
        id="fix"
        inputMode="decimal"
        value={text}
        onChange={(e) => to(e.target.value)}
      />
      <button
        className="step"
        aria-label={t("৫ ডলার বাড়ান", "Add 5 dollars")}
        onClick={() => to(String(current.current + 5))}
      >
        +
      </button>
      </div>
      {now !== written.current && (
        <button className="button" onClick={() => to(String(written.current))}>
          {t(
            `কাগজে লেখা ${n(written.current)}-এ ফিরুন`,
            `Back to the written ${n(written.current)}`,
          )}
        </button>
      )}
    </>
  );
}
// The server reads these currencies, so do not say that the pay is missing.
const OTHER_MONEY =
  /\b(?:myr|rm|sar|sr|qar|qr|sgd|aed|bnd|dhs?|kwd|kd|omr|bhd|jod|jd|eur|euros?|gbp|krw|jpy|mur|riyals?|dinars?|dirhams?|ringgit)\b|[€£¥₩]|রি(?:ঙ্গি|ংগি)ত|আরএম|রি.{1,2}াল|দিরহাম|দিনার|ইউরো|ইয়েন|পাউন্ড/i;
async function api(path: string, data: object) {
  const file = data instanceof File;
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": file ? "application/octet-stream" : "application/json",
    },
    body: file ? data : JSON.stringify(data),
  });
  if (!res.ok)
    throw new Error(String(res.status), {
      cause: (await res.json().catch(() => null))?.detail,
    });
  return res.json();
}
function App() {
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
    [checked, setChecked] = state<Report | null>(null),
    [live, setLive] = state<Live | "wait" | null>(null);
  const lookup = useRef(0);
  const mark = useRef("");
  const [paper, setPaper] = state<File | null>(null),
    [danger, warnOf] = state(false),
    // Facts the worker already answered or did not know are not asked again.
    [answered, answer] = state<Need[]>([]);
  const seenLive = live && live !== "wait" ? live : null;
  // A notice we compared by its number stays first. The live list fills in the rest.
  const r = checked && {
    ...checked,
    circular: checked.circular ?? seenLive?.circular ?? null,
    agencyStatus:
      seenLive?.agency && ["suspended", "cancelled", "server_locked", "expired"].includes(seenLive.agency.status)
        ? seenLive.agency.status
        : checked.agencyStatus,
  };
  const [busy, setBusy] = state(false),
    [err, error] = state<Note | null>(null),
    [editing, edit] = state(false);
  const [payments, pay] = state<Entry[]>([]),
    [draft, write] = state(""),
    [confirmed, confirm] = state(false);
  const [income, setIncome] = state(""),
    [calc, summary] = state<Summary | null>(null);
  const [money, setMoney] = state(newMoney);
  const [side, setSide] = state<"g" | "c">("g"),
    [picked, choose] = state("pay"),
    // Counts results, so the threads are drawn once for each.
    [run, again] = state(0),
    // A pay the worker just corrected, shown before the server answers.
    [typed, setTyped] = state<number | null>(null),
    [reading, setReading] = state(false),
    [asks, setAsks] = state<boolean[] | null>(null),
    [over, setOver] = state(false);
  const guide = useCatalogue();
  const [currency, setCurrency] = state("USD");
  const pane = useRef<HTMLElement>(null),
    late = useRef<boolean | null>(null);
  const [part, show] = state<"signs" | "fact" | "agency" | "terms" | "next">("signs"),
    [sum, showSum] = state<"cost" | "pay" | "loan" | "more">("cost"),
    [book, showBook] = state<"paid" | "slip" | "letter">("paid");
  const [slip, setSlip] = state({ base: "", cut: "", additional: "" }),
    [listening, setListening] = state(false),
    [speaking, setSpeaking] = state(false);
  const [writing, setWriting] = state(false),
    // Set once the worker agrees that sound or text may leave this device.
    agreed = useRef(false);
  const stopHearing = useRef<(discard?: boolean) => void>(() => {}),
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
  const clock = (s: string | null) => (s ?? "").replace(/\d/g, (d) => n(+d));
  const day = (iso: string) =>
    new Date(iso + "T00:00").toLocaleDateString(en ? "en-GB" : "bn-BD", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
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
    hush();
    setSpeaking(false);
    stopHearing.current(true);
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
  // Good news clears itself. Warnings stay until they are closed.
  useEffect(() => {
    if (!err?.[2]) return;
    const timer = setTimeout(() => error(null), 9000);
    return () => clearTimeout(timer);
  }, [err]);
  useEffect(() => {
    if (asks)
      document.querySelector(".ask")?.scrollIntoView({
        behavior: calm() ? "auto" : "smooth",
        block: "nearest",
      });
  }, [!!asks]);
  // The answer follows every change. The button still explains what is missing.
  useEffect(() => {
    if (screen !== "budget") return;
    const now = ++sums.current;
    let schedule: ReturnType<typeof financing> = null;
    try {
      schedule = financing(borrowed, loan);
    } catch {
      return summary(null);
    }
    if (!income || Object.values(money).some((v) => !v)) return summary(null);
    const timer = setTimeout(async () => {
      try {
        const x: Summary = await api(schedule ? "budget/schedule" : "budget", {
          ...money,
          wage: income,
          ...schedule,
        });
        if (now !== sums.current) return;
        summary(x);
        const slow = x.months === null || x.months > +money.months;
        if (late.current !== null && late.current !== slow)
          error(
            slow
              ? [
                  "চুক্তি শেষ হওয়ার আগে খরচ উঠবে না।",
                  "The contract ends before the cost is covered.",
                ]
              : [
                  "এখন চুক্তির মধ্যেই খরচ উঠছে।",
                  "The cost is now covered within the contract.",
                  "info",
                ],
          );
        late.current = slow;
      } catch {
        if (now === sums.current) summary(null);
      }
    }, 160);
    return () => clearTimeout(timer);
  }, [screen, income, money, borrowed, loan]);
  function go(s: Screen) {
    hush();
    setSpeaking(false);
    stopHearing.current(true);
    setScreen(s);
    error(null);
    late.current = null;
    pane.current?.scrollTo(0, 0);
  }
  /** Evidence changed: keep the worker's wording but ask for a fresh review. */
  function changed() {
    setStale(true);
    confirm(false);
  }
  /** Show the first answer at once, then ask the government site. */
  function result(x: Report | null, text = offer) {
    const now = ++lookup.current;
    setChecked(x);
    setLive(x && !x.sample ? "wait" : null);
    warnOf(false);
    if (!x || x.sample) return;
    api("live", { offer: text, digest: mark.current })
      .catch(() => ({ state: "offline" }))
      .then((found) => {
        if (now === lookup.current) setLive(found as Live);
      });
  }
  function clearDerived() {
    suggest(null);
    version.current++;
    sums.current++;
    setMonth("");
    setTyped(null);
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
      go("home");
      setBusy(true);
      api("check", { offer: x.offer, contract: x.contract })
        .then((report) => {
          if (at === version.current) {
            open(report);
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
    setPaper(null);
    mark.current = "";
    answer([]);
    setActive(null);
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
    setMoney(newMoney);
    setCurrency("USD");
    setAsks(null);
    setAmount("");
    setDate("");
    setRc(false);
    go("home");
  }
  function open(x: Report) {
    result(x);
    setTyped(null);
    setAsks(null);
    setSide(x.gap ? "c" : "g");
    choose("pay");
    show("signs");
    again((v) => v + 1);
    go("report");
  }
  function usdIncome(x: Report) {
    const usd = (x.contractMonthly && x.contractPay) || (x.monthly && x.pay);
    return usd && (currency === "USD" || x.sample) ? String(usd) : "";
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
      // Preserve an existing budget's unit. A changed unit requires a new rate.
      if (x.localPay && !income && !Number(money.extra) && !money.cost) {
        setCurrency(x.localPay.currency);
        setMoney((m) => ({ ...m, rate: "" }));
      }
      setIncome(usdIncome(x));
      summary(null);
      open(x);
    } catch {
      error([
        "যাচাই করা যায়নি। সার্ভার চালু আছে কি দেখুন।",
        "Could not verify. Check the server.",
      ]);
    } finally {
      setBusy(false);
    }
  }
  /** Facts typed or confirmed by the worker join the offer, so the same rules read them. */
  function addFacts(lines: string[], asked: Need[]) {
    answer((old) => [...old, ...asked]);
    if (!lines.length) return;
    const text = offer.trimEnd() + "\n" + lines.join("\n");
    if (text.length > 16000)
      return error(["লেখাটা অনেক বড়। আগে একটু ছোট করুন।", "The text is too long. Shorten it first."]);
    clearDerived();
    setOffer(text);
    check(text, contract);
  }
  function openAsk() {
    error(null);
    setAsks((a) => a ?? questions.map(() => false));
  }
  /** Swap one amount in the offer and check again without leaving the result. */
  function setPay(from: number, to: number) {
    const hit = findAmount(offer, from);
    if (!hit) return;
    const text = offer.slice(0, hit.start) + to + offer.slice(hit.end);
    const now = ++version.current;
    setTyped(to);
    setOffer(text);
    setQuality((prev) => ({ ...prev, offer: [] }));
    setAnchors((a) => ({ ...a, offer: [] }));
    changed();
    setTimeout(async () => {
      if (now !== version.current) return;
      try {
        const x: Report = await api("check", { offer: text, contract });
        if (now !== version.current) return;
        result(x, text);
        setTyped(null);
        setIncome(usdIncome(x));
      } catch {
        // The old verdict no longer describes this text.
        if (now !== version.current) return;
        result(null);
        go("home");
        error(invalid);
      }
    }, 250);
  }
  function trySample(text = sample.offer) {
    if (
      (offer || payments.length || income || contract) &&
      !window.confirm(
        t("আগের কেস সরিয়ে নমুনা খুলবেন?", "Replace this case with the sample?"),
      )
    )
      return;
    clear();
    setOffer(text);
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
    check(text, sample.contract);
  }
  async function loadFile(file?: File, second = false) {
    if (!file) return;
    go("home");
    setBusy(true);
    setReading(true);
    try {
      if (file.size > 12582912) throw new Error("413");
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
      } else {
        setOffer(text);
        setPaper(file);
        mark.current = doc.digest;
        answer([]);
      }
      error([
        "নথি থেকে পাওয়া লেখা মিলিয়ে নিন।",
        "Review the extracted text.",
        "info",
      ]);
    } catch (e) {
      if (e instanceof Error && e.message === "429")
        return error([
          "এখন অনেকে নথি দিচ্ছেন। এক মিনিট পরে আবার চেষ্টা করুন, অথবা লিখুন।",
          "Many documents are being read now. Try again in a minute, or type instead.",
        ]);
      if (e instanceof Error && e.cause === "short_pdf_required")
        return error([
          "পিডিএফটি ৫ পাতার বেশি, বা পাসওয়ার্ড দেওয়া। যে পাতায় বেতন ও শর্ত আছে শুধু সেগুলোর ছবি বা পিডিএফ দিন।",
          "This PDF has more than 5 pages or a password. Send only the pages with the pay and terms.",
        ]);
      if (e instanceof Error && e.message === "413")
        return error([
          "ফাইলটি ১২ এমবির চেয়ে বড়। যে পাতায় বেতন ও শর্ত আছে তার ছবি দিন।",
          "This file is over 12 MB. Send a photo of the page with the pay and terms.",
        ]);
      error([
        "লেখা পড়া যায়নি। আলোতে সোজা করে আবার ছবি তুলুন, অথবা লিখুন।",
        "Could not read any text. Take the photo again in good light, or type instead.",
      ]);
    } finally {
      setBusy(false);
      setReading(false);
    }
  }
  function mayUseVoice() {
    return (agreed.current ||= window.confirm(
      t(
        "কণ্ঠের জন্য আপনার কথা বা এই পাতার লেখা গুগলের কাছে যায়, আর গুগল তা নিজের সেবা উন্নত করতে রাখতে পারে। নাম, পাসপোর্ট বা ফোন নম্বর বলবেন না। যা শুনবেন তা এআই কণ্ঠ। চালু করবেন?",
        "Voice sends your words or this page's text to Google, which may keep them to improve its services. Do not say names, passport or phone numbers. The voice you hear is AI. Continue?",
      ),
    ));
  }
  function speak() {
    if (speaking) {
      hush();
      return setSpeaking(false);
    }
    if (!mayUseVoice()) return;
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
    if (!mayUseVoice()) return;
    hush();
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
        setWriting(false);
        if (failure) error(hearing[failure]);
      },
      () => setWriting(true),
    );
  }
  function fileButton(second = false) {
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
          className="button"
          htmlFor={id}
          title={t("ছবি বা পিডিএফ দিন", "Upload photo or PDF")}
        >
          {second ? <ArrowUpFromLine /> : <Camera />}
          <span>
            {second
              ? t("চুক্তির ছবি বা পিডিএফ", "Contract photo or PDF")
              : t("ছবি দিন", "Photo")}
          </span>
        </label>
      </>
    );
  }
  function field(
    label: string,
    value: string,
    onChange: (x: string) => void,
    range?: [number, number, number],
  ) {
    const set = (x: string) => {
      const v = toDigits(x);
      if (!/^\d{0,10}(\.\d{0,4})?$/.test(v)) return;
      onChange(v);
      changed();
    };
    return (
      <div className={range && "knob"}>
        <label className="field">
          {label}
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {range && (
          <input
            type="range"
            tabIndex={-1}
            aria-hidden="true"
            min={range[0]}
            max={range[1]}
            step={range[2]}
            value={value || range[0]}
            onChange={(e) => set(e.target.value)}
          />
        )}
      </div>
    );
  }
  async function recalc(w = income) {
    summary(null);
    error(null);
    if (!w || Object.values(money).some((v) => !v)) {
      showSum(money.cost && money.living && money.family ? "pay" : "cost");
      return error(invalid);
    }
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
  const promised = !r?.contractMonthly
    ? null
    : (r.localContractPay ?? (r.contractPay ? { currency: "USD", amount: r.contractPay } : null));
  // Only a full month on the same contract basis is comparable.
  const slipReady = month === "full" && Object.values(slip).every(Boolean);
  const takeHome = +slip.base - +slip.cut + +slip.additional;
  const diff =
    slipReady && promised ? Math.round((+slip.base - promised.amount) * 100) / 100 : null;
  const cash = (v: number) =>
    !promised || promised.currency === "USD" ? "$" + n(v) : promised.currency + " " + n(v);
  const statuses: Record<string, string> = {
    matched: t("বেতন মিলেছে", "Salary matches"),
    mismatch: t("বেতনে অমিল", "Salary mismatch"),
    missing: t("বেতন লেখা নেই", "Salary missing"),
    unverified: t("বেতন যাচাই করা যায়নি", "Salary unverified"),
  };
  const clauses: Record<string, string> = {
    food: t("খাবার নিয়োগকর্তা দেবেন", "Employer provides meals"),
    medical_paid: t(
      "চিকিৎসার খরচ নিয়োগকর্তার",
      "Employer pays for medical care",
    ),
    ticket_paid: t(
      "যাওয়া ও ফেরার খরচ নিয়োগকর্তার",
      "Employer pays travel both ways",
    ),
    passport_kept: t("পাসপোর্ট আপনার কাছেই থাকবে", "You keep your passport"),
    no_deductions: t(
      "বেতন থেকে টাকা কাটা যাবে না বলা আছে",
      "Says pay will not be deducted",
    ),
    exit_cost: t(
      "আগে চাকরি ছাড়লে আপনাকে টাকা দিতে হতে পারে",
      "You may have to pay if you leave early",
    ),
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
    no_worker_cost: t(
      "কাগজ বলছে আপনার কোনো টাকা লাগবে না",
      "The paper says you pay nothing",
    ),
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
    rate:
      currency === "USD"
        ? t("১ ডলারে কত টাকা", "BDT per USD")
        : t(`১ ${currency} = কত টাকা`, `BDT per ${currency}`),
    living: t("নিজের মাসিক খরচ (৳)", "Monthly living cost (৳)"),
    family: t("পরিবারের বরাদ্দ (৳)", "Monthly family budget (৳)"),
    months: t("চুক্তি কত মাস", "Contract months"),
    extra:
      currency === "USD"
        ? t("বাড়তি আয় (ডলার/মাস)", "Extra USD/month")
        : t(`বাড়তি আয় (${currency}/মাস)`, `Extra ${currency}/month`),
  };
  const tabs: [Screen, typeof Calculator, string][] = [
    ["home", FileCheck, t("যাচাই", "Check")],
    ["budget", CalendarDays, t("খরচ", "Cost")],
    ["evidence", ReceiptText, t("খাতা", "Records")],
  ];
  const tab = screen === "budget" ? 1 : screen === "evidence" ? 2 : 0;
  const official = (
    <a
      className="button"
      href="https://raims.oep.gov.bd/agencies"
      target="_blank"
      rel="noreferrer"
    >
      {t("সরকারি তালিকায় অফিস খুঁজুন", "Find the official office")}
    </a>
  );
  const listen = (
    <button className="listen button" onClick={speak}>
      {speaking ? <Bars /> : <Volume2 />}
      {speaking ? t("থামান", "Stop") : t("শুনুন", "Listen")}
    </button>
  );
  const helpTitle = t("কীভাবে যাচাই করব?", "How do I check?");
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
    go("home");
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
          {hit ? t("লেখায় দেখুন", "See in text") : t("লেখা ঠিক করুন", "Fix text")}
        </button>
      </div>
    );
  }
  function gaps(x: Report) {
    const list: string[] = [];
    if (x.circular) {
      list.push(
        t(
          "এই কাজের বিজ্ঞপ্তি সরকারি ওয়েবসাইটে আছে। তবে যে কাগজটি দিয়েছে সে বোয়েসেলের লোক কি না, তা এতে জানা যায় না।",
          "This notice is on the government website. That does not show whether the person who gave it to you works for BOESL.",
        ),
      );
      if (x.circular.otherName)
        list.push(
          t(
            `সরকারি পাতায় কোম্পানির নাম “${x.circular.employer}”। কাগজের নামের সঙ্গে মিলিয়ে নিন।`,
            `The government page names the company “${x.circular.employer}”. Compare it with the paper.`,
          ),
        );
      const last = day(x.circular.closes);
      if (x.circular.closed)
        list.push(
          t(
            `আবেদনের শেষ দিন ছিল ${last}। কেউ এখন আবেদন করিয়ে দেবে বললে বিশ্বাস করবেন না।`,
            `Applications closed on ${last}. Do not trust anyone who offers to apply for you now.`,
          ),
        );
      return list;
    }
    if (x.missingRL && x.stated.boesl)
      list.push(
        t(
          "কাগজে সরকারি প্রতিষ্ঠান বোয়েসেলের নাম আছে। কাগজটি নকল কি না, আমরা জানি না। একই নম্বরের বিজ্ঞপ্তি boesl.gov.bd-তে আছে কি না দেখুন।",
          "The paper names BOESL, the state recruiter. We cannot tell if it is a copy. Look for the same notice number on boesl.gov.bd.",
        ),
      );
    else if (x.missingRL)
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
    else if (x.agencyStatus === "name_unchecked")
      list.push(
        t(
          "এজেন্সির নাম বাংলায় লেখা, সরকারি তালিকা ইংরেজিতে। নিচের নামের সঙ্গে নিজে মিলিয়ে নিন।",
          "The agency name is in Bengali but the official list is in English. Compare it with the name below yourself.",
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
          "একাধিক দেশের নাম পাওয়া গেছে। একই দেশের কাগজ দিন।",
          "Several destinations found. Use papers for one country.",
        ),
      );
    else if (x.localPay && x.monthly) return list;
    else if (x.destination && !x.pay)
      list.push(
        t(
          "চুক্তিতে কোন মুদ্রা, মাসিক না মূল বেতন, লিখিত জেনে নিন।",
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
          "অনুমতিপত্রে বেতন অন্যভাবে লেখা (মুদ্রা, মাসিক বা মূল বেতন)। তাই অঙ্ক দুটি শুধু পাশাপাশি দেখানো হয়েছে।",
          "The permission states pay differently (currency, monthly or basic), so the amounts are only shown side by side.",
        ),
      );
    return list;
  }
  const isPayment = (c: Report["clauses"][number]) =>
    c.kind === "pay_now" || c.kind === "receipt";
  function localSource(id: "offer-text" | "contract-text", text: string) {
    return (
      <div className="source">
        <small>
          {id === "offer-text" && r?.monthly
            ? t("কাগজে মাসিক মূল বেতন লেখা।", "The paper says basic monthly pay.")
            : t(
                "এটি মাসিক মূল বেতন কি না, নিজে মিলিয়ে নিন।",
                "Confirm the pay period and basis yourself.",
              )}
        </small>
        <button onClick={() => fixAmount(id, text, null)}>
          <PencilLine />
          {t("লেখা ঠিক করুন", "Fix text")}
        </button>
      </div>
    );
  }
  function clauseLine(c: Report["clauses"][number], i: number) {
    return (
      <div className={"line" + (isPayment(c) ? " bad" : "")} key={i}>
        <b>{clauses[c.kind]}</b>
        <small>
          {c.source === "offer" ? t("অফার", "Offer") : t("চুক্তি", "Contract")} ·
          “{c.quote}”
        </small>
      </div>
    );
  }
  /** The amount exactly as the permission labels it. */
  function officialPay(x: Report) {
    const p = x.permission;
    if (!p) return ["", ""];
    const amount =
      p.currency === "USD" ? "$" + n(p.low) : p.currency + " " + n(p.low);
    const basis: Record<string, string> = {
      basic_monthly: t("মাসিক মূল বেতন", "basic monthly pay"),
      monthly: t("মাসিক বেতন", "monthly pay"),
      gross_monthly: t("মাসে সব মিলিয়ে", "gross monthly pay"),
      basic: t("মূল বেতন, সময়কাল লেখা নেই", "basic pay, period not stated"),
      stated: t("বেতন, সময়কাল লেখা নেই", "pay, period not stated"),
    };
    return [amount + (p.high > p.low ? "–" + n(p.high) : ""), basis[p.basis]];
  }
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
                `মূল বেতন চুক্তির চেয়ে ${cash(-diff)} কম।`,
                `Basic pay is ${cash(-diff)} below the contract.`,
              )
            : t(
                `মূল বেতন চুক্তির চেয়ে ${cash(diff)} বেশি।`,
                `Basic pay is ${cash(diff)} above the contract.`,
              ),
      +slip.cut
        ? t(
            `কাটা হয়েছে ${cash(+slip.cut)}। কারণ লিখিত জানতে চান।`,
            `${cash(+slip.cut)} was deducted. Ask for the reason in writing.`,
          )
        : "",
      t(
        `এই হিসাবে হাতে থাকে ${cash(takeHome)}।`,
        `That leaves ${cash(takeHome)} in hand.`,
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
                    r.circular
                      ? t("সরকারি বিজ্ঞপ্তি", "Government notice") + " — " + r.circular.notice
                      : statuses[r.status],
                    deltaText(r),
                    r.reference
                      ? t("অনুমতিতে এই পদ", "This job in the permission") +
                        " — " +
                        `${r.reference[0]}, ${r.reference[1]}, ${officialPay(r).join(" ")}`
                      : "",
                    r.url || r.circular
                      ? t("উৎস", "Source") + " — " + (r.url ?? r.circular?.url)
                      : "",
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
  // One line per fact, the same on every paper.
  const none = t("লেখা নেই", "Not stated");
  const usd = (v: number) => t(n(v) + " ডলার", "$" + n(v));
  /** A difference in the currency both papers use. */
  const own = (v: number) => (r?.localPay ? r.localPay.currency + " " : "$") + n(v);
  const signed = (v: number) => (v > 0 ? "+" : "−") + n(Math.abs(v));
  const cell = (text: string, empty = none): Cell =>
    text ? [text] : [empty, true];
  const seen = glance(offer);
  const has = (source: string, kind: string) =>
    r?.clauses.find((c) => c.source === source && c.kind === kind)?.quote;
  const offerPay = typed ?? r?.pay ?? null;
  const jobs = r?.stated.jobs ?? [];
  const jobText =
    jobs.length > 1
      ? t(`${n(jobs.length)}টি পদ`, `${jobs.length} jobs`)
      : jobs[0] || r?.stated.employer || "";
  function facts(face: "g" | "c"): Fact[] {
    const names: Record<string, string> = {
      job: t("কাজ", "Job"),
      pay: t("বেতন", "Pay"),
      food: t("খাবার", "Meals"),
      money: t("টাকা চাওয়া", "Asking for money"),
      over: t("ওভারটাইম", "Overtime"),
    };
    // The letters we hold are only copied for employer, job, pay and fee.
    const blank: Cell = [t("তথ্য নেই", "No data"), true];
    const later: Cell = [t("যাচাই বাকি", "Not checked"), true];
    const line = (
      key: string,
      tone: Tone,
      o: Cell,
      g: Cell,
      c: Cell = blank,
      sign?: string,
    ) => ({ key, name: names[key], tone, o, g, c, sign });
    const free = t("ফ্রি", "Free");
    if (!offer)
      return [
        line("job", "ok", ["Plastic Technician"], ["Plastic Technician"]),
        line("pay", "bad", [usd(345)], [usd(300)], blank, signed(45)),
        line("food", "nil", [free], blank),
        line("money", "bad", [t("আজই ৫০ হাজার", "৳50,000 today")], blank),
      ];
    const rush = r ? has("offer", "pay_now") : seen.rush,
      late = r ? has("offer", "receipt") : seen.late;
    const asked = cell(
      rush
        ? t("এখনই চাইছে", "Wants it now")
        : late
          ? t("রসিদ পরে", "Receipt later")
          : has("offer", "no_worker_cost")
            ? t("লাগবে না", "Nothing to pay")
            : "",
      r ? none : later[0],
    );
    if (!r)
      return [
        line("job", "nil", later, later),
        line("pay", "nil", cell(seen.pay ? usd(seen.pay) : "", later[0]), later),
        line("food", "nil", later, later),
        line("money", rush || late ? "bad" : "nil", asked, later),
      ];
    const amount = (v: number | null, local: LocalAmount | null) =>
      cell(local ? `${local.currency} ${n(local.amount)}` : v ? usd(v) : "");
    const eat = (s: string) =>
      cell(
        has(s, "food")
          ? free
          : has(s, "paid_food")
            ? t("নিজের খরচ", "You pay")
            : "",
      );
    const extra = (s: string) =>
      cell(
        has(s, "fixed_overtime")
          ? t("নিশ্চিত", "Guaranteed")
          : has(s, "overtime")
            ? t("নিশ্চিত নয়", "Not certain")
            : "",
      );
    const unknown: Cell = [t("পাওয়া যায়নি", "Not found"), true];
    // Our copy is small. Never suggest that the government itself has no record.
    const absent: Cell = [
      live === "wait"
        ? t("খুঁজছি…", "Looking…")
        : seenLive?.state === "none"
          ? t("তালিকায় নেই", "Not on the list")
          : t("আমাদের কাছে নেই", "Not in our copy"),
      true,
    ];
    const notice = r.circular;
    const tell = (same?: boolean | null): Tone => (same == null ? "nil" : same ? "ok" : "bad");
    const free0 = !!notice && (!notice.fee || notice.fee === "Free");
    const posts = (list: string[]): Cell => [
      list.length > 1 ? t(`${n(list.length)}টি পদ`, `${list.length} jobs`) : list[0],
    ];
    const job: Cell = r.reference ? [r.reference[1]] : unknown;
    const same =
      r.reference &&
      r.reference
        .slice(0, 2)
        .every((x) => contract.toLowerCase().includes(String(x).toLowerCase()));
    const gap = face === "g" ? r.delta : r.change != null ? r.change : r.gap;
    const judge = (field: string): Tone =>
      face === "g"
        ? "nil"
        : ((
            { matched: "ok", mismatch: "bad" } as Record<string, Tone>
          )[r.terms[field]?.status] ?? "nil");
    const p = r.permission;
    const rows = [
      line(
        "job",
        face === "g" && notice
          ? tell(notice.sameJobs)
          : (face === "g" ? r.reference : same)
            ? "ok"
            : "nil",
        r.reference || !jobText ? job : [jobText],
        notice ? posts(notice.jobs) : r.reference ? job : absent,
        same ? job : unknown,
      ),
      line(
        "pay",
        face === "g" && notice ? tell(notice.samePay) : gap == null ? "nil" : gap ? "bad" : "ok",
        amount(
          offerPay,
          r.localPay ??
            (notice?.paperPay ? { currency: notice.currency, amount: notice.paperPay } : null),
        ),
        p
          ? [p.currency === "USD" && p.low === p.high ? usd(p.low) : officialPay(r)[0]]
          : notice
            ? [
                `${notice.currency} ${n(notice.pay)}` +
                  (notice.high && notice.high > notice.pay ? "–" + n(notice.high) : "") +
                  (notice.period === "daily" ? t(" দিনে", " a day") : ""),
              ]
            : absent,
        amount(r.contractPay, r.localContractPay),
        gap ? signed(face === "g" ? gap : -gap) : undefined,
      ),
      line("food", judge("food"), eat("offer"), blank, eat("contract")),
      line(
        "money",
        rush || late ? "bad" : free0 && has("offer", "no_worker_cost") ? "ok" : "nil",
        asked,
        free0
          ? [t("লাগবে না", "Nothing to pay")]
          : notice
            ? [t("আবেদন ফি ", "Form fee ") + tk(parseInt(notice.fee ?? "0"))]
            : r.fee ? [t("সীমা ", "Limit ") + tk(r.fee.limit)] : blank,
        cell(""),
      ),
    ];
    return face === "g"
      ? rows
      : [...rows, line("over", judge("overtime"), extra("offer"), blank, extra("contract"))];
  }
  /** What the paper did not say, in the order it is asked. */
  function needs(x: Report): Need[] {
    // A phone number or two words on their own are a lookup, not an offer.
    if (x.sample || x.notice || (offer.match(/[A-Za-z\u0980-\u09ff]{3,}/g) ?? []).length < 4) return [];
    const known: Record<Need, boolean> = {
      country: !!(x.destination || x.mixedDestinations || x.permission),
      employer: !!(x.stated.employer || x.reference || x.circular),
      job: !!(x.stated.jobs.length || x.reference || x.circular),
      pay: !!(offerPay || x.localPay || x.circular?.paperPay || x.circular?.samePay != null),
      licence: !x.missingRL || x.stated.boesl,
    };
    return (Object.keys(known) as Need[]).filter((k) => !known[k] && !answered.includes(k));
  }
  const face = r && contract ? side : "g",
    rows = facts(face),
    row = rows.find((x) => x.key === picked) ?? rows[1];
  const agencyBad =
    !!r &&
    ["conflict", "cancelled", "suspended", "server_locked", "expired"].includes(
      r.agencyStatus,
    );
  const settled =
    !!r && r.status === "matched" && r.license && !(r.gap && r.gap < 0) && !danger;
  const alarm =
    !settled &&
    (agencyBad ||
      danger ||
      [...facts("g"), ...(contract ? facts("c") : [])].some(
        (x) => x.tone === "bad",
      ));
  /** What one line means, and what to ask about it. */
  function detail(x: Report): [string, string, string] {
    const c = face === "c";
    if (row.key === "job")
      return row.tone === "ok"
        ? [
            t("কাজের নাম মিলেছে", "The job matches"),
            c
              ? t("অফার আর চুক্তি একই কাজের।", "Both papers are for the same job.")
              : x.circular
                ? t(
                    "সরকারি বিজ্ঞপ্তিতে একই কোম্পানি আর একই পদ আছে।",
                    "The government notice has the same company and jobs.",
                  )
              : t(
                  "এই কাজের অনুমতি আছে। তবে যে টাকা চাইছে সে এজেন্সির লোক কি না, তা এতে জানা যায় না।",
                  "This job has a permission. That does not show whether the person asking for money works for the agency.",
                ),
            t(
              x.circular
                ? "আপনি কি বোয়েসেলের লোক? পরিচয়পত্র দেখান।"
                : "আপনি কি এই এজেন্সির লোক? পরিচয়পত্র দেখান।",
              x.circular
                ? "Do you work for BOESL? Please show me your ID."
                : "Do you work for this agency? Please show me your ID.",
            ),
          ]
        : [
            t("কাজটি মেলানো যায়নি", "The job could not be matched"),
            c
              ? t(
                  "দুই কাগজে একই কোম্পানি আর একই পদ পাওয়া যায়নি।",
                  "The same company and job title were not found on both papers.",
                )
              : t(
                  "আমাদের কপিতে সব অনুমতি নেই। কোম্পানি, পদ আর স্মারক নম্বর হুবহু মিললে তবেই খুঁজে পাওয়া যায়।",
                  "We do not hold every permission. The company, job title and memo number must match exactly.",
                ),
            t(
              "কোন কোম্পানি, কোন কাজ? অনুমতির স্মারক নম্বর লিখে দিন।",
              "Which company and which job? Please write down the permission's memo number.",
            ),
          ];
    const offered = x.circular;
    const officialRange =
      offered &&
      `${offered.currency} ${n(offered.pay)}` +
        (offered.high && offered.high > offered.pay ? "–" + n(offered.high) : "");
    if (row.key === "pay" && !c && x.circular && x.circular.samePay != null)
      return x.circular.samePay
        ? [
            t("বেতন মিলেছে", "The pay matches"),
            t(
              "কাগজ আর সরকারি বিজ্ঞপ্তিতে একই বেতন লেখা।",
              "The paper and the government notice state the same pay.",
            ),
            t("এই বেতন কি চুক্তিতেও লেখা থাকবে?", "Will the contract state this pay too?"),
          ]
        : [
            t("বেতন মেলেনি", "The pay is different"),
            t(
              `সরকারি বিজ্ঞপ্তিতে ${officialRange} লেখা। কাগজটি বদলানো হতে পারে।`,
              `The government notice says ${officialRange}. The paper may have been changed.`,
            ),
            t(
              "সরকারি বিজ্ঞপ্তিতে অন্য বেতন লেখা কেন? লিখে দিন।",
              "Why does the government notice state a different pay? Please put it in writing.",
            ),
          ];
    if (row.key === "pay") {
      const other = c ? t("চুক্তিতে", "The contract") : t("অনুমতিতে", "The permission");
      const gap = c ? -(x.change ?? x.gap ?? 0) : (x.delta ?? 0);
      const sum = (v: number) => (x.localPay ? own(v) : usd(v));
      if (row.tone === "ok")
        return [
          t("বেতন মিলেছে", "The pay matches"),
          c
            ? t("অফার আর চুক্তিতে একই বেতন লেখা।", "The offer and the contract state the same pay.")
            : deltaText(x),
          t(
            "এই বেতন কি চুক্তিতেও লেখা থাকবে?",
            "Will the contract state this pay too?",
          ),
        ];
      if (row.tone === "bad")
        return [
          gap > 0
            ? t(`বেতন ${sum(gap)} বেশি বলছে`, `The offer says ${sum(gap)} more`)
            : t(`বেতন ${sum(-gap)} কম বলছে`, `The offer says ${sum(-gap)} less`),
          c
            ? t(
                "চুক্তিতে যা লেখা, সাধারণত সেটাই পাবেন।",
                "You will usually be paid what the contract says.",
              )
            : t(
                "সই করার আগে চুক্তিতে কোন অঙ্ক লেখা, দেখে নিন।",
                "Before you sign, check which figure the contract states.",
              ),
          t(
            `${other} অন্য অঙ্ক লেখা। আপনি ${sum(x.localPay?.amount ?? offerPay ?? 0)} বলছেন কেন? লিখে দিন।`,
            `${other} states a different figure. Why do you say ${sum(x.localPay?.amount ?? offerPay ?? 0)}? Please put it in writing.`,
          ),
        ];
      return [
        offerPay || x.localPay
          ? t("বেতন মেলানো যায়নি", "The pay could not be compared")
          : t("বেতনের অঙ্ক পাওয়া যায়নি", "No clear pay found"),
        offerPay || x.localPay
          ? t(
              "একই কাজ, একই মুদ্রা আর একই ধরনের বেতন না হলে মেলানো ঠিক নয়।",
              "Only the same job, currency and kind of pay can be compared.",
            )
          : t(
              "“ভালো বেতন” কোনো কথা নয়। অঙ্কটা লিখে নিন।",
              "“Good pay” is not a promise. Get the figure in writing.",
            ),
        t(
          x.localPay && x.monthly
              ? "এই বেতন কি চুক্তিতেও লেখা থাকবে?"
              : "মূল বেতন মাসে কত, কোন মুদ্রায়? লিখে দিন।",
          x.localPay && x.monthly
              ? "Will the contract state this pay too?"
              : "What is the basic monthly pay, and in which currency? Please write it down.",
        ),
      ];
    }
    if (row.key === "food")
      return [
        row.tone === "bad"
          ? t("খাবার নিয়ে দুই রকম কথা", "The papers disagree on meals")
          : row.tone === "ok"
            ? t("খাবারের কথা মিলেছে", "Meals match")
            : has("offer", "food")
              ? t("খাবার ফ্রি, শুধু অফারে লেখা", "Free meals, but only in the offer")
              : t("খাবারের কথা নিশ্চিত নয়", "Meals are not settled"),
        t(
          "খাবার নিজের হলে মাসের খরচ বাড়বে।",
          "If you pay for food, your monthly costs go up.",
        ),
        t(
          "খাবারের খরচ কে দেবে? চুক্তিতে লিখে দিন।",
          "Who pays for meals? Please write it in the contract.",
        ),
      ];
    if (row.key === "money")
      return [
        has("offer", "pay_now")
          ? t("এখনই টাকা চাইছে", "They want money now")
          : has("offer", "receipt")
            ? t("রসিদ পরে দেবে বলছে", "They promise a receipt later")
            : has("offer", "no_worker_cost")
              ? t("কাগজ বলছে টাকা লাগবে না", "The paper says you pay nothing")
              : t("টাকার চাপ পাওয়া যায়নি", "No pressure to pay found"),
        t(
          "রসিদ না থাকলে টাকা দেওয়ার প্রমাণ থাকে না। টাকা দেওয়ার সময়ই রসিদ নিন।",
          "Without a receipt you cannot prove you paid. Take it when you pay, not later.",
        ),
        t(
          has("offer", "no_worker_cost")
            ? "কাগজে লেখা আমার কোনো টাকা লাগবে না। তাহলে টাকা চাইছেন কেন?"
            : "টাকা নেওয়ার লিখিত অনুমতি কোথায়? রসিদ কি সঙ্গে সঙ্গে দেবেন?",
          has("offer", "no_worker_cost")
            ? "The paper says I pay nothing. Then why are you asking for money?"
            : "Where is your written permission to take money? Will I get the receipt at once?",
        ),
      ];
    return [
      t("ওভারটাইমের আয় ধরবেন না", "Do not count on overtime"),
      t(
        "ওভারটাইম কাজ থাকলে তবেই হয়। এই আয় ধরে হিসাব করবেন না।",
        "Overtime depends on the work available. Leave it out of your plans.",
      ),
      t(
        "ওভারটাইম না থাকলে মাসে মোট কত পাব?",
        "How much will I get in a month without overtime?",
      ),
    ];
  }
  function select(key: string) {
    if (!offer) return trySample();
    if (screen !== "report") return;
    choose(key);
    show("fact");
    if (innerWidth <= 1120)
      setTimeout(
        () =>
          document.querySelector("#fact")?.scrollIntoView({
            block: "nearest",
            behavior: calm() ? "auto" : "smooth",
          }),
        60,
      );
  }
  function step(by: number) {
    const i = rows.indexOf(row);
    choose(rows[(i + by + rows.length) % rows.length].key);
  }
  function addContract() {
    edit(true);
    go("home");
    setTimeout(() => {
      const box = document.querySelector<HTMLElement>("#contract-text");
      box?.focus({ preventScroll: true });
      box?.scrollIntoView({ block: "center" });
    }, 50);
  }
  function copy(text: string) {
    navigator.clipboard
      ?.writeText(text)
      .then(
        () => error(["কপি হয়েছে।", "Copied.", "info"]),
        () => error(["কপি করা যায়নি।", "Could not copy."]),
      );
  }
  /** What a difference in monthly pay adds up to over the contract. */
  function worth(gap: number) {
    const rate = (currency === "USD" && +money.rate) || 120,
      months = +money.months || 24,
      total = Math.abs(gap) * rate;
    return t(
      `মাসে ${n(total)} টাকা ${gap > 0 ? "বেশি" : "কম"} বলছে, ${n(months)} মাসে ${n(total * months)} টাকা। (১ ডলার ${n(rate)} টাকা ধরে)`,
      `The offer says ৳${n(total)} ${gap > 0 ? "more" : "less"} a month, ৳${n(total * months)} over ${n(months)} months. (At ৳${n(rate)} per dollar)`,
    );
  }
  const undo = (was: Entry[]): [string, string, () => void] => [
    "ফেরান",
    "Undo",
    () => {
      pay(was);
      changed();
      error(null);
    },
  ];
  const quotes: Record<string, [string, string | undefined][]> = {
    job: [
      [
        "offer",
        r?.reference
          ? `${r.reference[0]}, ${r.reference[1]}`
          : [r?.stated.employer, ...(r?.stated.jobs ?? [])].filter(Boolean).join(", "),
      ],
    ],
    food: (["offer", ...(contract ? ["contract"] : [])] as const).map((s) => [
      s,
      has(s, "food") ?? has(s, "paid_food"),
    ]),
    money: [
      [
        "offer",
        has("offer", "pay_now") ?? has("offer", "receipt") ?? has("offer", "no_worker_cost"),
      ],
    ],
    over: (["offer", ...(contract ? ["contract"] : [])] as const).map((s) => [
      s,
      has(s, "fixed_overtime") ?? has(s, "overtime"),
    ]),
  };
  const both = currency === "USD" && !!r?.monthly && !!r.pay && !!r.contractMonthly && !!r.contractPay;
  const pays: Pay[] = [];
  if (currency === "USD" && r?.monthly && r.pay) pays.push({ name: t("অফার", "Offer"), usd: r.pay });
  if (currency === "USD" && r?.contractMonthly && r.contractPay)
    pays.push({ name: t("চুক্তি", "Contract"), usd: r.contractPay });
  if (+income && !pays.some((x) => x.usd === +income))
    pays.splice(0, 2, {
      name: t("আপনার লেখা আয়", "The pay you entered"),
      usd: +income,
    });
  function flip(i: number) {
    const now = !payments[i].receipt;
    pay(payments.map((p, j) => (i === j ? { ...p, receipt: now } : p)));
    changed();
    error(
      now
        ? [
            `${payments[i].title}: রসিদ খাতায় উঠেছে।`,
            `${payments[i].title}: receipt recorded.`,
            "info",
            undo(payments),
          ]
        : null,
    );
  }
  function addPayment() {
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
                        error(
                          rc
                            ? ["খাতায় উঠেছে।", "Added to your records.", "info", undo(payments)]
                            : [
                                `${n(Number(amount))} টাকার রসিদ আজই চেয়ে নিন।`,
                                `Ask for the ৳${n(Number(amount))} receipt today.`,
                                undefined,
                                undo(payments),
                              ],
                        );
  }
  const back = (
    <div className="top">
      <button onClick={() => go(r ? "report" : "home")}>
        <ArrowLeft />
        {r ? t("ফলাফলে ফিরুন", "Back to results") : t("শুরুতে ফিরুন", "Home")}
      </button>
      {listen}
    </div>
  );
  const hasTerms =
    !!r && (r.clauses.some((c) => !isPayment(c)) || !!contract || !!anchors.offer?.length);
  const icon = { ok: <Check />, bad: <X />, nil: <CircleHelp /> };
  const counts = (["bad", "nil", "ok"] as const)
    .map((tone) => ({ tone, hits: rows.filter((x) => x.tone === tone) }))
    .filter((x) => x.hits.length);
  return (
    <>
      <div
        className={
          "app " + screen + " at-" + (screen === "report" ? part : screen === "budget" ? sum : book) + ((screen === "budget" && !calc) || (screen === "evidence" && !payments.length) ? " bare" : "") + (screen === "report" && r?.notice ? " notice" : "") + (reading ? " reading" : "") + (over ? " over" : "")
        }
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) loadFile(e.dataTransfer.files[0]);
        }}
      >
        <header>
          <button className="brand" onClick={() => go("home")}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 4h7v16H4zM13 4h7v16h-7zM8.5 12h7" />
            </svg>
            {title}
          </button>
          <div className="side">
            <div className="lang">
              <button aria-pressed={!en} onClick={() => setEn(false)}>
                বাংলা
              </button>
              <button
                aria-pressed={en}
                aria-label="English"
                onClick={() => setEn(true)}
              >
                EN
              </button>
            </div>
            <button
              className="new"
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
              <Plus />
              <span>{t("নতুন কাগজ", "New paper")}</span>
            </button>
          </div>
        </header>
        <nav aria-label={t("প্রধান মেনু", "Main menu")}>
          <span
            className="slide"
            style={{ transform: `translateX(${tab * 100}%)` }}
          />
          {tabs.map(([s, Icon, label], i) => (
            <button
              key={s}
              aria-current={tab === i ? "page" : undefined}
              onClick={() => go(s === "home" && r ? "report" : s)}
            >
              <Icon />
              {label}
            </button>
          ))}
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
        </nav>
        {err && (
          <div
            className={"toast" + (err[2] ? " good" : "")}
            role={err[2] ? "status" : "alert"}
          >
            <i className="dot" />
            <span>{t(err[0], err[1])}</span>
            {err[3] && (
              <button className="act" onClick={err[3][2]}>
                {t(err[3][0], err[3][1])}
              </button>
            )}
            <button
              className="tool"
              aria-label={t("বন্ধ করুন", "Close")}
              onClick={() => error(null)}
            >
              <X />
            </button>
          </div>
        )}
        <main ref={pane}>
          <article id="read">
            {reading && (
              <section className="say" role="status">
                <p className="lead">
                  {t(
                    "কাগজ পড়ছি, একটু অপেক্ষা করুন",
                    "Reading the paper, please wait",
                  )}
                </p>
                <div className="track">
                  <i />
                </div>
              </section>
            )}
            {screen === "report" && r && (
              <section className={"say " + (alarm && !(r.notice && !danger) ? "bad" : "wait")}>
                <div className="verdict">
                  <span className="sign">
                    <CircleAlert />
                  </span>
                  <h2 className={settled ? "settled" : undefined}>
                    {r.notice
                      ? t("এটি চাকরির অফার নয়", "This is not a job offer")
                      : settled
                      ? t("টাকা এখনই নয়", "Don't pay just yet")
                      : t("এখন টাকা দেবেন না", "Don't pay yet")}
                  </h2>
                </div>
                <p className="reason" aria-live="polite">
                  {r.notice ? (
                    t(
                      "এটি সরকারি বিজ্ঞপ্তির মতো কাগজ। এতে কোনো কোম্পানি বা বেতন লেখা নেই। কেউ এটি দেখিয়ে টাকা চাইলে দেবেন না।",
                      "This looks like a government notice. It names no employer and no pay. If someone shows it to ask for money, do not pay.",
                    )
                  ) : settled ? (
                    <>
                      {has("offer", "pay_now")
                        ? t(
                            "বেতন মিলেছে, তবে এখনই টাকা চাইছে।",
                            "Salary matches, but they want money now.",
                          )
                        : statuses.matched + t("।", ".")}{" "}
                      {t(
                        "এজেন্সির লিখিত অনুমতি আর রসিদ ছাড়া টাকা দেবেন না।",
                        "Pay only with the agency's written approval and a receipt.",
                      )}
                    </>
                  ) : (
                    <>
                      {danger &&
                        t("প্রতারণার জোরালো লক্ষণ আছে। ", "There are strong signs of fraud. ")}
                      {r.circular
                        ? r.circular.samePay === false || r.circular.sameJobs === false
                          ? t(
                              "কাগজের সঙ্গে সরকারি বিজ্ঞপ্তি মেলে না। ",
                              "The paper does not match the government notice. ",
                            )
                          : t("সরকারি বিজ্ঞপ্তিতে এই কাজ আছে। ", "This job is in a government notice. ")
                        : statuses[r.status] + t("। ", ". ")}
                      {r.circular ? (
                        r.circular.fee && r.circular.fee !== "Free"
                          ? r.circular.closed
                            ? t("আবেদনের সময় শেষ।", "Applications have closed.")
                            : t("শুধু সরকারি সাইটে আবেদন করুন।", "Apply only on the government site.")
                          : r.circular.closed
                          ? t(
                              "এতে টাকা লাগে না, আর আবেদনের সময় শেষ।",
                              "It costs nothing, and applications have closed.",
                            )
                          : t("এতে টাকা লাগে না।", "It costs nothing.")
                      ) : r.gap ? (
                        <strong>
                            {r.gap < 0
                              ? t(
                                  `একই চাকরির কাগজ হলে চুক্তিতে ${own(-r.gap)} কম। সই করার আগে লিখিত কারণ চান।`,
                                  `If both papers are for the same job, the contract pays ${own(-r.gap)} less. Ask why in writing before you sign.`,
                                )
                              : t(
                                  `একই চাকরির কাগজ হলে চুক্তিতে ${own(r.gap)} বেশি। কোনটি ঠিক, লিখিত জেনে নিন।`,
                                  `If both papers are for the same job, the contract pays ${own(r.gap)} more. Ask in writing which one is right.`,
                                )}
                        </strong>
                      ) : r.delta == null ? (
                        t(
                          "মেলানোর মতো তথ্য পাওয়া যায়নি।",
                          "There is not enough to compare yet.",
                        )
                      ) : (
                        deltaText(r)
                      )}
                      {!!r.change &&
                        t(
                          ` চুক্তিতে লেখা ${usd(r.contractPay!)}।`,
                          ` The contract says ${usd(r.contractPay!)}.`,
                        )}
                      {r.status === "matched" &&
                        !r.license &&
                        t(
                          " তবে এজেন্সি নিশ্চিত হয়নি।",
                          " But the agency is not confirmed.",
                        )}
                    </>
                  )}
                </p>
                {live && (live === "wait" || live.state !== "off") && (
                  <p className="live" role="status">
                    {live === "wait" ? (
                      t("সরকারি ওয়েবসাইটে খুঁজছি…", "Looking on the government website…")
                    ) : (
                      <>
                        {r.notice && live.state !== "offline"
                          ? live.notice
                            ? live.notice.sameFile
                              ? t(
                                  `হুবহু এই ফাইলটি মন্ত্রণালয়ের ওয়েবসাইটে আছে। প্রকাশ ${day(live.notice.date)}।`,
                                  `This exact file is on the ministry's website, dated ${day(live.notice.date)}.`,
                                )
                              : t(
                                  `এই শিরোনামের বিজ্ঞপ্তি মন্ত্রণালয়ের ওয়েবসাইটে আছে (${day(live.notice.date)})। মূল কপির সঙ্গে মিলিয়ে নিন।`,
                                  `A notice with this title is on the ministry's website (${day(live.notice.date)}). Compare your paper with it.`,
                                )
                            : t(
                                "মন্ত্রণালয়ের ওয়েবসাইটে এই শিরোনাম পাওয়া যায়নি। এতে ভুয়া প্রমাণ হয় না।",
                                "This title was not found on the ministry's website. That does not prove it is false.",
                              )
                          : live.state === "found"
                          ? t(
                              `আজ ${clock(live.at)}-এ সরকারি ওয়েবসাইটে মিলিয়ে দেখা হয়েছে।`,
                              `Checked on the government website today at ${live.at}.`,
                            )
                          : live.state === "none"
                            ? t(
                                `আজ ${clock(live.at)}-এ সরকারি ওয়েবসাইটের ${n(live.count!)}টি বিজ্ঞপ্তিতে এটি পাওয়া যায়নি। এতে ভুয়া প্রমাণ হয় না।`,
                                `Not among the ${live.count} notices on the government website today at ${live.at}. That does not prove it is false.`,
                              )
                            : t(
                                "সরকারি ওয়েবসাইট এখন খুলছে না। আমাদের রাখা কপি দিয়ে মিলিয়েছি।",
                                "The government website is not answering. Compared with our saved copy.",
                              )}{" "}
                        <a
                          href={
                            r.notice
                              ? live.notice?.url ?? "https://probashi.gov.bd/pages/notices"
                              : (live.state === "found" && r.circular?.url) || "https://www.oep.gov.bd/job-circulars"
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t("নিজে দেখুন ↗", "See it yourself ↗")}
                        </a>
                      </>
                    )}
                  </p>
                )}
                {!r.notice && <div className="row">
                  {counts.map(({ tone, hits }) => (
                    <button
                      key={tone}
                      className={"pill " + tone}
                      onClick={() =>
                        select(hits[(hits.indexOf(row) + 1) % hits.length].key)
                      }
                    >
                      {icon[tone]}
                      {
                        {
                          bad: t(
                            `${n(hits.length)}টি সমস্যা`,
                            hits.length > 1 ? `${hits.length} problems` : "1 problem",
                          ),
                          nil: t(
                            `${n(hits.length)}টি জানা নেই`,
                            `${hits.length} unknown`,
                          ),
                          ok: t(
                            `${n(hits.length)}টি মিলেছে`,
                            `${hits.length} matched`,
                          ),
                        }[tone]
                      }
                    </button>
                  ))}
                </div>}
                <div className="row">
                  <button className="button primary" onClick={openAsk}>
                    {t("টাকা চাইলে কী বলব?", "What do I say?")}
                  </button>
                  {listen}
                </div>
              </section>
            )}
            <div
              className="desk"
              style={{ "--n": rows.length } as React.CSSProperties}
            >
              {[
                <Duel
                  rows={rows}
                  picked={screen === "report" ? row.key : ""}
                  side={face}
                  turns={!!r && !!contract}
                  run={run}
                  reading={reading}
                  note={!offer || r?.sample ? demo : t("অফার", "Offer")}
                  official={!!r?.stated.boesl}
                  pick={select}
                  show={setSide}
                  t={t}
                  top={
                    screen === "report" ? (
                      <div
                        className="swap"
                        role="group"
                        aria-label={t(
                          "কোন কাগজের সঙ্গে মেলাবেন",
                          "Compare the offer with",
                        )}
                      >
                        <i
                          style={{
                            transform: `translateX(${face === "c" ? 100 : 0}%)`,
                          }}
                        />
                        <button
                          aria-pressed={face === "g"}
                          onClick={() => setSide("g")}
                        >
                          {t("সরকারি অনুমতি", "Permission")}
                        </button>
                        <button
                          aria-pressed={face === "c"}
                          onClick={() =>
                            contract ? setSide("c") : addContract()
                          }
                        >
                          {contract
                            ? t("চুক্তি", "Contract")
                            : t("চুক্তি যোগ করুন", "Add contract")}
                        </button>
                      </div>
                    ) : (
                      <p className="note-line">
                        {offer
                          ? t("লিখলেই এখানে উঠছে", "Filling in as you write")
                          : t(
                              "দুই কাগজ এভাবে মেলাই",
                              "How we compare the two papers",
                            )}
                      </p>
                    )
                  }
                />,
                <Graph
                  pays={pays}
                  income={+income}
                  money={money}
                  charges={(calc?.interest ?? 0) + (calc?.fees ?? 0)}
                  t={t}
                  n={n}
                />,
                <Slips payments={payments} flip={flip} t={t} n={n} />,
              ].map((scene, i) => (
                <div
                  key={i}
                  className="scene"
                  style={{
                    transform: `translateX(${(i - tab) * 100}%)`,
                    visibility: i === tab ? "visible" : "hidden",
                  }}
                >
                  {scene}
                </div>
              ))}
            </div>
            <div className="pane">
              {home && (
                <>
                  <h1 className="hero">
                    {t(
                      "টাকা দেওয়ার আগে কাগজটা দেখান",
                      "Show us the paper before you pay",
                    )}
                  </h1>
                  <p className="lead">
                    {t(
                      "দালালের কথা সরকারি অনুমতির সঙ্গে মিলিয়ে দেখুন।",
                      "Compare what the broker says with the government permission.",
                    )}
                  </p>
                  <div className="card box">
                    <ReadQuality t={t} quality={quality.offer} />
                  <textarea
                    id="offer-text"
                    aria-label={t("অফারের লেখা", "Offer text")}
                    readOnly={busy}
                    value={offer}
                    maxLength={16000}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        (e.ctrlKey || e.metaKey) &&
                        !busy
                      )
                        check();
                    }}
                    onChange={(e) => {
                      const next = glance(e.target.value);
                      clearDerived();
                      setQuality((prev) => ({ ...prev, offer: [] }));
                      setAnchors((a) => ({ ...a, offer: [] }));
                      setOffer(e.target.value);
                      if (next.rush && !seen.rush)
                        error([
                          "থামুন! এখনই টাকা চাওয়া বিপদের লক্ষণ।",
                          "Stop! Asking for money right now is a warning sign.",
                        ]);
                      else if (!next.rush) error(null);
                    }}
                    placeholder={t(
                      "অফারের লেখা এখানে দিন, অথবা কাগজের ছবি দিন",
                      "Paste the offer here, or add a photo of the paper",
                    )}
                  />
                    <div className="seen" aria-live="polite">
                      {offer && !busy && (
                        <>
                          {seen.pay && (
                            <span className="pill ok">
                              <Check />
                              {t("বেতন", "Pay")} {usd(seen.pay)}
                            </span>
                          )}
                          {seen.rush && (
                            <span className="pill bad">
                              <X />
                              {clauses.pay_now}
                            </span>
                          )}
                          {seen.late && (
                            <span className="pill bad">
                              <X />
                              {clauses.receipt}
                            </span>
                          )}
                          {!seen.pay && offer.length > 25 && !OTHER_MONEY.test(offer) && (
                            <span className="pill nil">
                              <CircleHelp />
                              {t("ডলারে বেতন পাইনি", "No pay in dollars yet")}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="tools">
                      {fileButton()}
                      <button
                        className="mic button"
                        aria-pressed={listening}
                        disabled={writing}
                        onClick={dictate}
                      >
                        {listening ? <Bars /> : <Mic />}
                        <span>
                          {writing
                            ? t("লিখছি…", "Writing…")
                            : listening
                            ? t("শুনছি, থামান", "Listening, stop")
                            : t("বলুন", "Dictate")}
                        </span>
                      </button>
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => check()}
                      >
                        {t("যাচাই করুন", "Check offer")}
                      </button>
                    </div>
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
                        className="button"
                        onClick={() => {
                          setMoney({ ...money, cost: String(suggestion) });
                          suggest(null);
                          go("budget");
                        }}
                      >
                        {t("হিসাবে নিন", "Use in budget")}
                      </button>
                      <button className="button" onClick={() => suggest(null)}>
                        {t("বাদ দিন", "Dismiss")}
                      </button>
                    </div>
                  </div>
                )}
                  {!editing ? (
                    <button className="text" onClick={addContract}>
                      <Plus />
                      {t("চুক্তি যোগ করুন", "Add a contract")}
                    </button>
                  ) : (
                    <div className="card">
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
                    </div>
                  )}
                  {r && (
                    <button className="text" onClick={() => go("report")}>
                      <ArrowLeft />
                      {t("ফলাফলে ফিরুন", "Back to results")}
                    </button>
                  )}
                  <div className="stack">
                    <b>{t("নমুনা দিয়ে দেখুন", "Try a sample")}</b>
                    <div className="row sub">
                      {samples.map(([bn, eng, text]) => (
                        <button
                          className="button"
                          key={eng}
                          disabled={busy}
                          onClick={() => trySample(text)}
                        >
                          {t(bn, eng)}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {screen === "report" && r && (
                <>
                {asks && (
                  <section className="card ask">
                    <h3>
                      {t(
                        "টাকা চাইলে এই তিনটি জিজ্ঞেস করুন",
                        "Asked for money? Ask these three things",
                      )}
                    </h3>
                    {questions.map(([bn, eng], i) => (
                      <label key={eng}>
                        <input
                          type="checkbox"
                          checked={asks[i]}
                          onChange={() =>
                            setAsks(asks.map((v, j) => (i === j ? !v : v)))
                          }
                        />
                        {t(bn, eng)}
                      </label>
                    ))}
                    <p>{advice}</p>
                    <button
                      className="button"
                      onClick={() =>
                        copy(questions.map(([bn, eng]) => t(bn, eng)).join("\n"))
                      }
                    >
                      {t("প্রশ্নগুলো কপি করুন", "Copy the questions")}
                    </button>
                  </section>
                )}
                  <Parts
                    label={t("ফলাফলের অংশ", "Parts of the result")}
                    at={part}
                    set={show}
                    list={[
                      ["signs", t("সতর্কতা", "Warnings")],
                      !r.notice && ["fact", t("তুলনা", "Compare")],
                      ["agency", t("এজেন্সি", "Agency")],
                      hasTerms && ["terms", t("শর্ত", "Terms")],
                      ["next", t("করণীয়", "To do")],
                    ]}
                  />
                  <div className="part" hidden={part !== "signs"}>
                  {needs(r).length > 0 && live !== "wait" && (
                    <Missing
                      key={run + needs(r).join()}
                      needs={needs(r)}
                      paper={paper}
                      offer={offer}
                      destination={r.destination}
                      save={addFacts}
                      t={t}
                      n={n}
                    />
                  )}
                  <Watch
                    key={"watch" + run}
                    offer={offer}
                    sample={r.sample}
                    heard={(level) => warnOf(level === "strong")}
                    t={t}
                    n={n}
                  />
                  </div>
                  <div className="part" hidden={part !== "fact"}>
                  <section className="card" id="fact">
                    <div className="between">
                      <h3 aria-live="polite">{detail(r)[0]}</h3>
                      <button
                        className="tool"
                        aria-label={t("আগের লাইন", "Previous line")}
                        onClick={() => step(-1)}
                      >
                        <ChevronLeft />
                      </button>
                      <button
                        className="tool"
                        aria-label={t("পরের লাইন", "Next line")}
                        onClick={() => step(1)}
                      >
                        <ChevronRight />
                      </button>
                    </div>
                    <p>{detail(r)[1]}</p>
                    {row.key === "pay" ? (
                      <>
                        {r.reference && (
                          <div className="data match">
                            <span>
                              <small>
                                {t("অনুমতিতে এই পদ", "This job in the permission")}
                              </small>
                              {r.reference[0]} · {r.reference[1]}
                              {r.permission?.memo && (
                                <small>
                                  {r.permission.country[en ? 0 : 1]} ·{" "}
                                  {r.permission.memo} · {r.permission.date}
                                </small>
                              )}
                            </span>
                            <b>
                              {officialPay(r)[0]}
                              <small>{officialPay(r)[1]}</small>
                            </b>
                          </div>
                        )}
                        <div className={"data" + (r.delta ? " off" : "")}>
                          <span>{t("অফার", "Offer")}</span>
                          <b>
                            {r.localPay
                              ? r.localPay.currency + " " + n(r.localPay.amount)
                              : offerPay
                                ? "$" + n(offerPay)
                                : "—"}
                          </b>
                        </div>
                        {r.localPay
                          ? localSource("offer-text", offer)
                          : sourceOf("offer-text", offer, offerPay)}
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
                          </>
                        )}
                        {offerPay && findAmount(offer, offerPay) && (
                          <PayFix
                            key={run + face}
                            pay={offerPay}
                            apply={setPay}
                            worth={worth}
                            against={
                              face === "c"
                                ? r.contractPay &&
                                  (r.change != null || r.gap != null)
                                  ? {
                                      name: t("চুক্তি", "Contract"),
                                      low: r.contractPay,
                                      high: r.contractPay,
                                    }
                                  : null
                                : r.permission && r.delta != null
                                  ? {
                                      name: t("সরকার", "Permission"),
                                      low: r.permission.low,
                                      high: r.permission.high,
                                    }
                                  : null
                            }
                            t={t}
                            n={n}
                          />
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
                        {t("মূল অনুমতিপত্র ↗", "Original permission ↗")}
                      </a>
                    </p>
                  )}
                      </>
                    ) : (
                      quotes[row.key].map(([source, quote]) => (
                        <div className="line" key={source}>
                          <small>
                            {source === "offer"
                              ? t("অফার", "Offer")
                              : t("চুক্তি", "Contract")}
                          </small>
                          <b>{quote ? `“${quote}”` : none}</b>
                        </div>
                      ))
                    )}
                    <div className="tip">
                      <p>
                        <span>{t("জিজ্ঞেস করুন", "Ask")}</span>
                        <b>{detail(r)[2]}</b>
                      </p>
                      <button
                        className="button"
                        onClick={() => copy(detail(r)[2])}
                      >
                        {t("কপি", "Copy")}
                      </button>
                    </div>
                  </section>
                  {!contract && (
                    <section className="card between">
                      <div>
                        <h3>{t("চুক্তি হাতে পেয়েছেন?", "Got the contract?")}</h3>
                        <p>
                          {t(
                            "সই করার আগে দালালের কথার সঙ্গে মেলান।",
                            "Compare it with the offer before you sign.",
                          )}
                        </p>
                      </div>
                      <button className="button" onClick={addContract}>
                        {t("চুক্তি দিন", "Add it")}
                      </button>
                    </section>
                  )}
                  </div>
                  <div className="part" hidden={part !== "agency"}>
                  <div className="card">
                    <h3>{t("এজেন্সি ও টাকা", "Agency and payment")}</h3>
                    {r.clauses.filter(isPayment).map(clauseLine)}
                  <p
                    className={
                      "note " + (agencyBad ? "bad" : r.license ? "ok" : "wait")
                    }
                  >
                    {r.agencyStatus === "cancelled"
                      ? t("তালিকায় বাতিল", "Listed as cancelled")
                      : r.agencyStatus === "suspended"
                        ? t("তালিকায় স্থগিত", "Listed as suspended")
                        : r.agencyStatus === "server_locked"
                          ? t("তালিকায় লক করা আছে", "Directory entry locked")
                          : r.agencyStatus === "conflict"
                            ? t("এজেন্সির নাম মেলেনি", "Agency name mismatch") +
                              (r.directory?.name
                                ? " · " +
                                  r.rl +
                                  " — " +
                                  t("তালিকায় নাম", "Listed name") +
                                  " " +
                                  r.directory.name
                                : "")
                            : r.agencyStatus === "name_unchecked"
                              ? r.rl +
                                " · " +
                                t(
                                  "এই আরএল তালিকায় আছে। নামটি নিজে মিলিয়ে নিন —",
                                  "This RL is listed. Compare the name yourself:",
                                ) +
                                " " +
                                r.directory?.name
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
                                  : r.stated.boesl && r.missingRL
                                    ? r.circular ? (
                                        <a href={r.circular.url} target="_blank" rel="noreferrer">
                                          {t("সরকারি বিজ্ঞপ্তি দেখুন ↗", "See the government notice ↗")}
                                        </a>
                                      ) : t(
                                        "কাগজে বোয়েসেলের নাম। boesl.gov.bd-তে মিলিয়ে নিন।",
                                        "The paper names BOESL. Confirm on boesl.gov.bd.",
                                      )
                                    : t(
                                        "এজেন্সির লাইসেন্স নিশ্চিত হয়নি।",
                                        "Agency licence unverified.",
                                      )}
                  </p>
                  {r.directory && (
                    <p>
                      <a
                        href={r.directory.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        RAIMS ↗
                      </a>{" "}
                      ·{" "}
                      {seenLive?.agency
                        ? t(
                            `আজ ${clock(seenLive.agency.at)}-এ দেখা`,
                            `Checked today at ${seenLive.agency.at}`,
                          ) +
                          (seenLive.agency.status === "unlisted"
                            ? t(" · এই আরএল নম্বর তালিকায় নেই", " · This RL number is not listed")
                            : "")
                        : t("তথ্য নেওয়া হয়েছে", "Snapshot") + " " + r.directory.checked}
                      {!seenLive?.agency &&
                        r.directory.stale &&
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
                        {r.fee.clause &&
                          t("ধারা", "Clause") + " " + r.fee.clause + " · "}
                        {t("পৃষ্ঠা", "p.")} {r.fee.pages.map(n).join("–")} ↗
                      </a>
                    </div>
                  )}
                  </div>
                  </div>
                  <div className="part" hidden={part !== "terms"}>
                  {hasTerms && (
                    <div className="card">
                      <h3>{t("কথা ও শর্ত", "Promises and terms")}</h3>
                      {r.clauses.filter((c) => !isPayment(c)).map(clauseLine)}
                      {anchors.offer?.map(pageNote)}
                      {anchors.contract?.map(pageNote)}
                      {contract && (
                        <Compare terms={r.terms} counts={r.counts} t={t} n={n} />
                      )}
                    </div>
                  )}
                  </div>
                  <div className="part" hidden={part !== "next"}>
                  {r.delta == null && !r.notice && (
                    <div className="card">
                      <h3>{t("যা করতে পারেন", "What you can do")}</h3>
                      <ul>
                        {gaps(r).map((g) => (
                          <li key={g}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="row space">
                    <button className="button" onClick={() => go("budget")}>
                      {t("খরচ কত মাসে উঠবে?", "When will I break even?")}
                    </button>
                    <button
                      className="button"
                      onClick={() => {
                        showBook("letter");
                        go("evidence");
                      }}
                    >
                      {t("অভিযোগ লিখে দিন", "Write a complaint")}
                    </button>
                    <button
                      className="button"
                      onClick={() =>
                        document
                          .querySelector<HTMLElement>(".case-trigger")
                          ?.click()
                      }
                    >
                      {t("সেভ করুন", "Save this")}
                    </button>
                    <button
                      className="button"
                      onClick={() => {
                        edit(!!contract);
                        go("home");
                      }}
                    >
                      {t("সম্পাদনা", "Edit")}
                    </button>
                    {official}
                  </div>
                  {r.destination && (
                    <Destinations key={r.destination} en={en} guide={guide} code={r.destination} />
                  )}
                  </div>
                </>
              )}
            {screen === "budget" && (
              <>
                {back}
                <section
                  className={calc ? "summary stack" : undefined}
                  aria-live="polite"
                >
                  <h2 className="hero">
                    {!calc
                      ? t("কত মাসে খরচ উঠবে?", "When will you break even?")
                      : calc.months === null
                        ? t("এই বেতনে খরচ উঠবে না", "No break-even on this pay")
                        : t(
                            `${n(calc.months)} মাসে খরচ উঠবে`,
                            `${n(calc.months)} months to break even`,
                          )}
                  </h2>
                  {calc && (
                    <p className={"note " + (calc.balance < 0 ? "bad" : "ok")}>
                      {calc.balance < 0
                        ? t(
                            `চুক্তি শেষে ${tk(-calc.balance)} ঘাটতি থাকবে।`,
                            `${tk(-calc.balance)} short when the contract ends.`,
                          )
                        : t(
                            `চুক্তি শেষে হাতে ${tk(calc.balance)} থাকবে।`,
                            `${tk(calc.balance)} left when the contract ends.`,
                          )}
                    </p>
                  )}
                </section>
                <Parts
                  label={t("হিসাবের অংশ", "Parts of the calculation")}
                  at={sum}
                  set={showSum}
                  list={[
                    ["cost", t("খরচ", "Costs")],
                    ["pay", t("আয়", "Pay")],
                    ["loan", t("ঋণ", "Loan")],
                    ["more", t("বিস্তারিত", "Details")],
                  ]}
                />
                <div className="card" hidden={sum === "more"}>
                {both && (
                <div className="swap" role="group" aria-label={t("কোন বেতন ধরে হিসাব", "Pay to use")}>
                  {[r!.pay, r!.contractPay].includes(+income) && (
                    <i
                      style={{
                        transform: `translateX(${+income === r!.pay ? 0 : 100}%)`,
                      }}
                    />
                  )}
                  {(
                    [
                      ["offer", r?.monthly && r.pay],
                      ["contract", r?.contractMonthly && r.contractPay],
                    ] as const
                  ).map(([k, v]) =>
                    v ? (
                      <button
                        key={k}
                        aria-pressed={Number(income) === v}
                        onClick={() => {
                          setIncome(String(v));
                          changed();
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
                )}
                <div className="part" hidden={sum !== "cost"}>
                {field(
                  costLabels.cost,
                  money.cost,
                  (cost) => setMoney({ ...money, cost }),
                  [50000, 1000000, 10000],
                )}
                {field(
                  costLabels.living,
                  money.living,
                  (living) => setMoney({ ...money, living }),
                  [0, 40000, 500],
                )}
                {field(
                  costLabels.family,
                  money.family,
                  (family) => setMoney({ ...money, family }),
                  [0, 40000, 500],
                )}
                </div>
                <div className="part" hidden={sum !== "pay"}>
                {r?.localPay && (
                  <p className="info">
                    {t("অফারে পাওয়া অঙ্ক", "Amount in the offer")}{" "}
                    {r.localPay.currency} {n(r.localPay.amount)}.{" "}
                    {t(
                      "মাসিক আয় নিশ্চিত হলে তবেই নিচে লিখুন।",
                      "Enter it below only once you have confirmed it is monthly.",
                    )}
                  </p>
                )}
                <label className="field">
                  {t("কোন মুদ্রায় আয়", "Pay currency")}
                  <select
                    value={currency}
                    onChange={(e) => {
                      if (
                        (income || Number(money.extra)) &&
                        !window.confirm(
                          t(
                            "মুদ্রা বদলালে আয় ও বিনিময় হার মুছে যাবে। চালিয়ে যাবেন?",
                            "Changing currency clears pay and the exchange rate. Continue?",
                          ),
                        )
                      )
                        return;
                      setCurrency(e.target.value);
                      setIncome("");
                      setMoney({
                        ...money,
                        rate: e.target.value === "USD" ? newMoney.rate : "",
                        extra: "0",
                      });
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
                <div className="grid">
                  {field(
                    currency === "USD"
                      ? t("আয় (ডলার/মাস)", "Pay (USD/month)")
                      : t(`আয় (${currency}/মাস)`, `Pay (${currency}/month)`),
                    income,
                    setIncome,
                  )}
                  {(["rate", "months", "extra"] as const).map((k) => (
                    <React.Fragment key={k}>
                      {field(costLabels[k], money[k], (v) =>
                        setMoney({ ...money, [k]: v }),
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <small>
                  {currency === "USD"
                    ? t(
                        "ডলারের দাম আর চুক্তির মাস আমরা ধরে নিয়েছি। আপনার কাগজ দেখে বদলে নিন।",
                        "The dollar rate and contract months are our starting guess. Change them to match your papers.",
                      )
                    : t(
                        "আজকের বিনিময় হার ব্যাংক বা এক্সচেঞ্জ থেকে জেনে লিখুন।",
                        "Ask a bank or exchange house for today's rate and enter it.",
                      )}
                </small>
                </div>
                <div className="part loan" hidden={sum !== "loan"}>
                  <h3>{t("ঋণের কিস্তি (ঐচ্ছিক)", "Loan repayments (optional)")}</h3>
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
                  <EvenLoan
                    borrowed={borrowed}
                    loan={loan}
                    change={setLoan}
                    field={field}
                    t={t}
                  />
                  <details>
                    <summary>
                      {t("কিস্তি সমান নয়", "Instalments are not equal")}
                    </summary>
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
                        onChange={(e) => setLoan(e.target.value)}
                      />
                    </label>
                    <small>
                      {t(
                        "যেমন ২৪ ১০০০০ ৫০০ ৫০ অর্থ ২৪ মাসে প্রতি মাসে ১০,৫৫০ টাকা। ঋণের আসল ২,৪০,০০০।",
                        "Example: 24 10000 500 50 means 24 payments of ৳10,550 on ৳240,000 principal.",
                      )}
                    </small>
                  </details>
                </div>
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
                <button className="button" onClick={() => recalc()}>
                  <Calculator />
                  {t("হিসাব করুন", "Calculate")}
                </button>
                </div>
                {!calc && sum === "more" && (
                  <p className="card">
                    {t("আগে খরচ ও আয় লিখে হিসাব করুন।", "Enter your costs and pay first.")}
                  </p>
                )}
                {calc && (
                  <section className="card rates" hidden={sum !== "more"}>
                    <h3>
                      {t(
                        "বিনিময় হার বদলালে কী হবে?",
                        "What if the exchange rate changes?",
                      )}
                    </h3>
                    <p>
                      {t(
                        "শুধু বিনিময় হার বদলে দেখানো। খরচ ও কিস্তি একই ধরা। এটি পূর্বাভাস নয়।",
                        "Only the exchange rate changes here. Expenses and instalments stay fixed. This is not a forecast.",
                      )}
                    </p>
                    {calc.scenarios.map((row) => (
                      <p key={row.percent}>
                        <b>
                          {row.percent > 0
                            ? t("৫% বাড়লে", "5% higher")
                            : t("৫% কমলে", "5% lower")}
                        </b>{" "}
                        {row.months === null
                          ? t("খরচ উঠবে না", "no break-even")
                          : t(`${n(row.months)} মাসে উঠবে`, `${n(row.months)} months`)}
                        {", "}
                        {row.balance < 0
                          ? t(
                              `চুক্তি শেষে ${tk(-row.balance)} ঘাটতি`,
                              `${tk(-row.balance)} short at contract end`,
                            )
                          : t(
                              `চুক্তি শেষে ${tk(row.balance)} থাকবে`,
                              `${tk(row.balance)} left at contract end`,
                            )}
                      </p>
                    ))}
                  </section>
                )}
                {calc && (
                  <section className="card" hidden={sum !== "more"}>
                    <h3>
                      {t("হিসাবের বিস্তারিত", "See the working")}
                    </h3>
                    <p>
                      {t(
                        "কিস্তি বাদে প্রতি মাসে থাকবে",
                        "Monthly remainder before instalments",
                      )}{" "}
                      {tk(
                        (+income + +money.extra) * +money.rate -
                          +money.living -
                          +money.family,
                      )}
                    </p>
                    <p>
                      {t(
                        "এই সময়ের মধ্যে খরচের সীমা",
                        "Break-even spending limit",
                      )}{" "}
                      {tk(calc.limit)}
                    </p>
                    {calc.flow && (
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
                    )}
                  </section>
                )}
              </>
            )}
            {screen === "evidence" && (
              <>
                {back}
                <div className="stack">
                  <h2 className="hero">
                    {total
                      ? t(`${tk(total)} দিয়েছেন`, `You paid ${tk(total)}`)
                      : t("টাকা দিলে এখানে লিখুন", "Write down every payment")}
                  </h2>
                  {total > 0 && (
                    <>
                      <div className="meter" aria-hidden="true">
                        <i
                          style={{ width: (1 - noReceipt / total) * 100 + "%" }}
                        />
                      </div>
                      <p>
                        {noReceipt
                          ? t(
                              `লাল অংশ: ${tk(noReceipt)}, রসিদ নেই`,
                              `Red part: ${tk(noReceipt)} without a receipt`,
                            )
                          : t(
                              "সব টাকার রসিদ আছে",
                              "Every payment has a receipt",
                            )}
                      </p>
                    </>
                  )}
                  {!!money.cost && total > 0 && (
                    <p>
                      {+money.cost >= total
                        ? t("বাজেট বাকি", "Remaining budget")
                        : t("বাজেট ছাড়িয়েছে", "Over budget")}{" "}
                      {tk(Math.abs(+money.cost - total))}
                    </p>
                  )}
                </div>
                <Parts
                  label={t("খাতার অংশ", "Parts of the records")}
                  at={book}
                  set={showBook}
                  list={[
                    ["paid", t("টাকা ও রসিদ", "Payments"), payments.length],
                    ["slip", t("পে-স্লিপ", "Payslip")],
                    ["letter", t("অভিযোগ", "Complaint")],
                  ]}
                />
                <div className="part" hidden={book !== "paid"}>
                <div className="card">
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addPayment();
                    }}
                  >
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
                    <button type="submit" className="button primary">
                      + {t("যোগ করুন", "Add payment")}
                    </button>
                  </div>
                  </form>
                  {payments.map((p, i) => (
                    <div className="data" key={i}>
                      <span>
                        {p.title} · {tk(p.amount)}
                      </span>
                      <button
                        className={"receipt" + (p.receipt ? " held" : "")}
                        aria-pressed={p.receipt}
                        onClick={() => flip(i)}
                      >
                        {p.receipt
                          ? t("রসিদ আছে", "Receipt held")
                          : t("রসিদ পেয়েছি", "Got the receipt")}
                      </button>
                      <button
                        className="tool"
                        aria-label={t("সরান", "Remove") + " " + (i + 1)}
                        onClick={() => {
                          pay(payments.filter((_, j) => i !== j));
                          changed();
                          error([
                            `${p.title}: সরানো হয়েছে।`,
                            `${p.title}: removed.`,
                            "info",
                            undo(payments),
                          ]);
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="card">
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
                </div>
                </div>
                <div className="card" hidden={book !== "slip"}>
                  <h3>{t("পে-স্লিপ মেলান", "Check a payslip")}</h3>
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
                    contractPay={promised}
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
                  <div
                    aria-live="polite"
                    className={
                      !slipReady && !month
                        ? undefined
                        : "note " +
                          (slipReady && (diff == null || diff < 0 || +slip.cut || takeHome < 0)
                            ? "wait"
                            : slipReady
                              ? "ok"
                              : "nil")
                    }
                  >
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
                </div>
                <div className="card" hidden={book !== "letter"}>
                  <h3 id="complaint">
                    {t("অভিযোগ প্রস্তুত করুন", "Prepare a complaint")}
                  </h3>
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
                          className="button"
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
                </div>
                <small>
                  {t(
                    "ট্যাব বন্ধ করলে লেখা থাকবে না। রাখতে চাইলে সেভ করুন।",
                    "Closing the tab loses your entries. Save to keep them.",
                  )}
                </small>
              </>
            )}
            {screen === "help" && (
              <>
                {back}
                <h2 className="hero">{helpTitle}</h2>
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
                <div className="info">
                  <p>{advice}</p>
                  {official}
                </div>
                <p>
                  {t(
                    "এখানে ৯টি দেশের ২১টি সরকারি অনুমতির ৫০টি চাকরি আর এজেন্সি তালিকার কপি আছে। সৌদি আরব, আমিরাত, কাতার ও মালয়েশিয়ার অনুমতি এখনো নেই। ২৩টি দেশের সাধারণ তথ্যও আছে, তবে তা দিয়ে চাকরি যাচাই হয় না।",
                    "Covers 50 jobs from 21 government permissions in 9 countries and a dated agency list. Saudi Arabia, the UAE, Qatar and Malaysia are not included yet. General facts for 23 countries are also here, but they cannot verify a job.",
                  )}
                </p>
                <button className="button primary" onClick={() => trySample()}>
                  {t("নমুনা দিয়ে দেখুন", "Try a sample")}
                  <ArrowRight />
                </button>
              </>
            )}
            </div>
            <div className="more">
              {home && (
                <details className="card import">
                  <summary>{t("দেশের তথ্য দেখুন", "Facts about a country")}</summary>
                  <Destinations en={en} guide={guide} />
                </details>
              )}
              {home && (
                <>
                  <small>
                    {hint}{" "}
                    {t(
                      "ছবি বা পিডিএফ সর্বোচ্চ ১২ এমবি, ৫ পাতা।",
                      "Photo or PDF up to 12 MB and 5 pages.",
                    )}
                  </small>
                  <div className="row">
                    <button className="button" onClick={() => go("help")}>
                      <CircleHelp />
                      {helpTitle}
                    </button>
                    {listen}
                  </div>
                </>
              )}
              <footer>
                {active && (
                  <p className="active-case">
                    {active.title} ·{" "}
                    {t("পরিবর্তন নিজে সেভ করুন", "Save changes yourself")}
                  </p>
                )}
                <a href="/docs" target="_blank" rel="noreferrer">
                  {t("উৎস ও সীমাবদ্ধতা", "Sources and limitations")}
                </a>
              </footer>
            </div>
          </article>
        </main>
      </div>
      <pre className="print">
        {confirmed && screen === "evidence" ? draft : ""}
      </pre>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
