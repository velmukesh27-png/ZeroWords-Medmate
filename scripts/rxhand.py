"""Extract only the labelled word crops of RxHandBD V3 to ignored local storage."""
import csv, hashlib, io, json, pathlib, re, sys, zipfile

path = pathlib.Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest() != "c6371c0a3a89301c0b6b2eac1d2d49f6f3d8e559a7a71b338655dde0a6a63b51":
    raise ValueError("Expected original RxHandBD-ML.zip from Mendeley V3")
dest = pathlib.Path(".workflows/rxhand")
dest.mkdir(parents=True, exist_ok=True)
rows = []
seen = set()
with zipfile.ZipFile(path) as archive:
    for split, size in [("Train", 4463), ("Test", 1115)]:
        labels = archive.read("RxHandBD-ML/" + split + "_Label.csv")
        records = list(csv.DictReader(io.StringIO(labels.decode("utf-8-sig"))))
        if len(records) != size:
            raise ValueError(split)
        for row in records:
            name, label = row["Images"], row["Text"].strip()
            if not re.fullmatch(r"P\d{4}\.jpg", name) or name in seen or not label:
                raise ValueError(name)
            seen.add(name)
            img = archive.read(f"RxHandBD-ML/{split}_Set/{name}")
            (dest / name).write_bytes(img)
            rows.append([name, label, split])
(dest / "rows.json").write_text(json.dumps(rows), encoding="utf8")
print(len(rows), "validated word images")
