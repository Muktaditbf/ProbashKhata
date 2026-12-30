import { useState, type PointerEvent } from "react";

type T = (bn: string, en: string) => string;
type N = (v: number) => string;
export type Line = { text: string; kind: string };
export type Spot = { paper: string; kind: string };
export type Sheet = {
  id: "g" | "o" | "c";
  name: string;
  tag?: string;
  tab?: string;
  on: boolean;
  lines: Line[];
};
/** Terms that favour the worker are not underlined as something to question. */
const FINE =
  "food medical_paid ticket_paid passport_kept no_deductions housing fixed_overtime";
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch" || calm()) return;
  const q = e.currentTarget.getBoundingClientRect(),
    x = (e.clientX - q.left) / q.width,
    y = (e.clientY - q.top) / q.height,
    set = (k: string, v: string) => e.currentTarget.style.setProperty(k, v);
  set("--x", x * 100 + "%");
  set("--y", y * 100 + "%");
  set("--ry", (x - 0.5) * 14 + "deg");
  set("--rx", (0.5 - y) * 10 + "deg");
}

/** The papers repeat what the answer pane says, so screen readers skip them. */
export function Papers({
  sheets,
  demo,
  marked,
  writing,
  spot,
  show,
}: {
  sheets: Sheet[];
  demo: boolean;
  marked: boolean;
  writing: boolean;
  spot: Spot;
  show: (s: Spot) => void;
}) {
  const row = sheets.filter((s) => s.on);
  function place(s: Sheet) {
    if (!s.on)
      return `translateX(${s.id === "g" ? -900 : 900}px) rotate(20deg)`;
    const i = row.indexOf(s) - (row.length - 1) / 2,
      front = spot.paper === s.id;
    if (demo)
      return `translateX(calc(var(--s) * ${i * 0.62})) translateY(${i ? 14 : 0}px) rotate(${i ? i * 9 : -2}deg) scale(${i ? 0.93 : 1})`;
    if (row.length < 2) return "rotate(-3deg)";
    return `translateX(calc(var(--s) * ${i * (row.length === 2 ? 1.05 : 0.85)})) rotate(${front ? 0 : i * 5}deg) scale(${front ? 1.03 : 0.93})`;
  }
  return (
    <div className="tilt" aria-hidden="true">
      <div>
        {sheets.map((s) => (
          <div
            key={s.id}
            className={"paper " + s.id}
            style={{
              transform: place(s),
              opacity: s.on ? 1 : 0,
              zIndex: spot.paper === s.id ? 3 : 1,
            }}
            onClick={() => show({ paper: s.id, kind: "" })}
          >
            <div className="paper-head">
              <b>{s.name}</b>
              <span>{s.tag}</span>
            </div>
            {s.lines.map((l, i) => {
              const ring = l.kind === "pay",
                ink = l.kind && !FINE.split(" ").includes(l.kind);
              return (
                <div className="ln" key={i}>
                  <span
                    data-mark={l.kind && s.id + ":" + l.kind}
                    className={
                      (ink ? "ink " : "") +
                      (l.kind && spot.paper === s.id && spot.kind === l.kind
                        ? "hot"
                        : "")
                    }
                  >
                    <span className="tx">{l.text}</span>
                    {ink && (marked || (demo && s.id !== "o")) && (
                      <svg viewBox="0 0 200 44" preserveAspectRatio="none">
                        <path
                          style={{ animationDelay: 200 + i * 220 + "ms" }}
                          d={
                            ring
                              ? "M30 9C80 0 180 0 194 18c9 18-60 24-110 22C30 38 0 32 5 19 10 7 60 3 120 5"
                              : "M8 36C50 31 120 39 192 34"
                          }
                        />
                      </svg>
                    )}
                  </span>
                  {ring && s.tab && <span className="tab">{s.tab}</span>}
                </div>
              );
            })}
            {writing && s.id === "o" && (
              <svg className="nib" viewBox="0 0 44 44">
                <path
                  d="M4 40l5-15L32 3l9 9-22 23z"
                  fill="#fff"
                  stroke="#11173d"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path d="M4 40l5-15 10 10z" fill="#1b2ea6" />
              </svg>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export type Pay = { name: string; usd: number };
export function Graph({
  pays,
  income,
  money,
  charges,
  t,
  n,
}: {
  pays: Pay[];
  income: number;
  money: {
    cost: string;
    rate: string;
    living: string;
    family: string;
    months: string;
    extra: string;
  };
  /** Loan interest and fees, which also have to be earned back. */
  charges: number;
  t: T;
  n: N;
}) {
  const [picked, pick] = useState(12);
  const total = +money.cost + charges,
    end = +money.months,
    span = end * 2,
    month = Math.min(picked, span);
  if (!(
    +money.cost &&
    +money.rate &&
    end &&
    money.living &&
    money.family &&
    pays.length
  ))
    return (
      <div className="graph">
        <p className="graph-empty">
          {t(
            "বেতন, খরচ আর বাড়িতে কত পাঠাবেন লিখুন। খরচ কত তাড়াতাড়ি কমে, এখানে দেখাব।",
            "Fill in pay, cost and what you send home. This will show how fast the cost comes down.",
          )}
        </p>
      </div>
    );
  const lines = pays.map((p) => {
    const left =
        (p.usd + +money.extra) * +money.rate - +money.living - +money.family,
      need = left > 0 ? total / left : Infinity;
    return {
      ...p,
      on: p.usd === income,
      rest: Math.max(0, total - left * month),
      x: (Math.min(need, span) / span) * 100,
      y: need <= span ? 100 : Math.max(0, ((left * span) / total) * 100),
      end:
        need <= span
          ? n(Math.ceil(need)) + t(" মাস", " months")
          : t(`${n(span)} মাসেও না`, `Not in ${n(span)} months`),
    };
  });
  const says = lines
    .map((l) => `${l.name} ৳${n(Math.round(l.rest))}`)
    .join(", ");
  function scrub(e: PointerEvent<HTMLElement>) {
    const q = e.currentTarget.getBoundingClientRect();
    pick(
      Math.max(
        0,
        Math.min(span, Math.round(((e.clientX - q.left) / q.width) * span)),
      ),
    );
  }
  return (
    <div className="graph">
      <h2>{t("খরচ কত তাড়াতাড়ি কমছে", "How fast the cost comes down")}</h2>
      <p>
        {t(
          `${n(month)} মাস পরে কত টাকা বাকি`,
          `Still to earn back after ${n(month)} months`,
        )}
      </p>
      <div className="keys">
        {lines.map((l, i) => (
          <span key={i}>
            <i className={"key k" + i} />
            <b>৳{n(Math.round(l.rest))}</b> {l.name}
          </span>
        ))}
      </div>
      <div
        className="plot"
        onPointerMove={scrub}
        onPointerDown={scrub}
        aria-hidden="true"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M50 0H100V100H50z" className="after" />
          {lines.map((l, i) => (
            <path
              key={i}
              className={"line-" + i}
              opacity={l.on ? 1 : 0.55}
              d={`M0 0L${l.x} ${l.y}`}
            />
          ))}
          <path className="hair" d={`M${(month / span) * 100} 0V100`} />
        </svg>
        <span className="over-label">{t("চুক্তি শেষ", "Contract over")}</span>
        {lines.map((l, i) => (
          <span
            key={i}
            className={"end e" + i}
            style={{
              left: Math.max(12, Math.min(88, l.x)) + "%",
              zIndex: l.on ? 2 : 1,
            }}
          >
            {l.end}
          </span>
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={span}
        value={month}
        aria-label={t("কোন মাস দেখবেন", "Month to look at")}
        aria-valuetext={
          t(`${n(month)} মাস পরে বাকি: `, `Left after ${n(month)} months: `) +
          says
        }
        onChange={(e) => pick(+e.target.value)}
      />
    </div>
  );
}

/** The last three payments. The ledger list offers the same action to everyone. */
export function Slips({
  payments,
  flip,
  t,
  n,
}: {
  payments: { title: string; amount: number; receipt: boolean }[];
  flip: (i: number) => void;
  t: T;
  n: N;
}) {
  const [turns, turn] = useState<Record<number, number>>({});
  const first = Math.max(0, payments.length - 3);
  if (!payments.length)
    return (
      <div className="graph" aria-hidden="true">
        <p className="graph-empty">
          {t(
            "যে টাকা দেবেন, তার কাগজ এখানে জমবে।",
            "A slip for every payment will land here.",
          )}
        </p>
      </div>
    );
  return (
    <div aria-hidden="true">
      {payments.slice(first).map((p, j) => (
        <div
          key={first + j}
          className={"slip" + (p.receipt ? " paid" : "")}
          style={{
            top: 4 + (j * 88) / Math.min(3, payments.length) + "%",
            transform: `translateX(-50%) rotate(${[-2, 1.5, -1][j]}deg) rotateX(${(turns[first + j] || 0) * 360}deg)`,
          }}
          onClick={() => {
            turn({ ...turns, [first + j]: (turns[first + j] || 0) + 1 });
            flip(first + j);
          }}
        >
          <span>
            <b>{p.title}</b>
            {p.receipt
              ? t("রসিদ আছে", "Receipt held")
              : t("রসিদ নেই", "No receipt")}
          </span>
          <b>৳{n(p.amount)}</b>
        </div>
      ))}
    </div>
  );
}
