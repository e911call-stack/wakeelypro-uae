import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import { createRequire } from "module";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

// ── SECURITY (audit C4): custom rule to catch stale-JWT role checks ──
// Loads the rule from scripts/eslint-rules/no-stale-jwt-role-check.js.
// The rule file is plain CommonJS so we use createRequire() to require it.
const _require = createRequire(import.meta.url);
const noStaleJwtRoleCheck = _require("./scripts/eslint-rules/no-stale-jwt-role-check.js");

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // ================================================================
      // RESTORED RULE SUBSET (P1, 2026-10)
      // The rules below were previously ALL disabled, which meant lint
      // caught nothing real. These are cheap, high-signal bug catchers.
      // CI runs `npm run lint`, so violations now gate pushes.
      // ================================================================

      // Unused variables/imports/params — real dead-code + typo detector.
      // ^_ prefix intentionally silences a slot (e.g. unused catch binding).
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],

      // Stale/missing hook dependency arrays — the #1 source of silent
      // stale-closure bugs in client components.
      "react-hooks/exhaustive-deps": "error",

      // Cheap correctness wins.
      "no-debugger": "error",
      "no-unreachable": "error",
      "prefer-const": "error",

      // ================================================================
      // STILL OFF — deliberate (noise > signal in this codebase):
      //   @typescript-eslint/no-non-null-assertion — generator uses `!` heavily
      //   no-console                               — server logging is intentional
      //   no-empty                                 — intentional empty catches
      //   react-hooks/purity, react-compiler       — experimental
      //   @next/next/no-img-element                — imgs used deliberately
      // ================================================================
      // Audit fix (§5.16): no-explicit-any raised from "off" to "warn" —
      // new `as any` casts now surface in lint output (warnings don't fail
      // CI, but they're visible). Existing 57 casts are grandfathered.
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/prefer-as-const": "off",
      "@typescript-eslint/no-unused-disable-directive": "off",

      // React rules
      "react-hooks/purity": "off",
      "react/no-unescaped-entities": "off",
      "react/display-name": "off",
      "react/prop-types": "off",
      "react-compiler/react-compiler": "off",

      // Next.js rules
      "@next/next/no-img-element": "off",
      "@next/next/no-html-link-for-pages": "off",

      // General JavaScript rules
      "no-console": "off",
      "no-empty": "off",
      "no-irregular-whitespace": "off",
      "no-case-declarations": "off",
      "no-fallthrough": "off",
      "no-mixed-spaces-and-tabs": "off",
      "no-redeclare": "off",
      "no-undef": "off",
      "no-useless-escape": "off",
    },
  },
  // ── SECURITY (audit C4): forbid stale-JWT role checks in admin/attorney routes ──
  // The rule flags `verifySession() + session.role === "ADMIN"` and
  // `requireRole("ADMIN")` patterns that rely on the 7-day JWT claim
  // instead of re-reading User.role from the database:
  //   - verifySession() + session.role === "ADMIN"  →  await requireAdmin()
  //   - requireRole("ADMIN")                        →  await requireAdmin()
  //   - requireRole("ADMIN", "LAWYER")              →  await requireFreshRole("ADMIN", "LAWYER")
  //
  // Sprint 2 (2026-11): all pre-existing violations were migrated to
  // requireAdmin()/requireFreshRole() (17 route files, 25 findings), so
  // severity is back to "error" — any NEW stale-JWT role check now fails
  // `next build` on Vercel instead of slipping into production.
  {
    files: ["src/app/api/admin/**", "src/app/api/attorney/**"],
    plugins: {
      "local-security": {
        rules: {
          "no-stale-jwt-role-check": noStaleJwtRoleCheck,
        },
      },
    },
    rules: {
      "local-security/no-stale-jwt-role-check": "error",
    },
  },
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "examples/**", "skills/**", "**/examples/**", "**/skills/**"]
  }
];

export default eslintConfig;
