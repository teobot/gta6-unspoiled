// Hidden text is base64 of UTF-8 JSON. It stops accidental reading; it is not security.
// Runs in browsers and in Node.

export function scramble(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

export function unscramble(text) {
  try {
    const bytes = Uint8Array.from(atob(text.trim()), (char) => char.charCodeAt(0));
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (value !== null && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // The underlying error can quote the text, so it is not passed on.
  }
  throw new Error("Not scrambled text");
}
