import { Senior, SeniorEntry, seniorPreference } from "./Senior";
import { Cabinet, Uploader } from "./Cabinet";
import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import {
  BrowserRouter,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { LogOut, Languages, ShieldCheck } from "lucide-react";
import QR from "qrcode";
import { api, auth, config, languages, day, type Row, type Props } from "./api";
import { Brand } from "./auth";
import { Access } from "./access";
import "./access.css";
import { Nav, portals } from "./layout";
import { Pictures } from "./pictures";
import { Datasets } from "./datasets";
import { Admin } from "./admin";
import { Records } from "./review";
import { Guide } from "./guide";
import { vault } from "./vault";
import "@fontsource-variable/inter";
import "./style.css";
import { Landing } from "./landing";
import "./site.css";
function Preferences({ state, run, page }: Props) {
  const [qr, set] = useState(""),
    [code, enter] = useState("");
  return page === "Sharing" ? (
    <section>
      <a href="/Cabinet">
        Only need help adding a photo? Invite a Medicine Uploader
      </a>
      <h2>Invite a caregiver</h2>
      <p>
        Anyone who redeems this code can read all current plans, reminders and
        dose reports until revoked. Share privately. Single use · 10 minutes.
      </p>
      <button
        onClick={async () => {
          const { token } = await api("invite").catch(() => ({ token: null }));
          if (!token) {
            enter("Unable to create an invitation");
            return;
          }
          enter(token);
          set(await QR.toDataURL(token));
        }}
      >
        Consent and create QR
      </button>
      {!qr && code && <p role="alert">{code}</p>}
      {qr && (
        <>
          <img src={qr} alt="Invitation QR" />
          <code>{code}</code>
          <button
            className="light"
            onClick={async (e) => {
              const el = e.currentTarget;
              try {
                await navigator.clipboard.writeText(code);
                el.textContent = "Copied";
              } catch {
                el.textContent = "Select and copy the code above";
              }
            }}
          >
            Copy invitation
          </button>
          <button
            className="light"
            onClick={() => {
              set("");
              enter("");
              run("revoke", { id: state.uid });
            }}
          >
            Cancel invitations
          </button>
        </>
      )}
      <p>
        Report alerts also allow refill alerts for medicines you choose to share
        in the Cabinet.
      </p>
      <Links state={state} run={run} />
    </section>
  ) : (
    <>
      <AccessTools />
      <section>
        <h2>Optional analytics</h2>
        <p>
          Share pseudonymous usage, language, role, review status, food
          instruction category and voluntary report events to improve the
          service. Withdrawing removes your linked events. Access is unchanged.
        </p>
        <button onClick={() => run("consent", { enabled: !state.analytics })}>
          {state.analytics ? "Withdraw consent" : "Allow analytics"}
        </button>
      </section>
      {state.links && (
        <section>
          <h2>Join as caregiver</h2>
          <p>
            Use a separate account without prescriptions. Redeeming an
            invitation switches this account to caregiver.
          </p>
          <input
            type="password"
            autoComplete="off"
            aria-label="Caregiver invitation code"
            placeholder="Paste scanned code"
            value={code}
            onChange={(e) => enter(e.target.value)}
          />
          <button
            disabled={!/^[a-f0-9]{64}$/.test(code.trim())}
            onClick={() => {
              void run("accept", { token: code.trim() });
              enter("");
            }}
          >
            Accept invitation
          </button>
          <Links state={state} run={run} />
        </section>
      )}
      {state.role === "patient" && (
        <section>
          <h2>Offline copy</h2>
          <p>
            Save a read-only copy without photos on this device for 24 hours.
            Reconnect to check for changes.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await vault(
                String(new FormData(e.currentTarget).get("pass")),
                state,
              );
              alert("Encrypted copy saved");
            }}
          >
            <input
              required
              minLength={12}
              name="pass"
              type="password"
              placeholder="Passphrase · 12+ characters"
            />
            <button>Save encrypted copy</button>
          </form>
          <button
            className="light"
            onClick={() => localStorage.removeItem("snapshot")}
          >
            Remove copy
          </button>
        </section>
      )}
    </>
  );
}
function Links({ state, run }: Omit<Props, "page">) {
  return state.links.map((q: Row) => (
    <p key={q.id}>
      {q.email} · {q.notify ? "Report alerts enabled" : "View only"}
      {state.role === "patient" && (
        <button onClick={() => run("alerts", { id: q.id, enabled: !q.notify })}>
          {q.notify ? "Stop report alerts" : "Allow report alerts"}
        </button>
      )}
      <button
        className="light"
        onClick={() => {
          if (confirm("End this sharing relationship?"))
            run("revoke", { id: q.id });
        }}
      >
        Revoke
      </button>
    </p>
  ));
}
if (location.pathname === "/handoff" && /^#[a-f0-9]{64}$/.test(location.hash)) {
  sessionStorage.handoff = location.hash.slice(1);
  history.replaceState(null, "", "/login");
}
if (
  location.pathname === "/Uploader" &&
  /^#up1[.][a-f0-9]{64}[.][a-f0-9]{64}$/.test(location.hash)
) {
  sessionStorage.uploadInvite = location.hash.slice(1);
  history.replaceState(null, "", "/Uploader");
}
function App() {
  const [notice, notify] = useState(""),
    loadId = useRef(0);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2900);
    return () => clearTimeout(timer);
  }, [notice]);
  const lastReminder = useRef("");
  const [seniorOverride, override] = useState<{
    id: string;
    enabled: boolean;
  }>();
  const [reading, toggle] = useState(false);
  const nav = useNavigate(),
    page = useLocation().pathname.slice(1);
  const [state, update] = useState<Row | null>(null),
    [loading, wait] = useState(true),
    [error, say] = useState("");
  async function load() {
    const stamp = ++loadId.current;
    try {
      if (
        !config.offline &&
        (auth ? (await auth.getSession()).data.session : false)
      ) {
        const next = await api("state");
        if (next.role === "patient" && sessionStorage.handoff) {
          const token = sessionStorage.handoff;
          sessionStorage.removeItem("handoff");
          try {
            const { plan, plans } = await api("redeem", { token });
            next.plans = next.plans.filter((p: Row) =>
              (plans ?? [plan]).includes(p.id),
            );
            nav("/Today");
          } catch {
            say("Plan link expired or not available for this account.");
          }
        }
        if (stamp === loadId.current) {
          update({ ...next, checkedAt: Date.now() });
          if (sessionStorage.uploadInvite && location.pathname !== "/reset") {
            nav("/Uploader", { replace: true });
          }
        }
      } else update(null);
    } catch (e) {
      if (stamp === loadId.current) {
        update(null);
        say(String(e));
      }
    } finally {
      wait(false);
    }
  }
  async function run(a: string, d: object = {}) {
    say("");
    try {
      await api(a, d);
      await load();
      if (a === "accept") nav("/Shared", { replace: true });
      notify(
        (
          {
            stock: "Inventory updated",
            approve: "Plan published",
            publish: "Plan published",
            upload: "Sent for review",
            revoke: "Access revoked",
            assign: "Role updated",
            accept: "Invitation accepted",
            verify: "Package verified",
          } as Record<string, string>
        )[a] || "Changes saved",
      );
    } catch (e) {
      say(String(e));
      if (
        a === "stock" ||
        (a === "report" && page === "Today" && seniorOn) ||
        a === "upload" ||
        a === "add" ||
        a === "tablet" ||
        a === "tabletReview"
      )
        throw e;
    }
  }
  useEffect(() => {
    void load();
    const listener = auth?.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        loadId.current++;
        update(null);
      }
      if (
        event === "SIGNED_IN" &&
        !sessionStorage.handoff &&
        location.pathname !== "/reset"
      )
        setTimeout(load, 1);
    });
    const reconnect = () => location.reload();
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", reconnect);
      listener?.data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!state || config.offline) return;

    const timer = setInterval(() => {
      const time = new Date(Date.now() + 19800000).toISOString().slice(11, 16);
      if (
        lastReminder.current !== state.uid + day() + time &&
        state.role === "patient" &&
        state.plans.some(
          (p: Row) =>
            p.approval_status === "approved" &&
            p.reminder_enabled &&
            p.start_date <= day() &&
            day() <= p.end_date &&
            p.scheduled_time.startsWith(time) &&
            !p.reports?.[day()],
        )
      ) {
        lastReminder.current = state.uid + day() + time;
        say("Reminder · Check your current schedule.");
        const ctx = new AudioContext(),
          osc = ctx.createOscillator();
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
        osc.onended = () => ctx.close();
      }
    }, 10000);
    const sync = setInterval(load, 60000);
    const check = () => {
      if (!document.hidden && state.role === "caregiver") void load();
    };
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      clearInterval(sync);
      document.removeEventListener("visibilitychange", check);
    };
  }, [state]);
  if (loading)
    return (
      <div className="skeleton" role="status" aria-label="Loading">
        <img src="/logo.svg" alt="" />
        <i />
        <i />
        <i />
      </div>
    );
  if (config.offline && !state && !localStorage.getItem("snapshot"))
    return (
      <section className="login" role="alert">
        <Brand />
        <h2>
          {navigator.onLine ? "Connection unavailable" : "You’re offline"}
        </h2>
        <p>
          {navigator.onLine
            ? "MedMate could not connect to the sign-in service. Please try again."
            : "Reconnect to open your plan. There is no saved copy on this device."}
        </p>
        <button onClick={() => location.reload()}>Try again</button>
      </section>
    );
  if (config.offline && !state)
    return (
      <form
        className="login"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            update(
              await vault(String(new FormData(e.currentTarget).get("pass"))),
            );
          } catch {
            say("Invalid passphrase or unavailable copy");
          }
        }}
      >
        <Brand />
        Offline · Check the latest plan before use
        <input name="pass" type="password" required />
        <button>Unlock saved copy</button>
        {error}
      </form>
    );
  if (page === "demo") return <Navigate replace to="/" />;
  if (!state && !page && !error) return <Landing />;
  if (!state || page === "reset")
    return (
      <>
        {error}
        <Access
          key={page}
          done={() => {
            nav("/");
            say("");
            wait(true);
            load();
          }}
        />
      </>
    );
  const role = state.role as keyof typeof portals;
  if (
    (!(portals[role] as readonly string[]).includes(page) &&
      page !== "Uploader") ||
    (config.offline && page !== "Today")
  )
    return <Navigate replace to={"/" + portals[role][0]} />;
  const props = { state, page, run };
  const seniorOn =
    role === "patient" &&
    !config.offline &&
    (seniorOverride?.id === state.uid
      ? seniorOverride?.enabled
      : seniorPreference(state.uid));
  function switchMode(enabled: boolean) {
    seniorPreference(state!.uid, enabled);
    override({ id: state!.uid, enabled });
    toggle(false);
    say("");
    window.scrollTo(0, 0);
  }
  if (page === "Today" && seniorOn)
    return (
      <Senior
        key={state.uid + day()}
        state={state}
        run={run}
        reminder={error.startsWith("Reminder")}
        exit={() => switchMode(false)}
      />
    );
  if (page === "Today" && !reading && !error)
    return (
      <Pictures
        enter={() => switchMode(true)}
        state={state}
        run={run}
        read={() => toggle(true)}
      />
    );
  return (
    <div className="shell">
      {notice && (
        <div className="snack" role="status">
          {notice}
        </div>
      )}
      <aside>
        <Brand />
        {!config.offline && <Nav role={role} />}
        <div className="bottom">
          <small>{role} portal</small>
          <button
            className="light"
            onClick={async () => {
              window.speechSynthesis?.cancel();
              toggle(false);
              loadId.current++;
              notify("");
              say("");
              sessionStorage.removeItem("uploadInvite");
              sessionStorage.removeItem("demo");
              sessionStorage.removeItem("handoff");
              localStorage.removeItem("snapshot");
              update(null);
              await auth?.signOut();
              nav("/");
            }}
          >
            <LogOut />
            Sign out
          </button>
        </div>
      </aside>
      <main>
        <header>
          {page === "Today" && (
            <button onClick={() => toggle(false)}>Picture mode</button>
          )}
          <div className="row">
            <ShieldCheck />
            {config.demo
              ? "Fictional demo · Training only"
              : config.offline
                ? "Offline copy · May be outdated"
                : "MedMate 4.0"}
          </div>
          {!config.offline && (
            <label className="row">
              <Languages />
              <select
                aria-label="Language"
                value={state.language}
                onChange={(e) => run("language", { language: e.target.value })}
              >
                {Object.entries(languages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {role === "patient" && !config.offline && page === "Today" && (
          <SeniorEntry state={state} enter={() => switchMode(true)} />
        )}
        {seniorOn && page === "Cabinet" && (
          <SeniorEntry state={state} enter={() => nav("/Today")} />
        )}
        {page !== "Shared" &&
          state.alerts?.map((q: Row) => (
            <section key={q.id}>
              Shared dose report updated ·{" "}
              {new Date(q.created_at).toLocaleString()}
              <button onClick={() => run("dismiss", { id: q.id })}>
                Dismiss
              </button>
            </section>
          ))}
        {error && <p role="alert">{error}</p>}
        {["Today", "Shared", "Calendar"].includes(page) ? (
          <Guide
            refresh={load}
            key={state.uid + page + (page === "Shared" ? day() : "")}
            {...props}
          />
        ) : (
          <>
            <h1>
              {page === "Cabinet"
                ? "My Medicine Cabinet"
                : page === "Uploader"
                  ? "Medicine Uploader"
                  : page}
            </h1>
            {page === "Cabinet" ? (
              <Cabinet key={state.uid} {...props} />
            ) : page === "Uploader" ? (
              <Uploader key={state.uid} />
            ) : page === "Datasets" ? (
              <Datasets />
            ) : ["Review", "Library", "Prescriptions"].includes(page) ? (
              <Records key={page} {...props} />
            ) : ["Analytics", "Accounts"].includes(page) ? (
              <Admin {...props} />
            ) : (
              <Preferences {...props} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
import "./system.css";
import "./portal.css";
import { AccessTools } from "./visual";

import "./care.css";

import "./inventory.css";

import "./senior.css";
