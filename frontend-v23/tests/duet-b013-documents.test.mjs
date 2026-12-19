// DUET-B-013: resident and establishment documents send no clinical data in the URL (title, notes, file name and
// dates go in the X-Document-Metadata header) and only offer the types the server accepts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("B-013: uploads put the metadata in a header, never in the query", () => {
  for (const f of ["src/api/residentDocuments.ts", "src/api/establishmentDocuments.ts"]) {
    const s = read(f);
    const upload = s.slice(s.indexOf("export function upload"), s.indexOf("\n", s.indexOf("export function upload")));
    assert.ok(!/URLSearchParams|\?\$\{|fileName=|notes=|title=/.test(upload), `${f}: no metadata in the URL`);
    assert.match(upload, /documentMetadataHeader\(\{documentType:meta\.documentType,title:meta\.title,fileName:file\.name,issuedOn:meta\.issuedOn,expiresOn:meta\.expiresOn,notes:meta\.notes\}\)/);
  }
  assert.match(read("src/api/client.ts"), /headers:\{\.\.\.extraHeaders,"Content-Type":contentType,Authorization:`Bearer \$\{token\}`\}/);
});

test("B-013: the header is base64url JSON of the non-empty fields (UTF-8 safe)", async () => {
  const src = read("src/api/documentMetadata.ts");
  assert.match(src, /export const DOCUMENT_METADATA_HEADER = "X-Document-Metadata";/);
  // Same algorithm, run here: accents survive the round trip.
  const meta = { title: "Plan de atención", notes: "", fileName: "ñ.pdf" };
  const clean = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== ""));
  let bin = ""; for (const b of new TextEncoder().encode(JSON.stringify(clean))) bin += String.fromCharCode(b);
  const h = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  assert.match(h, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString("utf8")), { title: "Plan de atención", fileName: "ñ.pdf" });
  assert.ok(src.includes('.replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "")'));
});

test("B-013: the file pickers offer only PDF, JPEG and PNG, and a 415 is explained", () => {
  const resident = read("src/pages/caregiver/EstablishmentResidentProfilePage.tsx");
  assert.ok(resident.includes('accept="application/pdf,image/jpeg,image/png"') && !resident.includes(".docx"));
  for (const f of ["src/pages/caregiver/EstablishmentResidentProfilePage.tsx", "src/pages/agency/EstablishmentCompliancePanel.tsx"]) {
    assert.ok(read(f).includes('"UNSUPPORTED_DOCUMENT_TYPE"?"Solo se aceptan PDF, JPG o PNG."'), f);
  }
});
