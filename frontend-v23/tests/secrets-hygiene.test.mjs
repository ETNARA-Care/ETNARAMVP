import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

// Auditoría de seguridad 8-dic-2026, punto 13: higiene de secretos en el repositorio (público).
const repoRoot = new URL("../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, repoRoot), "utf8");
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: repoRoot, encoding: "utf8" }).split("\0").filter(Boolean);

test("solo los dos archivos de entorno revisados están versionados", () => {
  assert.deepEqual(tracked.filter((f) => /(^|\/)\.env(\.|$)/.test(f)).sort(), ["frontend-v23/.env.example", "frontend-v23/.env.production"]);
});

test("los archivos de entorno versionados solo traen variables públicas VITE_ con URL https", () => {
  for (const f of ["frontend-v23/.env.example", "frontend-v23/.env.production"]) {
    const vars = read(f).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    for (const line of vars) {
      assert.match(line, /^VITE_API_URL=https:\/\/[a-z0-9.-]+\/?$/, `${f}: ${line.split("=")[0]}`);
    }
  }
});

test("el .gitignore raíz excluye entornos y claves en cualquier carpeta y solo permite los dos revisados", () => {
  const gi = read(".gitignore").split("\n").map((l) => l.trim());
  for (const rule of [".env", ".env.*", "*.pem", "*.key"]) assert.ok(gi.includes(rule), rule);
  assert.deepEqual(gi.filter((l) => l.startsWith("!")), ["!/frontend-v23/.env.example", "!/frontend-v23/.env.production"]);
});

test("ninguna clave privada ni archivo de credenciales versionado", () => {
  assert.deepEqual(tracked.filter((f) => /\.(pem|key|p12|pfx)$|(^|\/)id_rsa|credentials[^/]*\.json$|service-account[^/]*\.json$/i.test(f)), []);
});

test("ningún archivo de código versionado contiene claves con forma real", () => {
  const pattern = /(sk_live_[0-9a-zA-Z]{10,}|sk-proj-[0-9a-zA-Z_-]{20,}|sk-ant-[0-9a-zA-Z_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{30,}|xox[abprs]-[0-9A-Za-z-]{10,}|AIza[0-9A-Za-z_-]{35}|\bre_[0-9A-Za-z]{24,}\b|sk\.eyJ[0-9A-Za-z_-]{20,}|-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----)/;
  const hits = [];
  for (const f of tracked) {
    if (!/\.(m?[jt]sx?|json|ya?ml|html|css|md|env[^/]*|example|production)$/i.test(f) || /package-lock\.json$/.test(f)) continue;
    let text;
    try { text = read(f); } catch { continue; }
    const m = pattern.exec(text);
    if (m) hits.push(`${f}: ${m[0].slice(0, 8)}…`);
  }
  assert.deepEqual(hits, []);
});
