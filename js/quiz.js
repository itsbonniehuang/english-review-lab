// Practice sessions: building, answering, grading, explanations.
import { D } from './data.js';
import * as store from './storage.js';
import { schedule, conceptMastery, MASTERY, shuffle, dayKey, isDue } from './review.js';
import { normAnswer } from './text.js';
import { esc, en, enBlock, icon, toast, confirmDialog, LEVELS, TYPES, CONF, fmtDuration } from './ui.js';
import * as dict from './dictionary.js';
import { go } from './router.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

// ---------------- building sessions ----------------
export async function startSession({ qids, title, mode = 'study', kind = 'mixed', dictOn, hintsOn, timer = null, note = '' }) {
  if (!qids.length) return toast('這個範圍目前沒有題目');
  const prev = store.get().current;
  if (prev && Object.values(prev.ans).some((a) => a.submitted)) {
    const ok = await confirmDialog({
      title: '要開始新的練習嗎？',
      body: `「${prev.title}」還沒完成。開始新練習後，這場練習會結束；已經在學習模式提交的答案仍會保留在學習紀錄中。`,
      ok: '開始新練習',
      cancel: '先不要',
    });
    if (!ok) return;
  }
  const s = store.get();
  const order = {};
  for (const id of qids) {
    const q = D.q[id];
    if (q.type === 'mc') {
      const keys = Object.keys(q.options);
      order[id] = q.shuffle ? shuffle(keys) : keys;
    } else if (q.type === 'order') {
      order[id] = shuffle(q.tokens.map((_, i) => i));
    }
  }
  const test = mode === 'test';
  store.update((st) => {
    st.current = {
      id: 's' + Date.now().toString(36),
      title,
      mode,
      kind,
      qids,
      idx: 0,
      ans: {},
      order,
      started: new Date().toISOString(),
      dict: dictOn ?? (test ? false : s.settings.dictionary),
      hints: hintsOn ?? !test,
      timer,
      note,
    };
  });
  go('#/quiz');
}

// Pick questions, never the same question twice in one session; prefer different questions of each concept.
export function pickBalanced(pool, count, { conceptOrder } = {}) {
  const byC = {};
  for (const q of pool) (byC[q.concepts[0]] ||= []).push(q);
  const cs = conceptOrder ? conceptOrder.filter((c) => byC[c]) : shuffle(Object.keys(byC));
  for (const c of Object.keys(byC)) if (!cs.includes(c)) cs.push(c);
  const out = [];
  let round = 0;
  while (out.length < count) {
    let added = false;
    for (const c of cs) {
      const q = byC[c][round];
      if (q && out.length < count) {
        out.push(q);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }
  return out;
}

export function masteryMap() {
  const s = store.get();
  const m = {};
  for (const c of D.concepts) m[c.id] = conceptMastery(c.id, s.attempts, s.flags, s.settings, D.q);
  return m;
}

export function dueQuestions() {
  const s = store.get();
  const today = dayKey();
  return Object.entries(s.items)
    .filter(([id, it]) => D.q[id] && isDue(it, today))
    .map(([id]) => D.q[id]);
}

// ---------------- grading ----------------
export function grade(q, resp) {
  if (q.type === 'mc') return resp === q.answer;
  if (q.type === 'fill' || q.type === 'order') {
    const keepCase = !!q.caseSensitive;
    const r = normAnswer(resp, { keepCase });
    return [q.answer, ...(q.accept || [])].some((a) => normAnswer(a, { keepCase }) === r);
  }
  return null; // self-check
}

function responseText(q, resp) {
  if (resp == null || resp === '') return '（未作答）';
  if (q.type === 'mc') return `${resp}. ${q.options[resp]}`;
  return resp;
}

function displayLetter(sess, q, key) {
  const ord = sess.order[q.id] || Object.keys(q.options);
  return LETTERS[ord.indexOf(key)];
}

function recordAttempt(q, a, mode) {
  const before = q.concepts.map((c) => conceptMastery(c, store.get().attempts, store.get().flags, store.get().settings, D.q).state);
  store.update((s) => {
    s.attempts.push({
      qid: q.id,
      kind: q.kind,
      concepts: q.concepts,
      correct: !!a.correct,
      confidence: a.confidence || 'sure',
      hints: a.hintsUsed || 0,
      dict: a.dict || 0,
      mode,
      self: q.type === 'self',
      at: new Date().toISOString(),
    });
    s.items[q.id] = schedule(s.items[q.id], { correct: !!a.correct, confidence: a.confidence || 'sure', hints: a.hintsUsed || 0 }, s.settings.intervals);
  });
  const st = store.get();
  q.concepts.forEach((c, i) => {
    const after = conceptMastery(c, st.attempts, st.flags, st.settings, D.q).state;
    if (MASTERY[after].order > MASTERY[before[i]].order && MASTERY[after].order >= 2) {
      toast(`「${D.concept[c]?.name || c}」進步到「${MASTERY[after].label}」`, 'ok');
    }
  });
}

// ---------------- rendering helpers ----------------
export function renderContext(q, { collapsible = false } = {}) {
  if (q.ctx && D.contexts[q.ctx]) return renderPassage(D.contexts[q.ctx], collapsible);
  if (q.passage) {
    const lines = String(q.passage).split('\n');
    // Table-like lines "a | b | c" become a table.
    const blocks = [];
    let tbl = null;
    for (const l of lines) {
      if (l.includes(' | ')) {
        const cells = l.split(' | ').map((x) => x.trim());
        if (!tbl) blocks.push((tbl = { t: 'table', head: cells, rows: [] }));
        else tbl.rows.push(cells);
      } else {
        tbl = null;
        if (l.trim()) blocks.push({ t: /^\s{2,}|\[.+\]/.test(l) ? 'pre' : 'p', text: l });
      }
    }
    return renderPassage({ title: '', blocks }, collapsible);
  }
  return '';
}

function renderPassage(c, collapsible) {
  const body = c.blocks
    .map((b) => {
      if (b.t === 'p') return enBlock(b.text, 'p');
      if (b.t === 'pre') return `<pre class="en-block en" data-en style="white-space:pre-wrap;font:inherit;margin:0 0 .4em">${en(b.text)}</pre>`;
      if (b.t === 'note') return `<p class="note">${en(b.text)}</p>`;
      if (b.t === 'line') return `<div class="line"><span class="who en">${esc(b.who)}:</span>${enBlock(b.text, 'span')}</div>`;
      if (b.t === 'table')
        return `<div class="tbl-wrap"><table class="tbl" data-en><thead><tr>${b.head.map((h) => `<th>${en(h)}</th>`).join('')}</tr></thead><tbody>${b.rows
          .map((r) => `<tr>${r.map((x) => `<td>${en(x)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`;
      if (b.t === 'map') return renderMap(b);
      return '';
    })
    .join('');
  const long = collapsible && c.blocks.length > 5;
  return `<section class="passage ${long ? '' : ''}" aria-label="閱讀內容">
    ${c.title ? `<h3>${esc(c.title)}</h3>` : ''}
    <div class="passage-body">${body}</div>
  </section>`;
}

function renderMap(b) {
  const n = b.cols.length;
  const tmpl = b.cols.map((x, i) => (i % 2 ? '28px' : 'minmax(0,1fr)')).join(' ');
  const rows = b.rows
    .map((r) =>
      r.road
        ? `<div class="road en" data-en>${en(r.road)}</div>`
        : `<div class="cells" style="grid-template-columns:${tmpl}">${r.cells.map((c) => (c === '|' ? '<div class="st"></div>' : `<div class="cell en" data-en>${en(c)}</div>`)).join('')}</div>`,
    )
    .join('');
  return `<div class="map-scroll"><div class="map" role="img" aria-label="${esc(b.caption || '地圖')}">
    <div class="cols" style="grid-template-columns:${tmpl}">${b.cols.map((x) => `<div class="en">${esc(x)}</div>`).join('')}</div>
    ${rows}</div></div>
    ${b.caption ? `<p class="note">${en(b.caption)}</p>` : ''}`;
}

// The full explanation block (used after answering and on results pages).
export function renderExplanation(q, a, sess, { actions = true } = {}) {
  const isMC = q.type === 'mc';
  const chosen = a?.resp;
  const correct = a?.correct;
  const concept = D.concept[q.concepts[0]];
  const ord = isMC ? sess?.order?.[q.id] || Object.keys(q.options) : [];
  const L = (k) => (sess ? displayLetter(sess, q, k) : k);
  const remap = (t) => (isMC ? String(t || '').replace(/選\s*([A-E])(?![A-Za-z])/g, (m, k) => `選 ${q.options[k] != null ? L(k) : k}`) : t);
  const answerText = isMC ? `${L(q.answer)}. ${q.options[q.answer]}` : q.answer;
  const priv = q.kind === 'original' && D.privateAnswers ? D.privateAnswers[q.id] : null;
  const favs = store.get().flags[q.id] || {};

  let progressNote = '';
  if (priv && isMC && chosen) {
    const paperWrong = priv.answer && priv.answer !== q.answer;
    progressNote = correct && paperWrong ? '這次答對了，比紙本上進步！' : !correct && chosen === priv.answer ? '這次和紙本上選了同一個答案，這個觀念值得再看一次。' : !correct ? '這次的答案和紙本不同，但還沒答對，再看看解析。' : '';
  }

  const sec = (title, html) => (html ? `<section class="ex-sec"><h3>${title}</h3>${html}</section>` : '');
  const vocabRows = (q.vocab || [])
    .map((v) => `<tr><td>${enBlock(v[0], 'span')}</td><td>${esc(v[1] || '')}</td><td>${esc(v[2] || '')}</td><td class="muted">${esc(v[3] || '')}</td></tr>`)
    .join('');

  return `<div class="explain">
    ${sec(
      '本次作答與正確答案',
      `<div class="grid cols-2">
        <div><div class="small muted">你的答案</div><div class="en">${esc(responseText(q, chosen))}</div></div>
        <div><div class="small muted">正確答案</div><div class="en"><b>${esc(answerText)}</b></div>${q.accept && q.accept.length ? `<div class="small muted">也接受：${q.accept.map(esc).join('、')}</div>` : ''}</div>
        ${priv ? `<div><div class="small muted">紙本上原本的答案（僅本機私人版）</div><div class="en">${esc(priv.answer ? `${priv.answer}. ${q.options?.[priv.answer] ?? ''}` : '—')}</div>${progressNote ? `<div class="small">${esc(progressNote)}</div>` : ''}</div>` : ''}
      </div>
      <div class="full en" style="margin-top:12px" data-en>${en(q.full, { blanks: false })}</div>`,
    )}
    ${sec('題目翻譯', `<p>${esc(q.tr)}</p>`)}
    ${q.type === 'self' && q.checklist ? sec('自我檢查清單', `<ul>${q.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`) : ''}
    ${sec('解題思路', `<ol class="steps">${(q.steps || []).map((s) => `<li>${en(s, { blanks: false })}</li>`).join('')}</ol>`)}
    ${q.point
      ? sec(
          '文法重點',
          `<div><b>${esc(q.point.name)}</b></div>
       ${q.point.formula ? `<div class="formula">${esc(q.point.formula)}</div>` : ''}
       ${q.point.tip ? `<p>${en(q.point.tip, { blanks: false })}</p>` : ''}
       ${concept ? `<a class="btn sm" href="#/grammar/${concept.id}?from=quiz">查看完整講義：${esc(concept.name)}</a>` : ''}`,
        )
      : ''}
    ${isMC
      ? sec(
          '每個選項的解析',
          ord
            .map((k) => {
              const cls = k === q.answer ? 'is-correct' : k === chosen ? 'is-chosen' : '';
              const tag = k === q.answer ? '<span class="chip ok tag">正確答案</span>' : k === chosen ? '<span class="chip bad tag">你的選擇</span>' : '';
              return `<div class="opt-ex ${cls}"><span class="k">${L(k)}</span><div><div class="en" data-en><b>${en(q.options[k])}</b>${tag}</div><div>${en(remap(q.opts?.[k]), { blanks: false })}</div></div></div>`;
            })
            .join(''),
        )
      : ''}
    ${isMC && chosen && !correct && q.err?.[chosen] ? sec('可能的錯誤原因', `<div class="why-box">${en(remap(q.err[chosen]), { blanks: false })}<div class="small muted" style="margin-top:6px">這是根據常見情況的推測，不一定是你真正的想法。</div></div>`) : ''}
    ${vocabRows ? sec('單字與片語', `<div class="tbl-wrap"><table class="tbl vocab-tbl"><thead><tr><th>單字</th><th>詞性</th><th>中文</th><th>在本題的意思</th></tr></thead><tbody>${vocabRows}</tbody></table></div><p class="small muted" style="margin-top:8px">點任何英文單字，可以看到原形、例句並收藏。</p>`) : ''}
    ${q.memo ? `<section class="ex-sec"><div class="memo">${icon('bulb')}<span>${esc(q.memo)}</span></div></section>` : ''}
    ${actions
      ? `<div class="ex-actions">
        <button class="btn" data-act="more-same">再練一題相同觀念</button>
        ${concept ? `<a class="btn" href="#/grammar/${concept.id}?from=quiz">查看完整文法講解</a>` : ''}
        <button class="btn ${favs.fav ? 'primary' : ''}" data-act="fav">${favs.fav ? '已收藏題目' : '收藏這道題目'}</button>
        <button class="btn ${favs.confused ? 'primary' : ''}" data-act="confused">${favs.confused ? '已標記還不懂' : '標記為還不懂'}</button>
      </div>`
      : ''}
  </div>`;
}

// ---------------- the quiz page ----------------
let tick = null;

export function renderQuiz(root) {
  clearInterval(tick);
  const sess = store.get().current;
  if (!sess) {
    root.innerHTML = `<div class="page narrow"><div class="empty"><h3>目前沒有進行中的練習</h3><p>從原題重練或觀念延伸開始一場新的練習吧。</p><div class="row" style="justify-content:center"><a class="btn primary" href="#/originals">開始原題重練</a><a class="btn" href="#/practice">觀念延伸</a></div></div></div>`;
    return;
  }
  // Drop questions that no longer exist (e.g. after a content update).
  const valid = sess.qids.filter((id) => D.q[id]);
  if (valid.length !== sess.qids.length) store.update((s) => (s.current.qids = valid, s.current.idx = Math.min(s.current.idx, Math.max(valid.length - 1, 0))));
  if (!valid.length) {
    store.update((s) => (s.current = null));
    return renderQuiz(root);
  }
  dict.setEnabled(sess.dict);
  draw(root);
  if (sess.timer) {
    tick = setInterval(() => {
      const el = root.querySelector('.timer');
      if (!el || !store.get().current) return clearInterval(tick);
      const left = sess.timer * 1000 - (Date.now() - new Date(sess.started).getTime());
      if (left <= 0) {
        clearInterval(tick);
        toast('時間到，系統已幫你交卷');
        finish();
        return;
      }
      el.textContent = fmtClock(left);
      el.classList.toggle('low', left < 60000);
    }, 1000);
  }
}

const fmtClock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function draw(root) {
  const sess = store.get().current;
  const q = D.q[sess.qids[sess.idx]];
  const a = sess.ans[q.id] || {};
  const test = sess.mode === 'test';
  const locked = !!a.submitted;
  const showResult = locked && !test;
  const concept = D.concept[q.concepts[0]];
  const flags = store.get().flags[q.id] || {};
  const total = sess.qids.length;
  const answered = sess.qids.filter((id) => sess.ans[id]?.submitted).length;
  const modeName = { study: '學習模式', test: '測驗模式', quick: '快速複習' }[sess.mode];
  dict.setContext({ vocab: q.vocab, qid: q.id }, () => {
    store.update((s) => {
      const x = (s.current.ans[q.id] ||= {});
      x.dict = (x.dict || 0) + 1;
    });
  });

  let input = '';
  if (q.type === 'mc') {
    const ord = sess.order[q.id] || Object.keys(q.options);
    input = `<div class="options" role="radiogroup" aria-label="選項">${ord
      .map((k, i) => {
        let cls = '';
        if (showResult) cls = k === q.answer ? 'correct' : k === a.resp ? 'wrong' : '';
        return `<button type="button" class="opt ${cls}" role="radio" aria-checked="${a.resp === k}" data-key="${k}" ${locked ? 'disabled' : ''}>
          <span class="key">${LETTERS[i]}</span><span class="txt en" data-en>${en(q.options[k])}</span></button>`;
      })
      .join('')}</div>
      ${!locked && sess.dict ? '<p class="opt-hint">點選項的字母或空白處作答；點英文單字可以查詢意思。</p>' : ''}`;
  } else if (q.type === 'fill') {
    input = `<label class="field"><span class="label">在空格中填入答案</span>
      <input class="input fill-input en" id="fill" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(a.resp || '')}" ${locked ? 'disabled' : ''} placeholder="輸入英文"></label>`;
  } else if (q.type === 'order') {
    const ord = sess.order[q.id];
    const built = a.built || [];
    input = `<div class="order-built" id="built" data-placeholder="依序點下面的字塊，組成完整句子" aria-live="polite">${built.map((i) => `<button type="button" class="tok en" data-rm="${i}" ${locked ? 'disabled' : ''}>${esc(q.tokens[i])}</button>`).join('')}</div>
      <div class="order-pool">${ord.map((i) => `<button type="button" class="tok en ${built.includes(i) ? 'used' : ''}" data-add="${i}" ${locked || built.includes(i) ? 'disabled' : ''}>${esc(q.tokens[i])}</button>`).join('')}</div>
      ${!locked ? '<button type="button" class="btn sm ghost" data-act="reset-order">重新排列</button>' : ''}`;
  } else if (q.type === 'self') {
    input = `<label class="field"><span class="label">寫下你的答案</span>
      <textarea id="selfans" class="en" ${locked ? 'disabled' : ''} placeholder="寫完後按「對照參考答案」">${esc(a.resp || '')}</textarea>
      <span class="help">這是自我訂正題：系統無法可靠地自動批改翻譯或改寫，送出後請對照參考答案與檢查清單，自己判斷。</span></label>`;
  }

  const hintsShown = a.hintsUsed || 0;
  const hintBox = hintsShown ? `<div class="hint-box"><b>提示</b><ol>${q.hints.slice(0, hintsShown).map((h) => `<li>${en(h, { blanks: false })}</li>`).join('')}</ol></div>` : '';

  let feedback = '';
  if (showResult) {
    if (q.type === 'self' && a.correct == null)
      feedback = `<div class="feedback self">${icon('check')}<div>參考答案：<span class="en">${esc(q.answer)}</span><div class="sub">對照下方的檢查清單，你覺得自己寫對了嗎？</div></div></div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="self-yes">我寫對了</button><button class="btn" data-act="self-no">還需要加強</button></div>`;
    else if (a.correct) feedback = `<div class="feedback ok">${icon('check')}<div>答對了！${a.confidence && a.confidence !== 'sure' ? '<div class="sub">答對但不太確定，系統會再安排複習，幫你把觀念變穩。</div>' : ''}</div></div>`;
    else feedback = `<div class="feedback bad">${icon('x')}<div>這題還沒答對，沒關係<div class="sub">看看下面的解析，找出卡住的地方。</div></div></div>`;
  }

  const isLast = sess.idx === total - 1;
  const allDone = answered === total;
  const nextBtn = isLast
    ? `<button class="btn primary" data-act="finish" ${!test && !locked ? 'disabled' : ''}>${test ? '交卷並看結果' : '查看結果'}</button>`
    : `<button class="btn ${locked ? 'primary' : ''}" data-act="next" ${!test && !locked ? 'aria-disabled="true"' : ''}>下一題 ${icon('right')}</button>`;

  root.innerHTML = `<div class="quiz fade-in">
    <div class="quiz-top">
      <span class="chip primary">${modeName}</span>
      <span class="small muted">第 ${sess.idx + 1} / ${total} 題</span>
      ${concept ? `<span class="chip">${esc(concept.name)}</span>` : ''}
      <span class="chip" title="${esc(LEVELS[q.level] || '')}">Level ${q.level}</span>
      <span class="chip">${q.kind === 'original' ? '原題' : '延伸題'}・${TYPES[q.type]}</span>
      <span class="grow"></span>
      ${sess.timer ? `<span class="timer" aria-live="off">--:--</span>` : ''}
      <button class="icon-btn ${sess.dict ? 'on' : ''}" data-act="dict" aria-pressed="${sess.dict}" title="單字查詢：${sess.dict ? '開啟' : '關閉'}" aria-label="單字查詢${sess.dict ? '（開啟中）' : '（已關閉）'}">${icon('dict')}</button>
      <button class="icon-btn ${flags.fav ? 'on' : ''}" data-act="fav" aria-pressed="${!!flags.fav}" aria-label="${flags.fav ? '取消收藏題目' : '收藏題目'}">${icon('star')}</button>
    </div>
    <div class="quiz-progress" aria-hidden="true"><i style="width:${(answered / total) * 100}%"></i></div>
    ${renderContext(q, { collapsible: true })}
    ${enBlock(q.stem, 'div', 'stem')}
    ${input}
    ${!locked ? `<div class="confidence"><span class="label">作答信心</span><div class="seg" role="radiogroup" aria-label="作答信心">${Object.entries(CONF)
      .map(([k, v]) => `<label><input type="radio" name="conf" value="${k}" ${a.confidence === k ? 'checked' : ''}><span>${v}</span></label>`)
      .join('')}</div></div>` : ''}
    ${hintBox}
    ${feedback}
    <div class="quiz-actions">
      <div class="left">
        <button class="btn ghost" data-act="prev" ${sess.idx === 0 ? 'disabled' : ''} aria-label="上一題">${icon('left')} 上一題</button>
        ${sess.hints && !locked && hintsShown < (q.hints || []).length ? `<button class="btn" data-act="hint">${icon('bulb')} 提示 ${hintsShown + 1}/${q.hints.length}</button>` : ''}
      </div>
      <div class="right">
        ${!locked ? `<button class="btn primary" data-act="submit">${q.type === 'self' ? '對照參考答案' : test ? '確認答案' : '提交答案'}</button>` : ''}
        ${locked || test ? nextBtn : ''}
      </div>
    </div>
    ${showResult && (q.type !== 'self' || a.correct != null) ? renderExplanation(q, a, sess) : ''}
    ${showResult && q.type === 'self' && a.correct == null ? renderExplanation(q, a, sess, { actions: false }) : ''}
    ${test && allDone && !isLast ? `<div class="notice info" style="margin-top:16px">所有題目都作答了，可以前往最後一題交卷，或<button class="btn sm ghost" data-act="finish">直接交卷</button>。</div>` : ''}
    <p class="small muted" style="margin-top:20px"><a href="#/" data-act="leave">暫停練習</a>：進度會自動儲存，回到首頁可以「繼續上次練習」。</p>
  </div>`;
  dict.prepare(root);
  bind(root, q);
  if (sess.timer) {
    const left = sess.timer * 1000 - (Date.now() - new Date(sess.started).getTime());
    const el = root.querySelector('.timer');
    if (el) el.textContent = fmtClock(Math.max(0, left));
  }
}

function setAns(qid, fn) {
  store.update((s) => fn((s.current.ans[qid] ||= {})));
}

function bind(root, q) {
  const sess = store.get().current;
  const redraw = (scrollTop = false) => {
    draw(root);
    if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  root.querySelectorAll('.opt').forEach((b) =>
    b.addEventListener('click', () => {
      setAns(q.id, (a) => (a.resp = b.dataset.key));
      root.querySelectorAll('.opt').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    }),
  );
  // Arrow keys move between options like a radio group.
  root.querySelector('.options')?.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.classList.contains('opt')) return;
    e.preventDefault();
    const all = [...root.querySelectorAll('.opt')];
    const n = all[(all.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length];
    n.focus();
  });
  root.querySelector('#fill')?.addEventListener('input', (e) => setAns(q.id, (a) => (a.resp = e.target.value)));
  root.querySelector('#fill')?.addEventListener('keydown', (e) => e.key === 'Enter' && root.querySelector('[data-act=submit]')?.click());
  root.querySelector('#selfans')?.addEventListener('input', (e) => setAns(q.id, (a) => (a.resp = e.target.value)));
  root.querySelectorAll('[name=conf]').forEach((r) => r.addEventListener('change', () => setAns(q.id, (a) => (a.confidence = r.value))));
  root.querySelectorAll('[data-add]').forEach((b) =>
    b.addEventListener('click', () => {
      setAns(q.id, (a) => {
        a.built = [...(a.built || []), +b.dataset.add];
        a.resp = a.built.map((i) => q.tokens[i]).join(' ');
      });
      redraw();
      root.querySelector('.order-pool .tok:not(.used)')?.focus();
    }),
  );
  root.querySelectorAll('[data-rm]').forEach((b) =>
    b.addEventListener('click', () => {
      setAns(q.id, (a) => {
        a.built = (a.built || []).filter((i) => i !== +b.dataset.rm);
        a.resp = a.built.map((i) => q.tokens[i]).join(' ');
      });
      redraw();
    }),
  );

  if (root._onAction) root.removeEventListener('click', root._onAction);
  root._onAction = onAction;
  root.addEventListener('click', onAction);
  function onAction(e) {
    const b = e.target.closest('[data-act]');
    if (!b || !root.contains(b)) return;
    const act = b.dataset.act;
    const cur = store.get().current;
    if (!cur) return;
    if (b.getAttribute('aria-disabled') === 'true') {
      toast('先提交這一題，再前往下一題');
      return;
    }
    switch (act) {
      case 'submit':
        return submit(root, q);
      case 'hint':
        setAns(q.id, (a) => (a.hintsUsed = (a.hintsUsed || 0) + 1));
        return redraw();
      case 'next':
        store.update((s) => (s.current.idx = Math.min(s.current.idx + 1, s.current.qids.length - 1)));
        return redraw(true);
      case 'prev':
        store.update((s) => (s.current.idx = Math.max(s.current.idx - 1, 0)));
        return redraw(true);
      case 'finish':
        return finish();
      case 'reset-order':
        setAns(q.id, (a) => ((a.built = []), (a.resp = '')));
        return redraw();
      case 'dict':
        store.update((s) => (s.current.dict = !s.current.dict));
        dict.setEnabled(store.get().current.dict);
        toast(store.get().current.dict ? '已開啟單字查詢' : '已關閉單字查詢');
        return redraw();
      case 'fav': {
        let on;
        store.update((s) => {
          const f = (s.flags[q.id] ||= {});
          f.fav = on = !f.fav;
        });
        toast(on ? '已收藏這道題目' : '已取消收藏');
        redraw();
        root.querySelector('[data-act=fav]')?.classList.add('pop');
        return;
      }
      case 'confused': {
        let on;
        store.update((s) => {
          const f = (s.flags[q.id] ||= {});
          f.confused = on = !f.confused;
        });
        toast(on ? '已標記為還不懂，弱點特訓會優先安排這個觀念' : '已取消標記');
        return redraw();
      }
      case 'self-yes':
      case 'self-no':
        setAns(q.id, (a) => (a.correct = act === 'self-yes'));
        if (cur.mode !== 'test') recordAttempt(q, store.get().current.ans[q.id], cur.mode);
        return redraw();
      case 'more-same':
        return moreSame(q);
      case 'leave':
        return; // link navigates; progress already saved
    }
  }
}

function submit(root, q) {
  const sess = store.get().current;
  const a = sess.ans[q.id] || {};
  const resp = (a.resp ?? '').toString();
  if (!resp.trim()) {
    toast(q.type === 'mc' ? '請先選一個答案' : '請先寫下你的答案');
    return;
  }
  const correct = grade(q, resp);
  setAns(q.id, (x) => {
    x.submitted = true;
    x.correct = correct; // null for self-check until the student judges
    x.at = new Date().toISOString();
    x.confidence ||= null;
  });
  if (sess.mode !== 'test' && correct !== null) recordAttempt(q, store.get().current.ans[q.id], sess.mode);
  if (sess.mode === 'test') {
    const cur = store.get().current;
    if (cur.idx < cur.qids.length - 1) store.update((s) => (s.current.idx += 1));
    draw(root);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  draw(root);
  root.querySelector('.feedback')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// "再練一題相同觀念": add one unseen practice question of the same concept right after this one.
function moreSame(q) {
  const sess = store.get().current;
  const c = q.concepts[0];
  const seen = new Set(sess.qids);
  const s = store.get();
  const cands = D.practice.filter((p) => p.concepts.includes(c) && !seen.has(p.id));
  if (!cands.length) {
    toast('這個觀念的延伸題都已經在這次練習裡了');
    return draw(document.getElementById('view'));
  }
  // Prefer questions never answered, then lowest level.
  cands.sort((x, y) => (s.items[x.id] ? 1 : 0) - (s.items[y.id] ? 1 : 0) || x.level - y.level);
  const p = cands[0];
  store.update((st) => {
    const cur = st.current;
    cur.qids.splice(cur.idx + 1, 0, p.id);
    if (p.type === 'mc') cur.order[p.id] = p.shuffle ? shuffle(Object.keys(p.options)) : Object.keys(p.options);
    if (p.type === 'order') cur.order[p.id] = shuffle(p.tokens.map((_, i) => i));
    cur.idx += 1;
  });
  toast('已加入一題同觀念的延伸題');
  draw(document.getElementById('view'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function finish() {
  clearInterval(tick);
  const sess = store.get().current;
  if (!sess) return;
  // Test mode records every answer now that answers are revealed.
  if (sess.mode === 'test') {
    for (const id of sess.qids) {
      const a = sess.ans[id];
      const q = D.q[id];
      if (a?.submitted && q.type !== 'self') recordAttempt(q, a, 'test');
    }
  }
  const items = sess.qids.map((id) => {
    const a = sess.ans[id] || {};
    return { qid: id, answered: !!a.submitted, correct: a.correct ?? null, confidence: a.confidence || null, hints: a.hintsUsed || 0, resp: a.resp ?? '', dict: a.dict || 0 };
  });
  const ended = new Date().toISOString();
  const summary = {
    id: sess.id,
    title: sess.title,
    mode: sess.mode,
    kind: sess.kind,
    started: sess.started,
    ended,
    duration: Date.now() - new Date(sess.started).getTime(),
    order: sess.order,
    items,
  };
  store.update((s) => {
    s.sessions.push(summary);
    if (s.sessions.length > 200) s.sessions.splice(0, s.sessions.length - 200);
    s.current = null;
  });
  go(`#/results/${summary.id}`);
}

export { fmtDuration };
