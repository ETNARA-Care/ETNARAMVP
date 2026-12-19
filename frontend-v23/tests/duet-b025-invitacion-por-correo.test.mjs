// DUET-B-025: la invitación de acceso de familia o cuidador solo llega al correo invitado. La persona que invita
// nunca ve ni copia el enlace de activación (el servidor ya no lo devuelve).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panel = readFileSync(new URL("../src/pages/agency/AccessInvitationPanel.tsx", import.meta.url), "utf8");
const api = readFileSync(new URL("../src/api/accessInvitations.ts", import.meta.url), "utf8");

test("el panel no construye, muestra ni copia un enlace de activación", () => {
  for (const forbidden of ["buildActivationLink", "#token=", "result.token", "secureLink", "clipboard", "Copiar enlace"]) {
    assert.ok(!panel.includes(forbidden), forbidden);
  }
});

test("crear y reenviar informan del envío por correo, también cuando falla", () => {
  assert.match(api, /delivery: InvitationDelivery/);
  assert.ok(!/invitation: AccessInvitation; token: string/.test(api), "la API ya no espera el token");
  assert.equal((panel.match(/result\.delivery === "sent"/g) ?? []).length, 2);
  assert.match(panel, /no pudimos enviar el correo/);
});

test("la lista muestra quién creó cada acceso", () => {
  assert.match(api, /invited_by_email\?: string \| null/);
  assert.match(panel, /Creada por \{invitation\.invited_by_email\}/);
});
