function normalizeText(input) {

  if (!input) return "";
  let text = input.toString();
  // 1. Trim leading/trailing spaces

  text = text.trim();
  // 2. Replace all newline + tab characters with a single space

  text = text.replace(/\s+/g, " ");
  // 3. Convert to lowercase (you can change to camelCase if needed)

  text = text.toLowerCase();
  // 4. Remove double/multiple spaces

  text = text.replace(/\s\s+/g, " ");
  return text;
}
module.exports = normalizeText;