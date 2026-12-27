// Adds dictionary "forms" for regular inflections whose base word is already in content/dictionary.json.
// Usage: node scripts/add-inflections.mjs word1 word2 ...   (or no args: reads scripts/missing-words-all.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = join(ROOT, 'content', 'dictionary.json');
const dict = JSON.parse(readFileSync(P, 'utf8'));
const words = process.argv.slice(2).length ? process.argv.slice(2) : JSON.parse(readFileSync(join(ROOT, 'scripts', 'missing-words-all.json'), 'utf8'));
const IRREG = { built: ['build', '過去式／過去分詞'], knew: ['know', '過去式'], slept: ['sleep', '過去式／過去分詞'], wore: ['wear', '過去式'], wrote: ['write', '過去式'], mine: null };
const has = (w) => dict.words[w];
const rules = [
  [/ies$/, 'y', '複數／第三人稱單數'], [/ied$/, 'y', '過去式／過去分詞'], [/([^aeiou])\1ed$/, '$1', '過去式／過去分詞'], [/([^aeiou])\1ing$/, '$1', '現在分詞／動名詞'],
  [/ing$/, 'e', '現在分詞／動名詞'], [/ing$/, '', '現在分詞／動名詞'], [/ed$/, 'e', '過去式／過去分詞'], [/ed$/, '', '過去式／過去分詞'], [/d$/, '', '過去式／過去分詞'],
  [/es$/, '', '複數／第三人稱單數'], [/s$/, '', '複數／第三人稱單數'], [/est$/, '', '最高級'], [/est$/, 'e', '最高級'], [/ily$/, 'y', '副詞'], [/ly$/, '', '副詞'],
];
const added = [];
const left = [];
for (const w of words) {
  if (dict.words[w] || dict.forms[w]) continue;
  let hit = null;
  if (IRREG[w]) hit = IRREG[w];
  else for (const [re, rep, label] of rules) {
    const b = w.replace(re, rep);
    if (b !== w && b.length > 1 && has(b)) { hit = [b, label]; break; }
  }
  if (hit && has(hit[0])) {
    const kind = hit[1].includes('複數') && /n\./.test(dict.words[hit[0]].pos) && !/v\./.test(dict.words[hit[0]].pos) ? '複數' : hit[1].includes('複數') && !/n\./.test(dict.words[hit[0]].pos) ? '第三人稱單數' : hit[1];
    dict.forms[w] = { l: hit[0], n: `${hit[0]} 的${kind}` };
    added.push(`${w}→${hit[0]}`);
  } else left.push(w);
}
writeFileSync(P, JSON.stringify(dict, null, 0));
console.log(`added ${added.length}: ${added.join(' ')}`);
console.log(`still missing ${left.length}: ${left.join(' ')}`);
