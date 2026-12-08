import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// 8-dic-2026: el CI corre en PR apilados sin debilitar main.
const ci = readFileSync(new URL("../../.github/workflows/etnara-frontend-ci.yml", import.meta.url), "utf8");

test("el CI corre en cualquier PR (también apilados), solo con pull_request y token de solo lectura", () => {
  assert.match(ci, /\n  pull_request:\n/);
  assert.doesNotMatch(ci, /pull_request:\n\s+branches:/, "sin filtro de rama base");
  assert.doesNotMatch(ci, /pull_request_target/);
  assert.doesNotMatch(ci, /secrets\./);
  assert.match(ci, /\npermissions:\n  contents: read\n/);
  assert.match(ci, /push:\n    branches: \[main\]/);
});
