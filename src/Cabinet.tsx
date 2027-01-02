import { Inventory } from "./Inventory";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  ImagePlus,
  FileText,
  Volume2,
  UserRoundPlus,
  RefreshCw,
  Copy,
  Package,
  Trash2,
  Send,
  ShieldCheck,
} from "lucide-react";
import QR from "qrcode";
import { api, read, type Row, type Props } from "./api";
import { speak, stop } from "./speech";
import "./cabinet.css";

const tips: Record<string, string> = {
  en: "Open the camera button for your medicine cabinet. Tap the person with a plus to ask someone you trust to send one photo. They cannot see your records.",
  ta: "மருந்துப் பெட்டியைத் திறக்க கேமரா சின்னத்தைத் தொடுங்கள். நம்பிக்கையான ஒருவர் ஒரு படம் அனுப்ப, கூட்டல் குறி உள்ள மனிதர் சின்னத்தைத் தொடுங்கள். உங்கள் பதிவுகளை அவரால் பார்க்க முடியாது.",
  hi: "दवा की अलमारी खोलने के लिए कैमरा दबाएँ। किसी भरोसेमंद व्यक्ति से एक फोटो मँगाने के लिए प्लस वाले व्यक्ति का निशान दबाएँ। वे आपके रिकॉर्ड नहीं देख सकेंगे।",
  te: "మందుల పెట్టె కోసం కెమెరా గుర్తును నొక్కండి. నమ్మకమైన వ్యక్తిని ఒక ఫోటో పంపమని అడగడానికి ప్లస్ ఉన్న వ్యక్తి గుర్తును నొక్కండి. వారు మీ వివరాలను చూడలేరు.",
  kn: "ಔಷಧಿ ಪೆಟ್ಟಿಗೆ ತೆರೆಯಲು ಕ್ಯಾಮೆರಾ ಒತ್ತಿ. ನಂಬಿಕೆಯ ವ್ಯಕ್ತಿಯಿಂದ ಒಂದು ಫೋಟೋ ಪಡೆಯಲು ಪ್ಲಸ್ ಇರುವ ವ್ಯಕ್ತಿಯ ಗುರುತನ್ನು ಒತ್ತಿ. ಅವರು ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ನೋಡಲು ಸಾಧ್ಯವಿಲ್ಲ.",
  ml: "മരുന്നുപെട്ടി തുറക്കാൻ ക്യാമറ അമർത്തുക. വിശ്വസിക്കുന്ന ഒരാളോട് ഒരു ചിത്രം അയയ്ക്കാൻ പറയാൻ പ്ലസ് ഉള്ള ആളുടെ ചിഹ്നം അമർത്തുക. അവർക്ക് നിങ്ങളുടെ രേഖകൾ കാണാൻ കഴിയില്ല.",
};
export function CabinetVoice({ language }: { language: string }) {
  const [failed, set] = useState(false);
  useEffect(() => () => stop(), []);
  return (
    <>
      <button
        type="button"
        className="light"
        aria-label="Listen to cabinet help"
        onClick={() => {
          set(false);
          void speak(
            {
              additional_instruction: tips[language] || tips.en,
              language,
              deviceOnly: true,
            },
            1,
            () => set(true),
          );
        }}
      >
        <Volume2 />
        Listen
      </button>
      {failed && (
        <span role="alert">
          Audio unavailable. Tap the person with a plus to ask for help.
        </span>
      )}
    </>
  );
}
function PhotoForm({ token, done }: { token?: string; done: () => void }) {
  const [kind, setKind] = useState("package"),
    [image, show] = useState(""),
    [busy, wait] = useState(false),
    [error, say] = useState("");
  async function pick(file?: File) {
    if (!file) return;
    wait(true);
    show("");
    say("");
    try {
      show(await read(file, 3600000));
    } catch {
      say("Choose a clear JPEG, PNG or WebP up to 5 MB.");
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !image) return;
        wait(true);
        say("");
        try {
          await api(token ? "cabinetSend" : "cabinetAdd", {
            kind,
            image,
            confirmed: true,
            ...(token ? { token } : {}),
          });
          show("");
          done();
        } catch (err) {
          say(String(err));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="cab-row">
        {["package", "prescription"].map((k) => (
          <button
            type="button"
            disabled={busy}
            aria-pressed={kind === k}
            key={k}
            className={kind === k ? "" : "light"}
            onClick={() => setKind(k)}
          >
            {k === "package" ? (
              <>
                <Package />
                Medicine pack
              </>
            ) : (
              <>
                <FileText />
                Prescription
              </>
            )}
          </button>
        ))}
      </div>
      <p>
        Use a fictional example. Keep names, addresses and faces out of the
        photo.
      </p>
      <div className="cab-row">
        {[true, false].map((camera) => (
          <label key={String(camera)} className="cab-picker">
            {camera ? (
              <>
                <Camera />
                Take photo
              </>
            ) : (
              <>
                <ImagePlus />
                Choose photo
              </>
            )}
            <input
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              capture={camera ? "environment" : undefined}
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        ))}
      </div>
      {image && (
        <>
          <img
            className="cab-photo"
            alt="Preview before uploading"
            src={image}
          />
          <label>
            <input type="checkbox" required />{" "}
            {token
              ? "I have permission to send this photo to the person who invited me."
              : "Save this private photo to my cabinet."}
          </label>
          <button disabled={busy}>
            <Send />
            {busy ? "Saving…" : token ? "Send one photo" : "Save photo"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
const codePattern = /^up1\.[a-f0-9]{64}\.[a-f0-9]{64}$/;
export function Uploader() {
  const [code, set] = useState(() => sessionStorage.uploadInvite || ""),
    [sent, finish] = useState(false);
  useEffect(() => {
    sessionStorage.removeItem("uploadInvite");
  }, []);
  return (
    <section className="cabinet">
      <h2>Send a photo for someone</h2>
      <p>
        One photo only. This link gives you no access to their records and does
        not make you their caregiver.
      </p>
      {sent ? (
        <p role="status">
          Photo sent. The patient can review it in their cabinet.
        </p>
      ) : codePattern.test(code) ? (
        <>
          <PhotoForm
            token={code}
            done={() => {
              finish(true);
              set("");
            }}
          />
          <button className="light" onClick={() => set("")}>
            Discard invitation
          </button>
        </>
      ) : (
        <label>
          Paste the private upload link
          <input
            type="password"
            autoComplete="off"
            value={code}
            onChange={(e) => set(e.target.value.trim().split("#").pop() || "")}
          />
        </label>
      )}
      <Link to="/">Back to my portal</Link>
    </section>
  );
}
export function Cabinet({ state, run }: Props) {
  const [list, set] = useState<Row>(),
    [invite, show] = useState<Row>(),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [adding, add] = useState(false),
    [failed, fail] = useState(false);
  const request = useRef(0);
  async function load() {
    const id = ++request.current;
    try {
      const r = await api("cabinet");
      if (request.current !== id) return;
      set(r);
      fail(false);
      show((old) =>
        old &&
        r.active.some((x: Row) => x.id === old.id) &&
        old.expires > Date.now()
          ? old
          : undefined,
      );
    } catch {
      if (request.current === id) fail(true);
    }
  }
  useEffect(() => {
    void load();
    const t = setInterval(
      () => {
        if (!document.hidden) void load();
      },
      invite ? 10000 : 120000,
    );
    return () => {
      clearInterval(t);
      request.current++;
    };
  }, [invite?.id]);
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await fn();
      await load();
    } catch (err) {
      say(String(err));
    } finally {
      wait(false);
    }
  }
  const cancel = (id: string) =>
    act(async () => {
      await api("cabinetCancel", { id });
      say("Invitation cancelled.");
    });
  return (
    <div className="cabinet">
      <section className="cab-hero">
        <div className="cab-row">
          <h2>Who will take the photo?</h2>
          <a href="#inventory">Go to medicine inventory</a>
          <CabinetVoice language={state.language} />
        </div>
        <div className="cab-row">
          <button
            disabled={busy || !!invite}
            onClick={() =>
              void act(async () => {
                const data = await api("cabinetInvite", { confirmed: true });
                const link = location.origin + "/Uploader#" + data.token;
                show({
                  ...data,
                  link,
                  qr: await QR.toDataURL(link, { width: 280, margin: 3 }),
                });
                add(false);
              })
            }
          >
            <UserRoundPlus />
            Ask someone to upload
          </button>
          <button className="light" onClick={() => add(!adding)}>
            <Camera />
            {adding ? "Close camera options" : "I’ll add a photo"}
          </button>
        </div>
        <p>
          A trusted person can send one photo in 10 minutes. They must sign in.
          They cannot see your cabinet or change your plan.
        </p>
        {invite && (
          <div className="cab-invite">
            <img src={invite.qr} alt="Private one-time upload invitation" />
            <div>
              <b>Ask your helper to scan this with their phone.</b>
              <p>
                Share privately. Anyone signed in with this link can send one
                photo until {new Date(invite.expires).toLocaleTimeString()}.
              </p>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(invite.link);
                    say("Link copied. Share it privately.");
                  } catch {
                    say("Use the QR code instead.");
                  }
                }}
              >
                <Copy />
                Copy private link
              </button>
              <button className="light" onClick={() => void cancel(invite.id)}>
                Cancel invitation
              </button>
            </div>
          </div>
        )}
        {list?.active
          .filter((x: Row) => x.id !== invite?.id)
          .map((x: Row) => (
            <button
              key={x.id}
              className="light"
              onClick={() => void cancel(x.id)}
            >
              Cancel invitation expiring{" "}
              {new Date(x.expires).toLocaleTimeString()}
            </button>
          ))}
        {adding && (
          <PhotoForm
            done={() => {
              say("Photo saved.");
              add(false);
              void load();
            }}
          />
        )}
        {message && <p role="status">{message}</p>}
      </section>
      <Inventory state={state} run={run} />
      <section>
        <div className="cab-row">
          <h2>My photos {list && "(" + list.items.length + "/30)"}</h2>
          <button className="light" onClick={() => void load()}>
            <RefreshCw />
            Refresh
          </button>
        </div>
        <p>
          <ShieldCheck size={18} /> Private, unverified photos. Only a reviewed
          plan can provide instructions.
        </p>
        {failed ? (
          <p role="alert">
            Unable to refresh. Check your connection and try Refresh.
          </p>
        ) : !list ? (
          <p>Opening cabinet…</p>
        ) : null}
        {list && !list.items.length && (
          <p>
            No photos yet. Ask someone to upload or add your first photo above.
          </p>
        )}
        <div className="cab-grid">
          {list?.items.map((x: Row) => {
            const rx = x.file.startsWith("prescription-");
            return (
              <article key={x.file}>
                {x.url ? (
                  <a href={x.url} target="_blank" rel="noreferrer">
                    <img
                      className="cab-photo"
                      src={x.url}
                      alt={rx ? "Prescription" : "Medicine package"}
                    />
                  </a>
                ) : (
                  <p>Photo unavailable. Try Refresh.</p>
                )}
                <h3>{rx ? "Prescription" : "Medicine pack"}</h3>
                <small>
                  {x.file.includes("-helper-")
                    ? "Sent by a helper"
                    : "Added by you"}{" "}
                  · {new Date(x.created).toLocaleDateString()}
                </small>
                {rx && x.url && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Send a separate copy to pharmacists for review? Removing this photo will not delete the submitted prescription.",
                        )
                      )
                        void act(async () => {
                          const response = await fetch(x.url, {
                            cache: "no-store",
                            credentials: "omit",
                          });
                          if (!response.ok) throw Error("Refresh and retry.");
                          await run("upload", {
                            image: await read(
                              new File([await response.blob()], "review.jpg", {
                                type: "image/jpeg",
                              }),
                            ),
                            confirmed: true,
                          });
                          say("Sent to pharmacists for review.");
                        });
                    }}
                  >
                    <Send />
                    Send for review
                  </button>
                )}
                <button
                  className="light"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this photo from your cabinet? Submitted prescriptions are separate.",
                      )
                    )
                      void act(async () => {
                        await api("cabinetDelete", { file: x.file });
                        say("Photo removed.");
                      });
                  }}
                >
                  <Trash2 />
                  Delete photo
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <Link to="/Uploader">Helping someone else? Open Medicine Uploader</Link>
    </div>
  );
}
