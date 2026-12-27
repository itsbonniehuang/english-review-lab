// Check the public data/ files before every deploy.
// Usage: node scripts/validate-data.mjs        (exits with code 1 if anything is wrong)
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize, lookupKeys, normWord, normAnswer } from '../js/text.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const errors = [];
const warns = [];
const bag = (s) => normAnswer(s).replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).sort().join();
const err = (id, m) => errors.push(`${id}: ${m}`);
const warn = (id, m) => warns.push(`${id}: ${m}`);

const originals = read('data/original-questions.json');
const practice = read('data/practice-questions.json');
const concepts = read('data/grammar.json');
const contexts = read('data/contexts.json');
const dict = read('data/vocabulary.json');
const all = [...originals, ...practice];
const conceptIds = new Set(concepts.map((c) => c.id));
const ctxIds = new Set(contexts.map((c) => c.id));
const ids = new Set();

const REQUIRED = ['id', 'kind', 'type', 'stem', 'answer', 'concepts', 'level', 'tr', 'full', 'steps', 'memo', 'hints', 'vocab'];
const BANNED = /台灣|視頻|信息|質量|軟件|默認|屏幕|網絡|鼠標|博客|土豆|激活/;
const PRIVATE = /[A-Z]:\\\\|\/Users\/|Downloads|private\/|photos\/|studentAnswer|teacherNote|書之鋪/;

for (const q of all) {
  const id = q.id || '(no id)';
  if (ids.has(id)) err(id, 'duplicate id');
  ids.add(id);
  for (const k of REQUIRED) if (q[k] == null || q[k] === '') err(id, `missing ${k}`);
  if (!/^(orig|prac)-/.test(id)) err(id, 'id must start with orig- or prac-');
  if (q.kind === 'original' && !id.startsWith('orig-')) err(id, 'original id prefix');
  if (!['mc', 'fill', 'order', 'self'].includes(q.type)) err(id, `unknown type ${q.type}`);
  if (!(q.level >= 1 && q.level <= 5)) err(id, 'level must be 1-5');
  for (const c of q.concepts || []) if (!conceptIds.has(c)) err(id, `unknown concept ${c}`);
  if (q.ctx && !ctxIds.has(q.ctx)) err(id, `unknown context ${q.ctx}`);
  if (!Array.isArray(q.steps) || q.steps.length < 3) err(id, 'needs at least 3 reasoning steps');
  if (!Array.isArray(q.hints) || q.hints.length !== 3) err(id, 'needs exactly 3 hints');
  if (q.type === 'mc') {
    const keys = Object.keys(q.options || {});
    if (keys.length < 2) err(id, 'mc needs options');
    if (!keys.includes(q.answer)) err(id, `answer ${q.answer} not in options`);
    const texts = Object.values(q.options || {}).map((v) => normAnswer(v));
    if (new Set(texts).size !== texts.length) err(id, 'duplicate option text');
    for (const k of keys) if (!q.opts || !q.opts[k]) err(id, `option ${k} has no explanation`);
    const wrong = keys.filter((k) => k !== q.answer).sort().join();
    if (Object.keys(q.err || {}).sort().join() !== wrong) err(id, 'err must explain every wrong option');
    // Hints must not give the answer away.
    const ans = normAnswer(q.options?.[q.answer] || '');
    if (ans.length > 3) for (const h of q.hints || []) if (normAnswer(h).includes(ans)) warn(id, `hint may reveal the answer: ${h}`);
  }
  if (q.type === 'fill') {
    if (!/_{3,}/.test(q.stem)) err(id, 'fill stem needs a ___ blank');
    if (q.full && !normAnswer(q.full).includes(normAnswer(q.answer))) warn(id, 'full sentence does not contain the answer');
  }
  if (q.type === 'order') {
    if (!Array.isArray(q.tokens) || q.tokens.length < 2) err(id, 'order needs tokens');
    else if (bag(q.tokens.join(' ')) !== bag(q.answer)) err(id, 'tokens do not rebuild the answer');
  }
  if (q.type === 'self' && !(q.checklist && q.checklist.length)) err(id, 'self-check needs a checklist');
  const text = JSON.stringify(q);
  if (BANNED.test(text)) err(id, `wording not used in Taiwan: ${text.match(BANNED)[0]}`);
  if (PRIVATE.test(text)) err(id, `possible private data: ${text.match(PRIVATE)[0]}`);
  for (const r of q.related || []) if (!all.some((x) => x.id === r)) err(id, `related ${r} missing`);
}

// Original IDs must never be removed (students' records point at them).
const lock = join(ROOT, 'scripts', 'id-registry.json');
if (existsSync(lock)) {
  const known = JSON.parse(readFileSync(lock, 'utf8'));
  for (const id of known) if (!ids.has(id) && !id.startsWith('pending:')) err(id, 'was published before and is now missing (keep IDs stable)');
}

// Concepts: every concept has a lab page and at least 5 practice questions.
for (const c of concepts) {
  if (!c.lab) err(c.id, 'missing Grammar Lab content');
  if ((c.practice || []).length < 5) err(c.id, `only ${(c.practice || []).length} practice questions (need 5+)`);
  if (BANNED.test(JSON.stringify(c))) err(c.id, 'wording not used in Taiwan');
}

// Dictionary coverage: every English word shown to students must be in the dictionary.
const texts = [];
const SKIP = new Set(['id', 'ctx', 'concepts', 'topics', 'related', 'kind', 'type', 'group', 'originals', 'practice', 'source', 'level', 'shuffle']);
const walk = (v) => {
  if (v == null) return;
  if (typeof v === 'string') texts.push(v);
  else if (Array.isArray(v)) v.forEach(walk);
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP.has(k) && !(k === 'answer' && !(typeof x === 'string' && x.length > 1))) walk(x);
};
[...contexts, ...all].forEach(walk);
concepts.forEach((c) => walk({ name: c.name, en: c.en, summary: c.summary, lab: c.lab }));
Object.values(dict.words).forEach((e) => walk(e.ex));
const missing = new Set();
let tokens = 0;
for (const t of texts)
  for (const tok of tokenize(t))
    if (tok.t === 'w') {
      tokens++;
      if (!lookupKeys(tok.v).some((k) => dict.words[k] || dict.forms[k])) missing.add(normWord(tok.v));
    }
for (const [f, x] of Object.entries(dict.forms)) if (!dict.words[x.l]) err(`form ${f}`, `points to missing word ${x.l}`);
for (const [w, e] of Object.entries(dict.words)) {
  if (!e.zh) err(`word ${w}`, 'no Chinese meaning');
  if (!e.pos) err(`word ${w}`, 'no part of speech');
  if (BANNED.test(JSON.stringify(e))) err(`word ${w}`, 'wording not used in Taiwan');
}
writeFileSync(join(ROOT, 'scripts', 'missing-words-all.json'), JSON.stringify([...missing].sort()));
if (missing.size) err('dictionary', `${missing.size} words have no entry: ${[...missing].slice(0, 40).join(', ')}`);

// Private files must not be in public data.
for (const f of readdirSync(join(ROOT, 'data'))) if (/private/.test(f)) warn(`data/${f}`, 'private file present locally (must stay gitignored)');

console.log(`questions ${all.length} (originals ${originals.length}, practice ${practice.length}), concepts ${concepts.length}`);
console.log(`dictionary: ${Object.keys(dict.words).length} words, ${Object.keys(dict.forms).length} forms, ${Object.keys(dict.phrases).length} phrases; ${tokens} word tokens checked`);
if (warns.length) console.log(`\n${warns.length} warning(s):\n  ` + warns.join('\n  '));
if (errors.length) {
  console.log(`\n${errors.length} error(s):\n  ` + errors.join('\n  '));
  process.exit(1);
}
console.log('\nAll checks passed.');
