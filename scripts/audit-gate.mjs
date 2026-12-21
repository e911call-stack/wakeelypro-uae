#!/usr/bin/env node
/**
 * Production dependency audit gate (F1) — with explicit advisory waivers.
 *
 * Replaces the bare `npm audit --omit=dev --audit-level=high` step:
 * still fails on any high/critical advisory in PRODUCTION dependencies,
 * except advisories explicitly waived below (no compatible fix available;
 * each waiver must carry a rationale and a re-evaluation trigger).
 *
 * Usage: node scripts/audit-gate.mjs   (exit 0 = pass, 1 = fail)
 */
import { execSync } from "node:child_process";

/**
 * Waived advisories — keep this list SHORT and reviewed.
 * Key: GHSA id. Value: reason (must state why no compatible fix is applied).
 */
const WAIVED = {
  // zod (direct dep, v3 line) — memory exhaustion validating oversized
  // constrained collections. Patched only in zod >= 4.6.6; the app is
  // deliberately on v3 (HANDOFF_2026-10-30.md §3.3 / §12 item 4: "v4
  // migration is a real task, not a version bump"). Exposure mitigated by
  // per-IP+identity rate limiting and Vercel body-size caps.
  // Re-evaluate: when the zod v4 migration task is picked up.
  "GHSA-mrhx-c7xc-m3w5":
    "zod v3: no v3 backport; fix requires the planned v4 migration (§12)",
};

let raw;
try {
  // npm audit exits non-zero when advisories exist; we want the JSON anyway.
  raw = execSync("npm audit --omit=dev --json", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
} catch (e) {
  raw = e.stdout;
  if (!raw) throw e;
}
const data = JSON.parse(raw);

const vulns = data.vulnerabilities ?? {};
const blocking = [];
const waived = [];

for (const [pkg, v] of Object.entries(vulns)) {
  if (!["high", "critical"].includes(v.severity)) continue;
  const ghsas = v.via
    .filter((x) => typeof x === "object" && x.url)
    .map((x) => x.url.split("/").pop());
  const hit = ghsas.find((g) => WAIVED[g]);
  if (hit) waived.push({ pkg, severity: v.severity, ghsa: hit, range: v.range });
  else blocking.push({ pkg, severity: v.severity, via: ghsas, range: v.range });
}

console.log(`npm audit (production): found ${data.metadata?.vulnerabilities?.total ?? "?"} advisories`);
for (const w of waived)
  console.log(`  WAIVED  ${w.severity.padEnd(8)} ${w.pkg} (${w.ghsa}, range ${w.range}) — ${WAIVED[w.ghsa]}`);
for (const b of blocking)
  console.log(`  BLOCK   ${b.severity.padEnd(8)} ${b.pkg} (${(b.via ?? []).join(", ") || "unknown"}, range ${b.range})`);

if (blocking.length > 0) {
  console.error(`\nAUDIT GATE FAILED: ${blocking.length} unwaived high/critical production advisory(ies).`);
  console.error(`Fix them or add a reviewed waiver with rationale in scripts/audit-gate.mjs.`);
  process.exit(1);
}
console.log("\nAudit gate passed (high/critical all patched or explicitly waived).");
