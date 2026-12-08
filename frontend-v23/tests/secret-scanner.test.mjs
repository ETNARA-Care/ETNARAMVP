import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findSecrets } from "../scripts/scan-history-secrets.mjs";

// Auditoría 8-dic-2026, punto 10: el análisis de secretos del CI detecta claves reales y no se calla.
const fake = (parts) => parts.join("");
test("detecta claves con forma real", () => {
  assert.deepEqual(findSecrets(fake(["AK", "IA", "Q3EXAMPLEKEY1234"])), ["aws"]);
  assert.deepEqual(findSecrets(fake(["sk", ".eyJ", "a".repeat(30)])), ["mapbox-secret"]);
  assert.deepEqual(findSecrets(fake(["gh", "p_", "a".repeat(36)])), ["github"]);
});
test("no marca variables públicas ni marcadores", () => {
  for (const ok of ["VITE_API_URL=https://etnara-care-backend-staging-production-2a3a.up.railway.app", "pk.eyJ1IjoiZXhhbXBsZSJ9", "AKIAIOSFODNN7EXAMPLE"]) assert.deepEqual(findSecrets(ok), []);
});
test("el workflow corre el análisis con historial completo y la auditoría de dependencias de producción", () => {
  const wf = readFileSync(new URL("../../.github/workflows/security-scan.yml", import.meta.url), "utf8");
  assert.match(wf, /fetch-depth: 0/);
  assert.match(wf, /node scripts\/scan-history-secrets\.mjs/);
  assert.match(wf, /npm audit --omit=dev --audit-level=high/);
  assert.match(wf, /pull_request:/);
});
