/** Keep in sync with backend normalizeCommandForCompare (commandRequestService.js). */
const collapseRepeatedCommandTokens = (part) => {
  const trimmed = String(part ?? '').trim();
  if (!trimmed) return '';
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (
    tokens.length > 1 &&
    tokens.every((token) => token.toLowerCase() === tokens[0].toLowerCase())
  ) {
    return tokens[0].toLowerCase();
  }
  return trimmed.toLowerCase();
};

export const normalizeCommandForCompare = (command) => {
  const parts = String(command ?? '')
    .trim()
    .split(/\s*(?:[;\n|]+|\s+&&\s+)\s*/)
    .map(collapseRepeatedCommandTokens)
    .filter(Boolean);
  return [...new Set(parts)].sort().join('\n');
};

export const isSameApprovedCommandText = (left, right) =>
  normalizeCommandForCompare(left) === normalizeCommandForCompare(right);
