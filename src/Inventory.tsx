import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Package, TriangleAlert, Plus, CheckCircle2 } from "lucide-react";
import type { Props, Row } from "./api";
const description: Record<string, string> = {
  empty: "Not enough for one scheduled use",
  low: "Low stock",
  covered: "Enough for the remaining schedule",
  complete: "No scheduled doses remaining",
  ok: "Stock above warning level",
};
const label = (p: Row) =>
  [
    p.brand_name || p.generic_name,
    p.strength,
    "·",
    p.scheduled_time.slice(0, 5),
    "IST",
  ].join(" ");
const warning = (e?: Row) => e?.level === "low" || e?.level === "empty";
export function StockBanner({ state }: { state: Row }) {
  const count = Object.values(state.inventory?.stock ?? {}).filter((e) =>
    warning(e as Row),
  ).length;
  return count ? (
    <Link className="stock-alert" to="/Cabinet#inventory">
      <TriangleAlert />
      Check stock · {count} {count === 1 ? "medicine" : "medicines"} running low
    </Link>
  ) : null;
}
export function RefillAlerts({
  state,
  person,
}: {
  state: Row;
  person: string;
}) {
  const alerts = (state.refills ?? [])
    .map((a: Row) => ({
      a,
      p: state.plans.find((p: Row) => p.patient_id === person && p.id === a.id),
    }))
    .filter(({ p }: Row) => p);
  if (state.inventoryUnavailable)
    return (
      <p role="alert">Refill information unavailable. Refresh to retry.</p>
    );
  return alerts.length ? (
    <section className="stock-warn" role="status">
      <h2>
        <TriangleAlert /> Refill alerts
      </h2>
      {alerts.map(({ a, p }: Row) => (
        <p key={a.id}>
          <b>{label(p)}</b> · {description[a.level]} · {a.days} full days of
          stock estimated
        </p>
      ))}
      <small>
        Check the actual supply with the patient. These alerts clear when stock
        is sufficient or sharing ends.
      </small>
    </section>
  ) : null;
}
function StockCard({
  plan,
  inventory,
  run,
}: {
  plan: Row;
  inventory: Row;
  run: Props["run"];
}) {
  const stock = inventory.stock[plan.id] as Row | undefined;
  const [mode, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, say] = useState("");
  const taken = plan.reports?.[inventory.date] === "taken";
  async function submit(action: string, fields: Row = {}) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await run("stock", {
        id: plan.id,
        mode: action,
        date: inventory.date,
        taken,
        version: inventory.version,
        ...fields,
      });
      edit("");
    } catch (err) {
      say(String(err));
    } finally {
      wait(false);
    }
  }
  return (
    <article className={warning(stock) ? "stock-warn" : ""}>
      <div className="cab-row">
        {plan.url ? <img src={plan.url} alt="" width="62" /> : <Package />}
        <div>
          <h3>{label(plan)}</h3>
          <small>
            {plan.generic_name} · {plan.start_date} – {plan.end_date}
          </small>
        </div>
      </div>
      {stock && (
        <>
          <div className="stock-values">
            <div>
              <strong>{stock.remaining}</strong> {stock.unit} left
            </div>
            <div>
              <strong>{stock.days}</strong> full days of stock
            </div>
          </div>
          <p role="status">
            {warning(stock) ? <TriangleAlert /> : <CheckCircle2 />}{" "}
            <b>{description[stock.level]}</b> · {stock.scheduled} scheduled days
            left
          </p>
          <small>
            {stock.per} {stock.unit} per Taken report · Warn at{" "}
            {stock.threshold} days · Refill sharing {stock.share ? "on" : "off"}
          </small>
          {stock.recount && (
            <p role="alert">
              Reported use exceeds recorded stock. Recount and edit the
              quantity.
            </p>
          )}
        </>
      )}
      {!mode ? (
        <div className="cab-row">
          {stock && !stock.recount && (
            <button onClick={() => edit("refill")}>
              <Plus /> Add refill
            </button>
          )}
          <button className={stock ? "light" : ""} onClick={() => edit("set")}>
            {stock ? "Edit or recount" : "Track stock"}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void submit(
              mode,
              mode === "refill"
                ? { amount: Number(data.get("amount")) }
                : {
                    settings: {
                      unit: data.get("unit"),
                      count: Number(data.get("count")),
                      per: Number(data.get("per")),
                      threshold: Number(data.get("threshold")),
                      share: data.has("share"),
                    },
                  },
            );
          }}
        >
          {mode === "refill" ? (
            <label>
              Additional {stock?.unit} received
              <input
                type="number"
                required
                min="1"
                max={100000 - (stock?.remaining ?? 0)}
                name="amount"
              />
            </label>
          ) : (
            <>
              <div className="stock-fields">
                <label>
                  Current quantity
                  <input
                    name="count"
                    type="number"
                    min="0"
                    max="100000"
                    required
                    defaultValue={stock?.remaining}
                  />
                </label>
                <label>
                  Counting unit
                  <select name="unit" required defaultValue={stock?.unit ?? ""}>
                    <option disabled value="">
                      Choose unit
                    </option>
                    {["tablets", "capsules", "units", "mL"].map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Units used per Taken report
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    name="per"
                    required
                    defaultValue={stock?.per}
                  />
                </label>
                <label>
                  Warn at days left
                  <input
                    type="number"
                    min="1"
                    max="90"
                    name="threshold"
                    required
                    defaultValue={stock?.threshold ?? 3}
                  />
                </label>
              </div>
              <p>
                Enter a physical count including any changes already reported
                today. Whole units only. This does not change your approved
                instructions.
              </p>
              <label className="stock-check">
                <input
                  type="checkbox"
                  name="share"
                  defaultChecked={stock?.share}
                />
                Share low-stock alerts and estimated days with linked caregivers
                who have report alerts enabled.
              </label>
            </>
          )}
          <div className="cab-row">
            <button disabled={busy}>
              {busy
                ? "Saving…"
                : mode === "refill"
                  ? "Save refill"
                  : "Save stock"}
            </button>
            <button
              type="button"
              className="light"
              disabled={busy}
              onClick={() => {
                edit("");
                say("");
              }}
            >
              Cancel
            </button>
            {mode === "set" && stock && (
              <button
                type="button"
                disabled={busy}
                className="light"
                onClick={() => {
                  if (
                    confirm(
                      "Remove this stock count and its alerts? Your medicine plan will stay unchanged.",
                    )
                  )
                    void submit("remove");
                }}
              >
                Stop tracking
              </button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
export function Inventory({ state, run }: Pick<Props, "state" | "run">) {
  useEffect(() => {
    if (location.hash === "#inventory")
      document.getElementById("inventory")?.scrollIntoView();
  }, []);
  const inventory = state.inventory;
  if (!inventory)
    return (
      <section>
        <h2>Medicine inventory</h2>
        <p role="alert">Stock unavailable. Reload to retry.</p>
      </section>
    );
  const plans = Array.from(
    new Map<string, Row>(
      state.plans
        .filter(
          (p: Row) =>
            p.approval_status === "approved" && p.end_date >= inventory.date,
        )
        .map((p: Row) => [p.id, p]),
    ).values(),
  );
  plans.sort(
    (a, b) =>
      Number(warning(inventory.stock[b.id])) -
      Number(warning(inventory.stock[a.id])),
  );
  return (
    <section id="inventory">
      <h2>Medicine inventory</h2>
      <p>
        Track each approved daily schedule separately. Count each supply once.
        Only Taken reports reduce stock. Missing reports can make estimates too
        high.
      </p>
      <p>
        Warnings appear when stock is low and will not cover the remaining
        schedule. <Link to="/Sharing">Manage caregiver alerts</Link>
      </p>
      {plans.length ? (
        plans.map((p) => (
          <StockCard
            key={
              p.id +
              ":" +
              inventory.version +
              ":" +
              inventory.date +
              ":" +
              p.reports?.[inventory.date]
            }
            plan={p}
            inventory={inventory}
            run={run}
          />
        ))
      ) : (
        <p>
          No current or upcoming approved medicines.{" "}
          <Link to="/Prescriptions">View prescriptions</Link>
        </p>
      )}
    </section>
  );
}
