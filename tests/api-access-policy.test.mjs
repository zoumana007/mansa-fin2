import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const http = new Set(["Get", "Post", "Put", "Patch", "Delete", "Head", "Options", "All", "Sse"]);
const policies = new Set(["RequireAuthenticated", "RequirePermissions", "RequireSelfPermissions"]);
const publicReasons = new Map([
  ["GET /health", "Sonde de disponibilité."],
  ["POST /v1/auth/register", "Inscription avant session."],
  ["POST /v1/auth/login", "Établissement de session."],
  ["POST /v1/auth/password-recovery", "Démarrage de la récupération avant session."],
  ["POST /v1/auth/password-recovery/verify", "Vérification de la preuve de récupération."],
  ["POST /v1/auth/password-recovery/complete", "Finalisation par preuve de récupération."],
  ["POST /v1/auth/refresh", "Renouvellement par jeton de rafraîchissement."],
  ["POST /v1/auth/logout", "Révocation par jeton de rafraîchissement."],
  ["GET /v1/transfers/receipts/verify/:verificationCode", "Vérification de reçu par code dédié."],
  [
    "GET /v1/payments/qr-receipts/verify/:verificationCode",
    "Vérification de reçu QR par code dédié.",
  ],
  ["GET /v1/cash-receipts/verify/:verificationCode", "Vérification de reçu cash par code dédié."],
]);
/**
 * @typedef {{name: string, args: import("typescript").Expression[], text: string}} DecoratorMetadata
 * @param {import("typescript").Node} node
 * @param {import("typescript").SourceFile} source
 * @returns {DecoratorMetadata[]}
 */
function decorators(node, source) {
  return (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : []).map(
    ({ expression }) => {
      const fn = ts.isCallExpression(expression) ? expression.expression : expression;
      return {
        name: fn.getText(source),
        args: ts.isCallExpression(expression) ? [...expression.arguments] : [],
        text: expression.getText(source).replace(/\s+/g, " "),
      };
    },
  );
}
/** @param {DecoratorMetadata} decorator */
function paths(decorator) {
  const [arg] = decorator.args;
  if (!arg) return [""];
  if (ts.isStringLiteralLike(arg)) return [arg.text];
  if (ts.isArrayLiteralExpression(arg) && arg.elements.every(ts.isStringLiteralLike))
    return arg.elements.filter(ts.isStringLiteralLike).map((item) => item.text);
  throw new Error(`Chemin non littéral à inventorier explicitement : ${decorator.text}`);
}
/** @param {string} file @param {string} text */
function routesFrom(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const routes = [];
  for (const node of source.statements) {
    if (!ts.isClassDeclaration(node)) continue;
    const inherited = decorators(node, source);
    const controller = inherited.find((entry) => entry.name === "Controller");
    if (!controller) continue;
    for (const method of node.members) {
      if (!ts.isMethodDeclaration(method)) continue;
      const local = decorators(method, source);
      for (const route of local.filter((entry) => http.has(entry.name))) {
        const effective = [...local, ...inherited];
        for (const prefix of paths(controller))
          for (const suffix of paths(route)) {
            const path =
              "/" +
              [prefix, suffix]
                .map((x) => x.replace(/^\/+|\/+$/g, ""))
                .filter(Boolean)
                .join("/");
            const verb = route.name === "Sse" ? "GET" : route.name.toUpperCase();
            routes.push({
              id: `${verb} ${path}`,
              path,
              verb,
              file,
              line: source.getLineAndCharacterOfPosition(method.getStart(source)).line + 1,
              effective,
              isPublic: effective.some(({ name }) => name === "Public"),
            });
          }
      }
    }
  }
  return routes;
}
/** @param {ReturnType<typeof routesFrom>[number]} route */
function violation(route, reasons = publicReasons) {
  if (route.isPublic) return reasons.has(route.id) ? null : "route publique non documentée";
  if (
    !route.effective.some(
      ({ name, args }) =>
        policies.has(name) && (name === "RequireAuthenticated" || args.length > 0),
    )
  )
    return "politique de permissions explicite absente";
  return null;
}
const inventory = execFileSync("git", ["ls-files", "-z", "--", "apps/api-gateway/src"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter((file) => file.endsWith(".ts") && !file.includes("/generated/"))
  .flatMap((file) => routesFrom(file, readFileSync(resolve(root, file), "utf8")));

if (process.argv.includes("--matrix")) {
  const ownershipEvidence = new Map([
    ["GET /v1/payments/me", "Initiateur (payment.service.ts:580)"],
    ["GET /v1/payments/me/:paymentId", "ID et initiateur (payment.service.ts:636)"],
    ["GET /v1/payments/me/receipts", "Payeur ou propriétaire marchand (payment.service.ts:585)"],
    [
      "GET /v1/payments/me/receipts/:receiptId",
      "Payeur ou propriétaire marchand (payment.service.ts:599)",
    ],
    [
      "GET /v1/payments/me/receipts/:receiptId/pdf",
      "Même contrôle que le reçu JSON (payment.service.ts:599)",
    ],
    [
      "GET /v1/payments/qr-receipts/verify/:verificationCode",
      "Public par code dédié, sans contrôle de titulaire (payment.service.ts:614)",
    ],
    ["GET /v1/payments", "Administration : payment.read et MFA, sans filtre utilisateur"],
    [
      "GET /v1/payments/audit",
      "Administration : payment.audit.read et MFA, sans filtre utilisateur",
    ],
    [
      "GET /v1/client/cash/wallets/:walletId/agents",
      "Wallet actif du titulaire (client-cash.service.ts:24)",
    ],
    [
      "POST /v1/client/cash/withdrawal-authorizations/:authorizationId/cancel",
      "ID et customerUserId (client-cash.service.ts:128)",
    ],
    [
      "GET /v1/client/cash/withdrawal-authorizations/:authorizationId",
      "ID et customerUserId (client-cash.service.ts:208)",
    ],
    [
      "POST /v1/client/cash/transactions/:transactionId/disputes",
      "Wallet du titulaire du dépôt ou retrait (client-cash.service.ts:286)",
    ],
    [
      "GET /v1/client/cash/receipts/:receiptId",
      "ID et customerUserId (client-cash.service.ts:277)",
    ],
    ["GET /v1/budgets/:budgetId/expenses", "ID et ownerUserId (budget.service.ts:933)"],
    ["GET /v1/budgets/:budgetId/forecast", "ID et ownerUserId (budget.service.ts:830)"],
    ["GET /v1/budgets/:budgetId/comparison", "ID et ownerUserId (budget.service.ts:873)"],
    ["GET /v1/budgets/:budgetId/history", "ID et ownerUserId (budget.service.ts:171)"],
    ["GET /v1/budgets/:budgetId/csv", "ID et ownerUserId (budget.service.ts:227)"],
    ["GET /v1/budgets/:budgetId/pdf", "ID et ownerUserId (budget.service.ts:227)"],
    ["GET /v1/budgets/:budgetId/settings", "ID et ownerUserId (budget.service.ts:1435)"],
    ["GET /v1/budgets/:budgetId/alerts", "ID et ownerUserId (budget.service.ts:1641)"],
    ["POST /v1/budgets/:budgetId/alerts", "Verrou et filtre ownerUserId (budget.service.ts:1675)"],
    [
      "POST /v1/budgets/:budgetId/status",
      "Recherche et mutation par ownerUserId (budget.service.ts:539)",
    ],
    [
      "POST /v1/budgets/:budgetId/settings",
      "Verrou et filtre ownerUserId (budget.service.ts:1507)",
    ],
    [
      "GET /v1/notifications/me/:notificationId",
      "Filtre id + recipientUserId (notification.service.ts:160).",
    ],
    [
      "POST /v1/notifications/me/:notificationId/read",
      "Recherche id + recipientUserId (notification.service.ts:172).",
    ],
    [
      "POST /v1/notifications/me/:notificationId/archive",
      "Recherche id + recipientUserId (notification.service.ts:224).",
    ],
  ]);
  const pendingIds = inventory.filter(
    ({ id, path }) => path.includes(":") && !ownershipEvidence.has(id),
  );
  const rows = inventory.map((route) => {
    const metadata = route.effective.filter(
      ({ name }) =>
        policies.has(name) ||
        ["UseGuards", "Public", "RequireSelfEntitlements", "RequireMfa"].includes(name),
    );
    const source = `[${route.file}:${String(route.line)}](../../${route.file}#L${String(route.line)})`;
    return `| ${route.verb} | \`${route.path}\` | ${metadata.map(({ text }) => text.replace(/\|/g, "&#124;")).join("; ") || "Aucune politique explicite"} | ${ownershipEvidence.get(route.id) ?? "À tracer dans le service"} | ${source} |`;
  });
  const failures = inventory.filter((route) => violation(route));
  console.log(
    [
      "# Matrice d’accès API MANSA",
      "",
      `${String(inventory.length)} déclarations HTTP statiques dans les sources suivies par Git. APP_GUARD applique ThrottlerGuard, AccessTokenGuard, MfaGuard et PermissionsGuard. SELF n’établit pas à lui seul la propriété d’un objet. Les rôles effectivement accordés ne sont pas résolus par cette première passe.`,
      "",
      "## Routes sans politique explicite ou avec @Public non documenté",
      "",
      ...(failures.length
        ? failures.map((r) => `- ${r.id} : ${String(violation(r))}`)
        : ["Aucune détectée par ce contrôle statique."]),
      "",
      "### Routes publiques documentées",
      "",
      ...[...publicReasons].map(([id, reason]) => `- \`${id}\` : ${reason}`),
      "",
      "## Propriété : vérification distincte à terminer",
      "",
      `${String(pendingIds.length)} déclarations avec paramètre de chemin restent à qualifier. Cela ne signifie pas que leur contrôle de propriété est absent. Les identifiants en corps, requête et relations imbriquées nécessitent également une revue.`,
      "",
      "<details><summary>Routes avec paramètre restant à qualifier</summary>",
      "",
      ...pendingIds.map(({ id }) => `- \`${id}\``),
      "",
      "</details>",
      "",
      "## Opérations internes exposées en HTTP : revue du lot 1",
      "",
      "- Ledger et binding de tarification : des appelants Control existent ; ne pas retirer sans migration.",
      "- POST racine Notifications : supprimé ; l’appel par service est conservé.",
      "- Expiration des réservations : permission de gestion d’inventaire existante ; qualification de l’usage marchand ou interne à terminer.",
      "",
      "## Inventaire des contrôleurs",
      "",
      "| Méthode | Route | Métadonnées de contrôle | Propriété | Source |",
      "|---|---|---|---|---|",
      ...rows,
    ].join("\n"),
  );
} else {
  void test("détecte une nouvelle route sans politique et un @Public sans justification", () => {
    const sample = routesFrom(
      "fixture.ts",
      `@Controller("fixture") class C {
      @Get("missing") missing() {}
      @Public() @Get("public") open() {}
      @RequireSelfPermissions("read") @Get(":id") self() {}
    }`,
    );
    assert.deepEqual(
      sample.map((route) => violation(route, new Map())),
      ["politique de permissions explicite absente", "route publique non documentée", null],
    );
  });
  void test("toute nouvelle route déclare une politique et toute exception est explicite", () => {
    assert.ok(inventory.length > 500, "inventaire incomplet");
    const failures = inventory.filter((route) => violation(route));
    assert.deepEqual(
      failures.map((r) => `${r.id} : ${String(violation(r))}`),
      [],
    );
    assert.deepEqual(
      [...publicReasons.keys()].filter((id) => !inventory.some((r) => r.id === id && r.isPublic)),
      [],
    );
  });
  void test("la création interne de notifications n’est pas déclarée en HTTP", () => {
    assert.equal(
      inventory.some(({ id }) => id === "POST /v1/notifications"),
      false,
    );
  });
  void test("le binding tarifaire Ledger exige le MFA côté API", () => {
    const route = inventory.find(
      ({ id }) => id === "POST /v1/transfers/pricing/internal-transfer/ledger-binding",
    );
    assert.ok(route);
    assert.ok(route.effective.some(({ name }) => name === "RequireMfa"));
  });
}
