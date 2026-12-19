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

// O-5 (dictamen DUET 18-dic): cambiar de organización durante «Cargar más» no debe mezclar turnos de la anterior.
test("O-5: an organization change resets pagination and discards answers for the previous organization", () => {
  const page = read("src/pages/agency/AgencyShiftsPage.tsx");
  // Reset on organization change, declared BEFORE the load effect (effects run in order).
  const reset = page.indexOf("    currentOrg.current = organizationId;\n    shownCount.current = 0;\n    setNextCursor(null);\n    setLoadingMore(false);\n");
  // Functional check 18-dic: the previous organization's list and per-shift data are cleared at once (loading state),
  // so they never stay on screen while the new organization loads.
  const resetBody = page.slice(reset, page.indexOf("  }, [organizationId]);", reset));
  for (const clear of ["setShifts(null);", "setError(false);", "setAssignmentByShift({});", "setOffersByShift({});", "setPunches(null);", "setRecipients([]);", "setWorkers([]);"]) assert.ok(resetBody.includes(clear), clear);
  const loadEffect = page.indexOf("useEffect(() => { void load(); }, [load]);");
  assert.ok(reset > 0 && loadEffect > reset, "reset effect must exist and run before the load effect");
  // Both loaders remember which organization asked and drop the answer if it is no longer current.
  assert.equal((page.match(/const requestOrg = organizationId;\n    const stale = \(\) => currentOrg\.current !== requestOrg;/g) ?? []).length, 2);
  const load = page.slice(page.indexOf("const load = useCallback("), page.indexOf("const loadMore = useCallback("));
  const more = page.slice(page.indexOf("const loadMore = useCallback("), page.indexOf("useEffect(() => { void load(); }, [load]);"));
  // load(): no state is written after an await unless the organization is still the same.
  assert.match(load, /\]\);\n      if \(stale\(\)\) return;\n      setPunches\(punchRows\);/);
  assert.match(load, /if \(stale\(\)\) return;\n      setOffersByShift\(Object\.fromEntries\(offerRows\)\);/);
  assert.match(load, /\} catch \{\n      if \(stale\(\)\) return;\n      setError\(true\);/);
  // loadMore(): checked after the page and again before merging; no toast or flag change for an old organization.
  assert.match(more, /cursor: nextCursor \}\);\n      if \(stale\(\)\) return;/);
  assert.match(more, /if \(stale\(\)\) return;\n      setShifts\(\(prev\) => \{/);
  assert.match(more, /if \(!stale\(\)\) show\(/);
  assert.match(more, /if \(!stale\(\)\) setLoadingMore\(false\);/);
  // Every state setter in loadMore comes after the last stale() check.
  const lastCheck = more.lastIndexOf("if (stale()) return;");
  for (const setter of ["setShifts(", "setAssignmentByShift(", "setOffersByShift(", "setNextCursor("]) assert.ok(more.indexOf(setter) > lastCheck, setter);
});
