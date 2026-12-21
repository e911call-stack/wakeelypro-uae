/**
 * ESLint custom rule: no-stale-jwt-role-check
 *
 * SECURITY (audit C4): catches the dangerous pattern of checking session.role
 * directly from the JWT (via verifySession() or requireRole()) instead of
 * re-reading User.role from the database (via requireFreshRole(),
 * requireAdmin(), or requirePermission()).
 *
 * The JWT lives for 7 days (SESSION_MAX_AGE in src/lib/auth.ts). A user who
 * is downgraded (ADMIN → CITIZEN), suspended (revokedAt set), or whose
 * sessionVersion was bumped keeps admin-equivalent access for up to 7 days
 * against every route that uses the weaker pattern. The codebase provides
 * requireFreshRole()/requireAdmin()/requirePermission() precisely to close
 * this window, but a large subset of routes does not use them.
 *
 * This rule flags the following patterns inside src/app/api/admin/** and
 * src/app/api/attorney/**:
 *
 *   1. const session = await verifySession();
 *      ... session.role === "ADMIN" ...
 *
 *   2. const session = await requireRole("ADMIN");
 *      (requireRole is JWT-only — should be requireAdmin or requireFreshRole)
 *
 *   3. const session = await requireRole("ADMIN", "LAWYER");
 *      (mixed: should be requireFreshRole("ADMIN", "LAWYER") or requireLawyer())
 *
 * It does NOT flag:
 *   - Routes outside /api/admin/** and /api/attorney/** (citizen routes
 *     that don't perform privileged mutations can use verifySession)
 *   - requireAdmin(), requirePermission(), requireFreshRole(), requireLawyer()
 *     (these are the safe helpers)
 *
 * Usage in eslint.config.mjs:
 *
 *   import noStaleJwtRoleCheck from "./scripts/eslint-rules/no-stale-jwt-role-check.js";
 *   ...
 *   {
 *     files: ["src/app/api/admin/**", "src/app/api/attorney/**"],
 *     plugins: { "local-security": { rules: { "no-stale-jwt-role-check": noStaleJwtRoleCheck } } },
 *     rules: { "local-security/no-stale-jwt-role-check": "error" },
 *   }
 *
 * Migration: each violation is a 1-3 line mechanical fix:
 *   - verifySession() + session.role === "ADMIN"  →  await requireAdmin()
 *   - requireRole("ADMIN")                        →  await requireAdmin()
 *   - requireRole("ADMIN", "LAWYER")              →  await requireFreshRole("ADMIN", "LAWYER")
 */

module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow JWT-only role checks in admin/attorney API routes (use requireFreshRole/requireAdmin/requirePermission instead).",
      url: "https://internal/wakeelypro-audit#C4",
    },
    schema: [],
    messages: {
      staleJwtRoleCheck:
        "'{{helper}}' is JWT-only — the role claim lives for 7 days and is stale after a downgrade/suspend. " +
        "Use requireAdmin() (for ADMIN), requirePermission('{{perm}}') (for granular access), or " +
        "requireFreshRole(...) (for citizen/lawyer routes with an admin escape hatch) instead. " +
        "See audit finding C4.",
      verifySessionThenRole:
        "verifySession() returns the role from the JWT — checking session.role here is a stale-role " +
        "vulnerability. Use requireAdmin(), requirePermission(), or requireFreshRole() (which re-reads " +
        "User.role from the DB) instead. See audit finding C4.",
    },
  },

  create(context) {
    // Only run inside admin and attorney API routes.
    const filename = context.getFilename();
    if (!filename.includes("/api/admin/") && !filename.includes("/api/attorney/")) {
      return {};
    }

    // Track which session helpers were called in this file, so we can
    // detect "verifySession() called, then session.role compared".
    let calledVerifySession = false;
    const sessionVarNames = new Set();

    return {
      // Detect: const X = await verifySession();
      VariableDeclarator(node) {
        if (
          node.init &&
          node.init.type === "AwaitExpression" &&
          node.init.argument.type === "CallExpression"
        ) {
          const callee = node.init.argument.callee;
          if (callee.type === "Identifier") {
            if (callee.name === "verifySession") {
              calledVerifySession = true;
              if (node.id.type === "Identifier") sessionVarNames.add(node.id.name);
            }
          }
        }
      },

      // Detect: session.role === "ADMIN" or session.role !== "ADMIN"
      BinaryExpression(node) {
        const { left, right, operator } = node;
        if (!["===", "!==", "==", "!="].includes(operator)) return;

        const isSessionRole = (expr) =>
          expr.type === "MemberExpression" &&
          expr.object.type === "Identifier" &&
          sessionVarNames.has(expr.object.name) &&
          expr.property.type === "Identifier" &&
          expr.property.name === "role";

        const isAdminLiteral = (expr) =>
          expr.type === "Literal" && expr.value === "ADMIN";

        if (calledVerifySession && (isSessionRole(left) || isSessionRole(right)) && (isAdminLiteral(left) || isAdminLiteral(right))) {
          context.report({
            node,
            messageId: "verifySessionThenRole",
          });
        }
      },

      // Detect: await requireRole("ADMIN") or await requireRole("ADMIN", "LAWYER")
      // (these are JWT-only — should be requireAdmin or requireFreshRole)
      AwaitExpression(node) {
        if (
          node.argument.type === "CallExpression" &&
          node.argument.callee.type === "Identifier" &&
          node.argument.callee.name === "requireRole"
        ) {
          context.report({
            node: node.argument,
            messageId: "staleJwtRoleCheck",
            data: { helper: "requireRole", perm: "audit:read" },
          });
        }
      },
    };
  },
};
