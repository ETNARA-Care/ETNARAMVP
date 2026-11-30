// 29-nov (hogares): impresión del calendario semanal y de la hoja del QR desde iPhone, y aviso en la app de inicio.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("src/styles/tokens.css");
const helper = read("src/features/print/printOnly.ts");
const schedule = read("src/pages/agency/residential/ResidentialSchedulePage.tsx");
const attendance = read("src/pages/agency/residential/ResidentialAttendancePage.tsx");
const guide = read("src/features/residential/ResidentialGuide.tsx");
const es = JSON.parse(read("src/i18n/locales/es/residential.json"));
const en = JSON.parse(read("src/i18n/locales/en/residential.json"));

test("al imprimir solo sale lo marcado: sin menú, encabezado fijo, franja ni avisos; botones fuera", () => {
  assert.match(css, /body\.etnara-print-only \*:not\(:has\(\[data-print-only\]\)\):not\(\[data-print-only\]\):not\(\[data-print-only\] \*\) \{ display: none !important; \}/);
  assert.match(css, /body\.etnara-print-only \[data-print-only\] button, body\.etnara-print-only \[data-print-only\] a\[href\] \{ display: none !important; \}/);
  assert.match(css, /white-space: normal !important; text-overflow: clip !important; overflow-wrap: anywhere;/);
});

test("calendario: siete columnas que se reparten el ancho, en horizontal, sin textos cortados", () => {
  assert.match(css, /\[data-print-schedule\] \[data-testid="schedule-grid"\] \{ display: grid !important; grid-template-columns: repeat\(7, minmax\(0, 1fr\)\) !important;/);
  // La orientación horizontal no es global (auditoría GPT): solo con el calendario abierto.
  assert.doesNotMatch(css, /@page\s*\{[^}]*landscape/);
  assert.match(helper, /style\.textContent = "@media print \{ @page \{ size: landscape; margin: 8mm; \} \}";/);
  assert.match(helper, /return \(\) => style\.remove\(\);/);
  assert.match(schedule, /useLandscapePrint\(\);/);
  assert.doesNotMatch(attendance + guide, /useLandscapePrint/);
  assert.match(schedule, /<div data-print-only data-print-schedule className="contents">/);
  assert.match(schedule, /usePrintOnly\(\);/);
  assert.doesNotMatch(schedule, /onClick=\{\(\) => window\.print\(\)\}/);
});

test("hoja del QR: solo la hoja; en la app de la pantalla de inicio se explica cómo imprimir en lugar de no hacer nada", () => {
  assert.match(attendance, /data-testid="attendance-print" data-print-only/);
  assert.match(helper, /nav\.standalone === true \|\| \(typeof window\.matchMedia === "function" && window\.matchMedia\("\(display-mode: standalone\)"\)\.matches\)/);
  for (const page of [schedule, attendance, guide]) {
    assert.match(page, /printOrExplain\(\(\) => toast\.show\(t\("print\.openInSafari"\), "info"\)\)/);
    assert.doesNotMatch(page, /=> window\.print\(\)/);
  }
  assert.match(es.print.openInSafari, /abre esta página en Safari/);
  assert.ok(en.print.openInSafari);
});
