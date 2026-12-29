import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// N4 · ETNARA Network en ETNARA Central (backend N1 · 198 · 84aeac1 y 197). Reglas puras ejecutadas tal cual y pruebas de
// código fuente. El comportamiento en navegador se prueba con scripts/n4-capturas (interacción real, datos ficticios).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const r = await import(new URL("../src/api/networkCentralRules.ts", import.meta.url));
const n2 = await import(new URL("../src/api/networkRules.ts", import.meta.url));
const app = read("src/App.tsx");
const api = read("src/api/networkCentral.ts");
const rulesSrc = read("src/api/networkCentralRules.ts");
const pages = read("src/pages/platform/network/NetworkCentralPages.tsx");
const cards = read("src/features/platform/network/OrganizationNetworkCards.tsx");
const ui = read("src/features/platform/network/centralUi.tsx");
const layout = read("src/layouts/PlatformLayout.tsx");
const bell = read("src/features/notifications/NotificationBell.tsx");
const notifications = read("src/api/notifications.ts");
const orgPage = read("src/pages/platform/PlatformOrganizationsPage.tsx");
const client = read("src/api/client.ts");
const all = [api, rulesSrc, pages, cards, ui, read("src/features/platform/network/useCentralLoad.ts")].join("\n");

const offer = (over = {}) => ({ status: "PUBLISHED", pausedReason: null, applications: 0, ...over });
const acts = (o) => r.centralOfferActions(offer(o)).map((a) => a.action);

// ------------------------------------------------------------------------------------------- acciones (§4, 198)
test("PAUSE: publicada, en pausa por IDENTITY/NETWORK_OFF/SUSPENDED, y vencida solo con solicitudes", () => {
  assert.deepEqual(acts({}), ["PAUSE", "CLOSE"]);
  for (const reason of ["IDENTITY", "NETWORK_OFF", "SUSPENDED"]) assert.deepEqual(acts({ status: "PAUSED", pausedReason: reason }), ["PAUSE", "CLOSE"]);
  assert.deepEqual(acts({ status: "EXPIRED", applications: 0 }), ["CLOSE"]);
  const expired = r.centralOfferActions(offer({ status: "EXPIRED", applications: 2 }));
  assert.equal(expired[0].action, "PAUSE");
  assert.match(expired[0].conditional, /aceptada/);
});
test("RESUME: solo retenidas por CENTRAL o REPORTS; explica que puede vencer y que puede rechazarse", () => {
  assert.deepEqual(acts({ status: "PAUSED", pausedReason: "CENTRAL" }), ["RESUME", "CLOSE"]);
  assert.deepEqual(acts({ status: "PAUSED", pausedReason: "REPORTS" }), ["RESUME", "CLOSE"]);
  assert.ok(!acts({ status: "PAUSED", pausedReason: "IDENTITY" }).includes("RESUME"), "una pausa por identidad la reanuda la organización");
  const resume = r.centralOfferActions(offer({ status: "PAUSED", pausedReason: "CENTRAL" }))[0];
  assert.match(resume.effect, /Vencida/);
  assert.match(resume.effect, /no se reabre/);
  assert.match(resume.conditional, /rechazará/);
});
test("CLOSE: abiertas, cubiertas y vencidas; cerrada solo con aviso (la lista no dice quién la cerró)", () => {
  for (const status of ["PUBLISHED", "FILLED", "EXPIRED"]) assert.ok(acts({ status }).includes("CLOSE"));
  const closed = r.centralOfferActions(offer({ status: "CLOSED" }));
  assert.deepEqual(closed.map((a) => a.action), ["CLOSE"]);
  assert.match(closed[0].conditional, /la cerró la organización/);
  assert.ok(closed[0].danger);
  assert.deepEqual(acts({ status: "DRAFT" }), [], "Central no ve borradores");
  assert.deepEqual(acts({ status: "RARO" }), []);
});
test("no hay acciones masivas: cada acción es sobre una oferta", () => {
  assert.doesNotMatch(all, /selectAll|bulk|masiv|Promise\.all\([^)]*centralOfferAction|Promise\.all\([^)]*reviewCentralReport/i);
});

// ------------------------------------------------------------------------------------------- motivos
test("motivo 10–300 tras recortar; A1: se dice que el servidor no lo guarda", () => {
  assert.ok(r.reasonProblem("   corto   "));
  assert.equal(r.reasonProblem("Revisión por reportes"), null);
  assert.ok(r.reasonProblem("x".repeat(301)));
  assert.match(r.OFFER_REASON_NOT_STORED, /no lo guarda/);
  // N5A: según la versión del backend (auditV2), el texto dice que el motivo se guarda o que no se guarda.
  // N5B: con categorías (reasonCodes, que implica 212) su propio texto; si no, como en N5A.
  assert.match(pages, /reasonNote=\{caps\.reasonCodes \? REASON_CODES_NOTE : caps\.auditV2 \? REASON_STORED : OFFER_REASON_NOT_STORED\}/);
  // N5A: solo REASON_STORED afirma que el motivo queda registrado, y solo se usa cuando el backend tiene auditV2.
  assert.doesNotMatch(all.replace(/export const REASON_STORED =[^;]+;/, ""), /(?<!sin )motivo (queda )?(guardado|registrado|conservado)/i, "fuera de REASON_STORED nunca se afirma que se guarda el motivo");
  // Fuera de la lista de importación, cada uso de REASON_STORED va exactamente tras «caps.auditV2 ? ».
  const body = pages.slice(pages.indexOf('} from "@/api/networkCentral";'));
  const uses = [...body.matchAll(/REASON_STORED/g)];
  assert.ok(uses.length >= 3);
  for (const m of uses) assert.match(body.slice(m.index - 20, m.index), /[^.\w]caps\.auditV2 \? $/, "REASON_STORED solo con auditV2");
});

// ------------------------------------------------------------------------------------------- moderación
test("UPHELD cierra la oferta y los demás pendientes; DISMISSED explica republicar o vencer", () => {
  assert.match(r.upheldEffect({ offerTitle: "X", offerStatus: "PUBLISHED", pendingForOffer: 3 }), /otros 2 reportes/);
  assert.match(r.upheldEffect({ offerTitle: "X", offerStatus: "PUBLISHED", pendingForOffer: 1 }), /único reporte/);
  assert.match(r.upheldEffect({ offerTitle: "X", offerStatus: "CLOSED", pendingForOffer: 1 }), /si ya la cerró ETNARA, no cambia/);
  const d = r.dismissedEffect({ offerStatus: "PAUSED" }, 3);
  assert.match(d, /umbral \(3\)/);
  assert.match(d, /Vencida/);
  assert.match(r.dismissedEffect({ offerStatus: "PUBLISHED" }, 3), /La oferta no cambia/);
});
test("reportes agrupados por oferta con los que cuentan para retener", () => {
  const g = r.groupReports([
    { id: "1", offerId: "a", offerTitle: "A", organizationName: "O", offerStatus: "PAUSED", countsForPause: true },
    { id: "2", offerId: "b", offerTitle: "B", organizationName: "O", offerStatus: "PUBLISHED", countsForPause: false },
    { id: "3", offerId: "a", offerTitle: "A", organizationName: "O", offerStatus: "PAUSED", countsForPause: false },
  ]);
  assert.deepEqual(g.map((x) => [x.offerId, x.reports.length, x.countsForPause]), [["a", 2, 1], ["b", 1, 0]]);
});
test("revisión: el cuerpo es solo la decisión (el servidor es estricto; sin motivo hasta A2)", () => {
  // N5A: sin motivo, el cuerpo estricto de 198; con motivo (auditV2), {decision, reason}.
  // N5B: el motivo puede ser texto (212) o categoría con nota (214); sin motivo, el cuerpo estricto de 198.
  assert.match(api, /reason \? \{ decision, \.\.\.reasonBody\(reason\) \} : \{ decision \}/);
  assert.match(api, /typeof r === "string" \? \{ reason: r\.trim\(\) \}/);
});

// ------------------------------------------------------------------------------------------- quien reporta (§5, condición 6)
test("la nota oculta correos, enlaces, usuarios, teléfonos, números largos y nombres presentados", () => {
  const n = r.redactReporterNote("Soy Ana Ruiz, escríbeme a ana.ruiz@correo.com o al 787-555-1234. Mi licencia 1234567. Ver www.x.com y @anaruiz");
  assert.equal(n.redacted, true);
  for (const leak of ["Ana Ruiz", "ana.ruiz@correo.com", "787-555-1234", "1234567", "www.x.com", "@anaruiz"]) assert.ok(!n.text.includes(leak), leak);
  assert.match(n.text, /\[dato oculto\]/);
  assert.deepEqual(r.redactReporterNote("La paga real era mucho menor que la publicada."), { text: "La paga real era mucho menor que la publicada.", redacted: false });
  assert.deepEqual(r.redactReporterNote(null), { text: null, redacted: false });
  assert.ok(!r.redactReporterNote("me llamo María López").text.includes("María"));
});
test("la pantalla de reportes nunca pide ni muestra quién reportó, y solo da el día (sin hora)", () => {
  assert.doesNotMatch(all, /reporterUserId|reporter_user|reportedBy|reporterEmail|reporterName|reporterId/i);
  assert.match(pages, /redactReporterNote\(r\.note\)/);
  assert.match(pages, /formatReportDay\(r\.createdAt\)/);
  assert.doesNotMatch(pages, /formatInstant\(r\.createdAt\)|formatMoment\(r\.createdAt\)/);
  assert.match(r.NOTE_WARNING, /No lo copies ni lo compartas/);
  assert.doesNotMatch(pages, /clipboard|navigator\.share/);
});

// ------------------------------------------------------------------------------------------- identidad
test("identidad: obligatorias, emisor, últimos 4 y vencimiento; sin reloj del dispositivo", () => {
  const ok = [{ type: "MERCHANT_REGISTRY", issuer: "Hacienda", refLast4: "12AB", expiresOn: "" }, { type: "REPRESENTATIVE_ID", issuer: "DTOP", refLast4: "", expiresOn: "" }];
  assert.deepEqual(r.identityProblems(ok, "2028-01-31"), []);
  assert.ok(r.identityProblems(ok, "").some((p) => /vencer/.test(p)));
  assert.ok(r.identityProblems([ok[0]], "2028-01-31").some((p) => /representante/.test(p)));
  assert.ok(r.identityProblems([ok[1]], "2028-01-31").some((p) => /Comerciante/.test(p)));
  assert.ok(r.identityProblems([{ ...ok[0], refLast4: "12345" }, ok[1]], "2028-01-31").some((p) => /últimos 4/.test(p)));
  assert.ok(r.identityProblems([{ ...ok[0], issuer: "H" }, ok[1]], "2028-01-31").some((p) => /emite/.test(p)));
  assert.ok(r.identityProblems(Array(7).fill(ok[0]), "2028-01-31").some((p) => /entre 1 y 6/.test(p)));
  assert.deepEqual(r.identityProblems([{ ...ok[0], expiresOn: "2027-05-01" }, ok[1]], ""), [], "basta el vencimiento de una evidencia");
  assert.doesNotMatch(rulesSrc.slice(rulesSrc.indexOf("export function identityProblems"), rulesSrc.indexOf("export function identityPayload")), /Date\.now|new Date\(/);
  assert.deepEqual(r.identityPayload(ok, ""), { evidence: [{ type: "MERCHANT_REGISTRY", issuer: "Hacienda", refLast4: "12AB", expiresOn: null }, { type: "REPRESENTATIVE_ID", issuer: "DTOP", refLast4: null, expiresOn: null }], expiresOn: null });
  assert.equal(r.currentIdentity([{ current: false }, { current: true, id: "b" }]).id, "b");
});
test("identidad: sin archivos ni copias; independiente sin Network", () => {
  assert.doesNotMatch(cards, /type="file"|FormData|upload/i);
  assert.match(cards, /independent_provider/);
  assert.match(cards, /no es una garantía/);
});

// ------------------------------------------------------------------------------------------- productos (condición 2)
test("productos: solo lectura, sin PUT ni interruptor de compilación", () => {
  assert.doesNotMatch(all, /\/products`[^;]*put|apiClient\.put<[^>]*>\(`\$\{org\(/);
  assert.doesNotMatch(api, /setOrganizationProducts|putOrganizationProducts|updateProducts/);
  assert.doesNotMatch(all, /import\.meta\.env/);
  assert.match(cards, /Solo lectura/);
  const puts = [...api.matchAll(/apiClient\.put<[^>]*>\("([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(puts, ["/platform/network/settings"]);
});

// ------------------------------------------------------------------------------------------- SHIFT_BOARD (condición 3)
test("el interruptor SHIFT_BOARD no se presenta como protección", () => {
  assert.match(r.SWITCH_NOTICE, /no dependen del interruptor/);
  assert.match(r.SWITCH_NOTICE, /no es una protección/);
  assert.match(pages, /<Notice testId="switch-notice">\{SWITCH_NOTICE\}<\/Notice>/);
  assert.doesNotMatch(all, /['"]SHIFT_BOARD['"]|isNetworkEnabled|featureEnabled\(/);
});

// ------------------------------------------------------------------------------------------- indicadores (condición 5)
test("indicadores: parciales y «200 o más» cuando la lista llega a 200; nunca se extrapola", () => {
  const offers = Array.from({ length: 200 }, (_, i) => ({ id: String(i), organizationId: `o${i % 3}`, status: i % 2 ? "PUBLISHED" : "PAUSED", pausedReason: i % 2 ? null : "REPORTS", applications: 1 }));
  const ind = r.centralIndicators(offers, [{ offerId: "1", reason: "ASKS_FOR_MONEY", countsForPause: true }]);
  assert.equal(ind.offersCut, true);
  assert.equal(ind.totalOffers.text, "200 o más");
  assert.equal(ind.byStatus[0].text, "al menos 100");
  assert.equal(ind.byStatus[0].partial, true);
  assert.equal(ind.pendingReports.text, "1");
  assert.equal(ind.pendingReports.partial, false);
  assert.equal(ind.pausedBy[0].label, "Retenida por reportes");
  const small = r.centralIndicators([offers[1]], []);
  assert.equal(small.totalOffers.text, "1");
  assert.equal(small.offersCut, false);
  assert.match(pages, /Parcial: lista truncada/);
  assert.match(ui, /ampliación A6/);
});

// ------------------------------------------------------------------------------------------- auditoría (condición 7)
test("auditoría: solo lo legible y los huecos A1, A2, A3 y A8 declarados", () => {
  for (const id of ["A1", "A2", "A3", "A8"]) assert.match(pages, new RegExp(`id: "${id}"`));
  assert.doesNotMatch(all, /network_events|\/platform\/network\/events/i); // N5A: la auditoría se lee por /platform/network/audit (212)
  assert.match(pages, /Nada de esta pantalla se reconstruye/);
});

// ------------------------------------------------------------------------------------------- rutas, permisos y avisos
test("solo las rutas de 198 y la lectura de 197; nada para uso sin conexión", () => {
  const paths = [...api.matchAll(/\/platform\/[\w\-/:]*/g)].map((m) => m[0]).filter((p) => p !== "/platform/");
  assert.ok(paths.length >= 6);
  // N5B (A5): más la lista de identidades por vencer, solo de lectura.
  for (const p of paths) assert.match(p, /^\/platform\/(network\/(settings|offers|flags|audit|identity-expiring)|organizations\/)/, p);
  assert.match(api, /network-identity`/);
  assert.match(api, /network-identity\/revoke`/);
  assert.doesNotMatch(client.match(/OFFLINE_READABLE=([^;]+);/)[1], /platform/);
  assert.doesNotMatch(all, /localStorage|sessionStorage|indexedDB/);
});
test("la sección vive dentro de PlatformGuard y en la navegación de Central", () => {
  assert.match(app, /<Route path="\/platform" element=\{<PlatformGuard><PlatformLayout\/><\/PlatformGuard>\}>.*<Route path="network" element=\{<NetworkCentralLayout\/>\}>/);
  assert.match(layout, /to: "\/platform\/network"/);
  // N5E: cinco columnas al ancho de su etiqueta (mínimo 44 px), ya no iguales; siguen siendo las cinco entradas de NAV.
  assert.match(layout, /repeat\(\$\{NAV\.length\}, minmax\(2\.75rem, auto\)\)/);
  assert.equal((layout.match(/\{ to: "\/platform/g) ?? []).length, 5);
  assert.match(orgPage, /<OrganizationProductsCard organizationId=\{selectedOrg\.id\}\/>/);
  assert.match(orgPage, /<OrganizationNetworkIdentityCard /);
});
test("aviso NETWORK_REPORT_PENDING: texto propio y abre los reportes de la oferta", () => {
  assert.equal(r.networkCentralNoticeTarget("network_offer", "abc"), "/platform/network/reportes?oferta=abc");
  assert.equal(r.networkCentralNoticeTarget(null, null), "/platform/network/reportes");
  assert.equal(r.isNetworkCentralNotice("NETWORK_REPORT_PENDING"), true);
  assert.doesNotMatch(r.NETWORK_CENTRAL_SUMMARIES.NETWORK_REPORT_PENDING, /reportó|quién/);
  assert.match(bell, /isNetworkCentralNotice\(type\)\) \{ navigate\(networkCentralNoticeTarget\(entityType, entityId, type\)\)/);
  assert.match(notifications, /NETWORK_CENTRAL_SUMMARIES\[n\.type\]/);
});
test("errores: códigos de 198 con texto propio; 404 = N1 no disponible (no «apagado»)", () => {
  assert.match(r.centralErrorMessage({ status: 400, code: "NETWORK_ACTION_INVALID" }), /estado real/);
  assert.match(r.centralErrorMessage({ status: 404 }), /no está disponible en este servidor/);
  assert.equal(r.loadProblemOf({ status: 404 }), "unavailable");
  assert.equal(r.loadProblemOf({ status: 403 }), "forbidden");
  assert.equal(r.loadProblemOf({ status: 0 }), "offline");
  assert.match(r.centralErrorMessage({ status: 0 }), /No se cambió nada/);
});
test("etiquetas compartidas con N2 y N3 (motivos de reporte)", () => {
  assert.equal(r.reportReasonLabel("ASKS_FOR_MONEY"), n2.REPORT_REASONS.find((x) => x.value === "ASKS_FOR_MONEY").label);
  assert.equal(r.offerStatusLabel("FILLED"), "Cubierta");
  assert.equal(r.formatDay("2027-03-01"), new Intl.DateTimeFormat("es-PR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 2, 1))));
});
test("límites: rangos de settingsSchema y efectos honestos", () => {
  assert.deepEqual(r.settingsProblems({ maxActiveOffersPerOrg: "30", maxActiveApplicationsPerCaregiver: "20", reportPauseThreshold: "3" }), []);
  assert.equal(r.settingsProblems({ maxActiveOffersPerOrg: "0", maxActiveApplicationsPerCaregiver: "201", reportPauseThreshold: "2.5" }).length, 3);
  assert.deepEqual(r.settingsPayload({ maxActiveOffersPerOrg: "30", maxActiveApplicationsPerCaregiver: "20", reportPauseThreshold: "3" }), { maxActiveOffersPerOrg: 30, maxActiveApplicationsPerCaregiver: 20, reportPauseThreshold: 3 });
  assert.match(r.SETTINGS_RANGES.reportPauseThreshold.help, /no retiene ofertas por sí solo/);
  assert.match(r.SETTINGS_RANGES.maxActiveOffersPerOrg.help, /no cierra ni pausa/);
});
test("sin datos ficticios en src", () => {
  assert.doesNotMatch(all, /N4_FICTICIO|Ficticia|example\.invalid/);
});

// ------------------------------------------------------------------------------------------- R2 de N4: correcciones
test("R2-1: la nota no se altera sin datos (minúsculas, fechas) y sí oculta firmas con «:»", () => {
  const same = (t) => assert.equal(r.redactReporterNote(t).text, t, t);
  same("Soy enfermera y no me pagaron");
  same("Soy la que trabajó el turno del 3 de marzo");
  same("El turno era el 2026-12-01 y no apareció nadie");
  for (const t of ["Firmado: José Rivera", "Mi nombre: Carmen Ortiz", "Atentamente, Nilda Ficticia", "Saludos, Ana"]) {
    const n = r.redactReporterNote(t);
    assert.equal(n.redacted, true, t);
    assert.ok(!/José|Rivera|Carmen|Ortiz|Nilda|Ana$/.test(n.text), n.text);
  }
});
test("R2-3/4/5/11: diálogo bloqueado tras un rechazo; sin sesión nunca se da por hecho; 404 de recurso ≠ N1 ausente; UUID", () => {
  assert.deepEqual(r.STALE_CODES, ["NETWORK_ACTION_INVALID", "NETWORK_REPORT_ALREADY_REVIEWED", "NETWORK_IDENTITY_NOT_FOUND", "NETWORK_SETTINGS_CHANGED"]);
  assert.match(ui, /disabled=\{stale\}/);
  assert.equal(r.NO_SESSION.status, 401);
  assert.doesNotMatch(all, /if \(!token(?: \|\| ![a-z]+)?\) return;/);
  assert.equal(r.loadProblemOf({ status: 404, code: "ORGANIZATION_NOT_FOUND" }), "notfound");
  assert.equal(r.loadProblemOf({ status: 404, code: "NOT_FOUND" }), "unavailable");
  assert.equal(r.loadProblemOf({ status: 404 }), "unavailable");
  assert.equal(r.centralErrorMessage({ status: 404, code: "ORGANIZATION_NOT_FOUND" }), "No encontramos esta organización.");
  assert.equal(r.validUuid("abc"), null);
  assert.equal(r.validUuid("00000000-0000-4000-8000-000000000010"), "00000000-0000-4000-8000-000000000010");
});
test("R2-2/6/7/8/9/10: límites sin pisar cambios ajenos, historiales marcados, conteo del servidor, textos y botones", () => {
  assert.match(pages, /fresh\.updatedAt !== data\.updatedAt/);
  assert.match(cards, /últimos 50; puede haber más/);
  assert.match(cards, /últimas 20 verificaciones; puede haber más/);
  assert.match(pages, /g\.reports\[0\]\.pendingForOffer/);
  assert.match(pages, /r\.offerStatus === "CLOSED" \? "Mantener" : "Mantener \(cierra la oferta\)"/);
  assert.match(r.STORED_STATE_NOTICE, /no vence ofertas/);
  assert.doesNotMatch(pages, /role="tab"|role="tablist"/);
  assert.match(pages, /aria-pressed=\{t\.id === status\}/);
});
test("R2 (re-revisión): nombres con apóstrofo, tratamiento, partículas y en mayúsculas; sesión terminada; límites al guardar", () => {
  const hide = (t, ...leaks) => { const x = r.redactReporterNote(t).text; for (const l of leaks) assert.ok(!x.includes(l), `${t} → ${x}`); return x; };
  hide("Soy O'Neill", "Neill");
  hide("Soy la Sra. Rivera y me pidieron dinero", "Rivera");
  hide("Me llamo Ana María De Jesús Rivera, gracias", "Ana", "Jesús", "Rivera");
  hide("SOY ANA PEREZ", "ANA", "PEREZ");
  assert.equal(hide("Mi nombre es Ángel Núñez.", "Ángel", "Núñez"), "Mi nombre es [dato oculto].");
  assert.equal(r.redactReporterNote("Soy enfermera y no me pagaron").redacted, false);
  assert.equal(r.NO_SESSION.code, "SESSION_REQUIRED");
  assert.match(r.centralErrorMessage(r.NO_SESSION), /sesión terminó/);
  assert.ok(r.STALE_CODES.includes("NETWORK_SETTINGS_CHANGED"));
  assert.match(pages, /const fresh = await getCentralSettings\(token\);\n\s+if \(changedSince\(fresh\)\)/);
  assert.doesNotMatch(pages, /setForm\(null\);\n\s+await reload\(\);\n\s+return;/);
});
test("R2 (tercera vuelta): la redacción no cruza el final de la frase ni se lleva a terceros; partículas encadenadas; fusión al guardar", () => {
  const red = (t) => r.redactReporterNote(t).text;
  assert.equal(red("Soy Ana. Trabajé allí el lunes."), "Soy [dato oculto]. Trabajé allí el lunes.");
  assert.equal(red("Saludos, Ana López. Gracias"), "Saludos, [dato oculto]. Gracias");
  assert.equal(red("Soy Ana y Pedro me contrató"), "Soy [dato oculto] y Pedro me contrató");
  assert.equal(red("Me llamo Ana de la Cruz y trabajé"), "Me llamo [dato oculto] y trabajé");
  assert.equal(red("Soy la Sra. Rivera, cuidadora"), "Soy la [dato oculto], cuidadora");
  assert.equal(red("Soy de Ponce"), "Soy de Ponce");
  assert.match(pages, /setForm\(mergeFresh\(fresh\)\);\n\s+void reload\(\);\n\s+throw \{ status: 409, code: "NETWORK_SETTINGS_CHANGED" \}/);
});
