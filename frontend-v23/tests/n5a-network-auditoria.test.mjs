import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N5A · auditoría administrativa de ETNARA Network en Central (backend 212/213). Reglas puras y código fuente.
// El navegador se prueba con scripts/n4-capturas (flujos de N4 con y sin auditV2, y F16–F19).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const r = await import(new URL("../src/api/networkCentralRules.ts", import.meta.url));
const api = read("src/api/networkCentral.ts");
const pages = read("src/pages/platform/network/NetworkCentralPages.tsx");
const ui = read("src/features/platform/network/centralUi.tsx");
const acts = (o) => r.centralOfferActions({ status: "PUBLISHED", pausedReason: null, applications: 0, ...o });

test("capacidades: ausentes = backend anterior (todo como N4); solo `true` explícito activa", () => {
  const off = { auditV2: false, offerById: false, reasonRequired: false, reasonCodes: false, pagedLists: false, identityExpiring: false, auditAsOf: false };
  assert.deepEqual(r.capabilitiesOf(undefined), off);
  assert.deepEqual(r.capabilitiesOf({ auditV2: "true", offerById: 1, pagedLists: "yes" }), off);
  // Backend de N5A (sin las de N5B): las de N5B quedan apagadas.
  assert.deepEqual(r.capabilitiesOf({ auditV2: true, offerById: true, reasonRequired: true }), { ...off, auditV2: true, offerById: true, reasonRequired: true });
});

test("A9: con closedReason y aceptadas no se ofrece lo que el servidor rechaza ni hace falta avisar", () => {
  const org = acts({ status: "CLOSED", closedReason: "ORGANIZATION" });
  assert.deepEqual(org.map((a) => a.action), ["CLOSE"]);
  assert.equal(org[0].conditional, undefined);
  assert.deepEqual(acts({ status: "CLOSED", closedReason: "CENTRAL" }), []);
  assert.deepEqual(acts({ status: "CLOSED", closedReason: "FILLED" }), []);
  assert.deepEqual(acts({ status: "EXPIRED", applications: 3, acceptedApplications: 0 }).map((a) => a.action), ["CLOSE"]);
  const exp = acts({ status: "EXPIRED", applications: 3, acceptedApplications: 1 });
  assert.equal(exp[0].action, "PAUSE");
  assert.equal(exp[0].conditional, undefined);
  // Sin datos de A9 (backend anterior) se mantiene el aviso de N4.
  assert.match(acts({ status: "CLOSED" })[0].conditional, /la cerró la organización/);
  assert.match(acts({ status: "EXPIRED", applications: 2 })[0].conditional, /aceptada/);
});

test("motivos sin datos de contacto (antes del servidor): correo, usuario, enlace y teléfono", () => {
  assert.match(r.reasonContactProblem("Lo dijo ana@correo.com"), /correo/);
  assert.match(r.reasonContactProblem("Según @ana_pr en redes"), /usuario/);
  assert.match(r.reasonContactProblem("Ver https://ejemplo.net"), /enlace/);
  assert.match(r.reasonContactProblem("Llamó desde el 787-555-0101"), /teléfono/);
  assert.equal(r.reasonContactProblem("La paga publicada no coincide con lo ofrecido"), null);
  assert.match(r.CENTRAL_MESSAGES.NETWORK_REASON_NOT_ALLOWED, /sin datos de contacto ni personales/);
  assert.match(r.reasonContactProblem("Turno del 2026-12-14 sin cubrir"), /escríbela con letras/);
  assert.match(r.reasonContactProblem("Lo escribió a ana arroba gmail"), /correo/);
  assert.match(r.reasonContactProblem("Su ig: ana.pr"), /usuario/);
  assert.match(r.reasonContactProblem("Vive en Calle Luna 23"), /dirección/);
  assert.match(r.REASON_STORED, /No escribas nombres, teléfonos, correos/);
});

test("auditoría: títulos, motivo oculto, transición y anteriores a la 212 dichos con honestidad", () => {
  assert.equal(r.auditTitle({ source: "DECISION", kind: "OFFER_ACTION", action: "RESUME" }), "Liberar (reanudar) la oferta");
  assert.equal(r.auditTitle({ source: "EVENT", kind: "OFFER_PAUSED_REPORTS", action: null }), "Oferta retenida por reportes (solo el día)");
  assert.equal(r.auditTitle({ source: "PRODUCT", kind: "PRODUCT_NETWORK", action: "ENABLED" }), "Producto ETNARA Network activado");
  assert.match(r.auditTitle({ source: "EVENT", kind: "APPLICATION_HIRED_EXTERNAL", action: null }), /contratación/);
  assert.equal(r.auditReasonText({ reason: "Firmado: José Rivera", reasonMissing: false, source: "DECISION", kind: "OFFER_ACTION" }), "Firmado: [dato oculto]");
  assert.match(r.auditReasonText({ reason: null, reasonMissing: true, source: "DECISION", kind: "REPORT_REVIEW" }), /transición/);
  assert.match(r.auditReasonText({ reason: null, reasonMissing: false, source: "EVENT", kind: "CENTRAL_CLOSE" }), /anterior a la auditoría/);
  assert.equal(r.auditReasonText({ reason: null, reasonMissing: false, source: "EVENT", kind: "OFFER_PUBLISHED" }), null);
  assert.equal(r.settingsChangeText({ maxActiveOffersPerOrg: 30, maxActiveApplicationsPerCaregiver: 20, reportPauseThreshold: 3 },
    { maxActiveOffersPerOrg: 40, maxActiveApplicationsPerCaregiver: 20, reportPauseThreshold: 2 }), "Ofertas activas por organización: 30 → 40 · Reportes para retener una oferta: 3 → 2");
  assert.equal(r.closedByLabel("ORGANIZATION"), "Cerrada por la organización");
  assert.equal(r.closedByLabel(null), null);
});

test("compatibilidad: con un backend anterior no se envía nada que su contrato estricto rechace", () => {
  assert.match(pages, /listCentralReports\(status, t, caps\.auditV2 \? offerId : null\)/);
  // N5B: la categoría (choice) solo existe con reasonCodes; sin ella, como en N5A.
  assert.match(pages, /reviewCentralReport\(deciding\.r\.id, deciding\.d, token, choice \?\? \(caps\.auditV2 \? reason : undefined\)\)/);
  assert.match(pages, /putCentralSettings\(settingsPayload\(values\), token, caps\.auditV2 \? \{ reason: choice \?\? reason, expectedUpdatedAt: data!\.updatedAt \} : undefined\)/);
  assert.match(api, /audit \? \{ \.\.\.body, \.\.\.reasonBody\(audit\.reason\)/);
  assert.match(pages, /if \(caps\.offerById\) \{\n\s+try \{ return \[await getCentralOffer\(offerId, t\)\]; \}/);
  assert.match(pages, /return caps\.auditV2 \? <NetworkCentralAuditLog \/> : <NetworkCentralAuditGaps \/>/);
  // Reportes y límites: sin auditV2 no hay campo de motivo (withReason = caps.auditV2); categorías solo con reasonCodes.
  assert.match(pages, /\{\.\.\.reasonProps\(caps, deciding\.d, caps\.auditV2\)\}/);
  assert.match(pages, /\{\.\.\.reasonProps\(caps, "SET", caps\.auditV2\)\}/);
  assert.match(pages, /caps\.reasonCodes \? \{ reasonCodes: \{ decision \} \} : withReason \? \{ reason: reasonField\(caps\.auditV2\) \} : \{\}/);
});

test("quien reporta: la auditoría nunca lo pide ni lo muestra; los motivos se muestran con datos ocultos", () => {
  assert.doesNotMatch(api + pages, /reporterUserId|reporter_user|reporterEmail|reporterId/);
  assert.match(pages, /Motivo: \$\{redactReporterNote\(r\.reviewReason\)\.text\}/);
  assert.match(pages, /const reason = auditReasonText\(i\)/);
  assert.match(ui, /reasonProblem\(text\) \?\? reason\.check\?\.\(text\)/);
});

test("productos siguen en solo lectura", () => {
  assert.doesNotMatch(api, /products`[^;]*put|putOrganizationProducts|setOrganizationProducts/);
});

test("R2 de N5A: sin capacidades por error no se cae a N4; la paginación se ata a la primera página; ids validados; avisos accesibles", () => {
  assert.match(pages, /caps\.error \? <LoadError error=\{caps\.error\} onRetry=/);
  assert.match(pages, /const extra = more && more\.base === base \? more : null;/);
  assert.match(pages, /const offerId = validUuid\(params\.get\("oferta"\)\);/);
  assert.match(pages, /const validOfferId = validUuid\(offerId\);/);
  assert.match(pages, /aria-live="polite"/);
  assert.match(pages, /if \(c === "REASON_REQUIRED"\) reloadCaps\(\);/);
  assert.match(pages, /audit-range/);
});
