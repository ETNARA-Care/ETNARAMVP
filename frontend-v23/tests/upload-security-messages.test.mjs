import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Auditoría de seguridad 8-dic-2026 (punto 12, ETNARA-Backend #321): el servidor decide el tipo por el contenido.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const errors = read("src/api/uploadErrors.ts");

test("cada código de rechazo del servidor tiene un mensaje claro", () => {
  for (const code of ["UPLOAD_TYPE_NOT_ALLOWED", "UPLOAD_TYPE_MISMATCH", "UPLOAD_FILE_EMPTY", "UPLOAD_FILE_TOO_LARGE", "FILE_TOO_LARGE",
    "UPLOAD_FILE_UNREADABLE", "UPLOAD_IMAGE_TOO_SMALL", "UPLOAD_PDF_ENCRYPTED", "UPLOAD_PDF_ACTIVE_CONTENT", "UPLOAD_PDF_MALFORMED",
    "UPLOAD_COMPRESSION_LIMIT", "UPLOAD_DOCX_MALFORMED", "UPLOAD_DOCX_ACTIVE_CONTENT", "UPLOAD_BUSY"]) {
    assert.match(errors, new RegExp(`\\b${code}: "[^"]{10,}"`), code);
  }
  assert.match(errors, /return \(code && MESSAGES\[code\]\) \|\| fallback;/);
});

test("documentos de residentes: ya no ofrece Word antiguo (.doc), sí PDF, imágenes y .docx", () => {
  const page = read("src/pages/caregiver/EstablishmentResidentProfilePage.tsx");
  assert.match(page, /accept="application\/pdf,image\/\*,\.docx"/);
  assert.doesNotMatch(page, /\.doc,/);
});

test("las pantallas de subida muestran el motivo del rechazo", () => {
  for (const f of ["src/pages/caregiver/EstablishmentResidentProfilePage.tsx", "src/pages/agency/EstablishmentCompliancePanel.tsx",
    "src/pages/caregiver/CaregiverSupportPages.tsx", "src/pages/agency/practice/PracticeDocumentsPage.tsx", "src/pages/agency/AgencyWorkerProfilePage.tsx"]) {
    assert.match(read(f), /uploadErrorMessage\(error, ?"?`?No pudimos/, f);
  }
});
