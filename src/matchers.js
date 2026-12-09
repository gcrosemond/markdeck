export const MATCH_TYPES = ["regex", "contains", "exact", "startsWith", "endsWith"];

export const MATCH_TYPE_LABELS = new Map([
  ["regex", "Regex"],
  ["contains", "Contains"],
  ["exact", "Exact"],
  ["startsWith", "Starts with"],
  ["endsWith", "Ends with"],
]);

export function normalizeMatchType(value) {
  return MATCH_TYPES.includes(value) ? value : "contains";
}

export function matchesValue(value, matchType, pattern) {
  const source = String(value ?? "");
  const expected = String(pattern ?? "");
  if (!expected) {
    return true;
  }
  switch (normalizeMatchType(matchType)) {
    case "regex":
      return new RegExp(expected).test(source);
    case "exact":
      return source === expected;
    case "startsWith":
      return source.startsWith(expected);
    case "endsWith":
      return source.endsWith(expected);
    default:
      return source.includes(expected);
  }
}

export function inspectRegex(pattern, value) {
  try {
    const match = new RegExp(pattern).exec(value);
    if (!match) {
      return { matched: false, captures: [], namedCaptures: {} };
    }
    return {
      matched: true,
      fullMatch: match[0],
      captures: match.slice(1),
      namedCaptures: { ...(match.groups ?? {}) },
    };
  } catch (error) {
    return {
      matched: false,
      captures: [],
      namedCaptures: {},
      error: error instanceof Error ? error.message : "Invalid regular expression.",
    };
  }
}
