// The database-blueprint check allows only the known pgvector items. These
// tests lock that in: known items pass, anything else fails.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(process.cwd(), "scripts/check-drift-output.sh");

// The check script is bash; on machines without a working bash (e.g. a
// broken WSL stub on Windows) these tests cannot run — skip there rather
// than fail. CI (Linux) always runs them in full.
const hasBash =
  spawnSync("bash", ["--version"], { encoding: "utf8" }).status === 0;
const describeWithBash = hasBash ? describe : describe.skip;

function run(content: string) {
  const dir = mkdtempSync(join(tmpdir(), "drift-"));
  const file = join(dir, "drift.sql");
  writeFileSync(file, content);
  return spawnSync("bash", [script, file], { encoding: "utf8" });
}

const KNOWN = [
  "[+] Added extensions",
  "  - pgcrypto",
  "[+] Added extensions",
  "  - vector",
  "[*] Changed the `LegalCorpus` table",
  "  [-] Removed index on columns (embedding)",
].join("\n") + "\n";

describeWithBash("database-blueprint check allows only known items", () => {
  it("passes when there is no drift", () => {
    expect(run("").status).toBe(0);
  });

  it("passes when only the known pgvector items differ", () => {
    expect(run(KNOWN).status).toBe(0);
  });

  it("fails on any other difference, even alongside the known items", () => {
    const result = run(KNOWN + "[-] Removed column `secret`\n");
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("Removed column `secret`");
  });

  it("fails when a known item grows a new detail", () => {
    expect(run(KNOWN + "  [-] Removed column `embedding`\n").status).not.toBe(0);
  });
});
