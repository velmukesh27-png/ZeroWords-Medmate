import { useState } from "react";
import { read, type Row, type Props } from "./api";
export function TabletPhotos({
  m,
  run,
  pharmacist,
  ready,
}: {
  m: Row;
  run: Props["run"];
  pharmacist: boolean;
  ready: boolean;
}) {
  const t = m.tablet;
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [front, a] = useState(""),
    [back, b] = useState("");
  return (
    <details>
      <summary>
        Tablet photos ·{" "}
        {t ? (t.published ? "Verified" : "Pending review") : "Missing"}
      </summary>
      {t && (
        <>
          <p>{t.credit}</p>
          {["front", "back"].map((side) => (
            <a href={t[side]} key={side} target="_blank" rel="noreferrer">
              <img
                src={t[side]}
                alt={m.brand_name + " " + side}
                onLoad={() => (side === "front" ? a(t.front) : b(t.back))}
              />
              {side}
            </a>
          ))}
        </>
      )}
      {!t && pharmacist && (
        <p>An administrator can add photos of both sides.</p>
      )}
      {((!t && !pharmacist) || (t && !t.published && pharmacist)) && (
        <form
          key={t?.version || m.id}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = new FormData(e.currentTarget);
            const reject =
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "reject";
            set(true);
            fail("");
            try {
              if (t)
                await run("tabletReview", {
                  id: m.id,
                  version: t.version,
                  reject,
                  confirmed: true,
                });
              else
                await run("tablet", {
                  id: m.id,
                  credit: data.get("credit"),
                  front: await read(data.get("front") as File, 1900000),
                  back: await read(data.get("back") as File, 1900000),
                  confirmed: true,
                });
            } catch (e) {
              fail(e instanceof Error ? e.message : "Please retry.");
            } finally {
              set(false);
            }
          }}
        >
          {!t && (
            <>
              <p>
                Use original or licensed photos of the same loose tablet. No
                packaging, people or prescription labels.
              </p>
              {["front", "back"].map((side) => (
                <label key={side}>
                  Tablet {side}
                  <input
                    type="file"
                    name={side}
                    required
                    accept="image/jpeg,image/png,image/webp"
                  />
                </label>
              ))}
              <label>
                Source, credit and licence
                <input required name="credit" maxLength={400} />
              </label>
            </>
          )}
          <label>
            <input type="checkbox" required />
            {t
              ? "I verified both sides, markings, strength and manufacturer against this exact product."
              : "I have permission to share these photos and checked the exact product."}
          </label>
          <button
            disabled={
              busy || !ready || (!!t && (front !== t.front || back !== t.back))
            }
          >
            {t ? "Approve both sides" : "Send for review"}
          </button>
          {t && (
            <button
              className="light"
              value="reject"
              formNoValidate
              disabled={busy}
            >
              Reject photos
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </details>
  );
}
