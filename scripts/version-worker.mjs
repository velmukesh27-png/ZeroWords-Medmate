import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const html = await readFile("dist/index.html", "utf8");
const worker = await readFile("public/sw.js", "utf8");
if (!html.match(/\/assets\/index-[\w-]+\.js/))
  throw Error("Missing built script");
const version = createHash("sha256")
  .update(html)
  .update(worker)
  .digest("hex")
  .slice(0, 16);
await writeFile(
  "dist/sw.js",
  worker
    .replace('"medmate-live-dev"', JSON.stringify("medmate-live-" + version))
    .replace(
      "const shell = null;",
      () => "const shell = " + JSON.stringify(html) + ";",
    ),
);
