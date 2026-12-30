import { toDigits } from "./source.js";
const units = new Map([
  ["এক", 1],
  ["দুই", 2],
  ["তিন", 3],
  ["চার", 4],
  ["পাঁচ", 5],
  ["ছয়", 6],
  ["সাত", 7],
  ["আট", 8],
  ["নয়", 9],
  ["দশ", 10],
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
]);
/** Only an entire standalone amount may become a suggestion.
 * @param {string} text
 */
export function spokenCost(text) {
  const match =
    /^(\S+)\s+(লাখ|লক্ষ|হাজার|lakhs?|thousand)(?:\s+(?:টাকা|taka|bdt))?[।.]?$/u.exec(
      toDigits(text).trim().normalize("NFC").toLowerCase(),
    );
  if (!match) return null;
  const value =
    units.get(match[1]) ??
    (/^[1-9]\d{0,2}$/.test(match[1]) ? Number(match[1]) : 0);
  return value
    ? value * (["হাজার", "thousand"].includes(match[2]) ? 1000 : 100000)
    : null;
}
