// ENTORNO TEMPORAL DE INTEGRACIÓN Care↔Connect (1-dic-2026) · datos FICTICIOS · rama tmp-integracion-portal (no fusionar).
// Sirve el portal compilado (dist/) y reenvía /__api/* a la API de Care por la red privada de Railway, para que portal y
// API compartan un solo origen detrás de Cloudflare Access. Sin dependencias.
import { createServer, request } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PUERTO = Number(process.env.PORT ?? 8080);
const API = new URL(process.env.CARE_API_INTERNA ?? '');   // p. ej. http://care-api.railway.internal:8080
if (!/^http:\/\/[a-z0-9-]+\.railway\.internal(:\d+)?$/.test(API.origin)) throw new Error('CARE_API_INTERNA debe ser http://<servicio>.railway.internal[:puerto]');
const DIST = join(process.cwd(), 'dist');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const SEGURIDAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex, nofollow' };
const QUITAR = new Set(['host', 'connection', 'cookie', 'cf-access-jwt-assertion', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'cdn-loop']);

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/__salud') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
    if (url.pathname === '/__api' || url.pathname.startsWith('/__api/')) {
      const destino = url.pathname.slice('/__api'.length) || '/';
      const cabeceras = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !QUITAR.has(k)));
      const p = request({ hostname: API.hostname, port: API.port || 80, path: destino + url.search, method: req.method, headers: cabeceras }, (r) => {
        res.writeHead(r.statusCode ?? 502, { ...r.headers, ...SEGURIDAD });
        r.pipe(res);
      });
      p.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"error":"CARE_API_UNAVAILABLE"}'); });
      req.pipe(p);
      return;
    }
    let ruta = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    let archivo = join(DIST, ruta);
    if (!archivo.startsWith(DIST)) { res.writeHead(400); res.end(); return; }
    let s = await stat(archivo).catch(() => null);
    if (!s || s.isDirectory()) { archivo = join(DIST, 'index.html'); s = await stat(archivo); }
    const tipo = TIPOS[extname(archivo)] ?? 'application/octet-stream';
    const cache = archivo.endsWith('index.html') || archivo.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600';
    res.writeHead(200, { 'content-type': tipo, 'cache-control': cache, ...SEGURIDAD });
    res.end(await readFile(archivo));
  } catch {
    if (!res.headersSent) res.writeHead(500); res.end();
  }
}).listen(PUERTO, '::', () => console.log(`[tmp-portal] portal de Care (ficticio) en el puerto ${PUERTO}; /__api → ${API.origin}`));
