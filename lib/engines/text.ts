// specs/13 §1 — text normalisation. Pure, isomorphic.

const STOP_WORDS = new Set([
  "i", "we", "you", "he", "she", "they", "it", "me", "us", "our", "your", "my", "their", "will", "would", "shall", "can",
  "could", "should", "the", "to", "by", "a", "an", "and", "or", "of", "for", "on", "in", "at", "as", "is", "are", "be",
  "was", "were", "that", "this", "these", "those", "please", "with", "from", "up", "so", "if", "but", "also", "all",
  "any", "do", "does", "get", "have", "has", "ll", "let", "lets", "s", "t", "not", "no", "yes", "into",
]);

/** Map of single characters replaced by norm(); every replacement is 1 char → 1 char so offsets are preserved before whitespace collapsing. */
const CHAR_MAP: Record<string, string> = {
  "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " ",
};

function mapChars(s: string): string {
  let out = "";
  for (const ch of s) out += CHAR_MAP[ch] ?? ch;
  return out;
}

/** Unicode NFC; curly quotes → straight; en/em dash → "-"; NBSP → space; collapse whitespace; trim. Case preserved. */
export function norm(s: string): string {
  return mapChars(s.normalize("NFC")).replace(/\s+/g, " ").trim();
}

/** Lowercased content tokens (stop-words and tokens shorter than 2 chars dropped). */
export function tokens(s: string): string[] {
  return norm(s)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

/** Lowercased tokens without stop-word removal (directory matching). */
export function nameTokens(s: string): string[] {
  return norm(s)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0);
}

export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * norm() plus an index map: map[i] is the index in `s` of normalised char i.
 * Assumes `s` is already NFC (true for the bundled dataset); used by the quote verifier.
 */
export function normWithMap(s: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  let pendingSpace = -1;
  let raw = 0;
  for (const ch0 of s) {
    const ch = CHAR_MAP[ch0] ?? ch0;
    if (/\s/.test(ch)) {
      if (text.length > 0 && pendingSpace < 0) pendingSpace = raw;
    } else {
      if (pendingSpace >= 0) {
        text += " ";
        map.push(pendingSpace);
        pendingSpace = -1;
      }
      text += ch;
      for (let k = 0; k < ch.length; k++) map.push(raw + k);
    }
    raw += ch0.length;
  }
  return { text, map };
}
