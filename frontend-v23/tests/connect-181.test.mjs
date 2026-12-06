import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// 181 (28-nov-2026): vínculo con ETNARA Connect. Solo la administración, nunca hogares; el código no se guarda en el
// navegador; con la integración apagada (404) la tarjeta no aparece; desvincular pide confirmación.
test("181: the Connect card: members open Connect, only admins link or unlink; hidden for homes and when off", () => {
  const page = read("src/pages/agency/AgencyOrganizationSettingsPage.tsx");
  assert.match(page, /\{organizationId && !residential && <ConnectLinkCard organizationId=\{organizationId\} isAdmin=\{isOrgAdmin\} \/>\}/);
  const card = read("src/features/connect/ConnectLinkCard.tsx");
  assert.match(card, /status === 404 \? "hidden"/);
  assert.match(card, /if \(state === "hidden"\) return null;/);
  assert.doesNotMatch(card, /localStorage|sessionStorage|indexedDB/i);
  assert.match(card, /title="¿Desvincular ETNARA Connect\?"/);
  assert.match(card, /\{isAdmin && <Button variant="ghost" disabled=\{busy\} onClick=\{\(\) => setConfirmUnlink\(true\)\}>Desvincular<\/Button>\}/);
  // C-1: solo se navega a la dirección /care/entrar#a=… que devuelve el servidor.
  assert.match(card, /\/care\\\/entrar#a=/);
});

test("181: the API client only uses the 181 organization routes (never the service-to-service ones)", () => {
  const api = read("src/api/connect.ts");
  for (const r of ["/connect`", "/connect/link-code`", "/connect/unlink`", "/connect/login`"]) assert.ok(api.includes(r), r);
  assert.doesNotMatch(api, /integrations\/connect/);
});

// 182 (C-4): servicios desde Connect. Solo administración o supervisión; sin duplicados (si la familia ya tiene una
// persona atendida enlazada, solo se ofrece esa); rechazar exige motivo; oculto con 403/404.
test("182: the Connect transfers panel offers the linked recipient first and requires a reason to reject", () => {
  const page = read("src/pages/agency/AgencyOrganizationSettingsPage.tsx");
  assert.match(page, /\(isOrgAdmin \|\| roles\.includes\("SUPERVISOR"\)\) && <ConnectTransfersPanel organizationId=\{organizationId\} \/>/);
  const panel = read("src/features/connect/ConnectTransfersPanel.tsx");
  assert.match(panel, /t\.linkedRecipient\s*\n?\s*\? <Button/);
  assert.match(panel, /\(motivo\[t\.id\] \?\? ""\)\.trim\(\)\.length < 3/);
  assert.match(panel, /s === 404 \|\| s === 403 \? "hidden"/);
  assert.doesNotMatch(panel, /localStorage|sessionStorage/);
});

// 183 (C-5): plan ETNARA. Solo la administración abre el pago; solo se navega a checkout.stripe.com; oculto con 404.
test("183: the ETNARA plan card is test-mode only, admin-only for checkout and hidden when Stripe is off", () => {
  const card = read("src/features/saas/SaasPlanCard.tsx");
  assert.match(card, /status === 404 \? "hidden"/);
  assert.match(card, /\{isAdmin && s\.plans\.filter\(\(p\) => p\.available[ &)]/);
  assert.match(card, /url\.startsWith\("https:\/\/checkout\.stripe\.com\/"\)/);
  assert.match(card, /modo de prueba/);
});

// 29-nov (lanzamiento de Connect): con los 30 días gratuitos de Connect aún sin empezar, la tarjeta no ofrece Premium
// (ni pasar a Premium ni comprarlo) y lo explica; los planes de Care siguen igual.
test("183: Premium is not offered while Connect's 30 free days have not started; Care plans unchanged", () => {
  const api = read("src/api/saas.ts");
  assert.match(api, /connectFreePending\?: boolean;/);
  const card = read("src/features/saas/SaasPlanCard.tsx");
  assert.match(card, /!s\.pendingPremiumAt && !s\.connectFreePending && s\.plans\.some\(\(p\) => p\.code === "premium" && p\.available\)/);
  assert.match(card, /s\.plans\.filter\(\(p\) => p\.available && !\(p\.code === "premium" && s\.connectFreePending\)\)/);
  assert.match(card, /data-testid="premium-espera-connect"/);
  assert.match(card, /no pagas Connect antes de tiempo/);
});
