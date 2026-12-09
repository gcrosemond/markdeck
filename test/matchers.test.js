import assert from "node:assert/strict";
import test from "node:test";

import { MATCH_TYPES, matchesValue } from "../src/matchers.js";

test("exposes match methods in the shared UI order", () => {
  assert.deepEqual(MATCH_TYPES, ["regex", "contains", "exact", "startsWith", "endsWith"]);
});

test("matches values with every shared method", () => {
  const value = "https://example.com/library/movie/42";
  assert.equal(matchesValue(value, "regex", "movie/\\d+$"), true);
  assert.equal(matchesValue(value, "contains", "library/movie"), true);
  assert.equal(matchesValue(value, "exact", value), true);
  assert.equal(matchesValue(value, "startsWith", "https://example.com"), true);
  assert.equal(matchesValue(value, "endsWith", "/42"), true);
  assert.equal(matchesValue(value, "contains", ""), true);
});
