// Shared text helpers (used by the browser app and by Node build/validate scripts).

// An English word token: letters, optionally joined by apostrophes (don't, Monet's) or hyphens (fifty-three).
export const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*(?:-[A-Za-z]+(?:['’][A-Za-z]+)*)*/g;

export function normWord(w) {
  return w.replace(/’/g, "'").toLowerCase();
}

// Split text into [{t:'w', v:'word'} | {t:'s', v:' ,.'}] keeping every character.
export function tokenize(text) {
  const out = [];
  let last = 0;
  String(text).replace(WORD_RE, (m, idx) => {
    if (idx > last) out.push({ t: 's', v: text.slice(last, idx) });
    out.push({ t: 'w', v: m });
    last = idx + m.length;
    return m;
  });
  if (last < text.length) out.push({ t: 's', v: text.slice(last) });
  return out;
}

// Candidate keys for dictionary lookup, most specific first.
export function lookupKeys(word) {
  const w = normWord(word);
  const keys = [w];
  if (w.endsWith("'s")) keys.push(w.slice(0, -2));
  if (w.endsWith("s'")) keys.push(w.slice(0, -1));
  if (w.includes('-')) keys.push(...w.split('-'));
  return keys;
}

// Normalize a typed answer for comparison.
export function normAnswer(s, { keepCase = false } = {}) {
  let v = String(s ?? '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?。！？]+$/, '')
    .trim();
  if (!keepCase) v = v.toLowerCase();
  return v;
}
