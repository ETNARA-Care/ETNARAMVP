import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const activeBackend = "https://etnara-care-backend-staging-production-2a3a.up.railway.app";

test("CI and Pages build against the active Railway backend", async () => {
  const [ci, deploy] = await Promise.all([
    readFile(new URL("../../.github/workflows/etnara-frontend-ci.yml", import.meta.url), "utf8"),
    readFile(new URL("../../.github/workflows/deploy.yml", import.meta.url), "utf8"),
  ]);

  assert.match(ci, new RegExp(`VITE_API_URL: ${activeBackend}`));
  assert.match(deploy, new RegExp(`VITE_API_URL: ${activeBackend}`));
  assert.doesNotMatch(ci, /production-d460/);
  assert.doesNotMatch(deploy, /production-d460/);
});

// Cloudflare Fase 0 · H15: one source for the backend URL. The workflows set it; the .env files that are
// committed must not define a different one (a manual build used to point at a stale backend).
test("committed .env files do not define a backend URL of their own", async () => {
  for (const name of [".env.production", ".env.example"]) {
    const text = await readFile(new URL(`../${name}`, import.meta.url), "utf8");
    const active = text.split("\n").filter((line) => /^\s*(export\s+)?VITE_API_URL\s*=/.test(line));
    assert.deepEqual(active, [], `${name} must not set VITE_API_URL`);
    assert.doesNotMatch(text, /production-(d460|b0b7)/, `${name} must not mention retired backends`);
  }
});

test("CI and deploy use exactly the same backend URL", async () => {
  const pick = (text) => [...text.matchAll(/VITE_API_URL:\s*(\S+)/g)].map((m) => m[1]);
  const [ci, deploy] = await Promise.all([
    readFile(new URL("../../.github/workflows/etnara-frontend-ci.yml", import.meta.url), "utf8"),
    readFile(new URL("../../.github/workflows/deploy.yml", import.meta.url), "utf8"),
  ]);
  assert.deepEqual([...new Set([...pick(ci), ...pick(deploy)])], [activeBackend]);
});
