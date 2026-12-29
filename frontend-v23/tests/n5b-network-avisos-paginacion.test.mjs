import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N5B · avisos de identidad (A5), paginación (A6), motivos por categoría y auditoría con «hasta» fijo (backend 214).
// Reglas puras y código fuente. El navegador se prueba con scripts/n4-capturas (N5B_PAGED=1).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const r = await import(new URL("../src/api/networkCentralRules.ts", import.meta.url));
const api = read("src/api/networkCentral.ts");
const pages = read("src/pages/platform/network/NetworkCentralPages.tsx");
const ui = read("src/features/platform/network/centralUi.tsx");
const paged = read("src/features/platform/network/usePagedCentral.ts");
const client = read("src/api/client.ts");
const migration = (() => { try { return readFileSync(new URL("../../../etnara-backend/migrations/214_network_avisos_paginacion.sql", import.meta.url), "utf8"); } catch { return null; } })();

test("categorías: las mismas que el servidor para cada decisión; textos idénticos a los del servidor", () => {
  assert.deepEqual(r.REASON_CODES_FOR.RESUME, ["REVISION_SIN_PROBLEMAS", "CORREGIDA_POR_ORGANIZACION", "A_PETICION_ORGANIZACION", "OTRO"]);
  assert.deepEqual(r.REASON_CODES_FOR.DISMISSED, ["SIN_EVIDENCIA", "NO_INCUMPLE", "REPORTE_DUPLICADO", "OTRO"]);
  assert.deepEqual(r.REASON_CODES_FOR.SET, ["AJUSTE_OPERATIVO", "PREVENCION_ABUSO", "OTRO"]);
  for (const list of Object.values(r.REASON_CODES_FOR)) for (const c of list) assert.ok(r.REASON_CODE_LABELS[c], c);
  if (migration) for (const [code, label] of Object.entries(r.REASON_CODE_LABELS)) assert.ok(migration.includes(`WHEN '${code}' THEN '${label}'`), code);
});

test("categoría obligatoria; nota opcional ≤ 200, obligatoria (≥ 10) en «Otro motivo» y sin datos de contacto", () => {
  assert.ok(r.reasonChoiceProblem({ code: "", note: "" }, "PAUSE").code);
  assert.ok(r.reasonChoiceProblem({ code: "SIN_EVIDENCIA", note: "" }, "PAUSE").code, "categoría de otra decisión");
  assert.deepEqual(r.reasonChoiceProblem({ code: "PAGO_ENGANOSO", note: "" }, "PAUSE"), {});
  assert.match(r.reasonChoiceProblem({ code: "OTRO", note: "corta" }, "PAUSE").note, /al menos 10/);
  assert.deepEqual(r.reasonChoiceProblem({ code: "OTRO", note: "La organización lo pidió por escrito" }, "PAUSE"), {});
  assert.match(r.reasonChoiceProblem({ code: "PAGO_ENGANOSO", note: "x".repeat(201) }, "PAUSE").note, /200/);
  assert.match(r.reasonChoiceProblem({ code: "PAGO_ENGANOSO", note: "Llamar al 787-555-0199" }, "PAUSE").note, /de la nota/);
  assert.equal(r.reasonChoiceText({ code: "OTRO", note: "  Nota breve de prueba  " }), "Otro motivo. Nota breve de prueba");
  assert.equal(r.reasonChoiceText({ code: "SIN_EVIDENCIA", note: "" }), "Sin evidencia suficiente tras revisar");
});

test("el diálogo usa categorías solo con reasonCodes y envía {reasonCode, reasonNote}", () => {
  assert.match(ui, /reasonCodes \? choiceErrors\.code \?\? choiceErrors\.note \?\? null : reason \?/);
  assert.match(ui, /\{reason && !reasonCodes && \(/);
  assert.match(api, /: \{ reasonCode: r\.code, \.\.\.\(r\.note\.trim\(\) \? \{ reasonNote: r\.note\.trim\(\) \} : \{\}\) \}/);
  assert.match(pages, /centralOfferAction\(offer!\.id, acting\.action, choice \?\? reason, token\)/);
});

test("nombre detectado: el mensaje dice qué palabra cambiar SIN afirmar que pertenece a alguien registrado", () => {
  for (const category of ["NAME", "PERSON"]) {
    const m = r.centralErrorMessage({ status: 422, code: "NETWORK_REASON_NOT_ALLOWED", category, word: "Rosa" });
    assert.match(m, /«Rosa» parece un nombre propio/);
    assert.doesNotMatch(m, /registrad|report|persona de ETNARA|existe/i, "no confirma registro ni a quien reportó");
  }
  assert.match(r.centralErrorMessage({ status: 422, code: "NETWORK_REASON_NOT_ALLOWED", category: "PHONE" }), /teléfonos/);
  assert.match(client, /\/\^\[\\p\{L\}\]\+\( \[\\p\{L\}\]\+\)\?\$\/u\.test\(b\.word\)/);
  assert.match(client, /b\.word\.length<=60/);
});

test("A6: listas paginadas solo con pagedLists; sin él, la lista de 200 de siempre (y su aviso de truncado)", () => {
  assert.match(pages, /useCentralLoad\(async \(t\) => \(caps\.pagedLists \? null : listCentralOffers\(\{ status, organizationId \}, t\)\)/);
  assert.match(pages, /usePagedCentral\(\(c, t\) => listCentralOffersPage\(\{ status, organizationId \}, c, t\), \[status, organizationId\], caps\.pagedLists\)/);
  assert.match(pages, /\{!caps\.pagedLists && isTruncated\(data\) && <TruncatedNotice what="ofertas" \/>\}/);
  assert.match(api, /limit: String\(limit\)/);
  // Páginas atadas a la primera respuesta exacta (no se pega un cursor viejo a una lista nueva).
  assert.match(paged, /const extra = base && more && more\.base === base \? more : null;/);
  assert.match(paged, /enabled \? loadPage\(null, t\) : null/);
});

test("A5: identidades por vencer: días y avisos como los da el servidor; pestaña y aviso solo con identityExpiring", () => {
  assert.equal(r.daysLeftText(0), "Vence hoy (último día vigente)");
  assert.equal(r.daysLeftText(1), "Vence mañana");
  assert.equal(r.daysLeftText(30), "Vence en 30 días");
  assert.equal(r.daysLeftText(-1), "Venció ayer");
  assert.equal(r.daysLeftText(-12), "Venció hace 12 días");
  assert.equal(r.daysLeftTone(-1), "danger"); assert.equal(r.daysLeftTone(7), "action"); assert.equal(r.daysLeftTone(8), "info");
  assert.equal(r.networkCentralNoticeTarget("organization", "x", "NETWORK_IDENTITY_EXPIRING_CENTRAL"), "/platform/network/identidades");
  assert.equal(r.networkCentralNoticeTarget("organization", "x", "NETWORK_IDENTITY_EXPIRED_CENTRAL"), "/platform/network/identidades");
  assert.equal(r.networkCentralNoticeTarget("network_offer", "abc", "NETWORK_REPORT_PENDING"), "/platform/network/reportes?oferta=abc");
  assert.match(pages, /\{ to: `\$\{BASE\}\/identidades`, end: false, label: "Identidades", icon: BadgeCheck, needs: "identityExpiring" \}/);
  assert.match(pages, /TABS\.filter\(\(t\) => !\("needs" in t\) \|\| caps\.data\?\.\[t\.needs\]\)/);
  assert.match(pages, /caps\.identityExpiring \? listIdentityExpiring\(30, t\) : Promise\.resolve\(null\)/);
});

test("auditoría: aviso de filas tardías cuando el conteo del servidor no coincide con lo cargado", () => {
  assert.match(pages, /typeof base\.countThroughLast === "number" && base\.countThroughLast !== base\.items\.length/);
  assert.match(pages, /const nowLate = late \|\| \(typeof r\.countThroughLast === "number" && r\.countThroughLast !== total\)/);
  assert.match(pages, /data-testid="audit-late-bottom"|testId="audit-late-bottom"/);
  assert.match(pages, /data-testid="audit-late-reload"[^>]*onClick=\{\(\) => void restart\(\)\}/);
  // R2: recargar lleva el foco a la primera fila y lo anuncia; un cursor caducado vuelve al principio con su explicación.
  // Solo se anuncia (y se enfoca) si la recarga tuvo éxito; el cursor caducado se explica también de forma visible.
  assert.match(pages, /if \(!\(await first\.reload\(\)\)\) return;\n\s+setAnnounce\(message\);\n\s+if \(visible\) setRestartNotice\(message\);\n\s+requestAnimationFrame\(\(\) => \(listRef\.current\?\.children\[0\]/);
  assert.match(pages, /code === "NETWORK_AUDIT_CURSOR_EXPIRED"\) \{ void restart\(CENTRAL_MESSAGES\.NETWORK_AUDIT_CURSOR_EXPIRED, true\)/);
  assert.match(r.AUDIT_LATE_ROWS, /Recarga desde el principio/);
});

test("R2: foco por id en el primer elemento nuevo; reportes enfocables; nota contada como el servidor", () => {
  assert.match(pages, /focusNew\(listRef\.current, r \? `\[data-report-id="\$\{r\.id\}"\]` : null\)/);
  assert.match(pages, /tabIndex=\{-1\} data-testid="report-item" data-report-id=\{r\.id\}/);
  assert.match(paged, /return r\.items\[0\] \?\? null;/);
  assert.equal(r.reasonChoiceProblem({ code: "OTRO", note: "😀😀😀😀😀😀😀😀😀😀" }, "PAUSE").note, undefined, "10 emojis = 10 caracteres (no 20)");
  assert.ok(r.reasonChoiceProblem({ code: "OTRO", note: "😀😀😀😀😀" }, "PAUSE").note, "5 emojis = 5 caracteres (< 10)");
});

test("quien reporta sigue sin pedirse ni mostrarse en N5B", () => {
  assert.doesNotMatch(api + pages + paged, /reporterUserId|reporter_user|reporterEmail|reporterId/);
});
