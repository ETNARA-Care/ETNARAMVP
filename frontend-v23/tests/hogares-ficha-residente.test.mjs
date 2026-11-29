// 29-nov (hogares): ficha del residente con establecimiento y habitación por nombre, ubicación desde la ficha.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const profile = read("src/pages/agency/AgencyResidentProfilePage.tsx");
const card = read("src/features/residential/ResidentialPlacementCard.tsx");
const est = read("src/pages/agency/residential/ResidentialEstablishmentPage.tsx");
const residents = read("src/pages/agency/AgencySupportPages.tsx");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("solo en hogares: tarjeta de establecimiento y habitación en lugar de la dirección del servicio y del turno por residente", () => {
  assert.match(profile, /const residential = isResidentialOrganization\(activeOrganization\);/);
  assert.match(profile, /\{!residential && <ProfileField label="Habitación" value=\{resident\.room_id \|\| "No asignada"\} \/>\}/);
  assert.match(profile, /\(residential\s*\n\s*\? <ResidentialPlacementCard [^\n]*\/>\s*\n\s*: <ServiceLocationSection/);
  assert.match(profile, /\{!residential && <Card>\s*\n\s*<div className="flex items-center gap-2 mb-4"><CalendarRange/);
});

test("la tarjeta muestra nombres (nunca el identificador) y reutiliza la ubicación, la capacidad y el historial de la 171", () => {
  assert.match(card, /roomLabel: u\.isGeneral \? r\.name : `\$\{u\.name\} · \$\{r\.name\}`/);
  assert.doesNotMatch(card, /room_id/);
  assert.match(card, /residentialApi\.placeResident\(organizationId, recipientId, body, token\)/);
  assert.match(card, /r\.placement\.overCapacity \? t\("establishments\.toasts\.placedOver"\)/);
  assert.match(card, /<HistoryDialog organizationId=\{organizationId\} person=\{person\}/);
  assert.match(card, /currentEstablishmentId=\{placement\?\.establishmentId \?\? null\}/);
  assert.match(est, /export function PlaceDialog\(/);
  assert.match(est, /const transfer = currentEstablishmentId !== null && target !== currentEstablishmentId;/);
  for (const cat of [es, en]) for (const k of ["title", "establishment", "room", "none", "noRoom", "notPlaced", "place", "change", "history", "noEstablishments"]) assert.ok(cat.residentPlacement[k], k);
});

test("al añadir un residente en un hogar se abre su ficha para ubicarlo; en agencias, como siempre", () => {
  assert.match(residents, /if \(isResidentialOrganization\(activeOrganization\)\) \{[\s\S]*navigate\(`\/agency\/residents\/\$\{created\.id\}`\);/);
  assert.match(residents, /toast\.show\("Residente añadido correctamente\.", "success"\);/);
});

test("un fallo al consultar establecimientos se muestra como error con reintento, nunca como «sin ubicar»", () => {
  assert.match(card, /\} catch \(e\) \{ setLoadError\(residentialErrorMessage\(e\)\); \}/);
  assert.doesNotMatch(card, /catch \{ setPlacement\(null\)/);
  assert.match(card, /\{loadError \? \(/);
  assert.match(card, /onClick=\{\(\) => void load\(\)\}>\{t\("residentPlacement\.retry"\)\}/);
  for (const cat of [es, en]) for (const k of ["loadError", "retry"]) assert.ok(cat.residentPlacement[k], k);
});
