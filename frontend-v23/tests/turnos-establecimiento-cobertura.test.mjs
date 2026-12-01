import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// 30-nov · Pruebas físicas de TestA: «Turnos» mostraba «Error del servidor» y vaciaba la lista cuando había un turno
// del establecimiento sin asignar (sin residente): el portal pedía sus ofertas de cobertura, el backend respondía 404
// y ese fallo secundario descartaba todos los turnos ya cargados.
const page = readFileSync(new URL("../src/pages/agency/AgencyShiftsPage.tsx", import.meta.url), "utf8");

test("las ofertas de cobertura solo aplican a turnos sin asignar con residente", () => {
  assert.match(page, /function coverageOffersApply\(shift: Pick<Shift, "status" \| "care_recipient_id">\): boolean \{\n\s+return shift\.status === "unassigned" && Boolean\(shift\.care_recipient_id\);/);
});

test("la carga y el refresco cada 30 s no piden ofertas para turnos del establecimiento", () => {
  assert.match(page, /operationalShiftRows\.filter\(coverageOffersApply\)\.map/);
  assert.match(page, /shifts\.filter\(coverageOffersApply\)\.map/);
  assert.doesNotMatch(page, /filter\(\(shift\) => shift\.status === "unassigned"\)\.map\(async \(shift\) => \[/);
});

test("un fallo de las ofertas (solicitud secundaria) nunca vacía la lista de turnos", () => {
  assert.match(page, /await listShiftCoverageOffers\(organizationId, shift\.id, token\)\.catch\(\(\) => \[\] as ShiftCoverageOffer\[\]\)/);
  // Los turnos se guardan antes de pedir las ofertas.
  assert.ok(page.indexOf("setShifts(operationalShiftRows);") < page.indexOf("operationalShiftRows.filter(coverageOffersApply)"));
});

test("«Ofrecer turno» no aparece en turnos del establecimiento; «Asignar cuidador» sigue para todo turno sin asignar", () => {
  assert.match(page, /\{coverageOffersApply\(shift\) && !assignment && canStartCoverage && <Button/);
  assert.match(page, /\{shift\.status === "unassigned" && !assignment && <Button size="md"[^\n]*>Asignar cuidador<\/Button>\}/);
});
