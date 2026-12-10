import { matchesValue, normalizeMatchType } from "./matchers.js";

export const REGEX_VIRTUAL_FOLDER_TYPE = "regexVirtualFolder";
export const RULE_STATE_TYPE = "ruleState";
export const TITLE_PATH_RULE_ID = "global-title-paths";
export const DOWNLOADED_PREFIX_RULE_ID = "global-downloaded-prefix";

export function createDefaultRules() {
  return [
    {
      id: DOWNLOADED_PREFIX_RULE_ID,
      name: "Downloaded prefix",
      enabled: false,
      scope: { type: "global" },
      type: REGEX_VIRTUAL_FOLDER_TYPE,
      config: {
        matchType: "contains",
        urlPattern: "",
        pattern: "^_\\s*(.+)$",
        flags: "",
        folder: "downloaded",
        title: "$1",
        repeat: false,
      },
    },
    {
      id: TITLE_PATH_RULE_ID,
      name: "Title paths",
      enabled: true,
      scope: { type: "global" },
      type: REGEX_VIRTUAL_FOLDER_TYPE,
      config: {
        matchType: "contains",
        urlPattern: "",
        pattern: "^\\s*([^/]+?)\\s*/\\s*(.+)$",
        flags: "",
        folder: "$1",
        title: "$2",
        repeat: true,
      },
    },
  ];
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeFlags(value) {
  return [...new Set(String(value ?? "").match(/[imsu]/g) ?? [])].join("");
}

function legacyRule(rule, action, scope) {
  if (action.type === "virtualPath") {
    const separator = escapeRegex(action.separator);
    return {
      id: rule.id,
      name: rule.name || "Title paths",
      enabled: rule.enabled !== false,
      scope,
      overrides: scope.type === "folder" ? TITLE_PATH_RULE_ID : undefined,
      type: REGEX_VIRTUAL_FOLDER_TYPE,
      config: {
        matchType: "contains",
        urlPattern: "",
        pattern: `^\\s*(.+?)\\s*${separator}\\s*(.+)$`,
        flags: "",
        folder: "$1",
        title: "$2",
        repeat: true,
      },
    };
  }
  if (action.type === "prefixPath") {
    return {
      id: rule.id,
      name: rule.name || "Downloaded prefix",
      enabled: rule.enabled !== false,
      scope,
      overrides: scope.type === "folder" ? DOWNLOADED_PREFIX_RULE_ID : undefined,
      type: REGEX_VIRTUAL_FOLDER_TYPE,
      config: {
        matchType: "contains",
        urlPattern: "",
        pattern: `^${escapeRegex(action.prefix)}\\s*(.+)$`,
        flags: "",
        folder: action.path,
        title: "$1",
        repeat: false,
      },
    };
  }
  return undefined;
}

export function normalizeRules(value) {
  const source = Array.isArray(value) ? value : createDefaultRules();
  return source.flatMap((rule) => {
    const scope = rule?.scope;
    const validScope =
      scope?.type === "global" ||
      (scope?.type === "folder" && typeof scope.folderId === "string");
    if (typeof rule?.id !== "string" || !validScope) {
      return [];
    }
    const normalizedScope = scope.type === "global"
      ? { type: "global" }
      : { type: "folder", folderId: scope.folderId };
    const legacy = legacyRule(rule, rule.actions?.[0] ?? {}, normalizedScope);
    if (legacy) {
      return [legacy];
    }
    if (
      normalizedScope.type === "folder" &&
      rule.type === RULE_STATE_TYPE &&
      typeof rule.overrides === "string"
    ) {
      return [{
        id: rule.id,
        name: typeof rule.name === "string" ? rule.name : "Rule state",
        enabled: rule.enabled !== false,
        scope: normalizedScope,
        overrides: rule.overrides,
        type: RULE_STATE_TYPE,
      }];
    }
    if (rule.type !== REGEX_VIRTUAL_FOLDER_TYPE || !rule.config) {
      return [];
    }
    return [{
      id: rule.id,
      name: typeof rule.name === "string" ? rule.name : "Untitled rule",
      enabled: rule.enabled !== false,
      ...(typeof rule.groupId === "string" && rule.groupId && { groupId: rule.groupId }),
      scope: normalizedScope,
      overrides: typeof rule.overrides === "string" ? rule.overrides : undefined,
      type: REGEX_VIRTUAL_FOLDER_TYPE,
      config: {
        matchType: normalizeMatchType(rule.config.matchType),
        urlPattern: String(rule.config.urlPattern ?? ""),
        pattern: String(rule.config.pattern ?? ""),
        flags: normalizeFlags(rule.config.flags),
        folder: String(rule.config.folder ?? ""),
        title: String(rule.config.title ?? "$1"),
        repeat: rule.config.repeat === true,
      },
    }];
  });
}

export const ensureDefaultRules = normalizeRules;

export function ruleType(rule) {
  return rule.type;
}

export function validateRegexRule(rule) {
  if (rule.type !== REGEX_VIRTUAL_FOLDER_TYPE) {
    return "Unsupported rule type";
  }
  if (!rule.name.trim()) {
    return "Rule name cannot be empty";
  }
  if (!rule.config.pattern) {
    return "Regex cannot be empty";
  }
  if (!rule.config.folder) {
    return "Folder output cannot be empty";
  }
  if (!rule.config.title) {
    return "Remaining title cannot be empty";
  }
  if (rule.config.matchType === "regex" && rule.config.urlPattern) {
    try {
      new RegExp(rule.config.urlPattern);
    } catch (error) {
      return `URL: ${error instanceof Error ? error.message : "Invalid regular expression"}`;
    }
  }
  try {
    new RegExp(rule.config.pattern, normalizeFlags(rule.config.flags));
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid regular expression";
  }
  return undefined;
}

function folderPath(root, folderId, path = []) {
  if (root.id === folderId) {
    return [...path, root];
  }
  for (const child of root.children ?? []) {
    if (!child.url) {
      const result = folderPath(child, folderId, [...path, root]);
      if (result) {
        return result;
      }
    }
  }
  return undefined;
}

function applyOverrides(effective, overrides) {
  const result = [...effective];
  for (const override of overrides) {
    const index = override.overrides
      ? result.findIndex((rule) => rule.id === override.overrides)
      : -1;
    if (index >= 0) {
      result[index] = override.type === RULE_STATE_TYPE
        ? {
            ...result[index],
            enabled: override.enabled,
            scope: override.scope,
            stateRuleId: override.id,
          }
        : {
            ...override,
            id: result[index].id,
            sourceRuleId: override.id,
          };
    } else {
      result.push(override);
    }
  }
  return result;
}

export function getRuleStateSource(root, value, folderId, globalRuleId) {
  const rules = normalizeRules(value);
  let source = rules.find(
    (rule) => rule.scope.type === "global" && rule.id === globalRuleId,
  );
  for (const folder of folderPath(root, folderId) ?? []) {
    source = rules.findLast(
      (rule) =>
        rule.scope.type === "folder" &&
        rule.scope.folderId === folder.id &&
        rule.overrides === globalRuleId,
    ) ?? source;
  }
  return source;
}

export function getEffectiveRules(root, value, folderId) {
  const rules = normalizeRules(value);
  let effective = rules.filter((rule) => rule.scope.type === "global");
  for (const folder of folderPath(root, folderId) ?? []) {
    effective = applyOverrides(
      effective,
      rules.filter(
        (rule) => rule.scope.type === "folder" && rule.scope.folderId === folder.id,
      ),
    );
  }
  return effective;
}

function trimmedToken(text, absoluteStart = 0) {
  const leading = text.length - text.trimStart().length;
  const trailing = text.length - text.trimEnd().length;
  return {
    text: text.slice(leading, text.length - trailing),
    start: absoluteStart + leading,
    end: absoluteStart + text.length - trailing,
    sourceBacked: true,
  };
}

function expandTemplate(template, match, token) {
  const exactGroup = template.match(/^\$(\d+)$/);
  if (exactGroup) {
    const index = Number(exactGroup[1]);
    const range = match.indices?.[index];
    if (range && token.sourceBacked) {
      return {
        text: match[index] ?? "",
        start: token.start + range[0],
        end: token.start + range[1],
        sourceBacked: true,
      };
    }
  }
  const text = template.replace(/\$(\d+|&)/g, (_, reference) =>
    reference === "&" ? match[0] : (match[Number(reference)] ?? ""),
  );
  return { text, start: 0, end: 0, sourceBacked: false };
}

function applyRegexRule(token, rule) {
  let regex;
  try {
    regex = new RegExp(rule.config.pattern, `${normalizeFlags(rule.config.flags)}d`);
  } catch {
    return undefined;
  }
  const match = regex.exec(token.text);
  if (!match) {
    return undefined;
  }
  const folder = expandTemplate(rule.config.folder, match, token);
  const title = expandTemplate(rule.config.title, match, token);
  return {
    folder: {
      title: folder.text.trim(),
      range: folder.sourceBacked ? [folder.start, folder.end] : undefined,
      ruleId: rule.sourceRuleId ?? rule.id,
      synthetic: !folder.sourceBacked,
    },
    title: title.sourceBacked
      ? trimmedToken(title.text, title.start)
      : { ...title, text: title.text.trim() },
  };
}

function applyRules(bookmark, rules, applyFolderOverrides = (_, effective) => effective) {
  let title = trimmedToken(bookmark.title);
  const path = [];
  let effectiveRules = rules;
  for (let ruleIndex = 0; ruleIndex < effectiveRules.length; ruleIndex += 1) {
    let rule = effectiveRules[ruleIndex];
    let urlMatches = false;
    try {
      urlMatches = matchesValue(bookmark.url, rule.config.matchType, rule.config.urlPattern);
    } catch {
      urlMatches = false;
    }
    if (!rule.enabled || !urlMatches || validateRegexRule(rule)) {
      continue;
    }
    const limit = rule.config.repeat ? 100 : 1;
    for (let iteration = 0; iteration < limit; iteration += 1) {
      const result = applyRegexRule(title, rule);
      if (!result || !result.folder.title) {
        break;
      }
      const unchanged = result.title.text === title.text;
      path.push(result.folder);
      title = result.title;
      effectiveRules = applyFolderOverrides(path, effectiveRules);
      rule = effectiveRules.find((candidate) => candidate.id === rule.id) ?? rule;
      if (unchanged || !rule.enabled) {
        break;
      }
    }
  }
  return {
    title: title.text,
    titleRange: title.sourceBacked ? [title.start, title.end] : undefined,
    path,
  };
}

export function replaceSourceRange(source, range, replacement) {
  return `${source.slice(0, range[0])}${replacement}${source.slice(range[1])}`;
}

export function buildPresentationTree(root, value) {
  const rules = normalizeRules(value);
  const globalRules = rules.filter((rule) => rule.scope.type === "global");

  function transformFolder(folder, inheritedRules = globalRules) {
    const effectiveRules = applyOverrides(
      inheritedRules,
      rules.filter(
        (rule) => rule.scope.type === "folder" && rule.scope.folderId === folder.id,
      ),
    );
    const transformed = { ...folder, children: [] };
    const virtualFolders = new Map();

    for (const child of folder.children ?? []) {
      if (!child.url) {
        transformed.children.push(transformFolder(child, effectiveRules));
        continue;
      }
      const presentation = applyRules(child, effectiveRules, (path, currentRules) => {
        const virtualId = `virtual:${folder.id}:${path
          .map((segment) => encodeURIComponent(segment.title))
          .join("/")}`;
        return applyOverrides(
          currentRules,
          rules.filter(
            (rule) => rule.scope.type === "folder" && rule.scope.folderId === virtualId,
          ),
        );
      });
      if (presentation.path.length === 0) {
        transformed.children.push({ ...child });
        continue;
      }

      let children = transformed.children;
      let parentId = folder.id;
      const cumulativePath = [];
      for (const segment of presentation.path) {
        cumulativePath.push(segment.title);
        const key = cumulativePath.join("\u0000");
        let virtualFolder = virtualFolders.get(key);
        if (!virtualFolder) {
          virtualFolder = {
            id: `virtual:${folder.id}:${cumulativePath.map(encodeURIComponent).join("/")}`,
            title: segment.title,
            parentId,
            physicalParentId: folder.id,
            virtual: true,
            path: [...cumulativePath],
            dateAdded: child.dateAdded,
            renameTargets: [],
            children: [],
          };
          virtualFolders.set(key, virtualFolder);
          children.push(virtualFolder);
        }
        virtualFolder.renameTargets.push({
          bookmarkId: child.id,
          sourceTitle: child.title,
          range: segment.range,
          ruleId: segment.ruleId,
          synthetic: segment.synthetic,
        });
        children = virtualFolder.children;
        parentId = virtualFolder.id;
      }

      children.push({
        ...child,
        title: presentation.title,
        titleRange: presentation.titleRange,
        parentId,
        sourceId: child.id,
        sourceTitle: child.title,
        derivedTitle: true,
      });
    }
    return transformed;
  }
  return transformFolder(root);
}
