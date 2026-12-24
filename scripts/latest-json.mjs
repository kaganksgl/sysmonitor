// Writes latest.json, the file installed widgets read to find and verify an update.
// node scripts/latest-json.mjs <version> <installer> <notes file> <owner/repo>
// The signature is read from <installer>.sig; the result goes to standard output.
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const [version, installer, notesFile, repository] = process.argv.slice(2);
if (!repository) throw new Error("usage: latest-json.mjs <version> <installer> <notes file> <owner/repo>");

const signature = readFileSync(`${installer}.sig`, "utf8").trim();
const url = `https://github.com/${repository}/releases/download/v${version}/${basename(installer)}`;

console.log(
  JSON.stringify(
    {
      version,
      notes: readFileSync(notesFile, "utf8").trim(),
      pub_date: new Date().toISOString(),
      platforms: { "windows-x86_64": { signature, url } },
    },
    null,
    2,
  ),
);
