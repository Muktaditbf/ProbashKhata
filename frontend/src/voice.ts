/** Browser speech helpers. Every failure comes back as a code the UI explains. */

const READABLE = "h1,h2,h3,p,li,.data,.line,.source small,aside div";

/** What a listener needs, one short line per block, without button labels. */
export function readableLines(root: Element, en: boolean): string[] {
  return Array.from(root.querySelectorAll<HTMLElement>(READABLE))
    // The closed parts of a page are read too: a listener cannot see the tabs.
    .filter((e) => (e.offsetParent || e.closest(".part[hidden]")) && !e.closest(".desk"))
    .map((e) => e.innerText.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((s) =>
      s
        .replace(/\$\s*([\d০-৯][\d০-৯,.]*)/g, en ? "$1 dollars" : "$1 ডলার")
        .replace(/৳\s*([\d০-৯][\d০-৯,.]*)/g, en ? "$1 taka" : "$1 টাকা")
        .replace(/[↗•·|]/g, ", "),
    );
}

/** Whether the server can listen and speak. Otherwise the browser has to. */
let server = false;
fetch("/api/voice")
  .then((r) => r.json())
  .then((x) => (server = x.on))
  .catch(() => {});

const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
let player: HTMLAudioElement | undefined;
let turn = 0;

export function hush() {
  turn++;
  player?.pause();
  window.speechSynthesis?.cancel();
}

type Failure = "unsupported" | "no-voice" | "failed";

/** Reads the lines aloud. The next piece loads while one is playing. */
export async function speakLines(
  lines: string[],
  en: boolean,
  done: (failure?: Failure) => void,
) {
  hush();
  if (!server) return browserSpeak(lines, en, done);
  const mine = turn;
  const pieces: string[] = [];
  for (const line of lines.flatMap((l) => l.match(/[^]{1,590}/g) ?? [])) {
    const last = pieces.length - 1;
    // The first piece stays short so the voice starts soon.
    if (last > 0 && pieces[last].length + line.length < 400)
      pieces[last] += "\n" + line;
    else pieces.push(line);
  }
  const load = (text?: string) =>
    text === undefined
      ? undefined
      : fetch("/api/voice/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        }).then((r) => {
          if (!r.ok) throw r;
          return r.blob();
        });
  // Phones only allow sound that starts inside the tap itself.
  const audio = (player ??= new Audio());
  audio.src = SILENCE;
  audio.play().catch(() => {});
  let i = 0;
  try {
    let next = load(pieces[0]);
    for (; next; i++) {
      const sound = await next;
      if (mine !== turn) return;
      next = load(pieces[i + 1]);
      next?.catch(() => {});
      const url = URL.createObjectURL(sound);
      audio.src = url;
      await new Promise<void>((ok, bad) => {
        audio.onended = audio.onpause = () => ok();
        audio.onerror = bad;
        audio.play().catch(bad);
      }).finally(() => URL.revokeObjectURL(url));
      if (mine !== turn) return;
    }
    done();
  } catch {
    // The free service has limits, so the device's own voice takes over.
    if (mine === turn) browserSpeak(pieces.slice(i), en, done);
  }
}

/** Lines are queued separately because browsers cut off long utterances. */
function browserSpeak(
  lines: string[],
  en: boolean,
  done: (failure?: Failure) => void,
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
  server
    ? !!navigator.mediaDevices && "MediaRecorder" in window
    : "SpeechRecognition" in window || "webkitSpeechRecognition" in window;

const FORMATS = ["audio/webm", "audio/mp4", "audio/ogg"];

/** Records until stopped, then sends the sound to our server for its words. */
function record(
  en: boolean,
  heard: (text: string) => void,
  done: (failure?: HearFailure) => void,
  working: () => void,
): (discard?: boolean) => void {
  let recorder: MediaRecorder | undefined;
  let dropped = false;
  let stopped = false;
  navigator.mediaDevices.getUserMedia({ audio: true }).then(
    (stream) => {
      const free = () => stream.getTracks().forEach((x) => x.stop());
      if (stopped) {
        free();
        return done();
      }
      const type = FORMATS.find((x) => MediaRecorder.isTypeSupported(x));
      recorder = new MediaRecorder(stream, {
        mimeType: type,
        audioBitsPerSecond: 32000,
      });
      const parts: Blob[] = [];
      const limit = setTimeout(() => recorder!.stop(), 60000);
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = async () => {
        clearTimeout(limit);
        free();
        if (dropped) return done();
        working();
        try {
          const r = await fetch("/api/voice/hear?lang=" + (en ? "en" : "bn"), {
            method: "POST",
            headers: { "Content-Type": type ?? "audio/webm" },
            body: new Blob(parts),
          });
          if (dropped) return done();
          if (!r.ok) return done("failed");
          const { text } = await r.json();
          if (dropped) return done();
          if (text) heard(text);
          done(text ? undefined : "silent");
        } catch {
          done(dropped ? undefined : "offline");
        }
      };
      recorder.start();
    },
    (e) => done(e.name === "NotFoundError" ? "no-mic" : "denied"),
  );
  return (discard = false) => {
    stopped = true;
    dropped ||= discard;
    if (recorder?.state === "recording") recorder.stop();
  };
}

/** Starts dictation. The returned function ends it, or throws it away. */
export function hear(
  en: boolean,
  heard: (text: string) => void,
  done: (failure?: HearFailure) => void,
  working: () => void,
): (discard?: boolean) => void {
  return server
    ? record(en, heard, done, working)
    : browserHear(en, heard, done);
}

function browserHear(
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
