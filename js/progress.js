// 練習結果 and 學習紀錄 My Progress (all numbers come from the stored record).
import { D } from './data.js';
import * as store from './storage.js';
import { MASTERY, dayKey, addDays } from './review.js';
import { esc, en, icon, pct, toast, confirmDialog, download, fmtDuration, fmtDate, CONF } from './ui.js';
import { masteryMap, renderExplanation, startSession } from './quiz.js';
import { conceptRow } from './pages.js';

// ---------------- results ----------------
export function results(root, id) {
  const s = store.get();
  const r = s.sessions.find((x) => x.id === id);
  if (!r) {
    root.innerHTML = `<div class="page narrow"><div class="empty"><h3>找不到這次練習的結果</h3><a class="btn" href="#/progress">查看學習紀錄</a></div></div>`;
    return;
  }
  const items = r.items.filter((it) => D.q[it.qid]);
  const answered = items.filter((x) => x.answered && x.correct !== null);
  const right = answered.filter((x) => x.correct);
  const wrong = answered.filter((x) => !x.correct);
  const unanswered = items.filter((x) => !x.answered || x.correct === null);
  const sure = right.filter((x) => (x.confidence || 'sure') === 'sure');
  const unsure = right.filter((x) => x.confidence && x.confidence !== 'sure');
  const hints = items.reduce((n, x) => n + (x.hints || 0), 0);
  const acc = answered.length ? right.length / answered.length : null;

  const weakC = {};
  for (const x of wrong) for (const c of D.q[x.qid].concepts) weakC[c] = (weakC[c] || 0) + 1;
  for (const x of unsure) for (const c of D.q[x.qid].concepts) weakC[c] = (weakC[c] || 0) + 0.5;
  const mainWeak = Object.entries(weakC).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);

  const ring = (v) => {
    const R = 50;
    const C = 2 * Math.PI * R;
    return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="正確率 ${pct(v)}"><circle cx="60" cy="60" r="${R}" fill="none" stroke="#edf1f7" stroke-width="12"/><circle cx="60" cy="60" r="${R}" fill="none" stroke="${v >= 0.8 ? '#16865c' : v >= 0.5 ? '#315ead' : '#d49a32'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (v || 0))}" transform="rotate(-90 60 60)"/><text x="60" y="68" text-anchor="middle">${pct(v)}</text></svg>`;
  };
  const line = (x) => {
    const q = D.q[x.qid];
    return `<div class="qline"><span class="en">${en(q.stem.split('\n')[0])}</span>${x.confidence ? `<span class="chip">${CONF[x.confidence]}</span>` : ''}</div>`;
  };
  const cat = (title, list, open = false) =>
    `<details class="cat" ${open && list.length ? 'open' : ''}><summary>${title}<span class="chip">${list.length} 題</span></summary>${list.length ? list.map(line).join('') : '<p class="muted small">沒有</p>'}</details>`;

  const test = r.mode === 'test';
  root.innerHTML = `<div class="page narrow fade-in">
    <div class="page-head"><div class="eyebrow">Result</div><h1>${esc(r.title)}</h1><p>${{ study: '學習模式', test: '測驗模式', quick: '快速複習' }[r.mode]}・${fmtDate(r.ended)}</p></div>
    <div class="panel"><div class="result-head">${ring(acc)}
      <div class="grid cols-3" style="flex:1;min-width:240px">
        <div><div class="small muted">練習題數</div><b>${items.length}</b></div>
        <div><div class="small muted">答對</div><b>${right.length}</b></div>
        <div><div class="small muted">答錯</div><b>${wrong.length}</b></div>
        <div><div class="small muted">練習時間</div><b>${fmtDuration(r.duration)}</b></div>
        <div><div class="small muted">使用提示</div><b>${hints} 次</b></div>
        <div><div class="small muted">答對但不確定</div><b>${unsure.length} 題</b></div>
      </div></div>
      ${mainWeak.length ? `<hr class="divider"><div><span class="small muted">本次主要弱點：</span>${mainWeak.map((c) => `<a class="chip bad" href="#/grammar/${c}">${esc(D.concept[c].name)}</a>`).join(' ')}</div>` : right.length === items.length ? '<hr class="divider"><div class="notice ok">全部答對而且很穩，太棒了！</div>' : ''}
    </div>
    <div class="panel"><h2>結果分類</h2>
      ${cat('答對且有信心', sure)}${cat('答對但不確定', unsure, true)}${cat('答錯', wrong, true)}${cat('未作答', unanswered)}
    </div>
    <div class="panel"><h2>下一步</h2><div class="row">
      ${wrong.length ? '<button class="btn primary" data-go="redo">重新練習本次錯題</button>' : ''}
      ${mainWeak.length ? '<button class="btn" data-go="same">練習相同觀念的新題目</button>' : ''}
      ${mainWeak.length ? `<a class="btn" href="#/grammar/${mainWeak[0]}">閱讀相關文法</a>` : ''}
      <a class="btn" href="#/vocab">複習收藏的單字</a>
      <a class="btn ghost" href="#/">返回首頁</a></div></div>
    ${test || wrong.length || unsure.length
      ? `<div class="section"><h2>${test ? '完整解析' : '錯題與不確定題目的解析'}</h2>${items
          .filter((x) => test || !x.correct || (x.confidence && x.confidence !== 'sure'))
          .map((x, n) => {
            const q = D.q[x.qid];
            return `<details class="panel" ${n === 0 ? 'open' : ''}><summary style="cursor:pointer;font-weight:600;display:flex;gap:8px;align-items:center">${x.correct ? '<span class="chip ok">答對</span>' : x.answered ? '<span class="chip bad">答錯</span>' : '<span class="chip">未作答</span>'}<span class="en" style="flex:1;min-width:0">${esc(q.stem.split('\n')[0].slice(0, 80))}</span></summary>${renderExplanation(q, { resp: x.resp, correct: x.correct }, { order: r.order || {} }, { actions: false })}</details>`;
          })
          .join('')}</div>`
      : ''}
  </div>`;
  root.querySelector('[data-go=redo]')?.addEventListener('click', () => startSession({ qids: wrong.map((x) => x.qid), title: '重新練習本次錯題', mode: 'study', kind: r.kind }));
  root.querySelector('[data-go=same]')?.addEventListener('click', () => {
    const done = new Set(items.map((x) => x.qid));
    const pool = D.practice.filter((q) => mainWeak.includes(q.concepts[0]) && !done.has(q.id));
    if (!pool.length) return toast('這些觀念的延伸題都練過了，可以到觀念延伸再挑戰一次');
    startSession({ qids: pool.sort((a, b) => a.level - b.level).slice(0, 10).map((q) => q.id), title: '相同觀念的新題目', mode: 'study', kind: 'practice' });
  });
}

// ---------------- progress ----------------
function weekStats(s) {
  const days = [];
  const today = dayKey();
  for (let i = 6; i >= 0; i--) {
    const k = addDays(today, -i);
    const n = s.attempts.filter((a) => dayKey(a.at) === k).length;
    days.push({ k, n });
  }
  return days;
}

function sessionChart(sessions) {
  const list = sessions.filter((x) => x.items.some((i) => i.correct !== null)).slice(-12);
  if (list.length < 2) return '<p class="muted small">完成兩次以上的練習後，這裡會出現正確率變化。</p>';
  const W = 640;
  const H = 180;
  const P = 28;
  const pts = list.map((x, i) => {
    const a = x.items.filter((it) => it.correct !== null);
    const v = a.length ? a.filter((it) => it.correct).length / a.length : 0;
    return [P + (i * (W - 2 * P)) / (list.length - 1), H - P - v * (H - 2 * P), v, x];
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="歷次練習正確率">
    ${[0, 0.5, 1].map((g) => `<line x1="${P}" x2="${W - P}" y1="${H - P - g * (H - 2 * P)}" y2="${H - P - g * (H - 2 * P)}" stroke="#e2e8f0"/><text x="2" y="${H - P - g * (H - 2 * P) + 4}">${g * 100}%</text>`).join('')}
    <polyline fill="none" stroke="#315ead" stroke-width="2.5" points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}"/>
    ${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff" stroke="#315ead" stroke-width="2"><title>${esc(p[3].title)}：${pct(p[2])}</title></circle>`).join('')}
    <text x="${P}" y="${H - 6}">較早</text><text x="${W - P}" y="${H - 6}" text-anchor="end">最近</text></svg>`;
}

export function summaryText() {
  const s = store.get();
  const mm = masteryMap();
  const weekAgo = addDays(dayKey(), -6);
  const wk = s.attempts.filter((a) => dayKey(a.at) >= weekAgo && a.correct !== null);
  const acc = wk.length ? wk.filter((a) => a.correct).length / wk.length : null;
  const mastered = D.concepts.filter((c) => mm[c.id].state === 'mastered').map((c) => c.name);
  const weak = D.concepts.filter((c) => ['weak', 'learning'].includes(mm[c.id].state)).sort((a, b) => mm[a.id].score - mm[b.id].score);
  const confused = Object.entries(s.flags).filter(([id, f]) => f.confused && D.q[id]).length;
  const lines = [
    `【English Review Lab 學習摘要】${fmtDate(new Date().toISOString())}`,
    `本週練習：${wk.length} 題，正確率 ${pct(acc)}`,
    `累積練習：${s.attempts.length} 次作答，收藏單字 ${Object.keys(s.words).length} 個`,
    `已掌握的觀念：${mastered.length ? mastered.join('、') : '還沒有'}`,
    `仍需加強的觀念：${weak.length ? weak.map((c) => `${c.name}（${MASTERY[mm[c.id].state].label}）`).join('、') : '目前沒有'}`,
    confused ? `標記「還不懂」的題目：${confused} 題` : '',
    `建議下次上課複習：${weak.slice(0, 3).map((c) => c.name).join('、') || '可以挑戰綜合題或新的單元'}`,
  ];
  return lines.filter(Boolean).join('\n');
}

function reportText() {
  const s = store.get();
  const mm = masteryMap();
  const rows = D.concepts.map((c) => {
    const m = mm[c.id];
    return `| ${c.name} | ${MASTERY[m.state].label} | ${m.stats.n || 0} | ${pct(m.stats.acc)} | ${pct(m.stats.origAcc)} | ${pct(m.stats.pracAcc)} |`;
  });
  const sess = s.sessions.slice(-10).reverse().map((x) => {
    const a = x.items.filter((i) => i.correct !== null);
    return `- ${fmtDate(x.ended)} ${x.title}：${a.filter((i) => i.correct).length}/${a.length}（${fmtDuration(x.duration)}）`;
  });
  return `# English Review Lab 學習報告\n\n${summaryText()}\n\n## 各觀念掌握度\n\n| 觀念 | 狀態 | 作答次數 | 正確率 | 原題 | 延伸題 |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n\n## 最近的練習\n\n${sess.join('\n') || '（尚無）'}\n`;
}

export function progress(root) {
  const s = store.get();
  const mm = masteryMap();
  const att = s.attempts.filter((a) => a.correct !== null);
  const orig = att.filter((a) => a.kind === 'original');
  const prac = att.filter((a) => a.kind === 'practice');
  const accOf = (l) => (l.length ? l.filter((a) => a.correct).length / l.length : null);
  const week = weekStats(s);
  const max = Math.max(1, ...week.map((d) => d.n));
  const mastered = Object.values(mm).filter((m) => m.state === 'mastered').length;
  const wd = ['日', '一', '二', '三', '四', '五', '六'];
  const st = s.settings;

  root.innerHTML = `<div class="page fade-in">
    <div class="page-head"><div class="eyebrow">My Progress</div><h1>學習紀錄</h1><p>所有統計都來自你在這個瀏覽器裡的真實作答。</p></div>
    <div class="stats">
      <div class="stat"><div class="v">${s.attempts.length}</div><div class="k">累積作答</div></div>
      <div class="stat"><div class="v">${new Set(s.attempts.map((a) => a.qid)).size}</div><div class="k">練過的題目</div></div>
      <div class="stat"><div class="v">${pct(accOf(att))}</div><div class="k">累積正確率</div></div>
      <div class="stat"><div class="v">${mastered}</div><div class="k">已掌握觀念</div></div>
      <div class="stat"><div class="v">${Object.keys(s.words).length}</div><div class="k">收藏單字</div></div>
      <div class="stat"><div class="v">${s.sessions.length}</div><div class="k">完成練習</div></div>
    </div>
    ${!s.attempts.length ? `<div class="empty section"><h3>還沒有學習紀錄</h3><p>完成第一次練習後，這裡會顯示你的進步。</p><a class="btn primary" href="#/originals">開始原題重練</a></div>` : `
    <div class="grid cols-2 section">
      <div class="panel"><h2>最近七天</h2><div class="week">${week.map((d) => {
        const [y, m, dd] = d.k.split('-').map(Number);
        const lv = d.n === 0 ? '' : d.n / max > 0.66 ? 'l3' : d.n / max > 0.33 ? 'l2' : 'l1';
        return `<div><div class="d">${m}/${dd}（${wd[new Date(y, m - 1, dd).getDay()]}）</div><div class="n ${lv}" title="${d.n} 題">${d.n}</div></div>`;
      }).join('')}</div></div>
      <div class="panel"><h2>原題與延伸題</h2>
        <div class="compare"><div><div class="k">原題正確率</div><div class="v">${pct(accOf(orig))}</div><div class="small muted">${orig.length} 次作答</div></div><div><div class="k">延伸題正確率</div><div class="v">${pct(accOf(prac))}</div><div class="small muted">${prac.length} 次作答</div></div></div>
        <p class="small muted" style="margin-top:10px">${orig.length && prac.length ? (accOf(prac) < accOf(orig) - 0.1 ? '延伸題的正確率比原題低，可能對原題的答案有印象，但觀念還不夠穩。多做延伸題會更有幫助。' : '原題和延伸題表現接近，代表觀念真的有吸收。') : '兩種題目都練過後，可以比較是不是真的懂了觀念。'}</p></div>
    </div>
    <div class="panel section"><h2>歷次練習正確率</h2>${sessionChart(s.sessions)}</div>
    <div class="panel section"><h2>各觀念掌握度</h2>${D.concepts.map((c) => conceptRow(c, mm[c.id])).join('')}</div>`}

    <div class="panel section"><h2>給老師的回報</h2><p class="muted small">內容只會在你按下按鈕後產生，不會自動傳送到任何地方。</p>
      <pre id="summary" style="white-space:pre-wrap;background:var(--bg);padding:12px;border-radius:8px;font:inherit;font-size:.9rem">${esc(summaryText())}</pre>
      <div class="row"><button class="btn primary" data-act="copy">複製學習摘要</button><button class="btn" data-act="report">匯出學習報告</button></div></div>

    <div class="panel section"><h2>紀錄管理</h2>
      <div class="notice">學習紀錄只儲存在<b>目前這個瀏覽器</b>。換裝置、使用無痕視窗或清除瀏覽器資料，紀錄可能會消失。建議定期「匯出學習紀錄」備份。</div>
      <div class="row" style="margin-top:14px">
        <button class="btn" data-act="export">匯出學習紀錄 JSON</button>
        <label class="btn">匯入學習紀錄 JSON<input type="file" accept="application/json,.json" data-act="import" class="sr-only"></label>
        <button class="btn danger" data-act="clear">清除學習紀錄</button></div></div>

    <details class="panel section"><summary style="cursor:pointer;font-weight:700">進階設定：掌握度門檻與複習間隔</summary>
      <form id="settings" style="margin-top:14px" class="grid cols-2">
        <label class="field"><span class="label">「已掌握」需要答對的不同題目數</span><input class="input" type="number" min="2" max="10" name="masterDistinctQuestions" value="${st.masterDistinctQuestions}"></label>
        <label class="field"><span class="label">「已掌握」需要的不同日子數</span><input class="input" type="number" min="1" max="7" name="masterDistinctDays" value="${st.masterDistinctDays}"></label>
        <label class="field"><span class="label">其中至少幾題是未用提示的延伸題</span><input class="input" type="number" min="0" max="6" name="masterPracticeNoHint" value="${st.masterPracticeNoHint}"></label>
        <label class="field"><span class="label">「接近掌握」需要答對的不同題目數</span><input class="input" type="number" min="1" max="10" name="nearDistinctQuestions" value="${st.nearDistinctQuestions}"></label>
        <label class="field"><span class="label">複習間隔（天，以逗號分隔）</span><input class="input" name="intervals" value="${st.intervals.join(', ')}"><span class="help">預設 1, 3, 7, 14：答對後依序延長，答錯會回到 1 天。</span></label>
        <label class="field"><span class="label">預設開啟單字查詢</span><span class="switch"><input type="checkbox" name="dictionary" ${st.dictionary ? 'checked' : ''}> 學習模式中可以點單字查詢</span></label>
        <div><button class="btn primary" type="submit">儲存設定</button></div>
      </form></details>
  </div>`;
  requestAnimationFrame(() => root.querySelectorAll('.bar > i').forEach((i) => (i.style.width = i.dataset.w)));

  root.querySelector('[data-act=copy]').addEventListener('click', async () => {
    const text = summaryText();
    try {
      await navigator.clipboard.writeText(text);
      toast('已複製學習摘要，可以貼給老師', 'ok');
    } catch {
      const r = document.createRange();
      r.selectNodeContents(root.querySelector('#summary'));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      toast('瀏覽器不允許自動複製，已幫你選取文字，請按 Ctrl+C／長按複製');
    }
  });
  root.querySelector('[data-act=report]').addEventListener('click', () => download(`english-review-lab-report-${dayKey()}.md`, reportText(), 'text/markdown'));
  root.querySelector('[data-act=export]').addEventListener('click', () => {
    download(`english-review-lab-backup-${dayKey()}.json`, store.exportJSON());
    toast('已匯出學習紀錄', 'ok');
  });
  root.querySelector('[data-act=import]').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const ok = await confirmDialog({ title: '匯入學習紀錄？', body: '匯入後，目前瀏覽器裡的學習紀錄會被檔案內容取代。建議先匯出目前的紀錄備份。', ok: '確定匯入' });
    if (!ok) return;
    const r = store.importJSON(text);
    if (!r.ok) return toast(`匯入失敗：${r.error} 目前的紀錄沒有被更動。`);
    toast('匯入完成', 'ok');
    progress(root);
  });
  root.querySelector('[data-act=clear]').addEventListener('click', async () => {
    if (!(await confirmDialog({ title: '清除所有學習紀錄？', body: '作答紀錄、複習排程、收藏的題目與單字都會刪除，而且無法復原。', ok: '我了解，繼續', danger: true }))) return;
    if (!(await confirmDialog({ title: '再確認一次', body: '真的要清除嗎？如果還沒有備份，請先按「取消」並匯出學習紀錄。', ok: '永久清除', danger: true }))) return;
    store.clearAll();
    toast('已清除學習紀錄');
    progress(root);
  });
  root.querySelector('#settings').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const iv = f.intervals.value.split(/[,，\s]+/).map(Number).filter((n) => n > 0 && n < 366);
    if (iv.length < 2) return toast('複習間隔至少需要兩個正整數');
    store.update((st) => {
      for (const k of ['masterDistinctQuestions', 'masterDistinctDays', 'masterPracticeNoHint', 'nearDistinctQuestions']) st.settings[k] = Math.max(0, Math.round(+f[k].value || 0));
      st.settings.intervals = iv;
      st.settings.dictionary = f.dictionary.checked;
    });
    toast('設定已儲存', 'ok');
  });
}
