// Merge dictionary rows (TSV) into content/dictionary.json, and collect phrases from question vocab lists.
// Usage: node scripts/merge-dictionary.mjs file1.tsv [file2.tsv ...]
// Each TSV line: form<TAB>lemma<TAB>pos<TAB>中文意思<TAB>字形說明<TAB>English example<TAB>例句翻譯
// Existing entries are kept; a new row only fills what is missing (so hand edits are never overwritten).
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'content', 'dictionary.json');
const read = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
const dict = existsSync(OUT) ? read(OUT) : { words: {}, forms: {}, phrases: {} };
const norm = (s) => s.replace(/’/g, "'").trim().toLowerCase();

let added = 0;
const provisional = new Set(); // entries created this run from an inflected form
for (const file of process.argv.slice(2)) {
  const lines = readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes('\t')) continue;
    const f = line.split('\t').map((x) => x.trim());
    if (f.length !== 7) continue;
    const [form, lemmaRaw, pos, zh, note, ex, exZh] = f;
    const surface = norm(form);
    const lemma = norm(lemmaRaw || form);
    if (!surface || !lemma) continue;
    if (!dict.words[lemma]) {
      dict.words[lemma] = { w: lemmaRaw || form, pos, zh, ex: ex === '-' ? '' : ex, exZh: exZh === '-' ? '' : exZh };
      if (surface !== lemma) provisional.add(lemma);
      added++;
    } else if (surface === lemma) {
      // The row for the base form is the most reliable description of the word.
      if (provisional.has(lemma)) {
        const e = dict.words[lemma];
        Object.assign(e, { w: lemmaRaw || form, pos, zh, ex: ex === '-' ? e.ex : ex, exZh: exZh === '-' ? e.exZh : exZh });
        provisional.delete(lemma);
      }
    }
    if (surface !== lemma && !dict.forms[surface]) dict.forms[surface] = { l: lemma, n: note === '-' ? '' : note };
    else if (surface === lemma && note && note !== '-' && !dict.words[lemma].note) dict.words[lemma].note = note;
  }
}

// Phrases from every question's vocabulary list ("at least", "look forward to" ...).
const qs = [];
for (const dir of ['originals', 'practice']) {
  const d = join(ROOT, 'content', dir);
  if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.json') && !f.startsWith('_')) qs.push(...read(join(d, f)));
}
for (const q of qs)
  for (const v of q.vocab || []) {
    const p = norm(String(v[0]));
    if (!p.includes(' ') || p.length > 40 || /[^a-z' -]/.test(p)) continue;
    if (!dict.phrases[p]) dict.phrases[p] = { zh: v[2], ctx: '' };
  }
// Common fixed expressions to recognize when they appear.
const COMMON = {
  'look forward to': '期待',
  'be interested in': '對……感興趣',
  'take care of': '照顧',
  'as soon as': '一……就……',
  'be good at': '擅長',
  'be afraid of': '害怕',
  'a lot of': '很多',
  'in front of': '在……前面',
  'next to': '在……旁邊',
  'across from': '在……對面',
  'because of': '因為（後接名詞）',
  'at least': '至少',
  'how often': '多久一次',
  'how many': '多少（可數）',
  'how much': '多少（不可數／價錢）',
  'what kind of': '哪一種',
  'give up': '放棄',
  'get up': '起床',
  'pick up': '撿起；接（人）',
  'put on': '穿上；戴上',
  'no longer': '不再',
  'on time': '準時',
  'be crazy about': '非常喜愛；熱衷於',
  'take time off': '請假；休息一段時間',
  'live in peace': '和平相處',
  'used to': '過去常常',
  'such as': '例如',
};
for (const [p, zh] of Object.entries(COMMON)) dict.phrases[p] ||= { zh, ctx: '' };

writeFileSync(OUT, JSON.stringify(dict, null, 0));
console.log(`words ${Object.keys(dict.words).length} (+${added}), forms ${Object.keys(dict.forms).length}, phrases ${Object.keys(dict.phrases).length}`);
