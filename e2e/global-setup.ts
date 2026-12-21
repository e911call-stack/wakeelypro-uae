import { execSync } from "child_process";

export default async function () {
  console.log("[global-setup] Seeding e2e test data...");
  execSync("npx tsx scripts/seed-e2e.ts", { stdio: "inherit" });
  console.log("[global-setup] Seed complete.");
}
