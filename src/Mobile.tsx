import { useEffect, useState } from "react";
import { Bell, Download, Volume2 } from "lucide-react";
import { dueMinute, claimMinute } from "./reminders";
import type { Row } from "./api";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
let install: InstallEvent | undefined;
const changed = () => window.dispatchEvent(new Event("installchange"));
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e as InstallEvent;
  changed();
});
window.addEventListener("appinstalled", () => {
  install = undefined;
  changed();
});
function standalone() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
}
export function Install() {
  const [info, show] = useState(false),
    [ready, update] = useState(!!install),
    [installed, set] = useState(!!standalone());
  useEffect(() => {
    const sync = () => update(!!install),
      done = () => set(true);
    window.addEventListener("installchange", sync);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("installchange", sync);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  if (installed) return <p role="status">MedMate installed</p>;
  return (
    <div className="install-box">
      <button
        type="button"
        className="light"
        onClick={async () => {
          if (!install) {
            show(!info);
            return;
          }
          const event = install;
          install = undefined;
          changed();
          try {
            await event.prompt();
            const result = await event.userChoice;
            if (result.outcome === "accepted") set(true);
            else show(true);
          } catch {
            show(true);
          }
        }}
      >
        <Download />
        Install MedMate
      </button>
      {info && !ready && (
        <div role="status">
          <p>
            On Android, open Chrome’s menu and choose Add to Home screen, then
            Install.
          </p>
          <p>
            On iPhone, open Safari, tap Share and choose Add to Home Screen.
            Turn on Open as Web App if shown, then tap Add.
          </p>
          <p>On a computer, look for the install icon in Chrome or Edge.</p>
        </div>
      )}
    </div>
  );
}
const allowed = () =>
  "Notification" in window &&
  "serviceWorker" in navigator &&
  "showNotification" in ServiceWorkerRegistration.prototype;
function enabled(uid: string) {
  try {
    return (
      allowed() &&
      Notification.permission === "granted" &&
      localStorage.getItem("medmate.alerts." + uid) === "yes"
    );
  } catch {
    return false;
  }
}
async function display(test: boolean) {
  const worker = await navigator.serviceWorker.getRegistration();
  if (!worker?.active) throw Error();
  await worker.showNotification("MedMate", {
    body: test
      ? "Test notification. No action needed."
      : "Open MedMate to check your schedule.",
    icon: "/192.png",
    tag: test ? "medmate-test" : "medmate-check",
  });
}
function chime() {
  try {
    const ctx = new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.close();
      return false;
    }
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.66);
    osc.onended = () => void ctx.close();
    return true;
  } catch {
    return false;
  }
}
const memory = new Map<string, string>();
export function monitor(state: Row, notify: () => void) {
  if (state.role !== "patient" || !state.uid) return;
  let running = true;
  const key = "medmate.lastCheck." + state.uid;
  const tick = () => {
    if (!running || !navigator.onLine || Date.now() - state.checkedAt > 120000)
      return;
    const minute = dueMinute(state);
    if (!minute) return;
    const send = async () => {
      if (!running) return;
      let previous = memory.get(key) ?? null;
      try {
        const stored = localStorage.getItem(key);
        if (stored && (!previous || stored > previous)) previous = stored;
      } catch {}
      if (!claimMinute(previous, minute)) return;
      memory.set(key, minute);
      try {
        localStorage.setItem(key, minute);
      } catch {}
      notify();
      if (!document.hidden) chime();
      if (enabled(state.uid))
        try {
          await display(false);
        } catch {
          /* In-app alert remains available. */
        }
    };
    if (navigator.locks)
      void navigator.locks.request(key, send).catch(() => send());
    else void send();
  };
  tick();
  const timer = setInterval(tick, 10000);
  return () => {
    running = false;
    clearInterval(timer);
  };
}
export function MobileSettings({ state }: { state: Row }) {
  const [on, toggle] = useState(() => enabled(state.uid)),
    [message, say] = useState("");
  const unavailable =
    "Device notifications unavailable. Check site permissions, install MedMate and reopen it. In-app reminders still work.";
  return (
    <section className="mobile-settings">
      <h2>MedMate on this device</h2>
      <Install />
      {state.role === "patient" && (
        <>
          <h3>Schedule reminders</h3>
          <p>
            In reading view, turn on the bell for each medicine. Keep MedMate
            open and connected. Closing the app or putting it to sleep can delay
            or prevent reminders.
          </p>
          <p>
            Optional device alerts show a general reminder without medicine
            names. Permission applies to this browser.
          </p>
          <div className="row">
            <button
              onClick={async () => {
                try {
                  if (on) {
                    localStorage.removeItem("medmate.alerts." + state.uid);
                    toggle(false);
                    say("Device alerts off.");
                    return;
                  }
                  if (
                    !allowed() ||
                    (await Notification.requestPermission()) !== "granted"
                  ) {
                    say(unavailable);
                    return;
                  }
                  await display(true);
                  localStorage.setItem("medmate.alerts." + state.uid, "yes");
                  toggle(true);
                  say(
                    "Test notification sent. Check your notification centre.",
                  );
                } catch {
                  say(unavailable);
                }
              }}
            >
              <Bell />
              {on ? "Turn off device alerts" : "Enable device alerts"}
            </button>
            <button
              className="light"
              onClick={async () => {
                const sound = chime();
                if (on)
                  try {
                    await display(true);
                  } catch {
                    say(unavailable);
                    return;
                  }
                say(
                  (sound ? "Test chime played." : "Audio unavailable.") +
                    (on
                      ? " Test notification sent."
                      : " Device alerts are off."),
                );
              }}
            >
              <Volume2 />
              Test reminder
            </button>
          </div>
          <p role="status">{message}</p>
        </>
      )}
    </section>
  );
}
