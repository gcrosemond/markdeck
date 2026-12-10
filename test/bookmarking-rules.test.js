import assert from "node:assert/strict";
import test from "node:test";

import {
  createBookmarkingRule,
  createBookmarkingRuleGroup,
  createDestinationFolderRule,
  duplicateBookmarkingRule,
  findBookmarkDestination,
  inspectUrlRegex,
  matchesBookmarkingRuleUrl,
  normalizeBookmarkingRules,
  normalizeBookmarkingRuleGroups,
  orderBookmarkingRulesByGroup,
  reorderBookmarkingRules,
  validateBookmarkingRule,
} from "../src/bookmarking-rules.js";

test("normalizes named rule groups and drops duplicate ids", () => {
  assert.deepEqual(normalizeBookmarkingRuleGroups([
    createBookmarkingRuleGroup("images"),
    { id: "images", name: "Duplicate" },
    { id: "folders", name: "Folders" },
  ]), [
    { id: "images", name: "New group" },
    { id: "folders", name: "Folders" },
  ]);
});

test("orders ungrouped rules before named groups", () => {
  const rules = [
    { id: "folder", groupId: "folders" },
    { id: "plain" },
    { id: "image", groupId: "images" },
  ];
  assert.deepEqual(
    orderBookmarkingRulesByGroup(rules, [
      { id: "images", name: "Images" },
      { id: "folders", name: "Folders" },
    ]).map((rule) => rule.id),
    ["plain", "image", "folder"],
  );
});

test("normalizes CSS and XPath page-image rules", () => {
  assert.deepEqual(normalizeBookmarkingRules([
    {
      id: "css",
      name: "Cover",
      enabled: true,
      type: "pageImage",
      config: { selectorType: "css", selector: "#cover img", overwrite: false },
    },
    {
      id: "xpath",
      name: "Poster",
      enabled: false,
      type: "pageImage",
      config: { selectorType: "xpath", selector: "//*[@id='poster']", overwrite: true },
    },
  ]), [
    {
      id: "css",
      name: "Cover",
      enabled: true,
      type: "pageImage",
      config: {
        matchType: "contains",
        urlPattern: "",
        selectors: [{ type: "css", expression: "#cover img" }],
        sourceType: "auto",
        overwrite: false,
      },
    },
    {
      id: "xpath",
      name: "Poster",
      enabled: false,
      type: "pageImage",
      config: {
        matchType: "contains",
        urlPattern: "",
        selectors: [{ type: "xpath", expression: "//*[@id='poster']" }],
        sourceType: "auto",
        overwrite: true,
      },
    },
  ]);
});

test("normalizes background-image and destination-folder rules", () => {
  assert.deepEqual(normalizeBookmarkingRules([
    {
      id: "background",
      name: "Performer",
      type: "pageImage",
      config: {
        selector: ".performer",
        fallbackSelectors: [".poster img", ""],
        sourceType: "background",
      },
    },
    {
      id: "route",
      name: "Movies",
      type: "destinationFolder",
      config: { matchType: "regex", urlPattern: "/movie/", folderId: "42" },
    },
  ]), [
    {
      id: "background",
      name: "Performer",
      enabled: true,
      type: "pageImage",
      config: {
        matchType: "contains",
        urlPattern: "",
        selectors: [
          { type: "css", expression: ".performer" },
          { type: "css", expression: ".poster img" },
        ],
        sourceType: "background",
        overwrite: false,
      },
    },
    {
      id: "route",
      name: "Movies",
      enabled: true,
      type: "destinationFolder",
      config: { matchType: "regex", urlPattern: "/movie/", folderId: "42" },
    },
  ]);
});

test("new bookmarking rules require a selector", () => {
  const rule = createBookmarkingRule("rule-id");
  assert.match(validateBookmarkingRule(rule), /selector/);
  rule.config.selectors[0].expression = "main img";
  assert.equal(validateBookmarkingRule(rule), undefined);
});

test("preserves ordered selectors with independent types", () => {
  const [rule] = normalizeBookmarkingRules([{
    id: "mixed",
    type: "pageImage",
    config: { selectors: [
      { type: "xpath", expression: "//*[@id='poster']" },
      { type: "css", expression: ".fallback img" },
    ] },
  }]);
  assert.deepEqual(rule.config.selectors, [
    { type: "xpath", expression: "//*[@id='poster']" },
    { type: "css", expression: ".fallback img" },
  ]);
});

test("preserves the video poster image source", () => {
  const [rule] = normalizeBookmarkingRules([{
    id: "poster",
    type: "pageImage",
    config: {
      selectors: [{ type: "css", expression: "video[poster]" }],
      sourceType: "poster",
    },
  }]);
  assert.equal(rule.config.sourceType, "poster");
});

test("matches bookmarking rules against URLs with every supported mode", () => {
  const rule = createBookmarkingRule("rule-id");
  const url = "https://example.com/library/movie/42";
  for (const [matchType, urlPattern, expected] of [
    ["contains", "library/movie", true],
    ["startsWith", "https://example.com/library", true],
    ["exact", url, true],
    ["exact", "https://example.com", false],
    ["endsWith", "/movie/42", true],
    ["regex", "example\\.com/.+/42$", true],
  ]) {
    rule.config.matchType = matchType;
    rule.config.urlPattern = urlPattern;
    assert.equal(matchesBookmarkingRuleUrl(rule, url), expected, matchType);
  }
});

test("validates URL regular expressions", () => {
  const rule = createBookmarkingRule("rule-id");
  rule.config.selectors[0].expression = "img";
  rule.config.matchType = "regex";
  rule.config.urlPattern = "[";
  assert.match(validateBookmarkingRule(rule), /regular expression|unterminated|character class/i);
});

test("selects the first matching valid destination folder", () => {
  const missing = createDestinationFolderRule("missing");
  missing.name = "Missing";
  missing.config.folderId = "missing-folder";
  const movies = createDestinationFolderRule("movies");
  movies.name = "Movies";
  movies.config.urlPattern = "/movie/";
  movies.config.folderId = "42";

  assert.deepEqual(
    findBookmarkDestination(
      [missing, movies],
      "https://example.com/movie/7",
      new Set(["42"]),
    ),
    { folderId: "42", ruleName: "Movies" },
  );
  movies.config.folderId = "";
  assert.match(validateBookmarkingRule(movies), /destination folder/i);
});

test("inspects numbered and named URL regex captures", () => {
  assert.deepEqual(
    inspectUrlRegex(
      "^https://(?<site>[^/]+)/movie/(\\d+)(?:/(draft))?$",
      "https://example.com/movie/42",
    ),
    {
      matched: true,
      fullMatch: "https://example.com/movie/42",
      captures: ["example.com", "42", undefined],
      namedCaptures: { site: "example.com" },
    },
  );
  assert.equal(inspectUrlRegex("/movie/(\\d+)$", "https://example.com/show/42").matched, false);
  assert.match(inspectUrlRegex("[", "https://example.com").error, /regular expression/i);
});

test("duplicates and reorders bookmarking rules", () => {
  const first = createBookmarkingRule("first");
  first.name = "Cover";
  first.groupId = "images";
  const copy = duplicateBookmarkingRule(first, "copy");
  const third = createBookmarkingRule("third");

  assert.equal(copy.name, "Cover copy");
  assert.equal(copy.groupId, "images");
  assert.notEqual(copy.config, first.config);
  assert.notEqual(copy.config.selectors, first.config.selectors);
  assert.notEqual(copy.config.selectors[0], first.config.selectors[0]);
  assert.deepEqual(
    reorderBookmarkingRules([first, copy, third], "first", "third", true).map((rule) => rule.id),
    ["copy", "third", "first"],
  );
});
