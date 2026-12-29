import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// N2 · ETNARA Network — portal de la cuidadora (backend N1 · 198 · 84aeac1). Reglas puras ejecutadas tal cual + pruebas
// estáticas de fuente para los requisitos aprobados. Nada aquí enciende interruptores ni llama al servidor.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rules = await import(new URL("../src/api/networkRules.ts", import.meta.url));
const app = read("src/App.tsx");
const api = read("src/api/network.ts");
const rulesSrc = read("src/api/networkRules.ts");
const pages = read("src/pages/professional/NetworkPages.tsx");
const professional = read("src/pages/professional/ProfessionalPages.tsx");
const bell = read("src/features/notifications/NotificationBell.tsx");
const notifications = read("src/api/notifications.ts");

const app0 = (over = {}) => ({ status: "SUBMITTED", offerActionable: true, offerPaused: false, joinConsent: false, sharePhone: false, shareEmail: false, careAndNetwork: true, ...over });

// ------------------------------------------------------------------------------------------- título y remuneración
test("«Ofertas de trabajo» es el título principal de la lista y la pestaña lleva a /profesional/ofertas", () => {
  assert.match(pages, /<PageTitle title="Ofertas de trabajo"/);
  assert.match(professional, /\{ to: "\/profesional\/ofertas", label: "Ofertas", icon: Briefcase \}/);
  assert.match(professional, /data-testid="home-offers-link"/);
  assert.doesNotMatch(professional, /ETNARA Turnos Disponibles/);
});

test("la paga siempre dice «por hora» o «por turno» y el total estimado se aclara", () => {
  assert.equal(rules.payLabel({ payType: "HOURLY", payAmountCents: 1800 }), "$18.00 por hora");
  assert.equal(rules.payLabel({ payType: "PER_SHIFT", payAmountCents: 14000 }), "$140.00 por turno");
  assert.equal(rules.estimateLabel({ payType: "HOURLY", estimatedTotalCents: 14400 }), "Total estimado del turno: $144.00");
  assert.equal(rules.estimateLabel({ payType: "PER_SHIFT", estimatedTotalCents: 14000 }), "Total del turno: $140.00");
  assert.equal(rules.estimateLabel({ payType: "HOURLY", estimatedTotalCents: null }), null);
  assert.match(rules.REMUNERATION_NOTICE, /ETNARA no es tu empleador ni garantiza la paga/);
  assert.match(pages, /data-testid="pay-notice">\{REMUNERATION_NOTICE\}/);
  // Lista, detalle, solicitar y Mis solicitudes muestran el mismo bloque de paga.
  assert.ok((pages.match(/<PayBlock offer=/g) ?? []).length >= 4);
});

// ------------------------------------------------------------------------------------------- privacidad
test("ninguna dirección: la oferta solo trae municipio y la pantalla lo dice", () => {
  const offerType = rulesSrc.slice(rulesSrc.indexOf("export interface NetworkOffer"), rulesSrc.indexOf("/** Fila de `app_network_cg_applications`"));
  assert.match(offerType, /municipality: string;/);
  assert.doesNotMatch(offerType + rulesSrc.slice(rulesSrc.indexOf("export interface NetworkApplication")), /address|direccion|street|latitude|longitude|zip/i);
  assert.doesNotMatch(pages, /\.(address|streetAddress|latitude|longitude)\b/);
  assert.match(pages, /data-testid="address-notice">Solo se muestra el municipio/);
  // El reporte es anónimo para la organización y el teléfono/correo solo salen si la cuidadora los marca al aceptar.
  assert.match(pages, /La organización no sabrá quién la reportó/);
  assert.doesNotMatch(api, /reporter|userId|email:/);
});

test("identidad verificada ≠ garantía sobre el empleador", () => {
  const v = rules.identityLabel(true);
  assert.equal(v.label, "Identidad verificada por ETNARA");
  assert.match(v.detail, /No es una garantía sobre el empleo, la paga ni el trato/);
  assert.equal(rules.identityLabel(false).label, "Identidad sin verificar");
  for (const text of [rulesSrc, pages]) assert.doesNotMatch(text, /empleador (confiable|garantizado|seguro)|organización garantizada|garantizamos/i);
  assert.match(pages, /<IdentityChip verified=\{o\.identityVerified\} withDetail \/>/, "el detalle siempre muestra la aclaración");
});

// ------------------------------------------------------------------------------------------- consentimientos
test("todos los consentimientos y casillas empiezan desmarcados", () => {
  for (const name of ["consentChecked", "join", "phone", "email", "compatibleOnly"]) {
    assert.match(pages, new RegExp(`\\[${name}, set\\w+\\] = useState\\(false\\)`), name);
  }
  assert.match(pages, /const \[selected, setSelected\] = useState<string\[\]>\(\[\]\)/, "ninguna credencial preseleccionada");
  assert.match(pages, /const \[reason, setReason\] = useState<ReportReason \| null>\(null\)/, "ningún motivo preseleccionado");
  assert.doesNotMatch(pages, /defaultChecked|checked=\{true\}|checked\s*\/?>/);
  // Cambiar la selección de credenciales desmarca el consentimiento.
  assert.match(pages, /const toggle = [^\n]*setConsentChecked\(false\)/);
});

test("credenciales: consentimiento vigente y publicado solo si se incluye alguna; nunca Ley 300 ni antecedentes", () => {
  const consent = { version: "2026-12-01", url: "https://etnaracare.com/legal/network", available: true };
  assert.equal(rules.applyReady([], null, false), true, "sin credenciales no se pide consentimiento");
  assert.equal(rules.applyReady(["c1"], consent, false), false);
  assert.equal(rules.applyReady(["c1"], consent, true), true);
  assert.equal(rules.applyReady(["c1"], { ...consent, available: false }, true), false);
  assert.equal(rules.applyReady(["c1"], { ...consent, url: null }, true), false);
  const c = (code, restricted = false) => ({ id: code, type: { code, restricted } });
  assert.deepEqual(rules.shareableCredentials([c("CPR"), c("LEY_300"), c("BACKGROUND_CHECK"), c("X", true)]).map((x) => x.id), ["CPR"]);
  assert.match(api, /credentialIds\.length > 0 \? \{ credentialIds: input\.credentialIds, consentVersion/);
});

test("aceptar: con Care hay que marcar la unión; con solo Network el contacto es opcional y nunca se envía de más", () => {
  assert.deepEqual(rules.acceptPayload({ careAndNetwork: true }, { join: true, phone: true, email: true }), { accept: true, joinOrganization: true });
  assert.deepEqual(rules.acceptPayload({ careAndNetwork: false }, { join: true, phone: false, email: true }), { accept: true, sharePhone: false, shareEmail: true });
  assert.equal(rules.canSubmitAccept({ careAndNetwork: true }, { join: false }), false);
  assert.equal(rules.canSubmitAccept({ careAndNetwork: false }, { join: false }), true);
  assert.match(pages, /disabled=\{!hasPhone\}/, "sin teléfono en el perfil no se puede marcar");
  assert.match(pages, /to="\/profesional\/perfil\/datos"[^>]*>añádelo en tu perfil/);
});

// ------------------------------------------------------------------------------------------- servidor manda (no el reloj)
test("las acciones dependen solo de datos del servidor, nunca de la hora del teléfono", () => {
  assert.deepEqual(rules.applicationActions(app0({ status: "SELECTED" })), { withdraw: true, accept: true, decline: true, revokeConsent: false });
  assert.equal(rules.applicationActions(app0({ status: "SELECTED", offerActionable: false })).accept, false, "pausada: no se acepta");
  assert.equal(rules.applicationActions(app0({ status: "SELECTED", offerActionable: false })).decline, true, "pausada: sí se rechaza");
  assert.equal(rules.applicationActions(app0({ status: "SELECTED", offerActionable: false })).withdraw, true, "pausada: sí se retira");
  assert.deepEqual(rules.applicationActions(app0({ status: "ACCEPTED", joinConsent: true })), { withdraw: true, accept: false, decline: false, revokeConsent: true });
  for (const s of ["HIRED", "REJECTED", "WITHDRAWN", "DECLINED", "EXPIRED", "CLOSED"]) {
    assert.deepEqual(rules.applicationActions(app0({ status: s })), { withdraw: false, accept: false, decline: false, revokeConsent: false }, s);
  }
  assert.doesNotMatch(rulesSrc, /Date\.now|new Date\(\)/, "las reglas no leen el reloj");
  // En la pantalla, Date.now solo aparece en la pista de tiempo restante, que nunca habilita ni bloquea un botón.
  assert.equal((pages.match(/Date\.now\(\)/g) ?? []).length, 1);
  const hint = pages.slice(pages.indexOf("function remainingHint"), pages.indexOf("/** /profesional/ofertas/solicitudes"));
  assert.match(hint, /Date\.now\(\)/);
  assert.doesNotMatch(pages, /disabled=\{[^}]*(hint|remainingHint|Date)/);
  assert.match(pages, /El plazo lo controla ETNARA/);
  assert.match(rules.networkErrorMessage({ status: 409, code: "NETWORK_ACCEPTANCE_EXPIRED" }), /El plazo para responder terminó/);
});

test("«compatible» es municipio preferido + horario (198), nunca una afirmación sobre la cartera", () => {
  assert.match(pages, /Solo las de mis municipios y horario/);
  assert.doesNotMatch(pages, /Tu cartera (lo|aún no lo) cubre|encajan con mis credenciales/);
  assert.match(pages, /En uno de tus municipios y dentro de tu horario/);
});

test("una respuesta tardía no pisa a la última petición; se puede reportar desde «Mis solicitudes»", () => {
  const load = pages.slice(pages.indexOf("function useLoad"), pages.indexOf("function SoonState"));
  assert.match(load, /const mine = \+\+seq\.current;/);
  assert.match(load, /if \(mine === seq\.current\) setLoad\(\{ state: "ready", data \}\)/);
  assert.match(load, /if \(mine !== seq\.current\) return;/);
  assert.match(pages, /\{canReportOffer\(a\.offerStatus\) && <Link to=\{`\/profesional\/ofertas\/\$\{a\.offerId\}\/reportar\?desde=solicitudes`\}/);
  for (const st of ["PUBLISHED", "PAUSED", "EXPIRED"]) assert.equal(rules.canReportOffer(st), true, st);
  for (const st of ["FILLED", "CLOSED", "CANCELLED", "DRAFT"]) assert.equal(rules.canReportOffer(st), false, st);
  assert.match(pages, /fromApplications \? "Volver a mis solicitudes" : "Volver a las ofertas"/);
  assert.equal(rules.networkErrorMessage({ status: 400, code: "INVALID_ID" }), "Algo no salió bien. Inténtalo de nuevo.", "INVALID_ID solo es «no disponible» en la pantalla de la oferta");
  assert.equal(rules.isGone({ status: 400, code: "INVALID_ID" }), true);
  assert.equal(rules.isGone({ status: 404, code: "NETWORK_OFFER_NOT_FOUND" }), true);
  assert.equal(rules.isGone({ status: 500 }), false);
  assert.equal((pages.match(/load\.notFound/g) ?? []).length, 2, "detalle y solicitar: oferta inexistente → «ya no está disponible», sin reintento inútil");
});

// ------------------------------------------------------------------------------------------- Care o solo Network
test("Care/Network: el servidor manda; si cambió entre la lista y «Aceptar», se recarga y se vuelve a preguntar desmarcado", () => {
  for (const code of ["NETWORK_JOIN_REQUIRED", "NETWORK_JOIN_NOT_APPLICABLE", "NETWORK_CONTACT_NOT_APPLICABLE"]) assert.equal(rules.isModeChanged({ status: 409, code }), true, code);
  assert.equal(rules.isModeChanged({ status: 409, code: "NETWORK_ACCEPTANCE_EXPIRED" }), false);
  assert.equal(rules.isModeChanged({ status: 0 }), false);
  assert.match(pages, /if \(isModeChanged\(err\)\) \{ setSaving\(false\); onModeChanged\(\); return; \}/);
  assert.match(pages, /onModeChanged=\{\(\) => void modeChangedByServer\(\)\}/, "recarga la lista del servidor");
  assert.match(pages, /<AcceptDialog key=\{`\$\{a\.careAndNetwork\}-\$\{mount\}`\}/, "al llegar la lista nueva el diálogo se monta de cero: todo desmarcado, aunque el modo vuelva a ser el mismo");
  assert.match(pages, /try \{ await onChanged\(\); \} finally \{ setMount\(\(n\) => n \+ 1\); setRefreshing\(false\); \}/);
  assert.match(pages, /disabled=\{refreshing \|\| !canSubmitAccept/, "mientras se recarga no se puede volver a aceptar");
  assert.match(pages, /dialog === "accept" && actions\.accept && <AcceptDialog/, "si la selección ya no está viva, el diálogo se cierra");
  assert.match(pages, /data-testid="mode-changed">\{MODE_CHANGED_MESSAGE\}/);
  // Tras aceptar, el modo lo fija el servidor (joinConsent / hireMode), no `careAndNetwork`, que puede cambiar después.
  assert.equal(rules.fixedMode({ status: "ACCEPTED", joinConsent: true, hireMode: null }), "IN_ETNARA");
  assert.equal(rules.fixedMode({ status: "ACCEPTED", joinConsent: false, hireMode: null }), "EXTERNAL");
  assert.equal(rules.fixedMode({ status: "HIRED", joinConsent: false, hireMode: "IN_ETNARA" }), "IN_ETNARA");
  assert.equal(rules.fixedMode({ status: "HIRED", joinConsent: true, hireMode: "EXTERNAL" }), "EXTERNAL");
  assert.equal(rules.fixedMode({ status: "SELECTED", joinConsent: false, hireMode: null }), null);
  const card = pages.slice(pages.indexOf("function ApplicationCard"), pages.indexOf("function AcceptDialog"));
  assert.doesNotMatch(card.replace(/key=\{`\$\{a\.careAndNetwork\}-\$\{mount\}`\}/, ""), /a\.careAndNetwork/, "la tarjeta no usa careAndNetwork para lo ya aceptado");
  assert.match(pages, /revoke: \{ title: "Retirar mi consentimiento", text: \(a\) => fixedMode\(a\) === "IN_ETNARA"/);
});

test("credenciales requeridas con nombre comprensible; el código interno se conserva", () => {
  assert.equal(rules.requirementLabel("CPR"), "Certificación de RCP (CPR)");
  assert.equal(rules.requirementLabel("IDENTITY"), "Identificación oficial con foto");
  assert.equal(rules.requirementLabel("BLS"), "Soporte vital básico (BLS)");
  assert.equal(rules.requirementLabel("PROFESSIONAL_LICENSE"), "Licencia profesional");
  assert.equal(rules.requirementLabel("LEY_300"), "Certificación de la Ley 300 (SICHDe)");
  assert.equal(rules.requirementLabel("BACKGROUND_CHECK"), "Certificado de antecedentes penales");
  assert.equal(rules.requirementLabel("FIRST_AID_ADVANCED"), "First aid advanced", "un código nuevo se muestra legible");
  assert.match(pages, /<li key=\{code\} data-code=\{code\}/);
  assert.match(pages, /\{requirementLabel\(code\)\}/);
  assert.doesNotMatch(pages, /requiredCredentialCodes\.join/);
  // El cliente sigue enviando y recibiendo los códigos tal cual.
  assert.match(rulesSrc, /requiredCredentialCodes: string\[\];/);
});

test("contraste: el contenido de N2 no usa el gris tenue ni texto ámbar sobre ámbar", () => {
  assert.doesNotMatch(pages, /color-text-muted/);
  assert.doesNotMatch(pages, /bg-\[var\(--color-warning-100\)\][^"]*text-\[var\(--color-warning-700\)\]/);
  assert.match(professional, /<header className="sticky top-0 z-\[calc\(var\(--z-nav\)\+1\)\]/, "el panel de avisos queda sobre la barra inferior");
  assert.equal((pages.match(/<Link to=[^>]*><Button/g) ?? []).filter((l) => !l.includes('className="block"')).length, 0, "enlaces con botón: del tamaño del botón");
});

// ------------------------------------------------------------------------------------------- estados
test("estados: cargando, «Muy pronto», error, sin conexión, sin ofertas y oferta pausada", () => {
  assert.equal(rules.isNetworkOff({ status: 404, code: "NOT_AVAILABLE" }), true);
  assert.equal(rules.isNetworkOff({ status: 404, code: "NETWORK_OFFER_NOT_FOUND" }), false);
  assert.equal(rules.isOffline({ status: 0, isNetworkError: true }), true);
  assert.match(rules.networkErrorMessage({ status: 0 }), /Revisa tu conexión/);
  assert.match(pages, /<StateCard kind="soon" title="Muy pronto"/);
  assert.match(pages, /title=\{offline \? "Sin conexión" : "No pudimos cargar la información"\}/);
  assert.match(pages, /No hay ofertas por ahora/);
  assert.match(pages, /No hay ofertas con estos filtros/);
  assert.match(pages, /Aún no has enviado solicitudes/);
  assert.match(pages, /Esta oferta ya no está disponible/);
  assert.match(pages, /data-testid="paused-notice"/);
  assert.match(pages, /aria-label="Cargando"/);
  for (const code of ["NETWORK_APPLICATION_LIMIT", "NETWORK_OFFER_PAUSED", "NETWORK_IDENTITY_REQUIRED", "NETWORK_OFFER_NOT_OPEN", "NETWORK_REPORT_LIMIT", "NETWORK_EMAIL_NOT_VERIFIED", "NETWORK_ALREADY_REPORTED", "NETWORK_CONTACT_PHONE_MISSING", "NETWORK_TEXT_NOT_ALLOWED", "NETWORK_JOIN_REQUIRED"]) {
    assert.ok(rules.NETWORK_MESSAGES[code], code);
  }
});

// ------------------------------------------------------------------------------------------- contrato de API
test("cliente: solo las rutas /me/network/* de 198, con el cliente compartido", () => {
  const paths = [...api.matchAll(/`(\/me\/network[^`]*)`|"(\/me\/network[^"]*)"/g)].map((m) => (m[1] ?? m[2]).replace(/\$\{[^}]+\}/g, ":x"));
  assert.deepEqual(paths.sort(), [
    "/me/network/applications", "/me/network/applications/:x/respond", "/me/network/applications/:x/revoke-consent", "/me/network/applications/:x/withdraw",
    "/me/network/consent", "/me/network/offers:x", "/me/network/offers/:x", "/me/network/offers/:x/applications", "/me/network/offers/:x/flags", "/me/network/offers/:x/logo",
  ].sort());
  assert.match(api, /import \{ apiClient \} from "\.\/client"/);
  assert.doesNotMatch(api + pages, /fetch\(|https?:\/\/[a-z]/i, "sin URLs ni fetch propios");
  assert.equal(rules.offersQuery({ municipality: "Ponce", careSetting: "DOMICILIO", compatibleOnly: true }), "?municipalities=Ponce&careSetting=DOMICILIO&compatible=true");
  assert.equal(rules.offersQuery({}), "");
});

// ------------------------------------------------------------------------------------------- datos ficticios
test("ningún dato ficticio en la app: sin mocks, fixtures ni respaldos simulados", () => {
  for (const [name, text] of [["network.ts", api], ["networkRules.ts", rulesSrc], ["NetworkPages.tsx", pages]]) {
    // FAKE_ORGANIZATION es un motivo de reporte del backend, no un dato.
    assert.doesNotMatch(text.replaceAll("FAKE_ORGANIZATION", ""), /mock|fixture|demo|fake|ficticio|sample|Lorem/i, name);
  }
  // Los datos de las capturas viven fuera de src/ y nunca se importan desde la app.
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
  const srcDir = new URL("../src", import.meta.url).pathname;
  for (const file of walk(srcDir)) assert.doesNotMatch(readFileSync(file, "utf8"), /n2-capturas|N2_FICTICIO/, file);
  const dist = new URL("../dist", import.meta.url).pathname;
  // dist/ solo existe tras `npm run build` (en la CI, el build corre después de las pruebas): la marca tampoco puede
  // llegar al bundle porque ningún archivo de src/ la contiene ni importa scripts/.
  for (const file of walk(srcDir)) assert.doesNotMatch(readFileSync(file, "utf8"), /scripts\/n2-capturas|from "\.\.\/\.\.\/scripts/, file);
  if (existsSync(dist)) for (const file of walk(dist).filter((f) => /\.(js|html)$/.test(f))) assert.doesNotMatch(readFileSync(file, "utf8"), /N2_FICTICIO/, file);
});

// ------------------------------------------------------------------------------------------- avisos y regresiones
test("avisos de Network para la cuidadora: texto propio y abren «Mis solicitudes»", () => {
  for (const t of ["NETWORK_OFFER_MATCH", "NETWORK_APPLICATION_SELECTED", "NETWORK_HIRE_CONFIRMED", "NETWORK_APPLICATION_REJECTED", "NETWORK_APPLICATION_EXPIRED", "NETWORK_APPLICATION_CLOSED"]) {
    assert.ok(rules.isNetworkCaregiverNotice(t), t);
  }
  // Los avisos de administración (N3) no se desvían al portal de la cuidadora.
  for (const t of ["NETWORK_APPLICATION_RECEIVED", "NETWORK_APPLICATION_WITHDRAWN", "NETWORK_APPLICATION_ACCEPTED", "NETWORK_OFFERS_PAUSED"]) {
    assert.equal(rules.isNetworkCaregiverNotice(t), false, t);
  }
  assert.match(bell, /if \(isNetworkCaregiverNotice\(type\)\) \{\n\s+navigate\(entityType === "network_application" && entityId \? `\/profesional\/ofertas\/solicitudes\?solicitud=/);
  assert.match(bell, /if \(type === "NETWORK_OFFER_MATCH"\) \{\n\s+navigate\(entityType === "network_offer" && entityId \? `\/profesional\/ofertas\/\$\{encodeURIComponent\(entityId\)\}`/);
  assert.match(notifications, /const network = NETWORK_SUMMARIES\[type\];/);
  // N3 añadió los avisos de administración a la misma línea (cambio aprobado el 14-dic, 18:34).
  assert.match(notifications, /NETWORK_SUMMARIES\[n\.type\] (\|\| NETWORK_ADMIN_SUMMARIES\[n\.type\] )?(\|\| NETWORK_CENTRAL_SUMMARIES\[n\.type\] )?\? \{ \.\.\.n, summary: notificationSummary\(n\.type\) \}/);
  for (const text of Object.values(rules.NETWORK_SUMMARIES)) assert.doesNotMatch(text, /\$\{|dirección|teléfono/);
});

test("rutas dentro de /profesional con sesión; el portal de agencias no cambia", () => {
  const prof = app.slice(app.indexOf('<Route path="/profesional"'), app.indexOf('<Route path="/platform"'));
  for (const [path, page] of [["ofertas", "NetworkOffersPage"], ["ofertas/solicitudes", "NetworkApplicationsPage"], ["ofertas/:offerId", "NetworkOfferPage"], ["ofertas/:offerId/solicitar", "NetworkApplyPage"], ["ofertas/:offerId/reportar", "NetworkReportPage"]]) {
    assert.ok(prof.includes(`<Route path="${path}" element={<${page}/>}/>`), path);
  }
  assert.ok(app.indexOf('path="ofertas"') > app.indexOf("<Route element={<ProtectedRoute/>}>"));
  assert.ok(prof.indexOf('path="ofertas/solicitudes"') < prof.indexOf('path="ofertas/:offerId"'), "«solicitudes» antes que :offerId");
  const agency = app.slice(app.indexOf('<Route path="/agency"'));
  // N3 añade al portal de agencias SU sección Network (/agency/network); las pantallas de la cuidadora siguen fuera.
  assert.doesNotMatch(agency, /NetworkOffersPage|NetworkApplyPage|NetworkReportPage|NetworkApplicationsPage|NetworkOfferPage\b|\/profesional\/ofertas/);
  assert.match(agency, /<Route path="smartmatch" element=\{<FeatureRoute feature="SMARTMATCH" fallback="\/agency"><AgencySmartMatchPage\/><\/FeatureRoute>\}\/>/);
  assert.match(bell, /if \(type === "SMARTMATCH_APPLICATION_SUBMITTED"\) navigate\(`\/agency\/smartmatch\?application=\$\{entityId\}`\);/);
  // Todas las pantallas exigen perfil profesional.
  assert.equal((pages.match(/<RequireProfile>/g) ?? []).length, 5);
});

test("móvil: objetivos táctiles de 44 px y nada más pequeño", () => {
  assert.doesNotMatch(pages, /min-h-(8|9|10)\b|h-9 w-9|h-8 w-8 (?!animate)/);
  // Toda casilla o radio va dentro de una etiqueta de 44 px o más.
  const labels = [...pages.matchAll(/<label\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(labels.length >= 7, `etiquetas encontradas: ${labels.length}`);
  for (const l of labels) assert.match(l, /min-h-11/, l);
  assert.match(pages, /min-h-11 items-center text-\[length:var\(--text-small\)\] font-medium text-\[var\(--color-navy-800\)\] underline underline-offset-2">Ver mi solicitud/);
  assert.ok((pages.match(/min-h-11/g) ?? []).length >= 5);
});
