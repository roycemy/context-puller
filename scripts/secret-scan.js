// Quick secret scan over tracked files. Run before every push:
//   npm run scan
// Exits 1 if anything looks like a key.
const { execSync } = require("node:child_process");

const PATTERNS = ["sk-", "AKIA", "api_key", "Bearer "];
const SKIP = ["scripts/secret-scan.js", "package-lock.json"];

const files = execSync("git ls-files", { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !SKIP.includes(f));

const fs = require("node:fs");
const hits = [];
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const lines = fs.readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const p of PATTERNS) {
      if (line.includes(p)) hits.push(`${f}:${i + 1}: [${p}] ${line.trim().slice(0, 120)}`);
    }
  });
}
// Also block any .env or key files that got tracked by mistake.
for (const f of files) {
  if (/(^|\/)\.env/.test(f) || /\.(pem|crx|key)$/.test(f)) hits.push(`${f}: tracked secret-like file`);
}

if (hits.length) {
  console.error("Secret scan FAILED:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`Secret scan clean (${files.length} files checked).`);
