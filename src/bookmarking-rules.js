import {
  inspectRegex,
  MATCH_TYPES,
  matchesValue,
  normalizeMatchType,
} from "./matchers.js";

export const PAGE_IMAGE_RULE_TYPE = "pageImage";
export const DESTINATION_FOLDER_RULE_TYPE = "destinationFolder";
export const URL_MATCH_TYPES = MATCH_TYPES;
export const IMAGE_SOURCE_TYPES = ["auto", "src", "background", "poster"];

export function createBookmarkingRule(id = crypto.randomUUID()) {
  return {
    id,
    name: "Page image",
    enabled: true,
    type: PAGE_IMAGE_RULE_TYPE,
    config: {
      matchType: "contains",
      urlPattern: "",
      selectors: [{ type: "css", expression: "" }],
      sourceType: "auto",
      overwrite: false,
    },
  };
}

function normalizeImageSelectors(config) {
  if (Array.isArray(config?.selectors) && config.selectors.length > 0) {
    return config.selectors.map((selector) => ({
      type: selector?.type === "xpath" ? "xpath" : "css",
      expression: typeof selector?.expression === "string" ? selector.expression : "",
    }));
  }
  const type = config?.selectorType === "xpath" ? "xpath" : "css";
  return [
    { type, expression: typeof config?.selector === "string" ? config.selector : "" },
    ...(Array.isArray(config?.fallbackSelectors)
      ? config.fallbackSelectors
          .filter((selector) => typeof selector === "string" && selector.trim())
          .map((expression) => ({ type, expression }))
      : []),
  ];
}

export function createDestinationFolderRule(id = crypto.randomUUID()) {
  return {
    id,
    name: "Destination folder",
    enabled: true,
    type: DESTINATION_FOLDER_RULE_TYPE,
    config: {
      matchType: "contains",
      urlPattern: "",
      folderId: "",
    },
  };
}

export function changeBookmarkingRuleType(rule, type) {
  const replacement = type === DESTINATION_FOLDER_RULE_TYPE
    ? createDestinationFolderRule(rule.id)
    : createBookmarkingRule(rule.id);
  replacement.name = rule.name;
  replacement.enabled = rule.enabled;
  replacement.config.matchType = rule.config.matchType;
  replacement.config.urlPattern = rule.config.urlPattern;
  return replacement;
}

export function normalizeBookmarkingRules(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((rule) => rule && (
      rule.type === PAGE_IMAGE_RULE_TYPE ||
      rule.type === DESTINATION_FOLDER_RULE_TYPE ||
      !rule.type
    ))
    .map((rule, index) => {
      const type = rule.type === DESTINATION_FOLDER_RULE_TYPE
        ? DESTINATION_FOLDER_RULE_TYPE
        : PAGE_IMAGE_RULE_TYPE;
      const shared = {
        matchType: normalizeMatchType(rule.config?.matchType),
        urlPattern: typeof rule.config?.urlPattern === "string" ? rule.config.urlPattern : "",
      };
      return {
        id: typeof rule.id === "string" ? rule.id : `bookmarking-rule-${index + 1}`,
        name: typeof rule.name === "string"
          ? rule.name
          : type === DESTINATION_FOLDER_RULE_TYPE ? "Destination folder" : "Page image",
        enabled: rule.enabled !== false,
        type,
        config: type === DESTINATION_FOLDER_RULE_TYPE ? {
          ...shared,
          folderId: typeof rule.config?.folderId === "string" ? rule.config.folderId : "",
        } : {
          ...shared,
          selectors: normalizeImageSelectors(rule.config),
          sourceType: IMAGE_SOURCE_TYPES.includes(rule.config?.sourceType)
            ? rule.config.sourceType
            : "auto",
          overwrite: rule.config?.overwrite === true,
        },
      };
    });
}

export function validateBookmarkingRule(rule) {
  if (!rule.name.trim()) {
    return "Enter a rule name.";
  }
  if (rule.type === DESTINATION_FOLDER_RULE_TYPE && !rule.config.folderId) {
    return "Choose a destination folder.";
  }
  if (rule.type === PAGE_IMAGE_RULE_TYPE && !rule.config.selectors[0]?.expression.trim()) {
    return "Enter a CSS selector or XPath expression.";
  }
  if (rule.config.matchType === "regex" && rule.config.urlPattern) {
    try {
      new RegExp(rule.config.urlPattern);
    } catch (error) {
      return error instanceof Error ? error.message : "Invalid URL regular expression.";
    }
  }
}

export function findBookmarkDestination(rules, url, folderIds) {
  const validFolderIds = folderIds instanceof Set ? folderIds : new Set(folderIds);
  for (const rule of rules) {
    if (
      rule.enabled &&
      rule.type === DESTINATION_FOLDER_RULE_TYPE &&
      validFolderIds.has(rule.config.folderId)
    ) {
      try {
        if (matchesBookmarkingRuleUrl(rule, url)) {
          return { folderId: rule.config.folderId, ruleName: rule.name };
        }
      } catch {
        // Invalid regexes are surfaced in the rule editor and skipped at runtime.
      }
    }
  }
}

export function matchesBookmarkingRuleUrl(rule, url) {
  return matchesValue(url, rule.config.matchType, rule.config.urlPattern);
}

export function inspectUrlRegex(pattern, url) {
  return inspectRegex(pattern, url);
}

export function duplicateBookmarkingRule(rule, id = crypto.randomUUID()) {
  return {
    ...rule,
    id,
    name: `${rule.name} copy`,
    config: {
      ...rule.config,
      ...(rule.config.selectors && {
        selectors: rule.config.selectors.map((selector) => ({ ...selector })),
      }),
    },
  };
}

export function reorderBookmarkingRules(rules, draggedId, targetId, after = false) {
  if (draggedId === targetId) {
    return rules;
  }
  const moved = rules.find((rule) => rule.id === draggedId);
  if (!moved || !rules.some((rule) => rule.id === targetId)) {
    return rules;
  }
  const reordered = rules.filter((rule) => rule.id !== draggedId);
  const targetIndex = reordered.findIndex((rule) => rule.id === targetId);
  reordered.splice(targetIndex + (after ? 1 : 0), 0, moved);
  return reordered;
}
