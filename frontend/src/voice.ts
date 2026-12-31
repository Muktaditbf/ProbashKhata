/** Browser speech helpers. Every failure comes back as a code the UI explains. */

const READABLE = "h1,h2,h3,p,li,.data,.line,.source small,aside div";

/** What a listener needs, one short line per block, without button labels. */
export function readableLines(root: Element, en: boolean): string[] {
  return Array.from(root.querySelectorAll<HTMLElement>(READABLE))
    .filter((e) => e.offsetParent && !e.closest(".desk"))
    .map((e) => e.innerText.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((s) =>
      s
        .replace(/\$\s*([\d০-৯][\d০-৯,.]*)/g, en ? "$1 dollars" : "$1 ডলার")
        .replace(/৳\s*([\d০-৯][\d০-৯,.]*)/g, en ? "$1 taka" : "$1 টাকা")
        .replace(/[↗•·|]/g, ", "),
    );
}

/** Lines are queued separately because browsers cut off long utterances. */
export function speakLines(
  lines: string[],
  en: boolean,
  done: (failure?: "unsupported" | "no-voice" | "failed") => void,
) {
  const synth = window.speechSynthesis;
  if (!synth) return done("unsupported");
  const lang = en ? "en" : "bn";
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  // An empty list means voices are still loading, so let the browser try.
  if (voices.length && !voice) return done("no-voice");
  synth.cancel();
  let open = true;
  const finish = (failure?: "failed") => {
    if (!open) return;
    open = false;
    if (failure) synth.cancel();
    done(failure);
  };
  lines.forEach((line, i) => {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = en ? "en-US" : "bn-BD";
    if (voice) u.voice = voice;
    u.onerror = (e) =>
      finish(
        ["canceled", "interrupted"].includes(e.error) ? undefined : "failed",
      );
    if (i === lines.length - 1) u.onend = () => finish();
    synth.speak(u);
  });
}

export type HearFailure =
  "unsupported" | "denied" | "silent" | "no-mic" | "offline" | "failed";
const CODES: Record<string, HearFailure> = {
  "not-allowed": "denied",
  "service-not-allowed": "denied",
  "no-speech": "silent",
  "audio-capture": "no-mic",
  network: "offline",
};
export const canHear = () =>
  "SpeechRecognition" in window || "webkitSpeechRecognition" in window;

/** Starts dictation and returns a function that discards it. */
export function hear(
  en: boolean,
  heard: (text: string) => void,
  done: (failure?: HearFailure) => void,
): () => void {
  const w = window as any;
  const session = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
  let open = true;
  const finish = (failure?: HearFailure) => {
    if (!open) return;
    open = false;
    done(failure);
  };
  session.lang = en ? "en-US" : "bn-BD";
  session.onresult = (e: any) => {
    const text = e.results[0]?.[0]?.transcript?.trim();
    if (open && text) heard(text);
  };
  session.onerror = (e: any) =>
    finish(e.error === "aborted" ? undefined : CODES[e.error] || "failed");
  session.onend = () => finish();
  try {
    session.start();
  } catch {
    finish("failed");
  }
  return () => {
    finish();
    session.abort();
  };
}
