import {
  MATCH_TYPES,
  matchesValue,
  normalizeMatchType,
} from "./matchers.js";

export const BOOKMARK_TITLE_PAGE_RULE_TYPE = "bookmarkTitle";
export const BOOKMARK_INDICATOR_PAGE_RULE_TYPE = "bookmarkIndicator";
export const BOOKMARK_PATH_SOURCES = ["raw", "virtual", "either"];
export const FAVICON_EFFECTS = ["none", "grayscale", "sepia", "invert", "dim", "outline"];
export const OUTLINE_SHAPES = ["circle", "rounded"];
export const BADGE_SHAPES = ["circle", "rounded"];
export const BADGE_SYMBOLS = ["bookmark", "check", "star", "dot", "none"];
export const BADGE_POSITIONS = [
  "topLeft", "topCenter", "topRight",
  "middleLeft", "center", "middleRight",
  "bottomLeft", "bottomCenter", "bottomRight",
];
export const BADGE_SIZES = ["small", "medium", "large"];
export const SYMBOL_SIZES = ["small", "medium", "large"];

function safeColor(value) {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#2f7656";
}

function svgData(markup) {
  return `data:image/svg+xml,${encodeURIComponent(markup)}`;
}

function badgeSymbol(config, x, y, badgeSize) {
  const symbol = config.badgeSymbol ?? "bookmark";
  if (symbol === "none") {
    return "";
  }
  const scales = { small: 0.48, medium: 0.68, large: 0.86 };
  const size = badgeSize * (scales[config.symbolSize] ?? scales.medium);
  const opacity = Math.min(1, Math.max(0, Number(config.symbolOpacity ?? 1)));
  let markup;
  if (symbol === "bookmark") {
    const width = size * 0.58;
    const height = size * 0.8;
    const left = x - width / 2;
    const top = y - height / 2;
    markup = `<path d="M${left} ${top}h${width}v${height}l-${width / 2}-${height * 0.25}L${left} ${top + height}z" fill="white"/>`;
  } else {
    const glyph = symbol === "check" ? "✓" : symbol === "star" ? "★" : "•";
    markup = `<text x="${x}" y="${y}" fill="white" font-family="Arial,sans-serif" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central">${glyph}</text>`;
  }
  return `<g opacity="${opacity}">${markup}</g>`;
}

function badgeMarkup(config, overlay = false) {
  const sizes = { small: 10, medium: 14, large: 18 };
  const size = overlay ? sizes[config.badgeSize] ?? 14 : 30;
  const positions = {
    topLeft: [size / 2 + 1, size / 2 + 1],
    topCenter: [16, size / 2 + 1],
    topRight: [31 - size / 2, size / 2 + 1],
    middleLeft: [size / 2 + 1, 16],
    center: [16, 16],
    middleRight: [31 - size / 2, 16],
    bottomLeft: [size / 2 + 1, 31 - size / 2],
    bottomCenter: [16, 31 - size / 2],
    bottomRight: [31 - size / 2, 31 - size / 2],
  };
  const [x, y] = overlay ? positions[config.badgePosition] ?? positions.bottomRight : [16, 16];
  const color = safeColor(config.badgeColor ?? config.iconColor);
  const background = config.badgeShape === "rounded"
    ? `<rect x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" rx="${size * 0.24}" fill="${color}"/>`
    : `<circle cx="${x}" cy="${y}" r="${size / 2}" fill="${color}"/>`;
  return `${background}${badgeSymbol(config, x, y, size)}`;
}

export function bookmarkBadgeIcon(config = "#2f7656") {
  const normalized = typeof config === "string"
    ? { badgeColor: config, badgeShape: "circle", badgeSymbol: "bookmark" }
    : config;
  return `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      ${badgeMarkup(normalized)}
    </svg>
  `)}`;
}

export function styledFaviconIcon(originalIcon, config) {
  if (!originalIcon) {
    return bookmarkBadgeIcon(config);
  }
  const filters = {
    none: "",
    grayscale: '<feColorMatrix type="saturate" values="0"/>',
    sepia: '<feColorMatrix type="matrix" values="0.393 0.769 0.189 0 0 0.349 0.686 0.168 0 0 0.272 0.534 0.131 0 0 0 0 0 1 0"/>',
    invert: '<feComponentTransfer><feFuncR type="table" tableValues="1 0"/><feFuncG type="table" tableValues="1 0"/><feFuncB type="table" tableValues="1 0"/></feComponentTransfer>',
    dim: '<feComponentTransfer><feFuncR type="linear" slope=".55"/><feFuncG type="linear" slope=".55"/><feFuncB type="linear" slope=".55"/></feComponentTransfer>',
  };
  const effect = FAVICON_EFFECTS.includes(config.effect) ? config.effect : "none";
  const filter = filters[effect];
  const filterAttribute = filter ? ' filter="url(#effect)"' : "";
  const outlined = effect === "outline";
  const outlineColor = safeColor(config.outlineColor);
  const outlineShape = OUTLINE_SHAPES.includes(config.outlineShape)
    ? config.outlineShape
    : "circle";
  const clip = outlined
    ? outlineShape === "rounded"
      ? '<clipPath id="iconClip"><rect x="2" y="2" width="28" height="28" rx="6"/></clipPath>'
      : '<clipPath id="iconClip"><circle cx="16" cy="16" r="14"/></clipPath>'
    : "";
  const outline = outlined
    ? outlineShape === "rounded"
      ? `<rect x="1" y="1" width="30" height="30" rx="7" fill="none" stroke="${outlineColor}" stroke-width="2"/>`
      : `<circle cx="16" cy="16" r="15" fill="none" stroke="${outlineColor}" stroke-width="2"/>`
    : "";
  const clipAttribute = outlined ? ' clip-path="url(#iconClip)"' : "";
  const badge = config.badgeEnabled ? badgeMarkup(config, true) : "";
  return svgData(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    ${filter || clip ? `<defs>${filter ? `<filter id="effect">${filter}</filter>` : ""}${clip}</defs>` : ""}
    <image href="${originalIcon}" width="32" height="32"${filterAttribute}${clipAttribute}/>
    ${outline}
    ${badge}
  </svg>`);
}

function sharedConfig(config) {
  return {
    matchType: normalizeMatchType(config?.matchType),
    urlPattern: typeof config?.urlPattern === "string" ? config.urlPattern : "",
  };
}

function pathConfig(config) {
  return {
    pathSource: BOOKMARK_PATH_SOURCES.includes(config?.pathSource)
      ? config.pathSource
      : "either",
    pathMatchType: MATCH_TYPES.includes(config?.pathMatchType)
      ? config.pathMatchType
      : "contains",
    pathPattern: typeof config?.pathPattern === "string" ? config.pathPattern : "",
  };
}

export function createBookmarkTitlePageRule(id = crypto.randomUUID()) {
  return {
    id,
    name: "Use bookmark title",
    enabled: true,
    type: BOOKMARK_TITLE_PAGE_RULE_TYPE,
    config: {
      matchType: "contains",
      urlPattern: "",
      ...pathConfig(),
    },
  };
}

export function createBookmarkIndicatorPageRule(id = crypto.randomUUID()) {
  return {
    id,
    name: "Bookmarked indicator",
    enabled: true,
    type: BOOKMARK_INDICATOR_PAGE_RULE_TYPE,
    config: {
      matchType: "contains",
      urlPattern: "",
      ...pathConfig(),
      iconType: "badge",
      iconColor: "#2f7656",
      iconUrl: "",
      effect: "grayscale",
      outlineShape: "circle",
      outlineColor: "#2f7656",
      badgeEnabled: false,
      badgeColor: "#2f7656",
      badgeShape: "circle",
      badgeSymbol: "bookmark",
      badgePosition: "bottomRight",
      badgeSize: "medium",
      symbolSize: "medium",
      symbolOpacity: 1,
    },
  };
}

export function createDefaultPageRules() {
  return [createBookmarkIndicatorPageRule("default-bookmarked-indicator")];
}

export function createPageRule(type = BOOKMARK_TITLE_PAGE_RULE_TYPE, id) {
  return type === BOOKMARK_INDICATOR_PAGE_RULE_TYPE
    ? createBookmarkIndicatorPageRule(id)
    : createBookmarkTitlePageRule(id);
}

export function changePageRuleType(rule, type) {
  const replacement = createPageRule(type, rule.id);
  replacement.name = rule.name;
  replacement.enabled = rule.enabled;
  replacement.groupId = rule.groupId;
  replacement.config.matchType = rule.config.matchType;
  replacement.config.urlPattern = rule.config.urlPattern;
  Object.assign(replacement.config, pathConfig(rule.config));
  return replacement;
}

export function normalizePageRules(value) {
  const source = Array.isArray(value) ? value : createDefaultPageRules();
  return source.flatMap((rule, index) => {
    if (!rule || ![
      BOOKMARK_TITLE_PAGE_RULE_TYPE,
      BOOKMARK_INDICATOR_PAGE_RULE_TYPE,
    ].includes(rule.type)) {
      return [];
    }
    const base = {
      id: typeof rule.id === "string" ? rule.id : `page-rule-${index + 1}`,
      name: typeof rule.name === "string" ? rule.name : "Untitled page rule",
      enabled: rule.enabled !== false,
      ...(typeof rule.groupId === "string" && rule.groupId && { groupId: rule.groupId }),
      type: rule.type,
      config: { ...sharedConfig(rule.config), ...pathConfig(rule.config) },
    };
    if (rule.type === BOOKMARK_TITLE_PAGE_RULE_TYPE) {
      return [base];
    }
    return [{
      ...base,
      config: {
        ...base.config,
        iconType: ["badge", "custom", "effect"].includes(rule.config?.iconType)
          ? rule.config.iconType
          : "badge",
        iconColor: typeof rule.config?.iconColor === "string"
          ? rule.config.iconColor
          : "#2f7656",
        iconUrl: typeof rule.config?.iconUrl === "string" ? rule.config.iconUrl : "",
        effect: FAVICON_EFFECTS.includes(rule.config?.effect) ? rule.config.effect : "grayscale",
        outlineShape: OUTLINE_SHAPES.includes(rule.config?.outlineShape)
          ? rule.config.outlineShape
          : "circle",
        outlineColor: typeof rule.config?.outlineColor === "string"
          ? rule.config.outlineColor
          : "#2f7656",
        badgeEnabled: rule.config?.badgeEnabled === true,
        badgeColor: typeof rule.config?.badgeColor === "string"
          ? rule.config.badgeColor
          : rule.config?.iconColor ?? "#2f7656",
        badgeShape: BADGE_SHAPES.includes(rule.config?.badgeShape)
          ? rule.config.badgeShape
          : "circle",
        badgeSymbol: BADGE_SYMBOLS.includes(rule.config?.badgeSymbol)
          ? rule.config.badgeSymbol
          : "bookmark",
        badgePosition: BADGE_POSITIONS.includes(rule.config?.badgePosition)
          ? rule.config.badgePosition
          : "bottomRight",
        badgeSize: BADGE_SIZES.includes(rule.config?.badgeSize)
          ? rule.config.badgeSize
          : "medium",
        symbolSize: SYMBOL_SIZES.includes(rule.config?.symbolSize)
          ? rule.config.symbolSize
          : "medium",
        symbolOpacity: Number.isFinite(Number(rule.config?.symbolOpacity))
          ? Math.min(1, Math.max(0, Number(rule.config.symbolOpacity)))
          : 1,
      },
    }];
  });
}

function pathsForSource(bookmark, source) {
  if (source === "raw") {
    return [bookmark.rawPath];
  }
  if (source === "virtual") {
    return [bookmark.virtualPath];
  }
  return [bookmark.rawPath, bookmark.virtualPath];
}

export function matchesPageRule(rule, url, bookmark) {
  if (!matchesValue(url, rule.config.matchType, rule.config.urlPattern)) {
    return false;
  }
  return pathsForSource(bookmark, rule.config.pathSource).some((path) =>
    matchesValue(path, rule.config.pathMatchType, rule.config.pathPattern),
  );
}

export function resolvePageRuleActions(value, url, bookmarks) {
  const rules = normalizePageRules(value);
  let title;
  let iconUrl;
  let indicator;
  for (const rule of rules) {
    if (!rule.enabled) {
      continue;
    }
    let bookmark;
    try {
      bookmark = bookmarks.find((candidate) => matchesPageRule(rule, url, candidate));
    } catch {
      continue;
    }
    if (!bookmark) {
      continue;
    }
    if (rule.type === BOOKMARK_TITLE_PAGE_RULE_TYPE && title === undefined) {
      title = bookmark.title;
    }
    if (rule.type === BOOKMARK_INDICATOR_PAGE_RULE_TYPE && indicator === undefined) {
      indicator = { ...rule.config };
      iconUrl = rule.config.iconType === "custom"
        ? rule.config.iconUrl || undefined
        : rule.config.iconType === "badge"
          ? bookmarkBadgeIcon(rule.config)
          : undefined;
    }
  }
  return { title, iconUrl, indicator };
}

export function validatePageRule(rule) {
  if (!rule.name.trim()) {
    return "Enter a rule name.";
  }
  for (const [type, pattern, label] of [
    [rule.config.matchType, rule.config.urlPattern, "URL"],
    [rule.config.pathMatchType, rule.config.pathPattern, "path"],
  ]) {
    if (type === "regex" && pattern) {
      try {
        new RegExp(pattern);
      } catch (error) {
        return `${label}: ${error instanceof Error ? error.message : "Invalid regular expression."}`;
      }
    }
  }
  if (
    rule.type === BOOKMARK_INDICATOR_PAGE_RULE_TYPE &&
    rule.config.iconType === "custom" &&
    !rule.config.iconUrl.trim()
  ) {
    return "Enter a custom icon URL.";
  }
}

export function duplicatePageRule(rule, id = crypto.randomUUID()) {
  return { ...rule, id, name: `${rule.name} copy`, config: { ...rule.config } };
}

export function reorderPageRules(rules, draggedId, targetId, after = false) {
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
