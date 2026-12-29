import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// 219 · Foto de perfil profesional (backend claude/foto-perfil-profesional). Pruebas estáticas de fuente para las
// condiciones aprobadas por Rafa el 17-dic-2026. Nada aquí enciende interruptores ni llama al servidor.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const api = read("src/api/profilePhoto.ts");
const networkApi = read("src/api/network.ts");
const avatar = read("src/components/ui/Avatar.tsx");
const editor = read("src/features/profilePhoto/ProfilePhotoEditor.tsx");
const hook = read("src/features/profilePhoto/usePhotoUrl.ts");
const cgNetwork = read("src/pages/professional/NetworkPages.tsx");
const orgNetwork = read("src/pages/network/NetworkAdminPages.tsx");
const careWorker = read("src/pages/agency/AgencyWorkerProfilePage.tsx");
const careMore = read("src/pages/caregiver/CaregiverSupportPages.tsx");
const professional = read("src/pages/professional/ProfessionalPages.tsx");
const family = [read("src/pages/family/FamilyTodayPage.tsx"), read("src/pages/family/FamilySupportPages.tsx")].join("\n");

test("una sola foto por persona: las mismas rutas /me/profile-photo en Care («Más») y en el perfil profesional", () => {
  assert.match(careMore, /<ProfilePhotoEditor name=\{caregiverName\}/);
  assert.match(professional, /<ProfilePhotoEditor name=/);
  assert.match(api, /"\/me\/profile-photo"/);
  assert.doesNotMatch(api, /network\/profile-photo|care\/profile-photo/);
});

test("subir, recortar, cambiar y eliminar; el recorte es cuadrado y se exporta como JPEG nuevo", () => {
  assert.match(editor, /Añadir foto/);
  assert.match(editor, /Cambiar foto/);
  assert.match(editor, /Eliminar foto/);
  assert.match(editor, /function CropDialog/);
  assert.match(editor, /type="range"[\s\S]*data-testid="photo-zoom"/);
  assert.match(editor, /onPointerMove=\{move\}/);
  assert.match(editor, /canvas\.toBlob\([\s\S]*"image\/jpeg"/);
  assert.match(api, /uploadProfilePhoto[\s\S]*postBinary/);
  assert.match(api, /deleteProfilePhoto = \(token: string\) => apiClient\.delete/);
});

test("sin foto se muestran las iniciales; el Avatar solo acepta URLs locales blob:", () => {
  assert.match(avatar, /if \(src && src\.startsWith\("blob:"\)\)/);
  assert.match(avatar, /\{initials\(name\)\}/);
  assert.match(hook, /URL\.createObjectURL\(blob\)/);
  assert.match(hook, /URL\.revokeObjectURL\(created\)/);
  assert.match(hook, /\.catch\(\(\) => \{ if \(alive\) setUrl\(null\); \}\)/);
});

test("opcional y sin efecto en oportunidades: se dice en el editor y en la solicitud", () => {
  assert.match(editor, /\(opcional\)/);
  assert.match(editor, /Tener foto o no tenerla no cambia tus oportunidades/);
  assert.match(cgNetwork, /No es necesaria para solicitar y no cambia tus oportunidades/);
});

test("compartir por solicitud: casilla DESMARCADA por defecto y solo se envía sharePhoto si se marca", () => {
  assert.match(cgNetwork, /const \[sharePhoto, setSharePhoto\] = useState\(false\);/);
  assert.match(cgNetwork, /data-testid="apply-share-photo"/);
  assert.match(cgNetwork, /sharePhoto: sharePhoto && photo\.status\?\.hasPhoto === true/);
  assert.match(networkApi, /\.\.\.\(input\.sharePhoto === true \? \{ sharePhoto: true \} : \{\}\)/);
});

test("revocar: «Dejar de compartir» en cada solicitud activa, y retirar el consentimiento también retira la foto", () => {
  assert.match(cgNetwork, /Dejar de compartir/);
  assert.match(cgNetwork, /setApplicationPhotoShare\(tokenOrThrow\(\), a\.id, !shared\)/);
  assert.match(cgNetwork, /const PHOTO_ACTIVE = \["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"\];/);
  assert.match(cgNetwork, /dejará de ver el contacto y la foto que compartiste/);
});

test("la agencia de Network la ve en la solicitud (si fue compartida) y Care solo en la ficha de la cuidadora", () => {
  assert.match(orgNetwork, /getNetworkApplicationPhoto\(t, orgId, a\.id\)/);
  assert.match(orgNetwork, /const PHOTO_STATUSES = \["SUBMITTED", "SHORTLISTED", "SELECTED", "ACCEPTED"\];/);
  assert.match(orgNetwork, /No la uses para decidir/);
  assert.match(careWorker, /getCareWorkerPhoto\(t, organizationId!, membershipId!\)/);
  assert.match(careWorker, /las familias no/);
});

test("las familias no tienen acceso: sus pantallas no piden ninguna foto de perfil", () => {
  assert.doesNotMatch(family, /profilePhoto|getCareWorkerPhoto|getNetworkApplicationPhoto|usePhotoUrl/);
});

test("sin URL del almacenamiento ni caché: las imágenes llegan como Blob con la sesión", () => {
  assert.doesNotMatch(api, /https?:\/\/|amazonaws|r2\.|storage/i);
  assert.match(api, /apiClient\.getBinary\(/);
  assert.doesNotMatch(editor + hook, /localStorage|sessionStorage|caches\.open/);
});

test("sin reconocimiento facial ni análisis biométrico ni clasificación por apariencia", () => {
  assert.doesNotMatch(editor + hook + api, /\b(face|faces|facial|biometric\w*|landmarks?|classif\w*|FaceDetector|tensorflow|mediapipe)\b/i);
});

test("con la función apagada en el servidor (NOT_AVAILABLE) no se muestra nada de la foto", () => {
  assert.match(api, /export const isPhotoOff = \(err: unknown\) => photoErrorCode\(err\) === "NOT_AVAILABLE";/);
  assert.match(editor, /if \(off \|\| !status\) return null;/);
  assert.match(cgNetwork, /\{!photo\.off && photo\.status && \(/);
});

test("FOTO-219-A: cada agencia de Care se autoriza o revoca por separado, desmarcada salvo autorización expresa", () => {
  assert.match(api, /"\/me\/care\/photo-grants"/);
  assert.match(api, /apiClient\.post<\{ status: "GRANTED" \| "REVOKED" \}>\("\/me\/care\/photo-grants", \{ organizationId, grant \}/);
  assert.match(editor, /function CareGrants/);
  assert.match(editor, /checked=\{a\.granted\}/);
  assert.match(editor, /setCarePhotoGrant\(token, a\.organizationId, !a\.granted\)/);
  assert.match(editor, /Agencias de Care que pueden ver tu foto/);
});

test("FOTO-219-A: Care es independiente de Network y la contratación no marca nada en la interfaz", () => {
  assert.match(editor, /Nadie la ve hasta que tú lo decides: cada agencia de Care solo si la marcas abajo/);
  assert.doesNotMatch(cgNetwork, /setCarePhotoGrant|listCarePhotoGrants/);
  assert.doesNotMatch(editor, /setApplicationPhotoShare/);
  assert.match(careWorker, /Foto de perfil que la persona autorizó para tu agencia/);
});

test("FOTO-219-A: eliminar la foto avisa de que se retiran todas las autorizaciones", () => {
  assert.match(editor, /se retiran todas tus autorizaciones, en agencias y en solicitudes/);
});

test("FOTO-219-A: si la lista de agencias no carga, se muestra el error con «Reintentar» en vez de ocultarla", () => {
  assert.match(editor, /data-testid="care-grants-error"/);
  assert.match(editor, /No pudimos cargar tus agencias de Care\./);
});
