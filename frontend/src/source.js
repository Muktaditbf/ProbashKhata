const BN = "০১২৩৪৫৬৭৮৯";
const NUM = "[0-9০-৯][0-9০-৯,]*(?:\\.[0-9০-৯]+)?";
const EDGE = 55;

/** @param {string} s */
export const toDigits = (s) =>
  s.replace(/[০-৯]/g, (c) => String(BN.indexOf(c))).replace(/,/g, "");

/**
 * Locate a USD amount the API reported, so the reader can see and fix the
 * original words. Offsets cover the digits only.
 * @param {string} text
 * @param {number | null | undefined} value
 * @returns {{ start: number, end: number, quote: string } | null}
 */
export function findAmount(text, value) {
  if (value == null) return null;
  const money = new RegExp(
    `(?:usd|\\$)\\s*(${NUM})|(?<![0-9০-৯,.])(${NUM})\\s*(?:usd|ডলার)`,
    "gi",
  );
  for (const m of text.matchAll(money)) {
    const digits = m[1] || m[2];
    if (Number(toDigits(digits)) !== value) continue;
    const start = m.index + m[0].indexOf(digits);
    const end = start + digits.length;
    const before =
      text
        .slice(0, start)
        .split(/[\n|।•;]/)
        .pop() || "";
    const after = text.slice(end).split(/[\n|।•;]/)[0];
    const head =
      before.length > EDGE
        ? "…" + before.slice(-EDGE).replace(/^\S*\s/, "")
        : before;
    const tail =
      after.length > EDGE
        ? after.slice(0, EDGE).replace(/\s\S*$/, "") + "…"
        : after;
    return { start, end, quote: (head + digits + tail).trim() };
  }
  return null;
}

/**
 * Quick hints while someone types. The server still makes the real check.
 * @param {string} text
 */
export function glance(text) {
  const m = new RegExp(`(?:usd|\\$)\\s*(${NUM})|(${NUM})\\s*(?:usd|ডলার)`, "i").exec(text);
  return {
    pay: m ? Number(toDigits(m[1] || m[2])) : null,
    rush: /(?:আজই|এখনই|today|immediately).{0,45}?(?:পাঠান|দিন|pay|send)|(?:pay|send).{0,45}?today/i.test(text),
    late: /রসিদ পরে|রশিদ পরে|receipt later/i.test(text),
  };
}

/**
 * Up to seven short lines for the drawn paper. Marked words always make the cut.
 * @param {string} text
 * @param {number | null} pay
 * @param {{ kind: string, quote: string }[]} clauses
 * @returns {{ text: string, kind: string }[]}
 */
export function paperLines(text, pay, clauses) {
  const lines = text
    .split(/\n|\s\|\s|(?<=[।;])\s*|(?<=\.)\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((part) => {
      const hit = findAmount(part, pay);
      const clause = clauses.find((c) => part.includes(c.quote));
      const at = hit ? hit.start : clause ? part.indexOf(clause.quote) : 0;
      return {
        text: at > 20 ? "…" + part.slice(at - 12) : part.slice(0, 80),
        kind: hit ? "pay" : clause ? clause.kind : "",
      };
    });
  const order = lines.map((_, i) => i).sort((a, b) => Number(!lines[a].kind) - Number(!lines[b].kind) || a - b);
  return order.slice(0, 7).sort((a, b) => a - b).map((i) => lines[i]);
}
