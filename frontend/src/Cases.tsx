import { useEffect, useRef, useState } from "react";
import { FolderOpen, X, Save, Trash2 } from "lucide-react";

export type RecordKey = { id: string; revision: number; title: string };
type Item = RecordKey & { updated_at: number };
export type Snapshot = {
  offer: string;
  contract: string;
  income: string;
  currency?: string;
  payslip: string;
  borrowed: string;
  loan: string;
  draft: string;
  money: {
    cost: string;
    living: string;
    family: string;
    rate: string;
    extra: string;
    months: string;
  };
  payments: {
    title: string;
    amount: number;
    receipt: boolean;
    include: boolean;
  }[];
  slip: { base: string; cut: string; additional: string };
  month: "" | "full" | "part";
  omitted: ("offer" | "contract" | "check" | "slip")[];
};

async function send(path: string, method = "GET", data?: object, user = "") {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-PK": "1",
      "X-PK-User": user,
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export default function Cases({
  en,
  active,
  setActive,
  snapshot,
  restore,
  clear,
  disabled,
}: {
  en: boolean;
  active: RecordKey | null;
  setActive: (key: RecordKey | null) => void;
  snapshot: Snapshot;
  restore: (data: Snapshot) => void;
  clear: () => void;
  disabled: boolean;
}) {
  const channelRef = useRef<BroadcastChannel | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState(""),
    [title, setTitle] = useState("");
  const [items, setItems] = useState<Item[]>([]),
    [mode, setMode] = useState<"login" | "register" | "password" | "erase">(
      "login",
    );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const t = (bn: string, eng: string) => (en ? eng : bn);
  const access = mode === "login" || mode === "register";
  const label = {
    login: t("প্রবেশ করুন", "Sign in"),
    register: t("অ্যাকাউন্ট খুলুন", "Create account"),
    password: t("পাসওয়ার্ড বদলান", "Change password"),
    erase: t("অ্যাকাউন্ট মুছুন", "Delete account"),
  };
  const hasWork = !!(
    snapshot.offer ||
    snapshot.contract ||
    snapshot.income ||
    snapshot.payments.length ||
    snapshot.draft ||
    snapshot.borrowed ||
    snapshot.payslip ||
    snapshot.loan ||
    Object.values(snapshot.slip).some(Boolean) ||
    snapshot.money.cost ||
    snapshot.money.rate ||
    snapshot.money.months ||
    snapshot.money.living ||
    snapshot.money.family
  );
  function close() {
    dialog.current?.close();
    dialog.current?.querySelector("form")?.reset();
    setMessage("");
    setMode("login");
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setMessage("");
    setBusy(true);
    try {
      await work();
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setMessage(
        code === "401"
          ? t(
              "নাম ও পাসওয়ার্ড দেখুন বা আবার প্রবেশ করুন।",
              "Check your credentials or sign in again.",
            )
          : code === "409"
            ? t(
                "নামটি ব্যবহৃত বা কেসটি বদলেছে। আবার খুলে দেখুন।",
                "Name taken or case changed. Reopen the list before retrying.",
              )
            : code === "429"
              ? t(
                  "কিছুক্ষণ পরে চেষ্টা করুন।",
                  "Too many attempts. Try again later.",
                )
              : code === "422"
                ? t("তথ্য ও অঙ্ক যাচাই করুন।", "Check the entered values.")
                : t(
                    "কাজটি হয়নি। সংযোগ যাচাই করুন।",
                    "Could not complete the request. Check your connection.",
                  ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setItems(await send("cases"));
  }
  function open() {
    setItems([]);
    setUser("");
    dialog.current?.showModal();
    setTitle(active?.title ?? "");
    run(async () => {
      try {
        const me = await send("auth/me");
        setUser(me.username);
        await refresh();
      } catch (e) {
        if (!(e instanceof Error) || e.message !== "401") throw e;
        setUser("");
        setItems([]);
      }
    });
  }
  useEffect(() => {
    function reset() {
      clear();
      setUser("");
      setItems([]);
      close();
    }
    const channel =
      typeof BroadcastChannel === "function"
        ? new BroadcastChannel("pk-account")
        : null;
    channelRef.current = channel;
    if (channel) channel.onmessage = reset;
    return () => channel?.close();
  }, [clear]);
  function notify() {
    channelRef.current?.postMessage("session_changed");
  }
  async function save(update: boolean) {
    const name = title.trim();
    const key = update ? active : null;
    const result = await send(
      key ? "cases/" + key.id + "?revision=" + key.revision : "cases",
      key ? "PUT" : "POST",
      { ...snapshot, title: name },
      user,
    );
    setActive({ ...result, title: name });
    setTitle(name);
    await refresh();
    setMessage(t("কেস সংরক্ষিত হয়েছে।", "Case saved."));
  }
  return (
    <>
      <button className="case-trigger" onClick={open} disabled={disabled}>
        <FolderOpen />
        {t("আমার কেস", "My cases")}
      </button>
      <dialog
        ref={dialog}
        className="cases"
        aria-labelledby="case-heading"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        <div className="between">
          <h2 id="case-heading">{t("আমার কেস", "My cases")}</h2>
          <button
            aria-label={t("বন্ধ করুন", "Close")}
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <fieldset disabled={busy}>
          {!user || !access ? (
            <form
              key={mode}
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget,
                  fields = Object.fromEntries(new FormData(form));
                if (
                  mode === "erase" &&
                  !window.confirm(
                    t(
                      "সব সংরক্ষিত কেসসহ অ্যাকাউন্ট মুছবেন?",
                      "Permanently delete your account and all saved cases?",
                    ),
                  )
                )
                  return;
                run(async () => {
                  const result = await send(
                    "auth/" + (mode === "erase" ? "account" : mode),
                    mode === "erase" ? "DELETE" : "POST",
                    fields,
                  );
                  form.reset();
                  notify();
                  setMode("login");
                  if (access) {
                    setUser(result.username);
                    await refresh();
                  } else {
                    setItems([]);
                    setUser("");
                    clear();
                    close();
                  }
                });
              }}
            >
              <p>
                {access
                  ? t(
                      "কেস সংরক্ষণ করতে প্রবেশ করুন। অ্যাকাউন্ট ছাড়াও যাচাই করা যায়।",
                      "Sign in to save cases. You can still check an offer as a guest.",
                    )
                  : label[mode]}
              </p>
              {mode === "register" && (
                <small>
                  {t(
                    "৩–৪০টি ইংরেজি অক্ষর, সংখ্যা, ডট, হাইফেন বা আন্ডারস্কোর দিন। পাসওয়ার্ড হারালে পুনরুদ্ধার করা যাবে না।",
                    "Use 3–40 letters A–Z, digits, dots, underscores or hyphens. Password recovery is unavailable.",
                  )}
                </small>
              )}
              {access && (
                <label className="field">
                  {t("ব্যবহারকারীর নাম", "Username")}
                  <input
                    autoComplete="username"
                    required
                    pattern="[A-Za-z0-9_][A-Za-z0-9_.\-]{2,39}"
                    name="username"
                    placeholder="worker_01"
                  />
                </label>
              )}
              <label className="field">
                {t("পাসওয়ার্ড (১২–১২৮ অক্ষর)", "Password (12–128 characters)")}
                <input
                  name="password"
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  type="password"
                  required
                  minLength={12}
                  maxLength={128}
                />
              </label>
              {mode === "password" && (
                <label className="field">
                  {t("নতুন পাসওয়ার্ড", "New password")}
                  <input
                    name="new_password"
                    autoComplete="new-password"
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                  />
                </label>
              )}
              <div className="row">
                <button type="submit" className="button primary">
                  {label[mode]}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMessage("");
                    setMode(mode === "login" ? "register" : "login");
                  }}
                >
                  {access
                    ? label[mode === "login" ? "register" : "login"]
                    : t("ফিরুন", "Back")}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="between">
                <b>{user}</b>
                <button
                  onClick={() =>
                    run(async () => {
                      if (
                        hasWork &&
                        !window.confirm(
                          t(
                            "সংরক্ষণ না করা কাজ হারাবেন। বের হবেন?",
                            "Sign out and discard unsaved changes?",
                          ),
                        )
                      )
                        return;
                      await send("auth/logout", "POST", {});
                      clear();
                      setItems([]);
                      setUser("");
                      notify();
                      close();
                    })
                  }
                >
                  {t("বের হন", "Sign out")}
                </button>
              </div>
              <p>
                {t(
                  "সংরক্ষণ করলে লেখা, হিসাব ও খসড়া সার্ভারে থাকবে। মূল ফাইল রাখা হয় না।",
                  "Saving stores text, figures and drafts on the server. Original files are discarded.",
                )}
              </p>
              <label className="field">
                {t("কেসের নাম", "Case name")}
                <input
                  value={title}
                  maxLength={100}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="row">
                <button
                  className="button primary"
                  disabled={!title.trim() || !hasWork}
                  onClick={() => run(() => save(!!active))}
                >
                  <Save />
                  {active
                    ? t("আপডেট করুন", "Update case")
                    : t("সংরক্ষণ করুন", "Save case")}
                </button>
                {active && (
                  <button
                    disabled={!title.trim() || !hasWork}
                    onClick={() => run(() => save(false))}
                  >
                    {t("কপি রাখুন", "Save a copy")}
                  </button>
                )}
              </div>
              <h3>
                {t("সংরক্ষিত কেস", "Saved cases")} ({items.length}/100)
              </h3>
              {items.map((item) => (
                <div key={item.id} className="case-item">
                  <button
                    onClick={() =>
                      run(async () => {
                        if (
                          hasWork &&
                          !window.confirm(
                            t(
                              "বর্তমান কাজ সরিয়ে কেসটি খুলবেন?",
                              "Replace the current work with this saved case?",
                            ),
                          )
                        )
                          return;
                        const saved = await send("cases/" + item.id);
                        restore(saved.data);
                        setActive({
                          id: item.id,
                          revision: saved.revision,
                          title: saved.data.title,
                        });
                        close();
                      })
                    }
                  >
                    {item.title}
                    <small>
                      {new Date(item.updated_at * 1000).toLocaleDateString(
                        en ? "en-GB" : "bn-BD",
                      )}
                    </small>
                  </button>
                  <button
                    aria-label={t("মুছুন", "Delete") + " " + item.title}
                    onClick={() =>
                      run(async () => {
                        if (
                          !window.confirm(
                            t("সংরক্ষিত কেস মুছবেন?", "Delete this saved case?"),
                          )
                        )
                          return;
                        await send(
                          "cases/" + item.id + "?revision=" + item.revision,
                          "DELETE",
                        );
                        if (active?.id === item.id) {
                          setActive(null);
                          setTitle("");
                        }
                        await refresh();
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <div className="row">
                <button onClick={() => setMode("password")}>
                  {label.password}
                </button>
                <button className="danger" onClick={() => setMode("erase")}>
                  {label.erase}
                </button>
              </div>
            </>
          )}
        </fieldset>
        <div role="status">
          {busy ? t("অপেক্ষা করুন…", "Please wait…") : message}
        </div>
      </dialog>
    </>
  );
}
