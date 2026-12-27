// Build the public data/ files from content/ (the editable source).
// Usage: node scripts/build-data.mjs
// - Removes private fields (teacher notes, recognition notes) from the public files.
// - Skips questions whose status is "pending" (awaiting teacher confirmation).
// - Writes data/missing-words.json listing words that have no dictionary entry.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize, lookupKeys, normWord } from '../js/text.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const C = (...p) => join(ROOT, 'content', ...p);
const readJSON = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
const readDir = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().flatMap((f) => readJSON(join(dir, f))) : [];

const PRIVATE_FIELDS = ['teacherNote', 'note', 'studentAnswer', 'photo', 'confidence'];
const strip = (q) => Object.fromEntries(Object.entries(q).filter(([k]) => !PRIVATE_FIELDS.includes(k)));

const contexts = readJSON(C('contexts.json'));
const concepts = readJSON(C('concepts.json'));
const grammar = existsSync(C('grammar.json')) ? readJSON(C('grammar.json')) : [];
const originalsAll = readDir(C('originals'));
const practiceAll = readDir(C('practice'));
const dictionary = existsSync(C('dictionary.json')) ? readJSON(C('dictionary.json')) : { words: {}, forms: {}, phrases: {} };

const originals = originalsAll.filter((q) => q.status !== 'pending').map((q) => ({ kind: 'original', ...strip(q) }));
const practice = practiceAll.filter((q) => q.status !== 'pending').map((q) => ({ kind: 'practice', ...strip(q) }));

// Options may be shuffled only when no explanation refers to an option by its letter.
// (「如果你選 A」 in err texts is remapped to the displayed letter by the app.)
const LETTER_REF = /(選項\s*\(?[A-E]\)?|\([A-E]\)|（[A-E]）|[A-E]\s*選項|答案是\s*[A-E](?![a-z])|(?<![A-Za-z])[A-E] 是|(?<![A-Za-z])[A-E]、[A-E](?![a-z])|all of the above|none of the above|以上皆)/i;
let unshuffled = 0;
for (const q of [...originals, ...practice]) {
  if (q.type !== 'mc' || !q.shuffle) continue;
  const text = JSON.stringify([q.steps, q.hints, q.memo, q.point, q.opts, q.err, q.options]);
  if (LETTER_REF.test(text)) { q.shuffle = false; unshuffled++; }
}

// Link originals <-> practice through concepts.
const practiceByConcept = {};
for (const p of practice) for (const c of p.concepts) (practiceByConcept[c] ||= []).push(p.id);
for (const q of originals) q.related = [...new Set(q.concepts.flatMap((c) => practiceByConcept[c] || []))];

const gById = Object.fromEntries(grammar.map((g) => [g.id, g]));
const conceptsOut = concepts.map((c) => ({
  ...c,
  originals: originals.filter((q) => q.concepts.includes(c.id)).map((q) => q.id),
  practice: practiceByConcept[c.id] || [],
  lab: gById[c.id] || null,
}));

// ---- collect every piece of learning text, to check dictionary coverage ----
const texts = [];
const walk = (v) => {
  if (v == null) return;
  if (typeof v === 'string') texts.push(v);
  else if (Array.isArray(v)) v.forEach(walk);
  else if (typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      if (SKIP.has(k)) continue;
      if (k === 'answer' && !(typeof x === 'string' && x.length > 1)) continue;
      walk(x);
    }
};
const SKIP = new Set(['id', 'ctx', 'concepts', 'topics', 'related', 'kind', 'type', 'group', 'originals', 'practice', 'source', 'level', 'shuffle']);
contexts.forEach(walk);
originals.forEach(walk);
practice.forEach(walk);
conceptsOut.forEach((c) => walk({ name: c.name, en: c.en, summary: c.summary, lab: c.lab }));

const has = (w) => lookupKeys(w).some((k) => dictionary.words[k] || dictionary.forms[k]);
const counts = {};
for (const t of texts) for (const tok of tokenize(t)) if (tok.t === 'w') { const k = normWord(tok.v); counts[k] = (counts[k] || 0) + 1; }
const missing = Object.keys(counts).filter((w) => !has(w)).sort();

const out = join(ROOT, 'data');
mkdirSync(out, { recursive: true });
const write = (name, obj) => writeFileSync(join(out, name), JSON.stringify(obj));
write('contexts.json', contexts);
write('original-questions.json', originals);
write('practice-questions.json', practice);
write('grammar.json', conceptsOut);
write('vocabulary.json', dictionary);
write('metadata.json', {
  version: new Date().toISOString().slice(0, 10),
  counts: {
    originals: originals.length,
    pendingOriginals: originalsAll.length - originals.length,
    practice: practice.length,
    concepts: conceptsOut.length,
    dictionaryWords: Object.keys(dictionary.words).length,
    dictionaryPhrases: Object.keys(dictionary.phrases || {}).length,
    uniqueTokens: Object.keys(counts).length,
  },
});
writeFileSync(join(ROOT, 'scripts', 'missing-words.json'), JSON.stringify(missing, null, 0));
// Every published question ID is recorded; validate-data.mjs fails if one disappears later.
const REG = join(ROOT, 'scripts', 'id-registry.json');
const reg = new Set(existsSync(REG) ? readJSON(REG) : []);
for (const q of [...originals, ...practice]) reg.add(q.id);
writeFileSync(REG, JSON.stringify([...reg].sort(), null, 0));
console.log(`originals ${originals.length}, practice ${practice.length}, concepts ${conceptsOut.length}, kept option order ${unshuffled}`);
console.log(`unique tokens ${Object.keys(counts).length}, missing dictionary ${missing.length}`);
