// I1 · Puerta privada del entorno aislado de ETNARA Network (solo validación privada; nunca producción).
//
// Sirve la aplicación web compilada, reenvía /api al backend por la red privada de Railway y protege TODO con:
//   - invitaciones de UN SOLO USO, con caducidad y revocables (solo se guarda su SHA-256 en I1_INVITACIONES);
//   - una cookie de sesión firmada (HMAC-SHA256), __Host-, Secure, HttpOnly, SameSite=Lax, con caducidad, revocable
//     por invitación (I1_REVOCADAS) o en bloque (I1_SESIONES_VALIDAS_DESDE).
// Sin sesión válida, toda ruta responde 404 (incluida /api). El token viaja tras «#» (el navegador no lo envía) y se
// entrega en el cuerpo de un POST: nunca aparece en una URL, en los registros HTTP de Railway ni en los de este proceso.
// Este proceso no registra rutas, cabeceras, cuerpos, tokens ni contraseñas; solo eventos sin datos sensibles.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, statSync, createReadStream } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { extname, join, normalize } from "node:path";

const env = process.env;
const req = (k) => { const v = env[k]; if (!v) throw new Error(`Falta la variable ${k}`); return v; };
const LOCAL = env.I1_LOCAL === "si"; // solo pruebas locales: permite 127.0.0.1 y un directorio de datos sin volumen
if (LOCAL && (env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_PROJECT_ID)) throw new Error("I1_LOCAL no se permite dentro de Railway");
// Destinos internos: solo la red privada de I1 (o 127.0.0.1 en prueba local). Nunca un dominio público.
function destinoInterno(k) {
  let u; try { u = new URL(req(k)); } catch { throw new Error(`${k} no es una URL válida`); }
  const okHost = u.hostname.endsWith(".railway.internal") || (LOCAL && u.hostname === "127.0.0.1");
  if (u.protocol !== "http:" || !okHost) throw new Error(`${k} debe apuntar a la red privada de I1 (http://*.railway.internal)`);
  return u;
}
// Fechas: solo ISO 8601 con zona; una fecha mal escrita detiene el arranque (nunca falla en abierto).
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
function fecha(k, obligatoria) {
  const v = env[k];
  if (!v) { if (obligatoria) throw new Error(`Falta la variable ${k}`); return null; }
  const t = Date.parse(v);
  if (!ISO.test(v) || !Number.isFinite(t)) throw new Error(`${k} debe ser una fecha ISO 8601 con zona horaria`);
  return t;
}
function json(k, def) {
  try { return JSON.parse(env[k] ?? def); } catch { throw new Error(`${k} no es JSON válido`); } // sin citar el contenido
}
const PORT = Number(env.PORT ?? 8080);
const BACKEND = destinoInterno("I1_BACKEND_URL");
const BUZON = env.I1_BUZON_URL ? destinoInterno("I1_BUZON_URL") : null;
const BUZON_TOKEN = env.I1_BUZON_TOKEN ?? "";
const CLAVE = Buffer.from(req("I1_SESION_CLAVE"), "base64");
if (CLAVE.length < 32) throw new Error("I1_SESION_CLAVE debe tener al menos 32 bytes (base64)");
const STATIC_DIR = env.STATIC_DIR ?? "/srv/app";
const DATOS_DIR = env.I1_DATOS_DIR ?? "/datos";
const SESION_HORAS = Number(env.I1_SESION_HORAS ?? 72);
const FIN = fecha("I1_FIN", true); // fecha de eliminación de I1: ninguna sesión dura más
const VALIDAS_DESDE = fecha("I1_SESIONES_VALIDAS_DESDE", false) ?? 0;
if (!(SESION_HORAS > 0 && SESION_HORAS <= 168)) throw new Error("I1_SESION_HORAS debe estar entre 1 y 168");
const REVOCADAS = new Set((env.I1_REVOCADAS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const INVITACIONES = json("I1_INVITACIONES", "[]").map((i) => ({ id: String(i.id), h: Buffer.from(String(i.h), "hex"), caduca: Date.parse(i.caduca) }));
for (const i of INVITACIONES) if (i.h.length !== 32 || !Number.isFinite(i.caduca) || !/^[a-z0-9-]{1,40}$/.test(i.id)) throw new Error("Hay una invitación mal formada en I1_INVITACIONES");
const CUENTAS = json("I1_CUENTAS", "[]");
const COOKIE = "__Host-i1_sesion";

mkdirSync(DATOS_DIR, { recursive: true });
// El uso único depende de este directorio: debe ser un volumen (otro dispositivo que la raíz). Si no, no arranca.
if (!LOCAL && statSync(DATOS_DIR).dev === statSync("/").dev) throw new Error(`${DATOS_DIR} no es un volumen: el uso único de las invitaciones no sobreviviría a un reinicio`);
const USADAS_FILE = join(DATOS_DIR, "invitaciones-usadas.txt");
const usadas = new Set(existsSync(USADAS_FILE) ? readFileSync(USADAS_FILE, "utf8").split("\n").map((l) => l.split(" ")[0]).filter(Boolean) : []);
function marcarUsada(id) {
  // Se escribe y se sincroniza en disco ANTES de emitir la cookie: si el proceso cae justo después, la invitación sigue gastada.
  const fd = openSync(USADAS_FILE, "a", 0o600);
  try { appendFileSync(fd, `${id} ${new Date().toISOString()}\n`); fsyncSync(fd); } finally { closeSync(fd); }
  usadas.add(id);
}
const evento = (e, extra = {}) => process.stdout.write(JSON.stringify({ at: new Date().toISOString(), evento: e, ...extra }) + "\n");

// ---------------------------------------------------------------------------------------------------------- sesión
const b64u = (b) => Buffer.from(b).toString("base64url");
const firmar = (payload) => createHmac("sha256", CLAVE).update(payload).digest();
function emitirSesion(invId) {
  const ahora = Date.now();
  const exp = Math.min(ahora + SESION_HORAS * 3600_000, FIN);
  const payload = b64u(JSON.stringify({ inv: invId, iat: ahora, exp, n: b64u(randomBytes(9)) }));
  return { valor: `${payload}.${b64u(firmar(payload))}`, maxAge: Math.max(0, Math.floor((exp - ahora) / 1000)) };
}
function sesionValida(cabeceraCookie) {
  if (!cabeceraCookie) return null;
  const par = cabeceraCookie.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!par) return null;
  const [payload, mac] = par.slice(COOKIE.length + 1).split(".");
  if (!payload || !mac) return null;
  const esperado = firmar(payload); const dado = Buffer.from(mac, "base64url");
  if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return null;
  let s; try { s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const ahora = Date.now();
  if (typeof s.exp !== "number" || s.exp <= ahora || s.exp > FIN) return null;
  if (typeof s.iat !== "number" || s.iat < VALIDAS_DESDE) return null;
  if (REVOCADAS.has(s.inv) || !INVITACIONES.some((i) => i.id === s.inv)) return null; // quitar o revocar la invitación revoca su sesión
  return s;
}

// ------------------------------------------------------------------------------------------------------ respuestas
const SEGURIDAD = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=31536000",
  "Cross-Origin-Opener-Policy": "same-origin",
};
function enviar(res, status, cuerpo, tipo = "text/plain; charset=utf-8", extra = {}) {
  res.writeHead(status, { ...SEGURIDAD, "Content-Type": tipo, "Cache-Control": "no-store", ...extra });
  res.end(cuerpo);
}
const noEncontrado = (res) => enviar(res, 404, "No encontrado");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CSP_I1 = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const pagina = (titulo, cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(titulo)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:24px;max-width:680px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:top;word-break:break-all}code{font-size:15px}a.b,button{display:inline-block;margin:6px 8px 6px 0;padding:10px 14px;border:1px solid #888;border-radius:8px;background:none;font:inherit;color:inherit;text-decoration:none}</style></head><body>${cuerpo}</body></html>`;

// --------------------------------------------------------------------------------------- límite de intentos /entrar
const fallidos = new Map(); // ip -> marcas de tiempo de canjes FALLIDOS (un canje correcto no cuenta)
const VENTANA_MS = 10 * 60_000, MAX_FALLIDOS = 30;
const recientes = (ip) => (fallidos.get(ip) ?? []).filter((t) => Date.now() - t < VENTANA_MS);
const bloqueado = (ip) => recientes(ip).length >= MAX_FALLIDOS;
function anotarFallo(ip) {
  const l = recientes(ip); l.push(Date.now()); fallidos.delete(ip); fallidos.set(ip, l);
  while (fallidos.size > 5000) fallidos.delete(fallidos.keys().next().value); // expulsa el más antiguo, nunca vacía
}
// Railway documenta X-Real-IP como la IP del cliente para limitar peticiones; si falta, la última entrada de
// X-Forwarded-For (la que añade el borde; lo de la izquierda lo controla el cliente).
const ipCliente = (req) => String(req.headers["x-real-ip"] ?? "").trim()
  || (String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",").map((s) => s.trim()).filter(Boolean).at(-1) ?? "");

let cerrojo = Promise.resolve(); // canje de invitaciones de uno en uno: dos peticiones simultáneas no pueden gastar la misma
async function canjear(req, res) {
  const ip = ipCliente(req);
  if (bloqueado(ip)) { evento("entrar_limitado"); return enviar(res, 429, "Demasiados intentos", "text/plain; charset=utf-8", { "Retry-After": "600" }); }
  const rechazar = (motivo, extra = {}) => { anotarFallo(ip); evento("entrar_rechazado", { motivo, ...extra }); return noEncontrado(res); };
  let cuerpo = "";
  for await (const trozo of req) { cuerpo += trozo; if (cuerpo.length > 1024) return rechazar("tamano"); }
  let token; try { token = JSON.parse(cuerpo).token; } catch { return rechazar("formato"); }
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(token)) return rechazar("formato");
  const h = createHash("sha256").update(token).digest();
  const liberar = await new Promise((r) => { cerrojo = cerrojo.then(() => new Promise((fin) => r(fin))); });
  try {
    const inv = INVITACIONES.find((i) => timingSafeEqual(i.h, h));
    let motivo = null;
    if (!inv) motivo = "desconocida";
    else if (REVOCADAS.has(inv.id)) motivo = "revocada";
    else if (usadas.has(inv.id)) motivo = "ya_usada";
    else if (inv.caduca <= Date.now()) motivo = "caducada";
    if (motivo) return rechazar(motivo, inv ? { invitacion: inv.id } : {});
    marcarUsada(inv.id);
    const s = emitirSesion(inv.id);
    evento("invitacion_canjeada", { invitacion: inv.id });
    res.writeHead(204, { ...SEGURIDAD, "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=${s.valor}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${s.maxAge}` });
    res.end();
  } finally { liberar(); }
}

// -------------------------------------------------------------------------------------------------- reenvío a /api
const SALTO = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "te", "trailer", "upgrade", "proxy-authorization", "proxy-authenticate"]);
function reenviar(req, res, destino, ruta) {
  const cabeceras = { ...req.headers };
  delete cabeceras.cookie; // la cookie de la puerta nunca llega al backend
  delete cabeceras.host;
  const prev = req.headers["x-forwarded-for"];
  cabeceras["x-forwarded-for"] = prev ? `${prev}, ${req.socket.remoteAddress}` : String(req.socket.remoteAddress ?? "");
  for (const k of SALTO) delete cabeceras[k];
  const p = httpRequest({ hostname: destino.hostname, port: destino.port, method: req.method, path: ruta, headers: { ...cabeceras, host: destino.host } }, (r) => {
    const h = {};
    for (const [k, v] of Object.entries(r.headers)) if (!SALTO.has(k) && k !== "set-cookie") h[k.toLowerCase()] = v;
    for (const [k, v] of Object.entries(SEGURIDAD)) h[k.toLowerCase()] = v; // las de la puerta mandan (sin duplicados)
    h["cache-control"] ??= "no-store";
    res.writeHead(r.statusCode ?? 502, h);
    r.pipe(res);
  });
  p.setTimeout(120_000, () => p.destroy(new Error("timeout")));
  p.on("error", () => { if (!res.headersSent) enviar(res, 502, "Servicio no disponible"); else res.destroy(); });
  res.on("close", () => { if (!res.writableFinished) p.destroy(); });
  req.pipe(p);
}

// ------------------------------------------------------------------------------------------------- páginas de I1
async function buzon(res) {
  if (!BUZON) return enviar(res, 200, pagina("Buzón", "<p>Buzón no configurado.</p>"), "text/html; charset=utf-8", { "Content-Security-Policy": CSP_I1 });
  const datos = await new Promise((resolve) => {
    const p = httpRequest({ hostname: BUZON.hostname, port: BUZON.port, path: "/mensajes", headers: { "x-i1-buzon": BUZON_TOKEN } }, (r) => {
      let t = ""; r.on("data", (d) => { t += d; }); r.on("end", () => resolve(r.statusCode === 200 ? t : null));
    });
    p.setTimeout(10_000, () => p.destroy()); p.on("error", () => resolve(null)); p.end();
  });
  let filas = "<p>No se pudo leer el buzón.</p>";
  if (datos !== null) {
    const msgs = JSON.parse(datos);
    filas = msgs.length === 0 ? "<p>No hay correos en los últimos 30 minutos.</p>"
      : `<table><tr><th>Hora (UTC)</th><th>Para</th><th>Mensaje</th></tr>${msgs.map((m) => `<tr><td>${esc(m.at.slice(11, 19))}</td><td>${esc(m.to)}</td><td><b>${esc(m.subject)}</b><br><code>${esc(m.text).replace(/\n/g, "<br>")}</code></td></tr>`).join("")}</table>`;
  }
  enviar(res, 200, pagina("Buzón de laboratorio", `<h1>Buzón de laboratorio</h1><p>Correos que el backend de I1 habría enviado (códigos de verificación del segundo factor). Ningún correo sale de I1. Duran 30 minutos aquí y 10 minutos de validez.</p><p><a class="b" href="/i1/buzon">Actualizar</a><a class="b" href="/i1/inicio">Volver</a></p>${filas}`), "text/html; charset=utf-8", { "Content-Security-Policy": CSP_I1 });
}
function cuentas(res) {
  const filas = CUENTAS.map((c) => `<tr><td>${esc(c.papel)}</td><td><code>${esc(c.correo)}</code></td><td><code>${esc(c.clave)}</code></td></tr>`).join("");
  enviar(res, 200, pagina("Cuentas ficticias", `<h1>Cuentas ficticias de I1</h1><p>Solo existen en este entorno y desaparecen al eliminarlo.</p><table><tr><th>Papel</th><th>Correo</th><th>Contraseña</th></tr>${filas}</table><p><a class="b" href="/i1/inicio">Volver</a></p>`), "text/html; charset=utf-8", { "Content-Security-Policy": CSP_I1 });
}
function inicio(res, s) {
  const hasta = new Date(s.exp).toISOString().slice(0, 16).replace("T", " ");
  enviar(res, 200, pagina("ETNARA Network · I1", `<h1>ETNARA Network · I1</h1><p>Entorno aislado de validación privada, solo con datos ficticios. Tu sesión de esta puerta vale hasta ${esc(hasta)} UTC.</p><p><a class="b" href="/">Abrir ETNARA</a><a class="b" href="/i1/cuentas">Cuentas ficticias</a><a class="b" href="/i1/buzon">Buzón de laboratorio</a></p><form method="post" action="/i1/salir"><button type="submit">Cerrar la sesión de la puerta</button></form>`), "text/html; charset=utf-8", { "Content-Security-Policy": CSP_I1 });
}
const SW_BAJA = `self.addEventListener("install",function(){self.skipWaiting();});self.addEventListener("activate",function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n);}));}).then(function(){return self.registration.unregister();}).then(function(){return self.clients.matchAll();}).then(function(c){c.forEach(function(x){x.navigate(x.url);});}));});`;
const PAGINA_ENTRAR = pagina("Entrar", `<p id="m">Comprobando el enlace…</p><script src="/entrar.js"></script>`);
const ENTRAR_JS = `(function(){var t=location.hash.slice(1);history.replaceState(null,"",location.pathname);var m=document.getElementById("m");if(!t){m.textContent="Abre el enlace completo que recibiste.";return;}fetch("/entrar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:t}),credentials:"same-origin"}).then(function(r){if(r.status===204){location.replace("/i1/inicio");}else{m.textContent=r.status===429?"Demasiados intentos. Espera 10 minutos.":"Este enlace no es válido, ya se usó o caducó. Pide uno nuevo.";}}).catch(function(){m.textContent="Sin conexión. Inténtalo de nuevo.";});})();`;

// ----------------------------------------------------------------------------------------------- archivos estáticos
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
function estatico(req, res, ruta) {
  let rel = normalize(decodeURIComponent(ruta)).replace(/^(\.\.[/\\])+/, "");
  let f = join(STATIC_DIR, rel);
  if (!f.startsWith(STATIC_DIR)) return noEncontrado(res);
  let st = null; try { st = statSync(f); } catch { /* no existe */ }
  if (!st || st.isDirectory()) {
    // Solo las rutas de la aplicación (sin extensión) caen en index.html; un archivo que falta es 404 (nunca en caché).
    if (extname(rel) !== "") return noEncontrado(res);
    f = join(STATIC_DIR, "index.html"); try { st = statSync(f); } catch { return noEncontrado(res); }
  }
  const inmutable = rel.startsWith("/assets/") && f !== join(STATIC_DIR, "index.html");
  res.writeHead(200, { ...SEGURIDAD, "Content-Type": TIPOS[extname(f)] ?? "application/octet-stream", "Content-Length": st.size,
    "Cache-Control": inmutable ? "private, max-age=31536000, immutable" : "no-cache" });
  if (req.method === "HEAD") return res.end();
  createReadStream(f).pipe(res);
}

// ------------------------------------------------------------------------------------------------------- servidor
const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://i1.invalid");
    const ruta = url.pathname;
    // Salud para Railway: solo con el Host interno de su comprobación (desde internet ese Host no llega a este dominio).
    if (ruta === "/i1/salud" && String(req.headers.host ?? "").split(":")[0] === "healthcheck.railway.app") return enviar(res, 200, "ok");
    if (ruta === "/entrar" && req.method === "GET") return enviar(res, 200, PAGINA_ENTRAR, "text/html; charset=utf-8", { "Content-Security-Policy": CSP_I1 });
    if (ruta === "/entrar.js" && req.method === "GET") return enviar(res, 200, ENTRAR_JS, "text/javascript; charset=utf-8");
    if (ruta === "/entrar" && req.method === "POST") return await canjear(req, res);
    const s = sesionValida(req.headers.cookie);
    if (!s) return noEncontrado(res);
    if (ruta === "/api" || ruta.startsWith("/api/")) return reenviar(req, res, BACKEND, (ruta.slice(4) || "/") + url.search);
    if (ruta === "/i1/inicio") return inicio(res, s);
    if (ruta === "/i1/cuentas") return cuentas(res);
    if (ruta === "/i1/buzon") return await buzon(res);
    if (ruta === "/i1/salir" && req.method === "POST") {
      res.writeHead(303, { ...SEGURIDAD, "Cache-Control": "no-store", Location: "/entrar", "Clear-Site-Data": '"cache", "storage"', "Set-Cookie": `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0` });
      return res.end();
    }
    if (ruta.startsWith("/i1/")) return noEncontrado(res);
    // La aplicación registra /sw.js, que guarda cada página en la caché del teléfono (también /i1/cuentas y /i1/buzon,
    // pese a no-store). En I1 se sirve en su lugar uno que vacía sus cachés y se da de baja: nada queda en el dispositivo.
    if (ruta === "/sw.js") return enviar(res, 200, SW_BAJA, "text/javascript; charset=utf-8");
    if (req.method !== "GET" && req.method !== "HEAD") return noEncontrado(res);
    return estatico(req, res, ruta);
  } catch (e) {
    evento("error_interno", { tipo: e?.name ?? "Error" });
    if (!res.headersSent) enviar(res, 500, "Error"); else res.destroy();
  }
});
if (LOCAL) evento("modo_local");
for (const id of REVOCADAS) if (!INVITACIONES.some((i) => i.id === id)) evento("aviso_revocada_desconocida", { invitacion: id });
let anunciada = false;
const lista = () => { if (!anunciada) { anunciada = true; evento("puerta_lista", { invitaciones: INVITACIONES.length, usadas: usadas.size, revocadas: REVOCADAS.size }); } };
// Railway enruta por IPv6 (::); si el sistema no tiene IPv6 (prueba local), IPv4.
servidor.on("error", (e) => { if (e.code === "EAFNOSUPPORT" && !servidor.listening) servidor.listen(PORT, "0.0.0.0", lista); else throw e; });
servidor.listen(PORT, "::", lista);
for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => servidor.close(() => process.exit(0)));
