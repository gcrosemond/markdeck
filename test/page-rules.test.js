import assert from "node:assert/strict";
import test from "node:test";

import {
  createBookmarkIndicatorPageRule,
  createBookmarkTitlePageRule,
  normalizePageRules,
  reorderPageRules,
  resolvePageRuleActions,
  styledFaviconIcon,
} from "../src/page-rules.js";

const bookmark = {
  title: "Saved title",
  rawPath: "/Bookmarks bar/Movies",
  virtualPath: "/Bookmarks bar/downloaded/studio",
};

test("provides the former hardcoded bookmark cue as the default page rule", () => {
  const rules = normalizePageRules(undefined);
  assert.equal(rules.length, 1);
  assert.equal(rules[0].type, "bookmarkIndicator");
  assert.equal(rules[0].enabled, true);
});

test("resolves title and indicator rules by URL and virtual path", () => {
  const title = createBookmarkTitlePageRule("title");
  title.config.matchType = "regex";
  title.config.urlPattern = "example\\.com";
  const indicator = createBookmarkIndicatorPageRule("indicator");
  indicator.config.pathSource = "virtual";
  indicator.config.pathMatchType = "startsWith";
  indicator.config.pathPattern = "/Bookmarks bar/downloaded";
  indicator.config.badgeColor = "#123456";

  const result = resolvePageRuleActions(
    [title, indicator],
    "https://example.com/movie/42",
    [bookmark],
  );
  assert.equal(result.title, "Saved title");
  assert.match(decodeURIComponent(result.iconUrl), /#123456/);
});

test("does not apply an indicator when its selected path does not match", () => {
  const indicator = createBookmarkIndicatorPageRule("indicator");
  indicator.config.pathSource = "raw";
  indicator.config.pathMatchType = "contains";
  indicator.config.pathPattern = "/downloaded";
  assert.equal(
    resolvePageRuleActions([indicator], "https://example.com", [bookmark]).iconUrl,
    undefined,
  );
});

test("matches bookmark-title rules against raw or virtual paths", () => {
  const title = createBookmarkTitlePageRule("title");
  title.config.pathSource = "virtual";
  title.config.pathMatchType = "contains";
  title.config.pathPattern = "/downloaded/";
  assert.equal(
    resolvePageRuleActions([title], "https://example.com", [bookmark]).title,
    "Saved title",
  );

  title.config.pathSource = "raw";
  assert.equal(
    resolvePageRuleActions([title], "https://example.com", [bookmark]).title,
    undefined,
  );
});

test("migrates existing title rules to an all-paths condition", () => {
  const [title] = normalizePageRules([{
    id: "title",
    name: "Title",
    enabled: true,
    type: "bookmarkTitle",
    config: { matchType: "contains", urlPattern: "example.com" },
  }]);
  assert.deepEqual(
    {
      pathSource: title.config.pathSource,
      pathMatchType: title.config.pathMatchType,
      pathPattern: title.config.pathPattern,
    },
    { pathSource: "either", pathMatchType: "contains", pathPattern: "" },
  );
});

test("preserves a rule group while normalizing page rules", () => {
  const rule = createBookmarkTitlePageRule("title");
  rule.groupId = "titles";
  assert.equal(normalizePageRules([rule])[0].groupId, "titles");
});

test("reorders page rules", () => {
  const first = createBookmarkTitlePageRule("first");
  const second = createBookmarkIndicatorPageRule("second");
  assert.deepEqual(
    reorderPageRules([first, second], "first", "second", true).map((rule) => rule.id),
    ["second", "first"],
  );
});

test("renders favicon effects and a configurable overlay badge", () => {
  const icon = styledFaviconIcon("data:image/png;base64,abc", {
    effect: "grayscale",
    badgeEnabled: true,
    badgeColor: "#123456",
    badgeShape: "rounded",
    badgeSymbol: "check",
    badgePosition: "center",
    badgeSize: "large",
    symbolSize: "small",
    symbolOpacity: 0.35,
  });
  const svg = decodeURIComponent(icon);
  assert.match(svg, /saturate/);
  assert.match(svg, /#123456/);
  assert.match(svg, /✓/);
  assert.match(svg, /opacity="0.35"/);
});

test("renders circular and rounded favicon outlines", () => {
  const original = "data:image/png;base64,abc";
  const circle = decodeURIComponent(styledFaviconIcon(original, {
    effect: "outline",
    outlineShape: "circle",
    outlineColor: "#abcdef",
  }));
  assert.match(circle, /clipPath id="iconClip"><circle/);
  assert.match(circle, /stroke="#abcdef"/);

  const rounded = decodeURIComponent(styledFaviconIcon(original, {
    effect: "outline",
    outlineShape: "rounded",
    outlineColor: "#123456",
  }));
  assert.match(rounded, /clipPath id="iconClip"><rect/);
  assert.match(rounded, /stroke="#123456"/);
});
