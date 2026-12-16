// N5E · L5 — detalles residuales de N5D.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const lum = (h) => { const c = [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("barra inferior de Central: columnas al ancho de su etiqueta con mínimo de 44 px (no se corta «Contratos» a 320 px)", () => {
  const s = read("src/layouts/PlatformLayout.tsx");
  assert.match(s, /gridTemplateColumns: `repeat\(\$\{NAV\.length\}, minmax\(2\.75rem, auto\)\)`/);
  assert.doesNotMatch(s, /grid w-full max-w-\[30rem\] grid-cols-5/);
});

test("barra inferior de los portales: más espacio para las etiquetas en teléfonos de 360 px o menos", () => {
  const s = read("src/layouts/PortalBottomNav.tsx");
  assert.match(s, /px-2 min-\[361px\]:px-3/);
  assert.match(s, /p-1 min-\[361px\]:p-1\.5/);
});

test("Administración: el secundario se distingue del atenuado (≥ 1,5 puntos de contraste sobre blanco) y ambos ≥ 4,5:1", () => {
  const css = read("src/styles/admin-theme.css");
  const v = (name) => css.match(new RegExp(`--color-${name}: (#[0-9A-Fa-f]{6})`))[1];
  const sec = v("slate-600"), mut = v("slate-500");
  assert.ok(ratio(sec, "#FFFFFF") - ratio(mut, "#FFFFFF") >= 1.5, `${sec} ${ratio(sec, "#FFFFFF").toFixed(2)} vs ${mut} ${ratio(mut, "#FFFFFF").toFixed(2)}`);
  for (const bg of ["#FFFFFF", v("ivory-50"), v("ivory-100"), v("ivory-200")]) assert.ok(ratio(mut, bg) >= 4.5 && ratio(sec, bg) >= 4.5, bg);
});
