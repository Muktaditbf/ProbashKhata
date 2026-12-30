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
import Travel from "./Travel";
import { findAmount, toDigits } from "./source";
import { layoutDraft } from "./draft";
import {
  LoanFields,
  LoanSummary,
  loanSchedule,
  type LoanInput,
  type LoanResult,
} from "./Loan";
import {
  canHear,
  hear,
  readableLines,
  speakLines,
  type HearFailure,
} from "./voice";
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
  missingRL: boolean;
  agencyStatus?: "listed" | "unknown" | "expired" | "conflict";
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
  months: number | null;
  balance: number;
  limit: number;
  left: number;
  loan?: LoanResult;
};
type SlipRead = {
  fields: Partial<
    Record<
      "basic" | "overtime" | "allowance" | "deductions" | "net",
      { quote: string; currency: string; value: number }
    >
  >;
  invalid: string[];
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
function App() {
  const [en, setEn] = state(localStorage.lang === "en"),
    [screen, setScreen] = state<Screen>("home");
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
  const [date, setDate] = state(""),
    [amount, setAmount] = state(""),
    [rc, setRc] = state(false);
  const fixing = useRef<{ id: string; start: number; end: number } | null>(
    null,
  );
  const [omitted, setOmitted] = state<Evidence[]>([]),
    [month, setMonth] = state<"" | "full" | "part">(""),
    [stale, setStale] = state(false),
    [loan, setLoan] = state<LoanInput | null>(null),
    [scan, setScan] = state<SlipRead | null>(null);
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
  useEffect(() => {
    if (err)
      document.querySelector(".note")?.scrollIntoView({ block: "nearest" });
  }, [err]);
  /** Evidence changed: keep the worker's wording but ask for a fresh review. */
  function changed() {
    setStale(true);
    confirm(false);
  }
  function clearDerived() {
    version.current++;
    result(null);
    setIncome("");
    summary(null);
    changed();
  }
  function clear() {
    setOffer("");
    setContract("");
    pay([]);
    clearDerived();
    write("");
    setOmitted([]);
    setMonth("");
    setLoan(null);
    setScan(null);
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
      setIncome(
        String(
          (x.contractMonthly && x.contractPay) || (x.monthly && x.pay) || "",
        ),
      );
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
      const text = (await api("read", file)).text.replace(/\r\n?/g, "\n");
      if (now !== version.current) return;
      clearDerived();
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
  async function readSlip(file: File) {
    setBusy(true);
    error(null);
    const now = version.current;
    try {
      if (file.size > 5242880) throw new Error("413");
      const doc = await api("read", file);
      const found: SlipRead = await api("payslip", {
        pages: doc.pages || [doc.text],
      });
      if (now !== version.current) return;
      const f = found.fields;
      if (Object.values(f).some((x) => x.currency !== "USD"))
        return error([
          "এই স্লিপ ডলারে নয়। এখন শুধু ডলারের স্লিপ মেলানো যায়।",
          "This payslip is not in USD. Only USD payslips can be compared now.",
        ]);
      const amount = (x?: { value: number }) => (x ? String(x.value) : "");
      setSlip({
        base: amount(f.basic),
        cut: amount(f.deductions),
        additional:
          f.overtime && f.allowance
            ? String(f.overtime.value + f.allowance.value)
            : "",
      });
      setMonth("");
      setScan(found);
      changed();
      error(
        f.basic
          ? [
              "স্লিপের অঙ্ক বসানো হয়েছে। নিজে মিলিয়ে নিন, তারপর পুরো মাস কি না জানান।",
              "Amounts are filled in. Compare them with the payslip, then answer the full month question.",
              "info",
            ]
          : [
              "স্লিপে মূল বেতন স্পষ্ট পাওয়া যায়নি। অঙ্কগুলো নিজে লিখুন।",
              "Basic pay was not clear on the payslip. Please type the amounts.",
            ],
      );
    } catch {
      error([
        "স্লিপ পড়া যায়নি। অঙ্কগুলো নিজে লিখুন।",
        "The payslip could not be read. Please type the amounts.",
      ]);
    } finally {
      setBusy(false);
    }
  }
  function fileButton(
    kind: "offer" | "contract" | "slip" = "offer",
    main = false,
  ) {
    const id = kind + "-file";
    return (
      <>
        <input
          className="file"
          disabled={busy}
          id={id}
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && kind === "slip") readSlip(file);
            else loadFile(file, kind === "contract");
            e.target.value = "";
          }}
        />
        <label
          className={main ? "button primary" : "button outline"}
          htmlFor={id}
        >
          <ArrowUpFromLine />
          {
            {
              offer: t("ছবি বা পিডিএফ দিন", "Upload photo or PDF"),
              contract: t("চুক্তি আপলোড", "Upload contract"),
              slip: t("স্লিপের ছবি দিন", "Upload payslip"),
            }[kind]
          }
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
    const schedule = loan && loanSchedule(loan, money.cost);
    if (typeof schedule === "string")
      return error(
        {
          missing: invalid,
          "above-cost": [
            "ঋণ যাওয়ার মোট খরচের চেয়ে বেশি হতে পারে না।",
            "The loan cannot be more than the total migration cost.",
          ] as Note,
          "not-repaid": [
            "সব কিস্তি মিলিয়ে ঋণ শোধ হয় না। কিস্তির টাকা ও সংখ্যা আবার দেখুন।",
            "These instalments do not repay the loan. Check the amount and number.",
          ] as Note,
        }[schedule],
      );
    try {
      const now = ++sums.current;
      const input = { ...money, wage: w };
      if (!loan || !schedule) {
        const x: Summary = await api("budget", input);
        if (now === sums.current) summary(x);
        return;
      }
      const x: LoanResult & Omit<Summary, "left"> = await api(
        "budget/schedule",
        { ...input, months: +money.months, borrowed: loan.borrowed, schedule },
      );
      if (now === sums.current)
        summary({
          ...x,
          left: x.flow[0].available + x.flow[0].payment,
          loan: x,
        });
    } catch (e) {
      error(
        (e as Error).message === "422"
          ? invalid
          : [
              "হিসাব করা যায়নি। একটু পরে আবার চেষ্টা করুন।",
              "Could not calculate. Please try again shortly.",
            ],
      );
    }
  }
  const total = payments.reduce((a, b) => a + b.amount, 0),
    noReceipt = payments.reduce((a, b) => a + (b.receipt ? 0 : b.amount), 0);
  // Only a full month on the same contract basis is comparable.
  const takeHome = +slip.base - +slip.cut + +slip.additional;
  const slipFilled = Object.values(slip).every(Boolean);
  const printedNet = scan?.fields.net?.value;
  const netDiffers =
    slipFilled && printedNet != null && Math.abs(printedNet - takeHome) > 0.005;
  const slipReady = month === "full" && slipFilled && !netDiffers;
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
  function fixAmount(
    id: "offer-text" | "contract-text",
    text: string,
    v: number | null,
  ) {
    fixing.current = { id, ...(findAmount(text, v) || { start: 0, end: 0 }) };
    edit(!!contract);
    go("offer");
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
  /** Says why a licence is not confirmed, without judging the offer. */
  function agencyGap(x: Report) {
    if (x.agencyStatus === "conflict")
      return t(
        "অফারে লেখা এজেন্সির নাম আর এই আরএল নম্বরের এজেন্সি এক নয়। সরকারি তালিকা দেখে অফিসে ফোন করুন।",
        "The agency name in the offer is not the one registered to this RL number. Check the official list and call the office.",
      );
    if (x.agencyStatus === "expired")
      return t(
        "আমাদের কপি অনুযায়ী এই লাইসেন্সের মেয়াদ শেষ। সরকারি তালিকায় বর্তমান অবস্থা দেখুন।",
        "Our copy shows this licence as expired. Check its current status on the official list.",
      );
    return t(
      "এই আরএল আমাদের সীমিত তালিকায় মেলেনি। এতে অফার ভুয়া প্রমাণ হয় না। সরকারি তালিকায় দেখুন।",
      "This RL does not match our limited list. That does not prove the offer is false. Check the official list.",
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
          "এজেন্সি মেলেনি। কারণ নিচে ‘টাকা দেওয়ার আগে’ অংশে আছে।",
          "The agency was not matched. The reason is under “Before you pay”.",
        ),
      );
    else if (!x.reference)
      list.push(
        t(
          "কোম্পানি, পদ, দেশ, স্মারক নম্বর ও তারিখ অনুমতিপত্রে যেমন আছে তেমন লিখুন। না জানলে এজেন্সির কাছে অনুমতির কপি চান।",
          "Enter the company, job title, country, memo number and date exactly as on the permission. If unknown, ask the agency for a copy.",
        ),
      );
    if (!x.pay)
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
          <p
            role={err[2] ? "status" : "alert"}
            className={"note" + (err[2] ? " info" : "")}
          >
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
                  {fileButton("offer", true)}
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
                <label className="field">
                  {t("বিজ্ঞাপন বা অফারের লেখা", "Advert or offer text")}
                  <textarea
                    id="offer-text"
                    readOnly={busy}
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
                        id="contract-text"
                        readOnly={busy}
                        value={contract}
                        maxLength={16000}
                        onChange={(e) => {
                          clearDerived();
                          setContract(e.target.value);
                        }}
                      />
                    </label>
                    {fileButton("contract")}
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
                  <b>{r.pay ? "$" + n(r.pay) : "—"}</b>
                </div>
                {sourceOf("offer-text", offer, r.pay)}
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
                      <b>{r.contractPay ? "$" + n(r.contractPay) : "—"}</b>
                    </div>
                    {sourceOf("contract-text", contract, r.contractPay)}
                  </>
                )}
                <h3>{t("টাকা দেওয়ার আগে", "Before you pay")}</h3>
                {r.clauses.filter(isPayment).map(clauseLine)}
                <p>
                  {r.license
                    ? r.company +
                      " · " +
                      r.rl +
                      " · " +
                      t("তালিকায় সক্রিয়", "Listed active") +
                      (r.sample ? "" : " · 31/05/2028")
                    : r.rl
                      ? agencyGap(r)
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
                    "মাসিক আয় ডলারে দিন। কর ও অপ্রত্যাশিত খরচ ধরা হয়নি। ঋণ থাকলে নিচে যোগ করুন।",
                    "Enter monthly pay in USD. Taxes and unexpected costs are not included. Add any loan below.",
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
                <LoanFields
                  value={loan}
                  change={(x) => {
                    setLoan(x);
                    sums.current++;
                    summary(null);
                  }}
                  field={field}
                  t={t}
                />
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
                      {calc.loan
                        ? t(
                            "কিস্তি দেওয়ার আগে মাসে থাকবে",
                            "Monthly, before instalments",
                          )
                        : t("প্রতি মাসে থাকবে", "Monthly remainder")}{" "}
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
                    {calc.loan && (
                      <LoanSummary result={calc.loan} t={t} n={n} tk={tk} />
                    )}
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
                        {
                          amount: Number(amount),
                          title: date,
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
                <h3>{t("পে-স্লিপ (ডলার)", "Payslip (USD)")}</h3>
                {fileButton("slip")}
                {scan &&
                  Object.entries(scan.fields).map(([k, x]) => (
                    <small key={k}>
                      {t("যা লেখা আছে", "As written")} — “{x.quote}”
                    </small>
                  ))}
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
                  ) : netDiffers ? (
                    <p>
                      {t(
                        `স্লিপে হাতে পাওয়া $${n(printedNet || 0)} লেখা, কিন্তু এই অঙ্কে হয় $${n(takeHome)}। অঙ্কগুলো আবার দেখুন।`,
                        `The payslip says $${n(printedNet || 0)} in hand, but these amounts give $${n(takeHome)}. Check them again.`,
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
