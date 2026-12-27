// 個人單字本 My Vocabulary and its practice modes.
import { D } from './data.js';
import * as store from './storage.js';
import { shuffle } from './review.js';
import { esc, en, enBlock, icon, toast, fmtDate, confirmDialog } from './ui.js';
import { normAnswer, tokenize, normWord } from './text.js';
import * as dict from './dictionary.js';

export const FAM = ['還不認識', '有點印象', '正在學習', '已經熟悉'];
const famChip = ['bad', 'warn', 'primary', 'ok'];

const entryOf = (lemma) => D.dict.words[lemma];
const display = (lemma) => entryOf(lemma)?.w || lemma;
const firstPos = (e) => String(e?.pos || '').split('/')[0].trim();

export function vocabPage(root, query) {
  const s = store.get();
  const filter = query.fam ?? 'all';
  const all = Object.entries(s.words)
    .filter(([l]) => entryOf(l))
    .sort((a, b) => b[1].added.localeCompare(a[1].added));
  const list = filter === 'all' ? all : all.filter(([, w]) => String(w.fam) === filter);
  const counts = FAM.map((_, i) => all.filter(([, w]) => w.fam === i).length);
  dict.setContext(null);

  root.innerHTML = `<div class="page narrow fade-in">
    <div class="page-head"><div class="eyebrow">My Vocabulary</div><h1>個人單字本</h1><p>在任何頁面點英文單字，按「收藏單字」就會出現在這裡。</p></div>
    ${all.length
      ? `<div class="panel"><h2>單字練習</h2><p class="muted small">從收藏的 ${all.length} 個單字出題，干擾選項會挑詞性相同的單字。</p>
        <div class="row">${[
          ['enzh', '英文選中文'],
          ['zhen', '中文選英文'],
          ['spell', '單字拼寫'],
          ['flash', '翻卡記憶'],
          ['cloze', '例句填空'],
        ]
          .map(([k, t]) => `<a class="btn" href="#/vocab/practice/${k}">${t}</a>`)
          .join('')}</div></div>`
      : ''}
    <div class="section">
      <div class="seg" style="margin-bottom:12px">
        <a class="chip ${filter === 'all' ? 'primary' : ''}" href="#/vocab">全部 ${all.length}</a>
        ${FAM.map((f, i) => `<a class="chip ${filter === String(i) ? 'primary' : ''}" href="#/vocab?fam=${i}">${f} ${counts[i]}</a>`).join('')}
      </div>
      ${list.length
        ? `<div class="panel">${list
            .map(([l, w]) => {
              const e = entryOf(l);
              const q = w.from && D.q[w.from];
              return `<div class="word-item" data-l="${esc(l)}">
              <div>
                <div class="w-head"><span class="w-word en">${esc(display(l))}</span>${w.surface && normWord(w.surface) !== l ? `<span class="meta en">收藏時的字形：${esc(w.surface)}</span>` : ''}<span class="meta">${esc(e.pos)}</span></div>
                <div>${esc(e.zh)}</div>
                ${e.ex && e.ex !== '-' ? `<div class="small" style="margin-top:4px">${enBlock(e.ex, 'span')}　<span class="muted">${esc(e.exZh || '')}</span></div>` : ''}
                <div class="meta" style="margin-top:4px">${q ? `出現在：<span class="en">${esc(q.stem.split('\n')[0].slice(0, 70))}${q.stem.length > 70 ? '…' : ''}</span>・` : ''}收藏於 ${fmtDate(w.added)}</div>
              </div>
              <div class="row fam">
                <select aria-label="熟悉程度" data-fam>${FAM.map((f, i) => `<option value="${i}" ${w.fam === i ? 'selected' : ''}>${f}</option>`).join('')}</select>
                ${dict.canSpeak() ? `<button class="icon-btn" data-say aria-label="播放 ${esc(display(l))} 的發音">${icon('sound')}</button>` : ''}
                <button class="icon-btn" data-rm aria-label="從單字本移除 ${esc(display(l))}">${icon('close')}</button>
              </div></div>`;
            })
            .join('')}</div>`
        : `<div class="empty"><h3>${all.length ? '這個分類沒有單字' : '單字本還是空的'}</h3><p>練習時點任何英文單字，就能看到意思並收藏。</p>${all.length ? '' : '<a class="btn primary" href="#/originals">去做題目</a>'}</div>`}
    </div>
  </div>`;
  dict.prepare(root);
  root.querySelectorAll('.word-item').forEach((el) => {
    const l = el.dataset.l;
    el.querySelector('[data-fam]').addEventListener('change', (e) => {
      store.update((st) => (st.words[l].fam = +e.target.value));
      toast(`已更新：${FAM[+e.target.value]}`);
    });
    el.querySelector('[data-say]')?.addEventListener('click', () => dict.speak(display(l)));
    el.querySelector('[data-rm]').addEventListener('click', async () => {
      if (!(await confirmDialog({ title: '移除單字？', body: `要把「${display(l)}」從單字本移除嗎？`, ok: '移除' }))) return;
      store.update((st) => delete st.words[l]);
      vocabPage(root, query);
    });
  });
}

// ---------------- practice ----------------
function clozeOf(lemma) {
  const e = entryOf(lemma);
  if (!e?.ex || e.ex === '-') return null;
  const toks = tokenize(e.ex);
  const i = toks.findIndex((t) => t.t === 'w' && (normWord(t.v) === lemma || dict.lookup(t.v)?.lemma === lemma));
  if (i < 0) return null;
  const answer = toks[i].v;
  return { text: toks.map((t, j) => (j === i ? '___' : t.v)).join(''), answer, zh: e.exZh };
}

function distractors(lemma, field, n = 3) {
  const e = entryOf(lemma);
  const pos = firstPos(e);
  const saved = Object.keys(store.get().words);
  const ok = (l) => l !== lemma && entryOf(l) && firstPos(entryOf(l)) === pos && !/專有名詞|縮寫/.test(entryOf(l).pos) && entryOf(l)[field] !== e[field] && !l.includes(' ');
  let c = shuffle(saved.filter(ok));
  if (c.length < n) c = c.concat(shuffle(Object.keys(D.dict.words).filter((l) => ok(l) && !c.includes(l))).slice(0, n - c.length));
  return c.slice(0, n);
}

export function vocabPractice(root, mode) {
  const s = store.get();
  let lemmas = Object.keys(s.words).filter((l) => entryOf(l));
  // Words still being learned come first.
  lemmas = shuffle(lemmas).sort((a, b) => s.words[a].fam - s.words[b].fam);
  if (mode === 'cloze') lemmas = lemmas.filter((l) => clozeOf(l));
  if (mode === 'enzh' || mode === 'zhen') lemmas = lemmas.filter((l) => distractors(l, 'zh').length === 3);
  const items = lemmas.slice(0, 10);
  const titles = { enzh: '英文選中文', zhen: '中文選英文', spell: '單字拼寫', flash: '翻卡記憶', cloze: '例句填空' };
  if (!items.length) {
    root.innerHTML = `<div class="page narrow"><div class="empty"><h3>還沒有可以練習的單字</h3><p>${mode === 'cloze' ? '收藏的單字需要有例句才能做例句填空。' : '先在題目中點英文單字並收藏吧。'}</p><a class="btn" href="#/vocab">回到單字本</a></div></div>`;
    return;
  }
  let i = 0;
  let right = 0;
  let flipped = false;
  const results = [];

  const bump = (l, ok) =>
    store.update((st) => {
      const w = st.words[l];
      if (!w) return;
      w.right = (w.right || 0) + (ok ? 1 : 0);
      w.wrong = (w.wrong || 0) + (ok ? 0 : 1);
      if (ok && w.fam < 2) w.fam += 1;
      if (!ok) w.fam = Math.min(w.fam, 1);
    });

  const draw = (feedback = null) => {
    if (i >= items.length) {
      root.innerHTML = `<div class="page narrow fade-in"><div class="panel"><h1>${titles[mode]}完成</h1>
        ${mode === 'flash' ? `<p>翻完 ${items.length} 張卡片。</p>` : `<p>答對 <b>${right}</b> / ${items.length} 題。</p>`}
        <ul class="list">${results.map((r) => `<li style="padding:8px 0" class="row between"><span><b class="en">${esc(display(r.l))}</b>　${esc(entryOf(r.l).zh)}</span>${r.ok == null ? '' : r.ok ? '<span class="chip ok">答對</span>' : '<span class="chip bad">再複習</span>'}</li>`).join('')}</ul>
        <div class="row" style="margin-top:16px"><a class="btn primary" href="#/vocab/practice/${mode}">再練一次</a><a class="btn" href="#/vocab">回到單字本</a></div></div></div>`;
      return;
    }
    const l = items[i];
    const e = entryOf(l);
    let body = '';
    if (mode === 'enzh' || mode === 'zhen') {
      const opts = shuffle([l, ...distractors(l, 'zh')]);
      body = `<div class="stem ${mode === 'enzh' ? 'en' : ''}">${mode === 'enzh' ? esc(display(l)) : esc(e.zh)}<div class="small muted">${esc(e.pos)}</div></div>
        <div class="options">${opts.map((o, k) => `<button class="opt ${feedback ? (o === l ? 'correct' : o === feedback.pick ? 'wrong' : '') : ''}" data-o="${esc(o)}" ${feedback ? 'disabled' : ''}><span class="key">${'ABCD'[k]}</span><span class="txt ${mode === 'zhen' ? 'en' : ''}">${esc(mode === 'enzh' ? entryOf(o).zh : display(o))}</span></button>`).join('')}</div>`;
    } else if (mode === 'spell' || mode === 'cloze') {
      const cz = mode === 'cloze' ? clozeOf(l) : null;
      body = `<div class="stem">${mode === 'spell' ? `${esc(e.zh)}<div class="small muted">${esc(e.pos)}・${display(l).length} 個字母</div>` : `<span class="en">${en(cz.text)}</span><div class="small muted">${esc(cz.zh || '')}</div>`}</div>
        <label class="field"><span class="label">${mode === 'spell' ? '拼出這個英文單字' : '填入空格中的單字（依句子調整字形）'}</span><input id="sp" class="input fill-input en" autocomplete="off" autocapitalize="off" spellcheck="false" ${feedback ? 'disabled' : ''} value="${esc(feedback?.val || '')}"></label>
        ${feedback ? '' : '<button class="btn primary" data-act="check">確認</button>'}`;
    } else {
      body = `<button class="flashcard" data-act="flip" aria-live="polite">${flipped ? `<div class="back"><div class="en" style="font-weight:700;font-size:1.4rem">${esc(display(l))}</div><div>${esc(e.pos)}　${esc(e.zh)}</div>${e.ex && e.ex !== '-' ? `<div class="small" style="margin-top:10px"><span class="en">${esc(e.ex)}</span><br><span class="muted">${esc(e.exZh || '')}</span></div>` : ''}</div>` : `<div class="front en">${esc(display(l))}</div><div class="small muted">點一下翻面</div>`}</button>
        ${flipped ? `<div class="row" style="margin-top:14px;justify-content:center"><button class="btn" data-fam="1">還不熟</button><button class="btn" data-fam="2">有點記得</button><button class="btn primary" data-fam="3">已經熟悉</button></div>` : ''}`;
    }
    const fb = feedback
      ? `<div class="feedback ${feedback.ok ? 'ok' : 'bad'}">${icon(feedback.ok ? 'check' : 'x')}<div>${feedback.ok ? '答對了！' : `正確答案：<span class="en">${esc(feedback.answer)}</span>`}<div class="sub">${esc(display(l))}（${esc(e.pos)}）${esc(e.zh)}</div></div></div>
         <div class="row" style="margin-top:14px">${dict.canSpeak() ? `<button class="btn ghost" data-act="say">${icon('sound')} 發音</button>` : ''}<button class="btn primary" data-act="next">${i === items.length - 1 ? '看結果' : '下一題'}</button></div>`
      : '';
    root.innerHTML = `<div class="quiz fade-in">
      <div class="quiz-top"><span class="chip primary">${titles[mode]}</span><span class="small muted">第 ${i + 1} / ${items.length} 題</span><span class="grow"></span><a class="btn sm ghost" href="#/vocab">結束</a></div>
      <div class="quiz-progress"><i style="width:${(i / items.length) * 100}%"></i></div>
      ${body}${fb}</div>`;
    const input = root.querySelector('#sp');
    if (input && !feedback) {
      input.focus();
      input.addEventListener('keydown', (ev) => ev.key === 'Enter' && root.querySelector('[data-act=check]').click());
    }
    root.querySelectorAll('[data-o]').forEach((b) =>
      b.addEventListener('click', () => {
        const ok = b.dataset.o === l;
        if (ok) right++;
        results.push({ l, ok });
        bump(l, ok);
        draw({ ok, pick: b.dataset.o, answer: mode === 'enzh' ? e.zh : display(l) });
      }),
    );
    root.querySelector('[data-act=check]')?.addEventListener('click', () => {
      const val = input.value;
      if (!val.trim()) return toast('請先輸入答案');
      const ans = mode === 'cloze' ? clozeOf(l).answer : display(l);
      const ok = normAnswer(val) === normAnswer(ans);
      if (ok) right++;
      results.push({ l, ok });
      bump(l, ok);
      draw({ ok, val, answer: ans });
    });
    root.querySelector('[data-act=next]')?.addEventListener('click', () => {
      i++;
      flipped = false;
      draw();
    });
    root.querySelector('[data-act=say]')?.addEventListener('click', () => dict.speak(display(l)));
    root.querySelector('[data-act=flip]')?.addEventListener('click', () => {
      flipped = !flipped;
      draw();
      if (flipped && dict.canSpeak()) dict.speak(display(l));
    });
    root.querySelectorAll('[data-fam]').forEach((b) =>
      b.addEventListener('click', () => {
        store.update((st) => st.words[l] && (st.words[l].fam = +b.dataset.fam));
        results.push({ l, ok: null });
        i++;
        flipped = false;
        draw();
      }),
    );
  };
  draw();
}
