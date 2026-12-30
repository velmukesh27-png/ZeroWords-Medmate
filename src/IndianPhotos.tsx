const records = [
  [
    "neorelax",
    "Neorelax MR",
    "Labelled blister · Howrah, India",
    "Biswarup Ganguly",
    "Thiocolchicoside-Aceclofenac-Paracetamol_Tablet_-_Howrah_20170920111151.jpg",
    "by/3.0",
    "Wikimedia preview",
  ],
  [
    "phytorelief",
    "Phytorelief-CC",
    "Blister front · Karnataka, India. Product name from the source description.",
    "Gpkp",
    "Tablets_(Karnataka,_India)_2026.jpg",
    "by-sa/4.0",
    "Wikimedia preview",
  ],
  [
    "finasteride",
    "Finasteride",
    "Loose tablets attributed to Cipla by the source. Strength and imprint unconfirmed.",
    "Kristoferb",
    "Generic_finasteride_tablets_cipla.jpg",
    "by-sa/3.0",
    "Original file",
  ],
  [
    "suhagra",
    "Suhagra-100",
    "Package label · other boxes are visible in the background.",
    "Rohini",
    "Generic_Viagra_--_Suhagra-100.jpg",
    "by-sa/4.0",
    "Original file",
  ],
];
export function IndianPhotos({ query }: { query: string }) {
  const filtered = records.filter((r) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((w) => r.join(" ").toLowerCase().includes(w)),
  );
  return (
    <section>
      <h2>Indian photo references</h2>
      <p>
        For staff comparison only. These historical photos cannot confirm a
        medicine by appearance. They are separate from verified patient photos.
      </p>
      {!filtered.length && <p>No photo matches that search.</p>}
      <div className="pack-grid">
        {filtered.map(
          ([id, title, caption, author, file, license, version]) => (
            <article className="pack" key={id}>
              <a
                target="_blank"
                rel="noreferrer"
                href={"/india-photos/" + id + ".jpg"}
              >
                <img
                  loading="lazy"
                  alt={title + " · " + caption}
                  src={"/india-photos/" + id + ".jpg"}
                />
              </a>
              <h3>{title}</h3>
              <p>{caption}</p>
              <small>
                {author} ·{" "}
                <a
                  href={"https://commons.wikimedia.org/wiki/File:" + file}
                  target="_blank"
                  rel="noreferrer"
                >
                  Wikimedia Commons
                </a>{" "}
                ·{" "}
                <a
                  href={"https://creativecommons.org/licenses/" + license + "/"}
                  target="_blank"
                  rel="noreferrer"
                >
                  CC {license.replace("/", " ").toUpperCase()}
                </a>{" "}
                · {version}, unchanged
              </small>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
