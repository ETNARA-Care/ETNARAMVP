import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N5C · liberación de aceptadas, pausa voluntaria y reanudación (backend 215). Reglas puras y código fuente.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rules = await import(new URL("../src/api/networkAdminRules.ts", import.meta.url));
const central = await import(new URL("../src/api/networkCentralRules.ts", import.meta.url));
const cg = await import(new URL("../src/api/networkRules.ts", import.meta.url));
const pages = read("src/pages/network/NetworkAdminPages.tsx");
const api = read("src/api/networkAdmin.ts");
const cgPages = read("src/pages/professional/NetworkPages.tsx");
const migration = (() => { try { return readFileSync(new URL("../../../etnara-backend/migrations/215_network_liberacion_pausa.sql", import.meta.url), "utf8"); } catch { return null; } })();
const caps = rules.orgCapabilitiesOf({ orgPause: true, release: true, decisions: true });

test("capacidades: ausentes = backend anterior (sin pausa, liberación ni historial); solo true explícito", () => {
  assert.deepEqual(rules.orgCapabilitiesOf(undefined), { orgPause: false, release: false, decisions: false });
  assert.deepEqual(rules.orgCapabilitiesOf({ orgPause: "true" }), { orgPause: false, release: false, decisions: false });
});

test("pausar: solo una publicada (nunca sustituye una retención); reanudar la propia pausa solo con N5C", () => {
  const o = (status, pausedReason = null) => ({ status, pausedReason });
  assert.equal(rules.offerActions(o("PUBLISHED"), true, caps).pause, true);
  for (const r of ["REPORTS", "CENTRAL", "IDENTITY", "NETWORK_OFF", "SUSPENDED", "ORGANIZATION"]) assert.equal(rules.offerActions(o("PAUSED", r), true, caps).pause, false, r);
  assert.equal(rules.offerActions(o("PAUSED", "ORGANIZATION"), true, caps).resume, true);
  assert.equal(rules.offerActions(o("PAUSED", "ORGANIZATION"), true).resume, false, "sin N5C no se ofrece");
  for (const r of ["REPORTS", "CENTRAL"]) assert.equal(rules.offerActions(o("PAUSED", r), true, caps).resume, false, `${r}: la decide ETNARA`);
});

test("motivos: categorías iguales a las del servidor; nota opcional 10–300, obligatoria en «Otro»", () => {
  assert.deepEqual([...rules.ORG_REASON_CODES.RELEASE], ["TURNO_CUBIERTO", "SERVICIO_CAMBIO", "REQUISITOS", "COORDINACION", "OTRO_ORG"]);
  assert.deepEqual([...rules.ORG_REASON_CODES.PAUSE], ["REVISION_INTERNA", "SERVICIO_CAMBIO", "PAUSA_TEMPORAL", "OTRO_ORG"]);
  if (migration) for (const [c, l] of Object.entries(rules.ORG_REASON_LABELS)) assert.ok(migration.includes(`WHEN '${c}' THEN '${l}'`), c);
  assert.ok(rules.orgReasonProblem("RELEASE", "", "").code);
  assert.ok(rules.orgReasonProblem("RELEASE", "REVISION_INTERNA", "").code, "una categoría de pausa no sirve para liberar");
  assert.deepEqual(rules.orgReasonProblem("RELEASE", "TURNO_CUBIERTO", ""), {});
  assert.ok(rules.orgReasonProblem("RELEASE", "OTRO_ORG", "corta").note);
  assert.ok(rules.orgReasonProblem("PAUSE", "PAUSA_TEMPORAL", "corta").note, "si hay nota, 10 o más");
  assert.ok(rules.orgReasonProblem("PAUSE", "PAUSA_TEMPORAL", "x".repeat(301)).note);
});

test("liberar: solo con N5C, solo aceptadas (nunca contratadas), con diálogo de confirmación que explica los efectos", () => {
  assert.match(pages, /const canRelease = caps\.release && a\.status === "ACCEPTED";/);
  assert.match(pages, /La cuidadora recibirá un aviso y verá <strong>solo la categoría del motivo<\/strong>, nunca tu nota/);
  assert.match(pages, /sus documentos siguen en su Wallet/);
  assert.match(api, /`\$\{base\(orgId\)\}\/applications\/\$\{enc\(applicationId\)\}\/release`/);
});

test("pausa: efecto explicado (solicitudes, plazos sin ampliar, avisos) y aviso de selecciones pendientes", () => {
  assert.match(pages, /<strong>Ningún plazo se amplía<\/strong>: si la oferta vence estando en pausa, vence/);
  assert.match(pages, /data-testid="pause-blocked"/);
  assert.match(rules.NETWORK_ADMIN_MESSAGES.NETWORK_OFFER_HAS_SELECTIONS, /seleccionadas esperando/);
});

test("cuidadora: solo la categoría de la liberación; avisos nuevos con texto propio", () => {
  assert.match(cgPages, /Motivo: <strong>\{a\.release\.reasonLabel\}<\/strong>/);
  assert.doesNotMatch(cgPages, /release\.(reason|note)\b(?!Label|Code)/);
  for (const t of ["NETWORK_APPLICATION_RELEASED", "NETWORK_OFFER_PAUSED_BY_ORG", "NETWORK_OFFER_RESUMED_BY_ORG"]) assert.ok(cg.isNetworkCaregiverNotice(t), t);
});

test("Central: pausa voluntaria etiquetada, retenible por Central, y fuente de auditoría solo con orgDecisions", () => {
  assert.equal(central.pausedLabel("ORGANIZATION"), "Pausada por la organización");
  assert.ok(central.centralOfferActions({ status: "PAUSED", pausedReason: "ORGANIZATION", applications: 0 }).some((a) => a.action === "PAUSE"));
  assert.deepEqual(central.capabilitiesOf({ auditV2: true }).orgDecisions, undefined);
  assert.equal(central.capabilitiesOf({ orgDecisions: true }).orgDecisions, true);
  assert.equal(central.auditTitle({ source: "ORGANIZATION", kind: "ORG_RELEASE", action: "RELEASE" }), "La organización liberó una solicitud aceptada");
});

// ---- Revisión independiente R1 ----
test("R1: liberar envía la confirmación al servidor; los motivos usan los códigos reales del backend", () => {
  assert.match(api, /\{ \.\.\.reasonBody\(code, note\), confirm: true \}/);
  assert.equal(rules.networkAdminErrorMessage({ code: "NETWORK_OFFER_LIMIT" }), "Llegaste al máximo de ofertas activas. Cierra alguna para publicar o reanudar otra.");
  assert.match(rules.networkAdminErrorMessage({ code: "NETWORK_REASON_NOT_ALLOWED", category: "NAME", word: "Zuleika" }), /«Zuleika» parece un nombre propio/);
});

test("R1: el error local dice lo que falta de verdad (categoría antes que nota) y no llama al servidor", () => {
  assert.equal(rules.networkAdminErrorMessage({ code: "LOCAL_REASON", localMessage: "Elige un motivo." }), "Elige un motivo.");
  assert.match(pages, /const local = r\.check\(\); if \(local\) throw \{ code: "LOCAL_REASON", localMessage: local \};/);
  assert.equal(rules.orgReasonProblem("PAUSE", "", "").code, "Elige un motivo.");
  assert.equal(rules.orgReasonProblem("PAUSE", "", "").note, undefined);
});

test("R1: Central — resultado propio de las decisiones de organizaciones", () => {
  assert.equal(central.auditResultLabel({ source: "ORGANIZATION", action: "RESUME", result: "PAUSED_REPORTS" }), "quedó retenida por reportes");
  assert.equal(central.auditResultLabel({ source: "ORGANIZATION", action: "RELEASE", result: "CLOSED" }), "solicitud cerrada; la oferta sigue igual");
  assert.equal(central.auditResultLabel({ source: "ORGANIZATION", action: "PAUSE", result: "PAUSED" }), central.offerStatusLabel("PAUSED"));
  assert.equal(central.auditResultLabel({ source: "DECISION", action: "PAUSE", result: null }), null);
});

test("R1: el aviso de selecciones no usa el reloj del dispositivo; foco al estado tras una decisión; campos ligados a su error o ayuda", () => {
  assert.match(pages, /const liveSelections = applications\.filter\(\(x\) => x\.status === "SELECTED"\)\.length;/, "sin reloj del dispositivo (N3)");
  assert.match(pages, /statusRef\.current\?\.focus\(\)/);
  const form = read("src/components/ui/Form.tsx");
  assert.equal((form.match(/aria-describedby=\{describedBy\(fieldId, error, hint\)\}/g) ?? []).length, 3, "Input, Textarea y Select");
  assert.match(form, /id=\{`\$\{htmlFor\}-err`\}/);
  assert.match(form, /id=\{`\$\{htmlFor\}-hint`\}/);
});
