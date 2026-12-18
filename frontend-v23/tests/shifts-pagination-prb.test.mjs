import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// PR B (backend: GET /organizations/:id/shifts?open=1&limit=&cursor=). Compatible with a backend without pagination.

test("the API helper asks for a page and tolerates a backend without pagination", () => {
  const api = read("src/api/shifts.ts");
  assert.match(api, /export const SHIFT_PAGE_SIZE = 50;/);
  assert.match(api, /if \(opts\.open\) params\.set\("open", "1"\);/);
  assert.match(api, /params\.set\("limit", String\(opts\.limit \?\? SHIFT_PAGE_SIZE\)\);/);
  assert.match(api, /return \{ shifts: r\.shifts, nextCursor: r\.nextCursor \?\? null \};/);
  // The legacy helper stays for the screens that still need the full list.
  assert.match(api, /export async function listShifts\(organizationId:string,token:string\):Promise<Shift\[\]>/);
});

test("the agency list pages from the server and keeps the browser rule as a safeguard", () => {
  const page = read("src/pages/agency/AgencyShiftsPage.tsx");
  assert.match(page, /fetchOperationalShifts\(organizationId, token, Math\.max\(SHIFT_PAGE_SIZE, shownCount\.current\)\)/);
  assert.match(page, /const operationalShiftRows = shiftRows\.filter\(\(shift\) => isOperationalShift\(shift\)\);/);
  assert.match(page, /const fresh = page\.shifts\.filter\(\(shift\) => isOperationalShift\(shift\)\);/);
  assert.doesNotMatch(page, /listShifts\(organizationId, token\)/);
  // Load more: only when the server says there is more; no duplicates when merging.
  assert.match(page, /\{nextCursor && \(/);
  assert.match(page, /const known = new Set\(\(prev \?\? \[\]\)\.map\(\(shift\) => shift\.id\)\);/);
  assert.match(page, /data-testid="shifts-load-more"/);
  // Details (assignments, offers) only for the shifts of the new page.
  assert.match(page, /fresh\.map\(async \(shift\) => \[shift\.id, await listAssignments\(organizationId, shift\.id, token\)\] as const\)/);
});

test("screens that need every shift keep the full list (no behaviour change)", () => {
  for (const f of ["src/features/agency/useAgencySupervision.ts", "src/pages/agency/practice/PracticeHomePage.tsx", "src/pages/agency/practice/PracticeShiftsPage.tsx"]) {
    assert.match(read(f), /listShifts\(organizationId, token\)/, f);
  }
});
