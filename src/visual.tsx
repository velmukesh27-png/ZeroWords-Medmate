import { useState } from "react";
import { Star, Triangle, Heart, Contrast, ALargeSmall } from "lucide-react";
export function Sticker({ name }: { name: string }) {
  const i = ["Sample A", "Sample B", "Sample C"].indexOf(name);
  if (i < 0) return null;
  const Mark = [Star, Heart, Triangle][i],
    color = ["#714edc", "#0f9581", "#c15720"][i];
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label={name + " training sticker"}
      width="56"
      height="56"
    >
      <circle cx="24" cy="24" r="23" fill={color} />
      <circle cx="24" cy="24" r="19" fill="white" />
      <Mark x={11} y={11} width={26} height={26} color={color} fill={color} />
    </svg>
  );
}
export function Bottle({ name }: { name: string }) {
  const i = ["Sample A", "Sample B", "Sample C"].indexOf(name);
  if (i < 0) return null;
  return (
    <svg
      className="bottle"
      role="img"
      aria-label={"Fictional " + name}
      viewBox="0 0 160 150"
    >
      <title>{name} · demonstration only</title>
      <image
        href={"/packs/" + i + ".webp"}
        x="2"
        y="2"
        width="156"
        height="142"
        preserveAspectRatio="xMidYMid meet"
      />
      <g transform="translate(106 96) scale(.92)">
        <Sticker name={name} />
      </g>
    </svg>
  );
}
export function AccessTools() {
  const [large, set] = useState(
      document.documentElement.classList.contains("large"),
    ),
    [contrast, toggle] = useState(
      document.documentElement.classList.contains("contrast"),
    );
  return (
    <section>
      <h2>Accessibility</h2>
      <p>Adjust the display on this device.</p>
      <div className="row">
        {[large, contrast].map((on, i) => (
          <button
            key={i}
            className="light"
            aria-pressed={on}
            onClick={() => {
              const key = i ? "contrast" : "large";
              document.documentElement.classList.toggle(key, !on);
              localStorage.setItem(key, String(!on));
              (i ? toggle : set)(!on);
            }}
          >
            {i ? (
              <>
                <Contrast />
                High contrast
              </>
            ) : (
              <>
                <ALargeSmall />
                Larger controls
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
for (const key of ["large", "contrast"])
  document.documentElement.classList.toggle(
    key,
    localStorage.getItem(key) === "true",
  );
