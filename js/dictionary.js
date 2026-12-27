// Click-to-look-up dictionary: popover on desktop, bottom sheet on phones.
import { D } from './data.js';
import { lookupKeys, normWord } from './text.js';
import { esc, icon, toast } from './ui.js';
import * as store from './storage.js';

let enabled = true;
let context = null; // { vocab: [[word,pos,zh,inContext]...], qid }
let onLookup = null;
let pop = null;
let backdrop = null;
let lastTrigger = null;
let enVoice = null;

export function setEnabled(on) {
  enabled = !!on;
  document.body.classList.toggle('dict-on', enabled);
  if (!enabled) close();
}
export const isEnabled = () => enabled;
export function setContext(ctx, cb) {
  context = ctx;
  onLookup = cb || null;
}

// ---- lookup ----
export function lookup(surface) {
  const keys = lookupKeys(surface);
  for (const k of keys) {
    const f = D.dict.forms[k];
    if (f && D.dict.words[f.l]) return { lemma: f.l, note: f.n, entry: D.dict.words[f.l], key: k };
    if (D.dict.words[k]) return { lemma: k, note: k === normWord(surface) ? '' : D.dict.words[k].note || '', entry: D.dict.words[k], key: k };
  }
  return null;
}

const BE = '(?:am|is|are|was|were|be|been|being|\'m|\'s|\'re)';
const phraseRe = {};
// "be interested in" also matches "is interested in"; "take care of" matches "took care of".
function phraseRegex(p) {
  if (phraseRe[p]) return phraseRe[p];
  const parts = p.split(' ').map((x, i) => {
    if (x === 'be') return BE;
    const forms = Object.entries(D.dict.forms || {}).filter(([, f]) => f.l === x).map(([s]) => s);
    return i === 0 && forms.length ? `(?:${[x, ...forms].map(escRe).join('|')})` : escRe(x);
  });
  return (phraseRe[p] = new RegExp(`(?:^|[^a-z'])${parts.join('\\s+')}(?=$|[^a-z'])`));
}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function phrasesIn(text, word) {
  const t = normWord(text);
  const w = normWord(word);
  const lemma = lookup(word)?.lemma;
  const out = [];
  for (const [p, info] of Object.entries(D.dict.phrases || {})) {
    if (!p.includes(' ')) continue;
    const parts = p.split(' ');
    const hit = parts.includes(w) || (lemma && parts.includes(lemma)) || (parts.includes('be') && lookup(word)?.lemma === 'be');
    if (!hit) continue;
    if (phraseRegex(p).test(t)) out.push([p, info]);
  }
  return out.sort((a, b) => b[0].length - a[0].length).slice(0, 2);
}

function contextMeaning(surface, lemma) {
  if (!context || !context.vocab) return null;
  const s = normWord(surface);
  for (const v of context.vocab) {
    const w = normWord(String(v[0]));
    if (w === s || w === lemma || w.split(/[ /]/).includes(s)) return { word: v[0], pos: v[1], zh: v[2], ctx: v[3] };
  }
  return null;
}

// ---- speech ----
function initVoice() {
  if (!('speechSynthesis' in window)) return;
  const pick = () => {
    const vs = speechSynthesis.getVoices();
    enVoice = vs.find((v) => /^en[-_]US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
  };
  pick();
  speechSynthesis.addEventListener?.('voiceschanged', pick);
}
export const canSpeak = () => !!enVoice;
export function speak(text) {
  if (!enVoice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = enVoice;
  u.lang = enVoice.lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

// ---- popover ----
export function close() {
  if (!pop) return;
  pop.remove();
  backdrop?.remove();
  pop = backdrop = null;
  document.querySelectorAll('.w.active').forEach((x) => x.classList.remove('active'));
  if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus({ preventScroll: true });
}

function isSheet() {
  return window.matchMedia('(max-width: 767px)').matches;
}

export function open(wordEl) {
  close();
  const surface = wordEl.textContent;
  const block = wordEl.closest('[data-en]');
  const r = lookup(surface);
  lastTrigger = wordEl;
  wordEl.classList.add('active');
  const lemma = r ? r.lemma : normWord(surface);
  const e = r?.entry;
  const cm = contextMeaning(surface, lemma);
  // Only phrases that include the clicked word: look at the few words around it.
  const ws = block ? [...block.querySelectorAll('.w')] : [wordEl];
  const at = ws.indexOf(wordEl);
  const near = ws.slice(Math.max(0, at - 4), at + 5).map((x) => x.textContent).join(' ');
  const phrases = phrasesIn(near, surface);
  const saved = !!store.get().words[lemma];

  pop = document.createElement('div');
  pop.className = 'dict-pop' + (isSheet() ? ' sheet' : '');
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `單字：${surface}`);
  pop.innerHTML = `
    <div class="sheet-handle"></div>
    <div class="head">
      <div class="grow">
        <div class="word en">${esc(surface)}</div>
        ${r && normWord(surface) !== normWord(lemma) ? `<div class="lemma">原形：<b class="en">${esc(lemma)}</b>${r.note ? `　${esc(r.note)}` : ''}</div>` : r?.note && r.note !== '-' ? `<div class="lemma">${esc(r.note)}</div>` : ''}
        ${e ? `<div class="lemma">${esc(e.pos)}${e.ipa ? `　<span class="en">${esc(e.ipa)}</span>` : ''}</div>` : ''}
      </div>
      ${canSpeak() ? `<button class="icon-btn" data-act="speak" aria-label="播放發音">${icon('sound')}</button>` : ''}
      <button class="icon-btn" data-act="close" aria-label="關閉">${icon('close')}</button>
    </div>
    ${phrases.map(([p, info]) => `<div class="phrase"><b class="en">${esc(p)}</b>　${esc(info.zh)}${info.ctx ? `<div class="small">${esc(info.ctx)}</div>` : ''}</div>`).join('')}
    ${e ? `<div class="meaning">${esc(e.zh)}</div>` : '<div class="meaning muted">這個字還沒有字典資料。</div>'}
    ${cm ? `<div class="ctx"><b>在這一題的意思：</b>${esc(cm.zh)}${cm.ctx ? `<div class="small">${esc(cm.ctx)}</div>` : ''}</div>` : ''}
    ${e && e.use ? `<div class="small"><b>常見用法：</b><span class="en">${esc(e.use)}</span></div>` : ''}
    ${e && e.ex && e.ex !== '-' ? `<div class="ex"><div class="en">${esc(e.ex)}</div><div class="zh">${esc(e.exZh || '')}</div></div>` : ''}
    <div class="actions">
      ${e ? `<button class="btn sm ${saved ? '' : 'primary'}" data-act="save">${saved ? '已收藏・取消' : '收藏單字'}</button>` : ''}
      ${canSpeak() && e && e.ex && e.ex !== '-' ? `<button class="btn sm ghost" data-act="speak-ex">${icon('sound')} 例句</button>` : ''}
    </div>`;

  if (isSheet()) {
    backdrop = document.createElement('div');
    backdrop.className = 'dict-backdrop';
    backdrop.addEventListener('click', close);
    document.body.appendChild(backdrop);
  }
  document.body.appendChild(pop);
  if (!isSheet()) place(wordEl);

  pop.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') close();
    else if (act === 'speak') speak(surface);
    else if (act === 'speak-ex') speak(e.ex);
    else if (act === 'save') {
      const has = !!store.get().words[lemma];
      store.update((s) => {
        if (has) delete s.words[lemma];
        else s.words[lemma] = { added: new Date().toISOString(), fam: 0, from: context?.qid || null, surface };
      });
      b.textContent = has ? '收藏單字' : '已收藏・取消';
      b.classList.toggle('primary', has);
      if (!has) b.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 260 });
      toast(has ? '已從單字本移除' : `已收藏 ${lemma}`, has ? '' : 'ok');
    }
  });
  (pop.querySelector('[data-act=close]') || pop).focus({ preventScroll: true });
  onLookup && onLookup(lemma);
}

function place(el) {
  const r = el.getBoundingClientRect();
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  let left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 12);
  let top = r.bottom + 8;
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 8);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

export function init() {
  initVoice();
  document.addEventListener(
    'click',
    (ev) => {
      const w = ev.target.closest('.w');
      if (w && enabled) {
        // Looking up a word inside an answer option must not select that option.
        ev.preventDefault();
        ev.stopPropagation();
        open(w);
        return;
      }
      if (pop && !ev.target.closest('.dict-pop')) close();
    },
    true,
  );
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && pop) {
      ev.preventDefault();
      close();
      return;
    }
    const w = ev.target.closest?.('.w');
    const block = ev.target.closest?.('[data-en]');
    if (!enabled || !block) return;
    if (ev.target === block && (ev.key === 'Enter' || ev.key === 'ArrowRight' || ev.key === 'ArrowDown')) {
      const first = block.querySelector('.w');
      if (first) {
        ev.preventDefault();
        first.focus();
      }
      return;
    }
    if (!w) return;
    const all = [...block.querySelectorAll('.w')];
    const i = all.indexOf(w);
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      const n = all[i + (ev.key === 'ArrowRight' ? 1 : -1)];
      n && n.focus();
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      ev.stopPropagation();
      open(w);
    }
  });
  window.addEventListener('hashchange', close);
  window.addEventListener('resize', () => pop && !pop.classList.contains('sheet') && close());
}

// Make text blocks keyboard-reachable (one Tab stop per block, arrows inside).
export function prepare(root) {
  root.querySelectorAll('[data-en]').forEach((b) => {
    if (!enabled) {
      b.removeAttribute('tabindex');
      return;
    }
    if (b.closest('button')) return; // option buttons are already focusable
    b.tabIndex = 0;
    b.setAttribute('aria-describedby', 'dict-kbd-help');
  });
}
