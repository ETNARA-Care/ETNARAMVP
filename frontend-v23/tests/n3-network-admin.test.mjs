import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// N3 · ETNARA Network — portal de la organización (backend N1 · 198 · 84aeac1). Reglas puras ejecutadas tal cual y
// pruebas de código fuente. El comportamiento en navegador se prueba con scripts/n3-capturas (interacción real).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rules = await import(new URL("../src/api/networkAdminRules.ts", import.meta.url));
const products = await import(new URL("../src/auth/products.ts", import.meta.url));
const app = read("src/App.tsx");
const api = read("src/api/networkAdmin.ts");
const rulesSrc = read("src/api/networkAdminRules.ts");
const pages = read("src/pages/network/NetworkAdminPages.tsx");
const orgLayout = read("src/layouts/NetworkOrgLayout.tsx");
const agency = read("src/layouts/AgencyLayout.tsx");
const guard = read("src/auth/RoleGuard.tsx");
const bell = read("src/features/notifications/NotificationBell.tsx");
const notifications = read("src/api/notifications.ts");
const topbar = read("src/layouts/admin/AdminTopbar.tsx");
const client = read("src/api/client.ts");

const offer = (over = {}) => ({ status: "PUBLISHED", pausedReason: null, seats: 2, seatsTaken: 0, ...over });
const appl = (over = {}) => ({ status: "SUBMITTED", contactShared: false, credentialsIncluded: 0, joinConsent: false, hireMode: null, ...over });

// ------------------------------------------------------------------------------------------- productos y acceso
test("productos: ausentes (backend anterior) ≠ sin Network ≠ solo Network; una sola organización activa", () => {
  assert.deepEqual(products.orgProducts({}), { status: "unknown" });
  assert.deepEqual(products.orgProducts({ products: ["CARE"] }), { status: "known", care: true, network: false });
  assert.equal(products.isNetworkOnly({ products: ["NETWORK"] }), true);
  assert.equal(products.isNetworkOnly({ products: ["CARE", "NETWORK"] }), false);
  assert.equal(products.isNetworkOnly({}), false, "sin el campo se queda en el portal de siempre (cerrado por defecto)");
  assert.equal(products.isNetworkOnly({ products: [] }), true, "sin Care ni Network: portal propio con «desactivado», nunca el de Care");
  assert.match(pages, /if \(!products\.network\) return <AccessScreen problem=\{products\.care \? "absent" : "disabled"\} \/>/);
  assert.equal(products.canAdministerNetwork({ products: ["CARE", "NETWORK"], type: "AGENCY" }, ["ORGANIZATION_ADMIN"]), true);
  assert.equal(products.canAdministerNetwork({ products: ["CARE", "NETWORK"], type: "AGENCY" }, ["SUPERVISOR"]), false, "el backend solo admite la administración");
  assert.equal(products.canAdministerNetwork({ products: ["CARE"], type: "AGENCY" }, ["ORGANIZATION_ADMIN"]), false);
  assert.equal(products.canAdministerNetwork({ products: ["CARE", "NETWORK"], type: "INDEPENDENT_PROVIDER" }, ["ORGANIZATION_ADMIN"]), false);
  assert.equal(products.canAdministerNetwork({ type: "AGENCY" }, ["ORGANIZATION_ADMIN"]), false);
});

test("problemas de acceso distintos: permisos sin cargar, sin conexión, desactivado, aún no disponible, rol", () => {
  assert.equal(rules.accessProblemOf({ status: 0 }), "offline");
  assert.equal(rules.accessProblemOf({ status: 404, code: "NOT_AVAILABLE" }), "soon");
  assert.equal(rules.accessProblemOf({ status: 403, code: "PRODUCT_NOT_AVAILABLE" }), "disabled");
  assert.equal(rules.accessProblemOf({ status: 403, code: "NETWORK_ADMIN_REQUIRED" }), "role");
  assert.equal(rules.accessProblemOf({ status: 403, code: "TENANT_ACCESS_DENIED" }), "forbidden");
  assert.equal(rules.accessProblemOf({ status: 500 }), "loading-error");
  for (const p of ["loading-error", "offline", "unknown", "absent", "disabled", "soon", "role", "forbidden"]) assert.match(pages, new RegExp(`"?${p}"?: \\{ title:`), p);
  assert.match(pages, /if \(products\.status === "unknown"\) return <AccessScreen problem="unknown" \/>/);
  assert.match(pages, /return organizations\.length > 1 \? <Navigate to="\/select-organization" replace \/>/, "varias organizaciones: se elige una");
});

test("portal solo Network: mismas piezas del portal administrativo, sin pantallas de Care; Care sigue igual", () => {
  assert.match(guard, /if \(experience === "\/agency" && isNetworkOnly\(activeOrganization\)\) \{\n\s+return <Navigate to=\{NETWORK_ONLY_BASE\} replace \/>;/);
  assert.match(orgLayout, /if \(!isNetworkOnly\(activeOrganization\)\) return <Navigate to=\{resolveExperienceRoute\(roles, isPlatformAdmin\) \?\? "\/login"\} replace \/>/);
  assert.match(orgLayout, /<AdminSidebar [^>]*homeTo=\{NETWORK_ONLY_BASE\}/);
  assert.match(orgLayout, /<AdminTopbar [^>]*canSwitchOrganization=\{organizations\.length > 1\}[^>]*settingsTo=\{null\}/);
  assert.doesNotMatch(orgLayout, /"\/agency/);
  // Care: la línea del menú de cuenta del portal de agencias es la misma de siempre.
  assert.match(topbar, /: <AccountMenu userLabel=\{userLabel\} roleLabel=\{t\("roles\.admin"\)\} settingsTo="\/agency\/settings" onLogout=\{onLogout\} canSwitchOrganization=\{canSwitchOrganization\} \/>/);
  assert.match(agency, /&& \(networkAdmin \|\| item\.to !== AGENCY_NETWORK_BASE\)/);
  assert.match(agency, /const networkAdmin = canAdministerNetwork\(activeOrganization, roles\);/);
  const ofertas = app.slice(app.indexOf('<Route path="/organizacion/network"'), app.indexOf('<Route path="/platform"'));
  assert.ok(ofertas.length > 0 && app.indexOf('path="/organizacion/network"') > app.indexOf("<Route element={<ProtectedRoute/>}>"), "exige sesión");
  for (const r of ["nueva", "ofertas/:offerId", "ofertas/:offerId/editar", "ofertas/:offerId/publicar", "ofertas/:offerId/solicitudes/:applicationId", "solicitud/:applicationId"]) {
    assert.ok(ofertas.includes(`path="${r}"`), r);
    assert.ok(app.slice(app.indexOf('<Route path="network"')).includes(`path="${r}"`), `agencia ${r}`);
  }
});

// ------------------------------------------------------------------------------------------- ofertas
test("acciones de una oferta según su estado en el servidor", () => {
  // N5C: sin capacidades (backend anterior) no hay pausa voluntaria.
  assert.deepEqual(rules.offerActions(offer({ status: "DRAFT" }), true), { pause: false, edit: true, publish: true, publishBlockedByIdentity: false, resume: false, close: true, duplicate: true, applications: false });
  assert.equal(rules.offerActions(offer({ status: "DRAFT" }), false).publish, false, "sin identidad no se publica");
  assert.equal(rules.offerActions(offer({ status: "DRAFT" }), false).publishBlockedByIdentity, true);
  for (const s of ["PUBLISHED", "PAUSED", "FILLED", "CLOSED", "EXPIRED"]) assert.equal(rules.offerActions(offer({ status: s }), true).edit, false, `${s}: no se edita`);
  for (const r of ["IDENTITY", "NETWORK_OFF", "SUSPENDED"]) assert.equal(rules.offerActions(offer({ status: "PAUSED", pausedReason: r }), true).resume, true, r);
  for (const r of ["REPORTS", "CENTRAL"]) assert.equal(rules.offerActions(offer({ status: "PAUSED", pausedReason: r }), true).resume, false, `${r}: la decide ETNARA`);
  for (const s of ["CLOSED", "EXPIRED"]) assert.equal(rules.offerActions(offer({ status: s }), true).close, false, s);
  for (const s of ["DRAFT", "PUBLISHED", "PAUSED", "FILLED"]) assert.equal(rules.offerActions(offer({ status: s }), true).close, true, s);
  assert.match(pages, /\{a\.edit && <Link/);
  assert.match(pages, /\{a\.resume && <Button/);
  assert.match(pages, /\{a\.close && <Button/);
  assert.match(pages, /disabled=\{!actions\.publish \|\| expiryIncomplete\}/);
});

test("credenciales requeribles: solo las habilitadas en la Wallet (191 apaga Ley 300, antecedentes y formación interna)", () => {
  assert.deepEqual([...rules.REQUIRABLE_CODES], ["CPR", "BLS", "IDENTITY", "PROFESSIONAL_LICENSE"]);
  assert.doesNotMatch(pages, /Ley 300 y los antecedentes se pueden pedir/);
});

test("formulario: límites fijos de 198 sin depender del reloj; sin campo de dirección", () => {
  const ok = { ...rules.EMPTY_FORM, title: "Cuidado nocturno", role: "Cuidado nocturno", careSetting: "DOMICILIO", municipality: "Ponce",
    startDate: "2027-01-10", startTime: "22:00", endDate: "2027-01-11", endTime: "06:00", payAmount: "18.50", seats: "2", requiredCredentialCodes: ["CPR", "CPR"] };
  const v = rules.validateOfferForm(ok);
  assert.equal(v.ok, true);
  assert.deepEqual(v.input, { title: "Cuidado nocturno", description: null, role: "Cuidado nocturno", careSetting: "DOMICILIO", municipality: "Ponce",
    startsAt: "2027-01-10T22:00:00-04:00", endsAt: "2027-01-11T06:00:00-04:00", payType: "HOURLY", payAmountCents: 1850, seats: 2, requiredCredentialCodes: ["CPR"] });
  assert.equal(rules.validateOfferForm({ ...ok, endDate: "2027-01-11", endTime: "23:00" }).errors.endDate, "Un turno dura como máximo 24 horas.");
  assert.equal(rules.validateOfferForm({ ...ok, endDate: "2027-01-10", endTime: "21:00" }).errors.endDate, "El fin tiene que ser después del inicio.");
  assert.ok(rules.validateOfferForm({ ...ok, payAmount: "0.50" }).errors.payAmount);
  assert.ok(rules.validateOfferForm({ ...ok, seats: "21" }).errors.seats);
  assert.ok(rules.validateOfferForm({ ...ok, title: "abc" }).errors.title);
  assert.equal(rules.parseMoneyToCents("18,5"), 1850);
  assert.equal(rules.parseMoneyToCents("$140"), 14000);
  assert.equal(rules.parseMoneyToCents("1.234"), null);
  assert.equal(rules.estimateTotalCents("HOURLY", 1850, "2027-01-10T22:00:00-04:00", "2027-01-11T06:00:00-04:00"), 14800);
  assert.equal(rules.estimateTotalCents("PER_SHIFT", 14000, null, null), 14000);
  assert.deepEqual(rules.isoToPrParts("2027-01-11T02:00:00Z"), { date: "2027-01-10", time: "22:00" });
  const validate = rulesSrc.slice(rulesSrc.indexOf("export function validateOfferForm"), rulesSrc.indexOf("export const EMPTY_FORM"));
  assert.doesNotMatch(validate, /Date\.now|new Date\(\)/, "los límites que dependen de la hora los decide el servidor");
  assert.doesNotMatch(rulesSrc + pages, /address|direcci[oó]n"|streetAddress|zip|latitude/i);
  assert.match(pages, /data-testid="municipality-only-note"/);
});

test("duplicar como borrador: solo los datos de la oferta; fechas vacías y revisión obligatoria de fechas y paga", () => {
  const src = { id: "o1", status: "FILLED", title: "Relevo", description: "x", role: "Acompañante", careSetting: "DOMICILIO", municipality: "Ponce",
    startsAt: "2027-01-10T13:00:00Z", endsAt: "2027-01-10T19:00:00Z", payType: "PER_SHIFT", payAmountCents: 12000, estimatedTotalCents: 12000,
    seats: 3, seatsTaken: 3, hired: 3, applicationsOpen: 0, requiredCredentialCodes: ["CPR"], publishedAt: "x", expiresAt: "x", pausedReason: null, closedAt: null, createdAt: "x" };
  const d = rules.duplicateForm(src);
  assert.deepEqual(Object.keys(d).sort(), Object.keys(rules.EMPTY_FORM).sort(), "solo campos del formulario: ni estado, ni plazas ocupadas, ni solicitudes, ni historial");
  assert.equal(d.startDate + d.startTime + d.endDate + d.endTime, "");
  assert.equal(d.payAmount, "120.00");
  assert.match(pages, /const reviewed = reviewedFor === reviewKey;/, "la revisión vale solo para los valores revisados");
  assert.match(pages, /disabled=\{needsReview && !reviewed\}/);
  assert.match(pages, /ninguna solicitud, contratación, consentimiento, estado ni historial/);
  assert.match(pages, /mode=\{load\.data \? "duplicate" : "new"\}/);
  // La copia se crea con POST (oferta nueva); nunca con PUT sobre la original.
  assert.match(pages, /mode === "edit" && offerId \? \(await updateOffer/);
});

// ------------------------------------------------------------------------------------------- solicitudes
test("acciones de una solicitud según su estado y el de la oferta", () => {
  const A = (a, o = {}) => rules.applicationActions(appl(a), offer(o));
  assert.equal(A({ status: "SUBMITTED" }).shortlist, true);
  assert.equal(A({ status: "SHORTLISTED" }).shortlist, false);
  assert.equal(A({ status: "SHORTLISTED" }).select, true);
  assert.equal(A({ status: "SUBMITTED" }, { seatsTaken: 2 }).select, false, "sin plazas");
  assert.equal(A({ status: "SUBMITTED" }, { seatsTaken: 2 }).selectBlockedFull, true);
  for (const s of ["PAUSED", "EXPIRED", "FILLED", "CLOSED"]) assert.equal(A({ status: "SUBMITTED" }, { status: s }).select, false, `oferta ${s}`);
  assert.equal(A({ status: "SELECTED" }).reject, true);
  assert.equal(A({ status: "ACCEPTED" }).reject, false, "una aceptada no se rechaza (N1)");
  assert.equal(A({ status: "ACCEPTED" }).hire, true);
  assert.equal(A({ status: "ACCEPTED" }, { status: "EXPIRED" }).hire, true, "vencida: las aceptadas se pueden confirmar");
  assert.equal(A({ status: "ACCEPTED" }, { status: "PAUSED" }).hire, false);
  assert.equal(A({ status: "SELECTED" }).hire, false, "seleccionar no es contratar");
  assert.equal(A({ status: "ACCEPTED", contactShared: false }).contact, false, "sin contacto compartido no hay contacto");
  assert.equal(A({ status: "ACCEPTED", contactShared: true }).contact, true);
  assert.equal(A({ status: "ACCEPTED", contactShared: true }, { status: "PAUSED" }).contact, false);
  assert.equal(A({ status: "REJECTED", contactShared: true }).contact, false);
  assert.equal(A({ status: "SUBMITTED", credentialsIncluded: 2 }).credentials, true);
  assert.equal(A({ status: "SUBMITTED", credentialsIncluded: 0 }).credentials, false, "sin credenciales autorizadas no hay credenciales");
  assert.equal(A({ status: "HIRED", credentialsIncluded: 2 }).credentials, false, "al contratar se borran (198)");
  assert.equal(A({ status: "SUBMITTED", credentialsIncluded: 2 }, { status: "PAUSED" }).credentials, false);
  // offer_block (198): sin identidad vigente no se selecciona, contrata ni se ve contacto o credenciales.
  const noId = rules.applicationActions(appl({ status: "ACCEPTED", contactShared: true, credentialsIncluded: 1 }), offer(), false);
  assert.deepEqual([noId.hire, noId.contact, noId.credentials, noId.blockedByIdentity], [false, false, false, true]);
  assert.equal(rules.applicationActions(appl({ status: "SUBMITTED" }), offer(), false).select, false);
  assert.equal(rules.applicationActions(appl({ status: "SUBMITTED" }), offer(), false).reject, true, "rechazar no depende de la identidad");
  assert.equal(rules.applicationActions(appl({ status: "SELECTED", credentialsIncluded: 1 }), offer(), false).blockedByIdentity, true, "también se explica en SELECTED");
  assert.match(pages, /!modeChanged && !act\.blockedByIdentity && !\(a\.status === "ACCEPTED" && offer\.status === "PAUSED"\) && <p/, "sin mensajes contradictorios (identidad o pausa)");
  assert.equal(rules.profileVisible("REJECTED"), false);
  assert.equal(rules.profileVisible("HIRED"), true);
});

test("la selección nunca se presenta como contratación; plazo de 48 h del servidor", () => {
  assert.equal(rules.ORG_APPLICATION_LABELS.SELECTED.label, "Seleccionada · esperando su respuesta");
  assert.doesNotMatch(rules.ORG_APPLICATION_LABELS.SELECTED.label + rules.ORG_APPLICATION_LABELS.ACCEPTED.label, /contratad/i);
  assert.match(pages, /<strong>todavía no es una contratación<\/strong>/);
  assert.match(pages, /Seleccionar <strong>no es contratar<\/strong>/);
  assert.match(pages, /<strong>hasta 48 horas<\/strong> \(o hasta el inicio del turno, si es antes\)/);
  assert.match(pages, /Tiene hasta el \{formatMoment\(a\.acceptanceDeadline\)\} \(hora de Puerto Rico\)/, "el plazo es el del servidor");
  assert.doesNotMatch(pages, /Date\.now\(\)/, "ninguna acción ni plazo depende del reloj del dispositivo");
});

test("NETWORK_HIRE_MODE_CHANGED: salida clara sin tocar consentimientos ni incorporar a nadie", () => {
  assert.equal(rules.hireModeOf(appl({ status: "ACCEPTED", joinConsent: true })), "IN_ETNARA");
  assert.equal(rules.hireModeOf(appl({ status: "ACCEPTED", joinConsent: false })), "EXTERNAL");
  assert.equal(rules.hireModeOf(appl({ status: "HIRED", hireMode: "EXTERNAL", joinConsent: true })), "EXTERNAL");
  assert.equal(rules.hireModeConflictLikely(appl({ status: "ACCEPTED", joinConsent: true }), true), true);
  assert.equal(rules.hireModeConflictLikely(appl({ status: "ACCEPTED", joinConsent: false }), true), false);
  assert.equal(rules.hireModeConflictLikely(appl({ status: "ACCEPTED", joinConsent: true }), false), false);
  assert.match(pages, /if \(\(e as \{ code\?: string \}\)\?\.code === "NETWORK_HIRE_MODE_CHANGED"\) \{ setModeChanged\(true\); return; \}/);
  const panel = pages.slice(pages.indexOf("function ModeChangedPanel"), pages.indexOf("function CredentialsCard"));
  assert.match(panel, /ETNARA no cambia su consentimiento ni la incorpora de otra forma/);
  for (const exit of ["Pedir a ETNARA que revise los productos", "Cerrar la oferta", "No hacer nada"]) assert.match(panel, new RegExp(exit));
  assert.doesNotMatch(panel, /confirmHire|decideApplication|getApplicationContact|closeOffer\(/, "el panel no ejecuta nada por su cuenta");
  assert.match(panel, /\{offerActions\(offer, true\)\.close && <li>Cerrar la oferta/, "«Cerrar la oferta» solo si el estado lo permite (una vencida no)");
});

// ------------------------------------------------------------------------------------------- datos personales
test("contacto y credenciales: solo con autorización vigente, a petición y sin guardarlos", () => {
  assert.match(pages, /\{act\.contact && <ContactCard a=\{a\} \/>\}/);
  assert.match(pages, /\{a\.credentialsIncluded > 0 && <CredentialsCard a=\{a\} allowed=\{act\.credentials\} \/>\}/);
  assert.match(pages, /data-testid="show-contact"/);
  assert.match(pages, /data-testid="show-credentials"/);
  assert.doesNotMatch(pages + api, /localStorage|sessionStorage|indexedDB|secureSet|caches\./);
  const offline = client.match(/const OFFLINE_READABLE=(\/.*\/);/)[1];
  const re = new RegExp(offline.slice(1, -1));
  for (const p of ["/organizations/o/network/offers", "/organizations/o/network/offers/x/applications", "/organizations/o/network/applications/x/contact", "/organizations/o/network/applications/x/credentials"]) {
    assert.equal(re.test(p), false, `${p} no se recuerda sin conexión`);
  }
  assert.match(pages, /ETNARA nunca muestra el teléfono ni el correo de su cuenta, ni su dirección/);
  assert.match(pages, /"Perfil no disponible"/);
});

test("cliente: solo las rutas de organización de 198 con el cliente compartido", () => {
  const paths = [...api.matchAll(/`\$\{base\(orgId\)\}([^`]*)`/g)].map((m) => m[1].replace(/\$\{[^}]+\}/g, ":x")).sort();
  assert.deepEqual(paths, ["/applications/:x/contact", "/applications/:x/credentials", "/applications/:x/decision", "/applications/:x/hire", "/identity", "/offers",
    "/offers", "/offers/:x", "/offers/:x", "/offers/:x/applications", "/offers/:x/close", "/offers/:x/publish", "/offers/:x/resume",
    // N5C (215): ficha con capacidades, pausar, liberar e historial.
    "/offers/:x", "/offers/:x/pause", "/applications/:x/release", "/offers/:x/decisions"].sort());
  assert.match(api, /const base = \(orgId: string\) => `\/organizations\/\$\{enc\(orgId\)\}\/network`;/);
  assert.doesNotMatch(api + pages, /fetch\(|https?:\/\/[a-z]/i);
});

test("avisos de administración: texto propio y destino; Care y cuidadora sin cambios", () => {
  for (const t of ["NETWORK_APPLICATION_RECEIVED", "NETWORK_APPLICATION_ACCEPTED", "NETWORK_APPLICATION_DECLINED", "NETWORK_APPLICATION_WITHDRAWN", "NETWORK_CONSENT_REVOKED",
    "NETWORK_SELECTION_EXPIRED", "NETWORK_OFFERS_PAUSED", "NETWORK_OFFER_CLOSED_BY_CENTRAL", "NETWORK_IDENTITY_EXPIRING"]) assert.ok(rules.isNetworkAdminNotice(t), t);
  assert.equal(rules.isNetworkAdminNotice("NETWORK_APPLICATION_SELECTED"), false, "los de la cuidadora siguen su camino (N2)");
  const ctx = { base: "/agency/network", activeOrganizationId: "orgA", canAdminister: true, multipleOrganizations: true };
  assert.equal(rules.networkAdminNoticeTarget(ctx, "network_application", "a1"), "/agency/network/solicitud/a1");
  assert.equal(rules.networkAdminNoticeTarget({ ...ctx, base: "/organizacion/network" }, "network_offer", "o1"), "/organizacion/network/ofertas/o1");
  assert.equal(rules.networkAdminNoticeTarget(ctx, "organization", "orgA"), "/agency/network");
  // Nunca bajo una organización equivocada: identidad de OTRA organización o la activa sin Network → elegir organización.
  assert.equal(rules.networkAdminNoticeTarget(ctx, "organization", "orgB"), "/select-organization");
  assert.equal(rules.networkAdminNoticeTarget({ ...ctx, canAdminister: false }, "network_application", "a1"), "/select-organization");
  assert.equal(rules.networkAdminNoticeTarget({ ...ctx, canAdminister: false, multipleOrganizations: false }, "network_application", "a1"), "/agency/network");
  assert.equal(rules.networkAdminNoticeTarget({ ...ctx, activeOrganizationId: null }, "organization", "orgB"), "/select-organization", "sin organización activa, un aviso de identidad nunca se atribuye a ninguna");
  assert.equal(rules.networkAdminNoticeTarget(ctx, "network_application", null), "/agency/network", "aviso sin id: solo la sección");
  assert.equal(rules.networkAdminNoticeTarget(ctx, "organization", null), "/agency/network");
  assert.match(pages, /function NotInThisOrganization/);
  assert.equal((pages.match(/<NotInThisOrganization what=/g) ?? []).length, 4, "oferta, solicitud (2 casos) y aviso: todos ofrecen cambiar de organización");
  assert.match(pages, /<NotInThisOrganization what="solicitud" fromNotice \/>/, "la nota de las 200 ofertas solo al venir de un aviso");
  assert.doesNotMatch(pages, /la organización que la publicó|no está activa en ETNARA Network\./);
  assert.match(bell, /if \(isNetworkAdminNotice\(type\)\) \{/);
  assert.ok(bell.indexOf("if (isNetworkAdminNotice(type))") < bell.indexOf('if (type === "NETWORK_OFFER_MATCH")'));
  assert.match(notifications, /const networkAdmin = NETWORK_ADMIN_SUMMARIES\[type\];/);
  for (const text of Object.values(rules.NETWORK_ADMIN_SUMMARIES)) assert.doesNotMatch(text, /\$\{/);
});

test("sin datos ficticios en la app: marca N3_FICTICIO solo en scripts/", () => {
  for (const [name, text] of [["networkAdmin.ts", api], ["networkAdminRules.ts", rulesSrc], ["NetworkAdminPages.tsx", pages], ["NetworkOrgLayout.tsx", orgLayout]]) {
    // DemoEnvironmentBanner es el aviso de entorno de demostración que ya usa el portal de agencias, no un dato.
    assert.doesNotMatch(text.replaceAll("DemoEnvironmentBanner", ""), /mock|fixture|demo|fake|ficticio|sample|Lorem/i, name);
  }
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
  for (const file of walk(new URL("../src", import.meta.url).pathname)) assert.doesNotMatch(readFileSync(file, "utf8"), /N3_FICTICIO|n3-capturas/, file);
  const dist = new URL("../dist", import.meta.url).pathname;
  if (existsSync(dist)) for (const file of walk(dist).filter((f) => /\.(js|html)$/.test(f))) assert.doesNotMatch(readFileSync(file, "utf8"), /N3_FICTICIO/, file);
});

test("móvil: casillas y radios dentro de etiquetas de 44 px; enlaces con botón del tamaño del botón", () => {
  const labels = [...pages.matchAll(/<label\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(labels.length >= 3);
  for (const l of labels) assert.match(l, /min-h-11/, l);
  assert.equal((pages.match(/<Link to=[^>]*><Button/g) ?? []).filter((l) => !l.includes('className="block"')).length, 0);
  assert.doesNotMatch(pages, /color-text-muted/);
});
