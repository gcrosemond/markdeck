import assert from "node:assert/strict";
import test from "node:test";

import {
  buildPresentationTree,
  createDefaultRules,
  ensureDefaultRules,
  getEffectiveRules,
  getRuleStateSource,
  normalizeRules,
  REGEX_VIRTUAL_FOLDER_TYPE,
  RULE_STATE_TYPE,
  replaceSourceRange,
  TITLE_PATH_RULE_ID,
  validateRegexRule,
} from "../src/rules.js";

const tree = {
  id: "0",
  title: "",
  children: [
    {
      id: "1",
      title: "Bookmarks bar",
      children: [
        { id: "2", title: "Work / Docs / API", url: "https://api.example", dateAdded: 2 },
        { id: "3", title: "Work / Docs / Guide", url: "https://guide.example", dateAdded: 3 },
        { id: "4", title: "Plain", url: "https://plain.example", dateAdded: 4 },
      ],
    },
  ],
};

test("normalizes defaults and preserves an intentionally empty rule list", () => {
  assert.equal(normalizeRules(undefined)[1].id, TITLE_PATH_RULE_ID);
  assert.deepEqual(normalizeRules([]), []);
  assert.deepEqual(normalizeRules([{ id: "bad", scope: { type: "folder" }, actions: [] }]), []);
  assert.deepEqual(ensureDefaultRules([createDefaultRules()[1]]).map((rule) => rule.id), [
    TITLE_PATH_RULE_ID,
  ]);
});

test("preserves a group on global organization rules", () => {
  const rule = createDefaultRules()[0];
  rule.groupId = "folders";
  assert.equal(normalizeRules([rule])[0].groupId, "folders");
});

test("migrates the two legacy actions to regex virtual-folder rules", () => {
  const migrated = normalizeRules([
    {
      id: "old-prefix",
      name: "Prefix",
      enabled: true,
      scope: { type: "global" },
      actions: [{ type: "prefixPath", prefix: "_", path: "downloaded" }],
    },
    {
      id: "old-path",
      name: "Path",
      enabled: true,
      scope: { type: "global" },
      actions: [{ type: "virtualPath", separator: "/" }],
    },
  ]);
  assert.deepEqual(migrated.map((rule) => rule.type), [
    REGEX_VIRTUAL_FOLDER_TYPE,
    REGEX_VIRTUAL_FOLDER_TYPE,
  ]);
  assert.equal(validateRegexRule(migrated[0]), undefined);
});

test("applies prefix and path rules in their declared order", () => {
  const orderedTree = structuredClone(tree);
  orderedTree.children[0].children = [
    { id: "7", title: "_ studio / movie", url: "https://movie.example" },
  ];
  const rules = createDefaultRules();
  rules[0].enabled = true;
  const presented = buildPresentationTree(orderedTree, rules).children[0];

  assert.equal(presented.children[0].title, "downloaded");
  assert.equal(presented.children[0].children[0].title, "studio");
  assert.equal(presented.children[0].renameTargets[0].synthetic, true);
  assert.deepEqual(presented.children[0].children[0].renameTargets[0].range, [2, 8]);
  assert.equal(presented.children[0].children[0].children[0].title, "movie");
  assert.deepEqual(
    presented.children[0].children[0].children[0].titleRange,
    [11, 16],
  );

  const reversed = buildPresentationTree(orderedTree, [...rules].reverse()).children[0];
  assert.equal(reversed.children[0].title, "_ studio");
  assert.equal(replaceSourceRange("_ studio / movie", [11, 16], "film"), "_ studio / film");
});

test("creates stable virtual folders without mutating bookmarks", () => {
  const presented = buildPresentationTree(tree, createDefaultRules());
  const bar = presented.children[0];
  const work = bar.children[0];
  const docs = work.children[0];

  assert.equal(work.id, "virtual:1:Work");
  assert.equal(docs.id, "virtual:1:Work/Docs");
  assert.deepEqual(docs.children.map((node) => node.title), ["API", "Guide"]);
  assert.equal(docs.children[0].id, "2");
  assert.equal(bar.children[1].title, "Plain");
  assert.equal(tree.children[0].children[0].title, "Work / Docs / API");
});

test("leaves titles unchanged when the rule is disabled", () => {
  const rules = createDefaultRules();
  rules.find((rule) => rule.id === TITLE_PATH_RULE_ID).enabled = false;
  const bar = buildPresentationTree(tree, rules).children[0];

  assert.deepEqual(bar.children.map((node) => node.title), [
    "Work / Docs / API",
    "Work / Docs / Guide",
    "Plain",
  ]);
});

test("scopes organization rules with the shared URL matcher", () => {
  const rules = createDefaultRules();
  const titlePaths = rules.find((rule) => rule.id === TITLE_PATH_RULE_ID);
  titlePaths.config.matchType = "endsWith";
  titlePaths.config.urlPattern = "api.example";
  const bar = buildPresentationTree(tree, rules).children[0];

  assert.equal(bar.children[0].title, "Work");
  assert.equal(bar.children[1].title, "Work / Docs / Guide");
});

test("inherits the nearest folder rule", () => {
  const nestedTree = structuredClone(tree);
  nestedTree.children[0].children.push({
    id: "5",
    title: "Nested",
    children: [{ id: "6", title: "One > Two", url: "https://nested.example" }],
  });
  const rules = [
    ...createDefaultRules(),
    {
      id: "folder:1:title-paths",
      name: "Title paths",
      enabled: true,
      scope: { type: "folder", folderId: "1" },
      actions: [{ type: "virtualPath", separator: ">" }],
    },
  ];

  assert.equal(
    getEffectiveRules(nestedTree, rules, "5").find((rule) => rule.id === TITLE_PATH_RULE_ID)?.sourceRuleId,
    "folder:1:title-paths",
  );
  assert.equal(
    buildPresentationTree(nestedTree, rules).children[0].children.at(-1).children[0].title,
    "One",
  );
});

test("folder rule state overrides trickle down and can be overridden again", () => {
  const nestedTree = structuredClone(tree);
  nestedTree.children[0].children.push({ id: "5", title: "Nested", children: [] });
  const disabled = {
    id: "folder:1:disable-paths",
    name: "Title paths state",
    enabled: false,
    scope: { type: "folder", folderId: "1" },
    overrides: TITLE_PATH_RULE_ID,
    type: RULE_STATE_TYPE,
  };
  const enabled = {
    ...disabled,
    id: "folder:5:enable-paths",
    enabled: true,
    scope: { type: "folder", folderId: "5" },
  };

  assert.equal(
    getEffectiveRules(nestedTree, [...createDefaultRules(), disabled], "5")
      .find((rule) => rule.id === TITLE_PATH_RULE_ID)?.enabled,
    false,
  );
  assert.equal(
    getEffectiveRules(nestedTree, [...createDefaultRules(), disabled, enabled], "5")
      .find((rule) => rule.id === TITLE_PATH_RULE_ID)?.enabled,
    true,
  );
  assert.equal(
    getRuleStateSource(
      nestedTree,
      [...createDefaultRules(), disabled],
      "5",
      TITLE_PATH_RULE_ID,
    )?.scope.folderId,
    "1",
  );
});

test("virtual folder rule states affect deeper virtual segments", () => {
  const disabledInWork = {
    id: "folder:virtual:1:Work:disable-paths",
    name: "Title paths state",
    enabled: false,
    scope: { type: "folder", folderId: "virtual:1:Work" },
    overrides: TITLE_PATH_RULE_ID,
    type: RULE_STATE_TYPE,
  };
  const rules = [...createDefaultRules(), disabledInWork];
  const presented = buildPresentationTree(tree, rules);
  const work = presented.children[0].children[0];

  assert.equal(work.id, "virtual:1:Work");
  assert.deepEqual(work.children.map((node) => node.title), ["Docs / API", "Docs / Guide"]);
  assert.equal(
    getEffectiveRules(presented, rules, work.id)
      .find((rule) => rule.id === TITLE_PATH_RULE_ID)?.enabled,
    false,
  );
  assert.equal(
    getRuleStateSource(presented, rules, work.id, TITLE_PATH_RULE_ID)?.scope.folderId,
    work.id,
  );
});
