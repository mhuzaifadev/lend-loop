#!/usr/bin/env node
// Fails (exit 1) if any exported n8n workflow JSON looks like it contains a secret.
// Run before committing changes in n8n/workflows/. Also run it in CI.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "n8n", "workflows");
if (!existsSync(dir)) { console.log("No n8n/workflows directory yet, nothing to check."); process.exit(0); }

const SECRET_KEYS = /^(secret|password|passwd|apiKey|api_key|token|accessToken|privateKey|clientSecret)$/i;
const PATTERNS = [
  [/\b[0-9a-f]{64}\b/i, "64-char hex string (looks like an HMAC secret)"],
  [/\bsk_(live|test)_[A-Za-z0-9]{10,}/, "Clerk/Stripe-style secret key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/\b[A-Za-z0-9._%+-]+@(?!example\.(com|org)\b|lendloop\.example\.com\b)[A-Za-z0-9.-]+\.[a-z]{2,}\b/i, "real-looking email address"],
];

let problems = 0;
const report = (file, where, why) => { problems++; console.error(`✗ ${file}: ${where} (${why})`); };

function walk(node, path, file) {
  if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${path}[${i}]`, file));
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      // credentials blocks are references {id, name}: allowed
      if (k === "credentials") continue;
      if (SECRET_KEYS.test(k) && typeof v === "string" && v.trim() !== "" && !v.trim().startsWith("={{")) {
        report(file, `${path}.${k}`, "literal value in a secret-looking field");
      }
      walk(v, `${path}.${k}`, file);
    }
    return;
  }
  if (typeof node === "string") {
    for (const [re, why] of PATTERNS) if (re.test(node)) report(file, path, why);
  }
}

const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
for (const f of files) {
  let json;
  try { json = JSON.parse(readFileSync(join(dir, f), "utf8")); }
  catch { report(f, "(file)", "invalid JSON"); continue; }
  walk(json, "$", f);
}

if (problems) { console.error(`\n${problems} problem(s). Move secrets into n8n credentials and re-export.`); process.exit(1); }
console.log(`✓ ${files.length} workflow file(s) checked, no secrets found.`);
