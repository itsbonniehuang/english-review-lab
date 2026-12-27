// Small DOM helpers shared by every page.
import { tokenize } from './text.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Render English text with clickable words. Blanks "___" or "__31__" become a blank box,
// [[word]] becomes highlighted. Chinese characters pass through untouched.
export function en(text, { blanks = true } = {}) {
  if (text == null) return '';
  const parts = String(text).split(/(\[\[[^\]]+\]\]|__\d+__|_{3,})/);
  return parts
    .map((p) => {
      if (!p) return '';
      if (/^\[\[.+\]\]$/.test(p)) return `<mark class="hl">${words(p.slice(2, -2))}</mark>`;
      if (blanks && /^__\d+__$/.test(p)) return `<span class="blank">${p.slice(2, -2)}</span>`;
      if (blanks && /^_{3,}$/.test(p)) return `<span class="blank" aria-label="空格">&nbsp;</span>`;
      return words(p);
    })
    .join('');
}

function words(s) {
  return tokenize(s)
    .map((t) => (t.t === 'w' ? `<span class="w" tabindex="-1">${esc(t.v)}</span>` : esc(t.v)))
    .join('');
}

// Wrap text that is a learning block (keyboard: Tab into block, arrows between words, Enter to look up).
export function enBlock(text, tag = 'div', cls = '', opts) {
  return `<${tag} class="en-block ${cls}" data-en>${en(text, opts)}</${tag}>`;
}

export const icons = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
  redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
  cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.8"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  dict: '<path d="M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h6M8 13h4"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

export function toast(msg, kind = '') {
  const wrap = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', 'status');
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// Promise-based confirm dialog.
export function confirmDialog({ title, body, ok = '確定', cancel = '取消', danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="row"><button class="btn" value="no">${esc(cancel)}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" value="yes">${esc(ok)}</button></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) d.close(b.value);
    });
    d.addEventListener('close', () => {
      resolve(d.returnValue === 'yes');
      d.remove();
    });
    d.showModal();
    d.querySelector('[value=no]').focus();
  });
}

export function pct(x) {
  return x == null || isNaN(x) ? '—' : `${Math.round(x * 100)}%`;
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} 分 ${s % 60} 秒` : `${s} 秒`;
}

export function fmtDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

export const LEVELS = { 1: '基礎理解', 2: '情境應用', 3: '獨立作答', 4: '錯誤辨識', 5: '綜合運用' };
export const TYPES = { mc: '單選題', fill: '填空題', order: '句子重組', self: '自我訂正題' };
export const CONF = { sure: '我很確定', unsure: '我有點不確定', guess: '我是猜的' };
