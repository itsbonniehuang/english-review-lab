// App shell: loads content, wires routes and navigation.
import { loadData } from './data.js';
import * as store from './storage.js';
import { route, fallback, start, current } from './router.js';
import * as dict from './dictionary.js';
import { renderQuiz } from './quiz.js';
import { dashboard, originals, practice, weakness } from './pages.js';
import { labIndex, labPage } from './lab.js';
import { vocabPage, vocabPractice } from './vocab.js';
import { progress, results } from './progress.js';
import { icon, esc } from './ui.js';

const NAV = [
  ['#/', 'home', '首頁', 'Dashboard', ['/']],
  ['#/originals', 'redo', '原題重練', 'Original Questions', ['/originals']],
  ['#/practice', 'spark', '觀念延伸', 'Concept Practice', ['/practice']],
  ['#/grammar', 'book', '觀念知識庫', 'Grammar Lab', ['/grammar']],
  ['#/vocab', 'cards', '個人單字本', 'My Vocabulary', ['/vocab']],
  ['#/weakness', 'target', '弱點特訓', 'Weakness Training', ['/weakness']],
  ['#/progress', 'chart', '學習紀錄', 'My Progress', ['/progress', '/results']],
];
const MOBILE = ['#/', '#/originals', '#/practice', '#/grammar', '#/progress'];

function shell() {
  document.getElementById('nav').innerHTML = NAV.map(([h, ic, zh, enName]) => `<a href="${h}">${icon(ic)}<span>${zh}<small>${enName}</small></span></a>`).join('');
  document.getElementById('bottom-nav').innerHTML = NAV.filter((n) => MOBILE.includes(n[0]))
    .map(([h, ic, zh]) => `<a href="${h}">${icon(ic)}<span>${zh.replace('觀念知識庫', '知識庫').replace('個人單字本', '單字本')}</span></a>`)
    .join('');
}

function markNav(path) {
  const top = '/' + (path.split('/')[1] || '');
  document.querySelectorAll('#nav a, #bottom-nav a').forEach((a) => {
    const n = NAV.find((x) => x[0] === a.getAttribute('href'));
    const on = n && n[4].some((p) => (p === '/' ? top === '/' : top === p || (p === '/progress' && top === '/results')));
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

const view = () => document.getElementById('view');

function page(fn) {
  return (...args) => {
    const { path } = current();
    markNav(path);
    // Outside a quiz the dictionary follows the global setting.
    if (!path.startsWith('/quiz')) {
      dict.setEnabled(store.get().settings.dictionary);
      dict.setContext(null);
    }
    const v = view();
    v.innerHTML = '';
    fn(v, ...args);
    dict.prepare(v);
    if (!path.startsWith('/quiz')) window.scrollTo(0, 0);
    const h1 = v.querySelector('h1');
    document.title = `${h1 ? h1.textContent + '｜' : ''}English Review Lab`;
  };
}

async function main() {
  shell();
  dict.init();
  try {
    await loadData();
  } catch (e) {
    view().innerHTML = `<div class="page narrow"><div class="empty"><h3>題庫載入失敗</h3><p>請確認網路連線後重新整理頁面。如果你是在電腦上直接打開 index.html，請改用本機伺服器或 GitHub Pages 網址開啟。</p><p class="small muted">${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">重新載入</button></div></div>`;
    return;
  }
  route('/', page((v) => dashboard(v)));
  route('/originals', page((v, p, q) => originals(v, q)));
  route('/practice', page((v, p, q) => practice(v, q)));
  route('/quiz', page((v) => renderQuiz(v)));
  route('/grammar', page((v) => labIndex(v)));
  route('/grammar/:id', page((v, p, q) => labPage(v, p.id, q)));
  route('/vocab', page((v, p, q) => vocabPage(v, q)));
  route('/vocab/practice/:mode', page((v, p) => vocabPractice(v, p.mode)));
  route('/weakness', page((v) => weakness(v)));
  route('/progress', page((v) => progress(v)));
  route('/results/:id', page((v, p) => results(v, p.id)));
  fallback(page((v) => (v.innerHTML = `<div class="page narrow"><div class="empty"><h3>找不到這個頁面</h3><a class="btn primary" href="#/">回到首頁</a></div></div>`)));
  start();
}

main();
