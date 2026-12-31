import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { FileSignature, MessageSquare, ShieldCheck } from "lucide-react";

type T = (bn: string, en: string) => string;
type N = (v: number) => string;
export type Tone = "ok" | "bad" | "nil";
/** Text, and whether it only says that something is absent. */
export type Cell = [string, boolean?];
export type Row = {
  key: string;
  name: string;
  o: Cell;
  g: Cell;
  c: Cell;
  tone: Tone;
  sign?: string;
};
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const MARK = { ok: "M5 12.5l4.5 4.5L19 7.5", bad: "M7 7l10 10M17 7L7 17" };

function Sheet({
  kind,
  icon,
  title,
  note,
  rows,
  reading,
}: {
  kind: "o" | "g" | "c";
  icon: ReactNode;
  title: string;
  note: string;
  rows: Row[];
  reading?: boolean;
}) {
  return (
    <div className={"sheet " + kind}>
      {reading && <span className="beam" />}
      <div className="hd">
        {icon}
        <span>
          <b>{title}</b>
          <span>{note}</span>
        </span>
      </div>
      {rows.map((r) => {
        const [text, none] = r[kind];
        return (
          <div
            key={r.key}
            className={"cell " + (none ? "gone" : kind === "o" ? r.tone : "")}
          >
            <span>{r.name}</span>
            {reading ? <i className="bone" /> : <b>{text}</b>}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Two papers, one line per fact. The offer can be pulled and springs back, and
 * the official paper turns over to the contract. Row buttons do the same work
 * for keyboards and screen readers.
 */
export function Duel({
  rows,
  picked,
  side,
  turns,
  run,
  reading,
  note,
  official,
  top,
  pick,
  show,
  t,
}: {
  rows: Row[];
  picked: string;
  side: "g" | "c";
  /** The contract is there to turn to. */
  turns: boolean;
  /** Changes with every new result, which draws the threads again. */
  run: number;
  reading: boolean;
  note: string;
  official?: boolean;
  top: ReactNode;
  pick: (key: string) => void;
  show: (side: "g" | "c") => void;
  t: T;
}) {
  const board = useRef<HTMLDivElement>(null),
    flip = useRef<HTMLDivElement>(null);
  const at = useRef([0, 0]),
    frame = useRef(0),
    moved = useRef(false);
  const hold = useRef<{
    x: number;
    y: number;
    dx: number;
    w: number;
    right: boolean;
  } | null>(null);
  const turned = side === "c" ? 180 : 0,
    on = rows.findIndex((r) => r.key === picked);

  function place(x: number, y: number) {
    at.current = [x, y];
    const el = board.current;
    if (!el) return;
    el.classList.toggle("pulling", !!(x || y));
    el.querySelector<HTMLElement>(".o")!.style.transform =
      x || y ? `translate(${x}px,${y}px) rotate(${x * 0.035}deg)` : "";
    el.querySelectorAll<HTMLElement>(".link").forEach((link) => {
      const a = (x / (link.clientWidth || 1)) * 100,
        b = 50 + (y / (link.clientHeight || 1)) * 100,
        w = 100 - a;
      link
        .querySelector("path")!
        .setAttribute(
          "d",
          `M${a} ${b}C${a + w * 0.35} ${b + 8} ${a + w * 0.65} 58 100 50`,
        );
      const seal = link.querySelector<HTMLElement>(".seal")!;
      seal.style.left = (a + 100) / 2 + "%";
      seal.style.top = (b + 50) / 2 + 6 + "%";
    });
  }
  function settle() {
    cancelAnimationFrame(frame.current);
    if (calm()) return place(0, 0);
    let [x, y] = at.current,
      u = 0,
      v = 0,
      last = 0;
    const go = (now: number) => {
      const k = Math.min(0.03, last ? (now - last) / 1000 : 0.016);
      last = now;
      u += (-260 * x - 17 * u) * k;
      v += (-260 * y - 17 * v) * k;
      x += u * k;
      y += v * k;
      if (Math.abs(x) + Math.abs(y) + Math.abs(u) + Math.abs(v) < 1)
        return place(0, 0);
      place(x, y);
      frame.current = requestAnimationFrame(go);
    };
    frame.current = requestAnimationFrame(go);
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (!run || calm()) return;
    board.current?.querySelectorAll(".link").forEach((el, i) => {
      const timing = (delay: number, duration: number) =>
        ({
          delay: 180 + i * 90 + delay,
          duration,
          easing: "ease-out",
          fill: "backwards",
        }) as const;
      el.querySelector("svg")!.animate(
        [
          { clipPath: "inset(-60% 100% -60% -60%)" },
          { clipPath: "inset(-60% -60% -60% -60%)" },
        ],
        timing(0, 320),
      );
      el.querySelector(".seal")!.animate(
        [{ scale: "0" }, { scale: "1.2", offset: 0.7 }, { scale: "1" }],
        timing(140, 300),
      );
    });
  }, [run, side]);

  function grab(e: PointerEvent) {
    const q = board.current!.getBoundingClientRect();
    moved.current = false;
    hold.current = {
      x: e.clientX,
      y: e.clientY,
      dx: 0,
      w: q.width,
      right: e.clientX - q.left > q.width * 0.56,
    };
    cancelAnimationFrame(frame.current);
  }
  function pull(e: PointerEvent) {
    const h = hold.current;
    if (!h) return;
    const x = e.clientX - h.x,
      y = e.clientY - h.y;
    if (!moved.current) {
      if (Math.abs(x) < 8 && (e.pointerType === "touch" || Math.abs(y) < 8))
        return;
      moved.current = true;
      board.current!.setPointerCapture(e.pointerId);
    }
    h.dx = x;
    if (!h.right) {
      const soft = (v: number) =>
        h.w * 0.22 * Math.tanh(v / (h.w * 0.22) / 1.4);
      place(soft(x), soft(y) * 0.5);
    } else if (turns && flip.current) {
      flip.current.style.transition = "none";
      flip.current.style.transform = `rotateY(${turned + Math.max(-90, Math.min(90, x * 0.7))}deg)`;
    }
  }
  function drop() {
    const h = hold.current;
    hold.current = null;
    if (!h) return;
    if (!moved.current) return settle();
    // The click that ends a pull must not also pick a row.
    setTimeout(() => (moved.current = false), 0);
    if (!h.right) return settle();
    flip.current!.style.transition = "";
    flip.current!.style.transform = `rotateY(${turned}deg)`;
    if (turns && Math.abs(h.dx) > 50) show(side === "c" ? "g" : "c");
  }
  const said: Record<Tone, string> = {
    ok: t("মিলেছে", "matches"),
    bad: t("সমস্যা", "problem"),
    nil: t("জানা নেই", "not known"),
  };
  return (
    <div className="duel">
      {top}
      <div
        className="board"
        ref={board}
        onPointerDown={grab}
        onPointerMove={pull}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <div aria-hidden="true">
          <Sheet
            kind="o"
            icon={<MessageSquare />}
            title={
              official ? t("কাগজ বলছে", "The paper says") : t("দালাল বলছে", "The offer says")
            }
            note={note}
            rows={rows}
            reading={reading}
          />
        </div>
        <div className="links" aria-hidden="true">
          {rows.map((r) => (
            <div
              key={r.key}
              className={"link " + r.tone + (r.key === picked ? " on" : "")}
            >
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <path
                  d="M0 50C35 58 65 58 100 50"
                  pathLength="100"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <span className={"seal " + r.tone}>
                {r.sign || r.tone === "nil" ? (
                  r.sign || "?"
                ) : (
                  <svg viewBox="0 0 24 24">
                    <path d={MARK[r.tone]} />
                  </svg>
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="turn" aria-hidden="true">
          <div
            className="flip"
            ref={flip}
            style={{ transform: `rotateY(${turned}deg)` }}
          >
            <Sheet
              kind="g"
              icon={<ShieldCheck />}
              title={t("সরকার লিখেছে", "Government")}
              note={t("অনুমতির কাগজ", "Permission")}
              rows={rows}
            />
            <Sheet
              kind="c"
              icon={<FileSignature />}
              title={t("চুক্তিতে লেখা", "Contract says")}
              note={t("যাতে সই করবেন", "What you sign")}
              rows={rows}
            />
          </div>
        </div>
        {on >= 0 && (
          <span
            className="ring"
            style={{ transform: `translateY(${on * 100}%)` }}
          />
        )}
        <div className="taps">
          {rows.map((r) => (
            <button
              key={r.key}
              disabled={reading}
              aria-pressed={r.key === picked}
              aria-label={`${r.name}. ${t("অফার", "Offer")}: ${r.o[0]}. ${side === "c" ? t("চুক্তি", "Contract") : t("সরকারি অনুমতি", "Permission")}: ${r[side][0]}. ${said[r.tone]}`}
              onClick={() => !moved.current && pick(r.key)}
            />
          ))}
        </div>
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
      <b className="graph-title">
        {t("খরচ কত তাড়াতাড়ি কমছে", "How fast the cost comes down")}
      </b>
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
            top: `calc(var(--pad) + var(--step) * ${j})`,
          }}
          onClick={() => flip(first + j)}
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
