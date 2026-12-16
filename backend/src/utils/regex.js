/**
 * Validates that a user-supplied regex string is syntactically valid and avoids
 * common catastrophic backtracking (ReDoS) constructs such as nested quantifiers.
 */
function isSafeRegexPattern(pattern) {
  if (!pattern) return true;
  const raw = String(pattern);
  if (raw.length > 120) return false;

  // Reject nested quantifiers e.g. (a+)+, (a*)*, (a+){2,}, (a|aa)+
  const nestedQuantifier = /(\([^)]*[+*?][^)]*\)|\([^)]*\{[0-9,]+\}[^)]*\))\s*([+*?]|\{[0-9,]+\})/;
  if (nestedQuantifier.test(raw)) {
    return false;
  }

  // Reject lookaheads/lookbehinds or backreferences that can trigger exponential backtracking
  if (/\(\?[=!<]|\\[1-9]/.test(raw)) {
    return false;
  }

  try {
    new RegExp(raw);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  isSafeRegexPattern,
};
