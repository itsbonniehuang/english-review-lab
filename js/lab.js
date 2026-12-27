// 觀念知識庫 Grammar Lab: a personal handout built from the student's own mistakes.
import { D, GROUPS } from './data.js';
import * as store from './storage.js';
import { MASTERY } from './review.js';
import { esc, en, enBlock, icon, pct } from './ui.js';
import { masteryMap, startSession, pickBalanced } from './quiz.js';
import { conceptRow } from './pages.js';
import { shuffle } from './review.js';

export function labIndex(root) {
  const mm = masteryMap();
  root.innerHTML = `<div class="page fade-in">
    <div class="page-head"><div class="eyebrow">Grammar Lab</div><h1>觀念知識庫</h1><p>每一個觀念都來自你曾經寫錯的題目，內容只整理你需要的部分，像一本專屬的文法講義。</p></div>
    ${Object.entries(GROUPS)
      .map(([g, name]) => {
        const cs = D.concepts.filter((c) => c.group === g);
        return `<section class="section panel"><h2>${name}<span class="muted small" style="font-weight:400">　${cs.length} 個觀念</span></h2>${cs.map((c) => conceptRow(c, mm[c.id])).join('')}</section>`;
      })
      .join('')}
  </div>`;
  requestAnimationFrame(() => root.querySelectorAll('.bar > i').forEach((i) => (i.style.width = i.dataset.w)));
}

export function labPage(root, id, query) {
  const c = D.concept[id];
  if (!c) {
    root.innerHTML = `<div class="page narrow"><div class="empty"><h3>找不到這個觀念</h3><a class="btn" href="#/grammar">回到觀念知識庫</a></div></div>`;
    return;
  }
  const L = c.lab || {};
  const m = masteryMap()[id];
  const s = store.get();
  const cur = s.current;
  const fromQuiz = query.from === 'quiz' && cur;
  const origs = c.originals.map((x) => D.q[x]).filter(Boolean);
  const pracDone = c.practice.filter((x) => s.items[x]).length;

  const sec = (title, html) => (html ? `<section class="lab-sec"><h2>${title}</h2>${html}</section>` : '');
  root.innerHTML = `<div class="page narrow fade-in">
    ${cur ? `<div class="back-to-quiz"><a class="btn ${fromQuiz ? 'primary' : ''} sm" href="#/quiz">${icon('left')} 回到題目（${esc(cur.title)}，第 ${cur.idx + 1} 題）</a></div>` : ''}
    <div class="page-head"><div class="eyebrow">${GROUPS[c.group]}</div><h1>${esc(c.name)}</h1><p class="en">${esc(c.en)}</p></div>
    <div class="panel">
      <div class="row between"><div class="row"><span class="chip state-${m.state}">${MASTERY[m.state].label}</span>
        <span class="small muted">${m.stats.n ? `作答 ${m.stats.n} 次・正確率 ${pct(m.stats.acc)}・原題 ${pct(m.stats.origAcc)}／延伸題 ${pct(m.stats.pracAcc)}` : '還沒有作答紀錄'}</span></div>
        <div class="row"><button class="btn primary" data-go="prac" ${c.practice.length ? '' : 'disabled'}>練習延伸題（${c.practice.length}）</button><button class="btn" data-go="orig" ${origs.length ? '' : 'disabled'}>重練原題（${origs.length}）</button></div></div>
    </div>
    <div class="panel" style="margin-top:16px">
      ${sec('簡單介紹', `<p>${en(L.intro || c.summary, { blanks: false })}</p>`)}
      ${sec('核心公式', (L.formulas || []).map((f) => `<div><div class="small muted">${esc(f.label)}</div><div class="formula">${esc(f.pattern)}</div></div>`).join(''))}
      ${sec('使用時機', L.usage?.length ? `<ul>${L.usage.map((u) => `<li>${en(u, { blanks: false })}</li>`).join('')}</ul>` : '')}
      ${L.forms ? sec('肯定句・否定句・疑問句', `<dl class="forms"><dt>肯定句</dt><dd>${enBlock(L.forms.affirmative, 'span')}</dd><dt>否定句</dt><dd>${enBlock(L.forms.negative, 'span')}</dd><dt>疑問句</dt><dd>${enBlock(L.forms.question, 'span')}</dd></dl>`) : ''}
      ${sec('例句', (L.examples || []).map(([e, z]) => `<div class="ex-pair">${enBlock(e, 'div', 'en')}<div class="zh">${esc(z)}</div></div>`).join(''))}
      ${sec('常見錯誤', (L.mistakes || []).map((x) => `<div class="mistake"><div class="x en" data-en>${icon('x').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px;stroke:currentColor;fill:none;stroke-width:2.4"')} ${en(x.wrong)}</div><div class="o en" data-en>${en(x.right)}</div><div class="small">${en(x.why, { blanks: false })}</div></div>`).join(''))}
      ${L.compare ? sec(esc(L.compare.title || '易混淆比較'), `<div class="tbl-wrap"><table class="tbl" data-en><thead><tr>${L.compare.head.map((h) => `<th>${en(h)}</th>`).join('')}</tr></thead><tbody>${L.compare.rows.map((r) => `<tr>${r.map((x) => `<td>${en(x, { blanks: false })}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`) : ''}
      ${sec('判斷技巧與記憶方法', L.tips?.length ? `<ul>${L.tips.map((t) => `<li>${en(t, { blanks: false })}</li>`).join('')}</ul>` : '')}
      ${L.memo ? `<section class="lab-sec"><div class="memo">${icon('bulb')}<span>${esc(L.memo)}</span></div></section>` : ''}
      ${sec(
        `你曾經寫錯的原題（${origs.length}）`,
        origs.length
          ? `<ul class="list">${origs
              .map((q) => {
                const it = s.items[q.id];
                const st = !it ? '<span class="chip">尚未重練</span>' : it.lastCorrect ? '<span class="chip ok">最近答對</span>' : '<span class="chip bad">最近答錯</span>';
                return `<li style="padding:10px 0;display:flex;gap:12px;align-items:baseline"><span class="small muted" style="white-space:nowrap">${esc(q.source.paper)} 第 ${q.source.no} 題</span><span class="en" style="flex:1;min-width:0" data-en>${/^\s*\(?_*\d+_*\)?\s*$/.test(q.stem) && q.ctx && D.contexts[q.ctx] ? `<span class="muted">${esc(D.contexts[q.ctx].title)}</span>` : en(q.stem.split('\n')[0])}</span>${st}</li>`;
              })
              .join('')}</ul>`
          : '<p class="muted">這個觀念目前沒有原題。</p>',
      )}
      ${sec('相關延伸題', `<p>共 ${c.practice.length} 題，Level 1 到 Level 5，你已經練過 ${pracDone} 題。</p>`)}
    </div>
  </div>`;
  root.querySelector('[data-go=prac]')?.addEventListener('click', () => {
    const list = c.practice.map((x) => D.q[x]).filter(Boolean).sort((a, b) => (s.items[a.id] ? 1 : 0) - (s.items[b.id] ? 1 : 0) || a.level - b.level);
    startSession({ qids: list.slice(0, 10).sort((a, b) => a.level - b.level).map((q) => q.id), title: `觀念延伸：${c.name}`, mode: 'study', kind: 'practice' });
  });
  root.querySelector('[data-go=orig]')?.addEventListener('click', () => {
    startSession({ qids: shuffle(origs).map((q) => q.id), title: `原題重練：${c.name}`, mode: 'study', kind: 'original' });
  });
}

export { pickBalanced };
