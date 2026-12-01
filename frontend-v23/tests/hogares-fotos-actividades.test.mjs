// 184 (hogares): foto opcional en las actividades de «Mis residentes», reutilizando lo de agencias.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("src/pages/caregiver/CaregiverResidentsPage.tsx");
const api = read("src/api/activityPhotos.ts");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("solo con ACTIVITY_PHOTOS, con el selector y la preparación existentes; elegibilidad por residente", () => {
  assert.match(page, /const photosOn = useOrgFeature\("ACTIVITY_PHOTOS"\);/);
  assert.match(page, /\{photosOn && <PhotoPicker eligibility=\{photoEligibility\} value=\{photo\} onChange=\{setPhoto\} disabled=\{saving\} \/>\}/);
  assert.match(page, /getResidentPhotoEligibility\(organizationId, resident\.shiftId, resident\.careRecipientId, token\)/);
  assert.match(api, /photo-eligibility\?careRecipientId=\$\{encodeURIComponent\(careRecipientId\)\}/);
  assert.match(page, /if \(navigator\.onLine === false\) \{ setPhotoEligibility\("offline"\); return; \}/);
});

test("la foto se sube con la actividad ya en el servidor; sin conexión no se guarda; sin foto, el registro de siempre", () => {
  assert.match(page, /if \(!photo\) \{\n\s+const outcome = await queue\.submit\(args\);/);
  assert.match(page, /const \{ outcome, eventId \} = await queue\.submitWithEventId\(args\);/);
  assert.match(page, /uploadActivityPhoto\(organizationId, eventId, photo\.blob, photo\.contentType, token\)/);
  for (const cat of [es, en]) assert.ok(cat.activities.queuedNoPhoto && cat.activities.photoSentAdminOnly);
});

test("portal familiar del hogar: la autorización individual para recibir fotos, como en agencias, solo con ACTIVITY_PHOTOS", () => {
  const fam = read("src/pages/family/ResidentialFamilyPages.tsx");
  assert.match(fam, /const photoReceipt = usePhotoReceipt\(state\?\.recipient\?\.organizationId, state\?\.recipient\?\.recipientId, photosOn\);/);
  assert.match(fam, /\{photosOn && <PhotoReceiptCard name=\{familyRecipientName\(r\)\} receipt=\{photoReceipt\.receipt\}/);
});
