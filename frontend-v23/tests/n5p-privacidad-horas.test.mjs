import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N5P · privacidad de las horas de reportes (backend 216). El contrato no cambia: el frontend funciona igual con o sin la 216.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const central = await import(new URL("../src/api/networkCentralRules.ts", import.meta.url));
const admin = await import(new URL("../src/api/networkAdminRules.ts", import.meta.url));
const centralPages = read("src/pages/platform/network/NetworkCentralPages.tsx");

test("Central: un reporte se muestra solo por su fecha; el mediodía que envía la 216 da la misma fecha de Puerto Rico", () => {
  assert.equal(central.formatReportDay("2026-12-15T16:00:00.000000Z"), central.formatReportDay("2026-12-15T23:59:00-04:00"));
  assert.equal(central.formatReportDay("2026-12-15T16:00:00.000000Z"), central.formatReportDay("2026-12-15T00:00:00-04:00"));
  assert.notEqual(central.formatReportDay("2026-12-15T16:00:00.000000Z"), central.formatReportDay("2026-12-16T00:00:00-04:00"));
  assert.match(centralPages, /\{formatReportDay\(r\.createdAt\)\}/);
  assert.doesNotMatch(centralPages, /formatInstant\(r\.createdAt\)/, "nunca la hora de un reporte");
  assert.match(centralPages, /cada reporte lleva solo su fecha \(no la hora\) y, dentro del mismo día, el orden no indica cuál llegó antes/);
});

test("Central: los grupos respetan el orden del servidor (que dentro del día no depende de la hora)", () => {
  const r = (id, offerId) => ({ id, offerId, offerTitle: "t", organizationName: "o", offerStatus: "PAUSED", reason: "OTHER", note: null, status: "PENDING",
    createdAt: "2026-12-15T16:00:00.000000Z", pendingForOffer: 2, countsForPause: true });
  assert.deepEqual(central.groupReports([r("b", "x"), r("a", "y"), r("c", "x")]).map((g) => [g.offerId, g.reports.map((x) => x.id)]), [["x", ["b", "c"]], ["y", ["a"]]]);
});

test("Organización: la pausa por reportes explica que su aviso llega en la ventana (7:00 a. m. o 5:00 p. m.)", () => {
  assert.match(admin.PAUSED_REASON_NOTES?.REPORTS ?? read("src/api/networkAdminRules.ts"), /el aviso de esta pausa llega en la siguiente ventana \(7:00 a\. m\. o 5:00 p\. m\.\), no en el momento/);
});
