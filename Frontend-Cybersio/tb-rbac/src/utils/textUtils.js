export const MAX_DESCRIPTION_CHARS = 500;
export const MAX_NAME_CHARS = 100;

export function limitToMaxChars(text, maxChars = MAX_DESCRIPTION_CHARS) {
  if (!text) return '';
  const value = String(text);
  if (value.length <= maxChars) return value;
  return value.slice(0, maxChars);
}
