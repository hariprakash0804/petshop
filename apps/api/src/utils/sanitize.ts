function stripTagsStateMachine(input: string): string {
  let result = '';
  let inTag = false;
  let quoteChar: string | null = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inTag) {
      if (quoteChar) {
        if (ch === quoteChar) {
          quoteChar = null;
        }
      } else if (ch === '"' || ch === "'") {
        quoteChar = ch;
      } else if (ch === '>') {
        inTag = false;
      }
      continue;
    }

    if (ch === '<') {
      inTag = true;
      quoteChar = null;
      continue;
    }

    result += ch;
  }

  return result;
}

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    // Allow tab (9), LF (10), CR (13); strip C0 controls (0-31) and DEL (127)
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
      continue;
    }
    out += input[i];
  }
  return out;
}

/**
 * Sanitizes user-supplied plain text without relying exclusively on regex tag removal:
 * 1. Normalizes Unicode (NFC) and strips control characters / null bytes.
 * 2. Removes <script>...</script> / <style>...</style> blocks case-insensitively.
 * 3. Runs a character-level state machine iteratively until fixed point to strip
 *    nested, malformed, or unclosed HTML tags (e.g. `<scr<script>ipt>`).
 * 4. Neutralizes dangerous URI schemes if embedded.
 */
export function sanitizePlainText(input: string): string {
  if (!input) return '';
  let current = stripControlChars(input.normalize('NFC'));

  // Remove script/style blocks first so their inner text is not left behind
  current = current
    .replace(/<script\b[\s\S]*?(?:<\/script>|$)/gi, '')
    .replace(/<style\b[\s\S]*?(?:<\/style>|$)/gi, '');

  // Iterate state-machine tag removal until fixed point to defeat nested tags
  for (let pass = 0; pass < 5; pass += 1) {
    const next = stripTagsStateMachine(current);
    if (next === current) break;
    current = next;
  }

  return current
    .replace(/\b(?:javascript|vbscript):/gi, '')
    .trim();
}

/**
 * Validates and sanitizes URLs for links/images using the standard URL parser.
 * Allows relative `/...` paths (excluding protocol-relative `//...`) or http/https URLs.
 * Rejects `javascript:`, `vbscript:`, `data:`, and malformed URLs.
 */
export function sanitizeSafeUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = stripControlChars(input).trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
