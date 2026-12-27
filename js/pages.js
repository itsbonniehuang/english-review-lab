// Dashboard, 原題重練 setup, 觀念延伸 setup, 弱點特訓.
import { D, GROUPS, topicName } from './data.js';
import * as store from './storage.js';
import { MASTERY, weaknessScore, shuffle, dayKey } from './review.js';
import { esc, icon, pct, toast, LEVELS } from './ui.js';
import { startSession, pickBalanced, masteryMap, dueQuestions } from './quiz.js';

const stateChip = (m) => `<span class="chip state-${m.state}">${MASTERY[m.state].label}</span>`;

// ---------------- Dashboard ----------------
export function dashboard(root) {
  const s = store.get();
  const mm = masteryMap();
  const att = s.attempts.filter((a) => a.correct !== null);
  const practicedOrig = new Set(s.attempts.filter((a) => a.kind === 'original').map((a) => a.qid)).size;
  const practicedAll = new Set(s.attempts.map((a) => a.qid)).size;
  const mastered = Object.values(mm).filter((m) => m.state === 'mastered').length;
  const weak = Object.values(mm).filter((m) => m.state === 'weak' || m.state === 'learning').length;
  const acc = att.length ? att.filter((a) => a.correct).length / att.length : null;
  const due = dueQuestions();
  const first = s.attempts.length === 0;

  // Recommendations from real records.
  const recs = [];
  if (s.current) {
    const done = Object.values(s.current.ans).filter((a) => a.submitted).length;
    recs.push({ dot: '', t: `繼續「${s.current.title}」`, d: `已完成 ${done} / ${s.current.qids.length} 題，進度已自動儲存。`, href: '#/quiz', btn: '繼續練習' });
  }
  if (due.length) recs.push({ dot: 'warn', t: `今天有 ${due.length} 題到了複習時間`, d: '依照間隔複習安排，趁記憶還在時再練一次最有效。', act: 'due', btn: '開始複習' });
  const repeatedWrong = Object.entries(mm)
    .filter(([, m]) => m.state === 'weak' && m.stats.n >= 2)
    .sort((a, b) => weaknessScore(b[1]) - weaknessScore(a[1]))
    .slice(0, 2);
  for (const [cid] of repeatedWrong) recs.push({ dot: 'bad', t: `「${D.concept[cid].name}」最近答錯比較多`, d: '用延伸題換個角度練習，確認是不是真的懂了。', href: `#/practice?concept=${cid}`, btn: '練習這個觀念' });
  const unsure = [...new Set(s.attempts.filter((a) => a.correct && a.confidence !== 'sure').map((a) => a.qid))].filter((id) => D.q[id]);
  if (unsure.length) recs.push({ dot: 'warn', t: `${unsure.length} 題答對但信心不足`, d: '答對但不確定，代表觀念還不穩，再確認一次。', act: 'unsure', btn: '再練一次' });
  const unpracticed = D.originals.filter((q) => !s.items[q.id]);
  if (unpracticed.length) recs.push({ dot: '', t: first ? '第一次使用？從原題重練開始' : `還有 ${unpracticed.length} 道原始錯題沒練過`, d: first ? '先重新作答曾經寫錯的題目，看看哪些觀念已經懂了、哪些還需要加強。' : '把每道錯題都重新做過一次，才能找出真正的弱點。', href: '#/originals?filter=new', btn: '開始原題重練' });

  const conceptRows = D.concepts
    .map((c) => ({ c, m: mm[c.id] }))
    .sort((a, b) => MASTERY[a.m.state].order - MASTERY[b.m.state].order || b.c.originals.length - a.c.originals.length)
    .slice(0, 8);

  root.innerHTML = `<div class="page fade-in">
    <div class="page-head"><div class="eyebrow">Dashboard</div><h1>${first ? '歡迎來到我的英文錯題實驗室' : '今天也來練一點吧'}</h1>
      <p>這裡的題目都來自你曾經寫錯的考卷。目標不是做更多題，而是不再因為同一個觀念反覆答錯。</p></div>
    <div class="stats">
      <div class="stat"><div class="v">${D.originals.length}</div><div class="k">原始錯題</div></div>
      <div class="stat"><div class="v">${practicedAll}</div><div class="k">已練習題數</div></div>
      <div class="stat"><div class="v">${mastered}</div><div class="k">已掌握觀念</div></div>
      <div class="stat"><div class="v">${weak}</div><div class="k">尚待加強觀念</div></div>
      <div class="stat"><div class="v">${pct(acc)}</div><div class="k">累積正確率</div></div>
      <div class="stat ${due.length ? 'warn' : ''}"><div class="v">${due.length}</div><div class="k">今日待複習</div></div>
    </div>

    <div class="section"><h2>快速開始</h2>
      <div class="quick">
        <a class="lead" href="#/originals"><b>開始原題重練</b><span>重新作答 ${D.originals.length} 道錯題</span></a>
        <a href="#/practice"><b>挑戰觀念延伸題</b><span>${D.practice.length} 道全新題目</span></a>
        <a href="#/weakness"><b>複習我的弱點</b><span>${first ? '先練習才會有資料' : '依作答紀錄安排'}</span></a>
        <a href="#/vocab" ${Object.keys(s.words).length ? '' : ''}><b>複習收藏單字</b><span>${Object.keys(s.words).length ? `已收藏 ${Object.keys(s.words).length} 個` : '點任何英文字就能收藏'}</span></a>
        <a href="#/quiz" ${s.current ? '' : 'aria-disabled="true" tabindex="-1"'}><b>繼續上次練習</b><span>${s.current ? esc(s.current.title) : '目前沒有未完成的練習'}</span></a>
      </div>
    </div>

    <div class="grid cols-2 section">
      <div class="panel"><h2>今日推薦練習</h2>
        ${recs.length ? recs.slice(0, 5).map((r, i) => `<div class="rec"><span class="dot ${r.dot}"></span><div class="body"><b>${esc(r.t)}</b><p>${esc(r.d)}</p></div>${r.href ? `<a class="btn sm" href="${r.href}">${r.btn}</a>` : `<button class="btn sm" data-rec="${r.act}">${r.btn}</button>`}</div>`).join('') : '<p class="muted">目前所有題目都練過了，也沒有待複習的題目。可以挑戰觀念延伸題，確認觀念是否穩固。</p>'}
      </div>
      <div class="panel"><div class="row between"><h2 style="margin:0">觀念掌握度</h2><a class="small" href="#/grammar">全部 ${D.concepts.length} 個觀念</a></div>
        <div style="margin-top:8px">${conceptRows.map(({ c, m }) => conceptRow(c, m)).join('')}</div>
        ${first ? '<p class="small muted" style="margin-top:8px">開始練習後，這裡會顯示每個觀念的掌握程度。</p>' : ''}
      </div>
    </div>
  </div>`;
  requestAnimationFrame(() => root.querySelectorAll('.bar > i').forEach((i) => (i.style.width = i.dataset.w)));
  root.querySelectorAll('[data-rec]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.rec === 'due') startReview();
      if (b.dataset.rec === 'unsure') {
        const ids = shuffle(unsure).slice(0, 10);
        startSession({ qids: ids, title: '答對但不確定的題目', mode: 'study', kind: 'mixed' });
      }
    }),
  );
}

export function conceptRow(c, m) {
  const w = Math.round(m.score * 100);
  return `<a class="concept-row" href="#/grammar/${c.id}">
    <div><div class="name">${esc(c.name)}</div><div class="sub">${GROUPS[c.group]}・原題 ${c.originals.length}・延伸 ${c.practice.length}</div></div>
    <div class="bar ${m.state === 'mastered' ? 'ok' : ''}" aria-hidden="true"><i data-w="${w}%"></i></div>
    <div class="chip-col">${stateChip(m)}</div></a>`;
}

export function startReview() {
  const due = dueQuestions();
  if (!due.length) return toast('今天沒有到期的複習題');
  const qs = pickBalanced(shuffle(due), Math.min(20, due.length));
  startSession({ qids: qs.map((q) => q.id), title: '今日間隔複習', mode: 'study', kind: 'mixed' });
}

// ---------------- 原題重練 ----------------
const ORIG_FILTERS = [
  ['all', '全部錯題'],
  ['concept', '依文法觀念'],
  ['topic', '依單字主題'],
  ['paper', '依原始考卷'],
  ['new', '尚未練習'],
  ['wrongagain', '曾經再次答錯'],
  ['notmastered', '尚未掌握'],
  ['fav', '已收藏題目'],
];

export function originals(root, query) {
  const s = store.get();
  const mm = masteryMap();
  const papers = [...new Set(D.originals.map((q) => q.source.paper))];
  const topics = [...new Set(D.originals.flatMap((q) => q.topics))].sort((a, b) => D.originals.filter((q) => q.topics.includes(b)).length - D.originals.filter((q) => q.topics.includes(a)).length);
  const st = { filter: query.filter || 'all', concept: query.concept || '', topic: '', paper: '', count: '10', mode: 'study', random: true };

  const pool = () => {
    let p = D.originals;
    const wrongIds = new Set(s.attempts.filter((a) => !a.correct).map((a) => a.qid));
    if (st.filter === 'concept' && st.concept) p = p.filter((q) => q.concepts.includes(st.concept));
    if (st.filter === 'topic' && st.topic) p = p.filter((q) => q.topics.includes(st.topic));
    if (st.filter === 'paper' && st.paper) p = p.filter((q) => q.source.paper === st.paper);
    if (st.filter === 'new') p = p.filter((q) => !s.items[q.id]);
    if (st.filter === 'wrongagain') p = p.filter((q) => wrongIds.has(q.id));
    if (st.filter === 'notmastered') p = p.filter((q) => q.concepts.some((c) => mm[c].state !== 'mastered'));
    if (st.filter === 'fav') p = p.filter((q) => s.flags[q.id]?.fav);
    return p;
  };

  const sel = (name, opts, val) => `<select name="${name}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const draw = () => {
    const p = pool();
    const n = st.count === 'all' ? p.length : Math.min(+st.count, p.length);
    root.innerHTML = `<div class="page narrow fade-in">
      <div class="page-head"><div class="eyebrow">Original Questions</div><h1>原題重練</h1><p>重新作答曾經寫錯的原始題目。作答前不會顯示答案，也看不到考卷上的批改痕跡。</p></div>
      <form class="panel" id="f">
        <div class="field"><span class="label">練習範圍</span><div class="seg">${ORIG_FILTERS.map(([v, t]) => `<label><input type="radio" name="filter" value="${v}" ${st.filter === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>
        ${st.filter === 'concept' ? `<div class="field"><span class="label">文法觀念</span>${sel('concept', [['', '請選擇觀念'], ...D.concepts.filter((c) => c.originals.length).map((c) => [c.id, `${c.name}（${c.originals.length} 題）`])], st.concept)}</div>` : ''}
        ${st.filter === 'topic' ? `<div class="field"><span class="label">單字主題</span>${sel('topic', [['', '請選擇主題'], ...topics.map((t) => [t, `${topicName(t)}（${D.originals.filter((q) => q.topics.includes(t)).length} 題）`])], st.topic)}</div>` : ''}
        ${st.filter === 'paper' ? `<div class="field"><span class="label">原始考卷</span>${sel('paper', [['', '請選擇考卷'], ...papers.map((x) => [x, `${x}（${D.originals.filter((q) => q.source.paper === x).length} 題）`])], st.paper)}</div>` : ''}
        <div class="field"><span class="label">題數</span><div class="seg">${['5', '10', '20', 'all'].map((v) => `<label><input type="radio" name="count" value="${v}" ${st.count === v ? 'checked' : ''}><span>${v === 'all' ? '全部題目' : v + ' 題'}</span></label>`).join('')}</div></div>
        <div class="field"><span class="label">練習模式</span><div class="seg">
          <label><input type="radio" name="mode" value="study" ${st.mode === 'study' ? 'checked' : ''}><span>學習模式</span></label>
          <label><input type="radio" name="mode" value="test" ${st.mode === 'test' ? 'checked' : ''}><span>測驗模式</span></label></div>
          <div class="help">${st.mode === 'study' ? '每答完一題立刻看解析，可以使用提示和單字查詢。' : '全部作答完才公布答案，預設關閉提示與單字查詢。'}</div></div>
        ${st.mode === 'test' ? testOptions() : ''}
        <label class="switch"><input type="checkbox" name="random" ${st.random ? 'checked' : ''}> 隨機排列題目順序</label>
        <hr class="divider">
        <div class="row between">
          <div>${p.length ? `<b>${n}</b> 題可練習${st.count !== 'all' && p.length < +st.count ? `<div class="small muted">這個範圍只有 ${p.length} 題，已自動調整題數。</div>` : ''}` : `<span class="muted">${emptyMsg(st.filter)}</span>`}</div>
          <button class="btn primary" type="submit" ${!n ? 'disabled' : ''}>開始練習</button>
        </div>
      </form>
    </div>`;
    const f = root.querySelector('#f');
    f.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'random') st.random = t.checked;
      else if (t.name in st) st[t.name] = t.value;
      if (!['timer', 'tdict', 'thint'].includes(t.name)) draw();
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      let list = pool();
      list = st.random ? shuffle(list) : list;
      list = list.slice(0, n);
      const title = st.filter === 'concept' && st.concept ? `原題重練：${D.concept[st.concept].name}` : `原題重練：${ORIG_FILTERS.find((x) => x[0] === st.filter)[1]}`;
      startSession({ qids: list.map((q) => q.id), title, mode: st.mode, kind: 'original', ...testValues(f) });
    });
  };
  draw();
}

function emptyMsg(filter) {
  return (
    {
      new: '所有原題都練過了！可以改選「尚未掌握」或「曾經再次答錯」。',
      wrongagain: '目前沒有再次答錯的題目，很棒。',
      fav: '還沒有收藏題目。作答時點右上角的星號即可收藏。',
      notmastered: '所有觀念都已掌握。',
      concept: '請先選擇一個觀念。',
      topic: '請先選擇一個主題。',
      paper: '請先選擇一份考卷。',
    }[filter] || '這個範圍沒有題目。'
  );
}

function testOptions() {
  return `<div class="field"><span class="label">測驗設定</span>
    <div class="row"><select name="timer" style="width:auto"><option value="">不計時</option><option value="300">限時 5 分鐘</option><option value="600">限時 10 分鐘</option><option value="1200">限時 20 分鐘</option></select>
    <label class="switch"><input type="checkbox" name="tdict"> 允許查單字</label>
    <label class="switch"><input type="checkbox" name="thint"> 允許提示</label></div></div>`;
}
function testValues(f) {
  if (!f.timer) return {};
  return { timer: f.timer.value ? +f.timer.value : null, dictOn: f.tdict.checked, hintsOn: f.thint.checked };
}

// ---------------- 觀念延伸 ----------------
const PRAC_MODES = [
  ['concept', '指定觀念'],
  ['mixed', '全觀念混合'],
  ['weak', '弱點優先'],
  ['level', '依難度'],
  ['random', '隨機挑戰'],
];

export function practice(root, query) {
  const s = store.get();
  const mm = masteryMap();
  const st = { mode: query.concept ? 'concept' : 'concept', concept: query.concept || '', level: '1', count: '10', run: 'study' };
  const pool = () => {
    let p = D.practice;
    if (st.mode === 'concept') p = st.concept ? p.filter((q) => q.concepts.includes(st.concept)) : [];
    if (st.mode === 'level') p = p.filter((q) => String(q.level) === st.level);
    return p;
  };
  const draw = () => {
    const p = pool();
    const n = st.count === 'all' ? p.length : Math.min(+st.count, p.length);
    const groups = Object.entries(GROUPS)
      .map(([g, name]) => `<optgroup label="${name}">${D.concepts.filter((c) => c.group === g).map((c) => `<option value="${c.id}" ${st.concept === c.id ? 'selected' : ''}>${esc(c.name)}（${c.practice.length} 題・${MASTERY[mm[c.id].state].label}）</option>`).join('')}</optgroup>`)
      .join('');
    root.innerHTML = `<div class="page narrow fade-in">
      <div class="page-head"><div class="eyebrow">Concept Practice</div><h1>觀念延伸</h1><p>用全新的句子、情境和題型，確認你能把同一個觀念用在沒看過的題目上。每個觀念有 Level 1 到 Level 5 的題目。</p></div>
      <form class="panel" id="f">
        <div class="field"><span class="label">練習方式</span><div class="seg">${PRAC_MODES.map(([v, t]) => `<label><input type="radio" name="mode" value="${v}" ${st.mode === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
          <div class="help">${{ concept: '只練一個觀念，題目由淺到深。', mixed: '每個觀念輪流出題，適合綜合複習。', weak: '依照你的作答紀錄，先練最需要加強的觀念。', level: '選一個難度，練習所有觀念。', random: '從全部延伸題隨機挑選。' }[st.mode]}</div></div>
        ${st.mode === 'concept' ? `<div class="field"><span class="label">觀念</span><select name="concept"><option value="">請選擇觀念</option>${groups}</select></div>` : ''}
        ${st.mode === 'level' ? `<div class="field"><span class="label">難度</span><div class="seg">${Object.entries(LEVELS).map(([k, v]) => `<label><input type="radio" name="level" value="${k}" ${st.level === k ? 'checked' : ''}><span>L${k} ${v}</span></label>`).join('')}</div></div>` : ''}
        <div class="field"><span class="label">題數</span><div class="seg">${['5', '10', '20', 'all'].map((v) => `<label><input type="radio" name="count" value="${v}" ${st.count === v ? 'checked' : ''}><span>${v === 'all' ? '全部題目' : v + ' 題'}</span></label>`).join('')}</div></div>
        <div class="field"><span class="label">練習模式</span><div class="seg">
          <label><input type="radio" name="run" value="study" ${st.run === 'study' ? 'checked' : ''}><span>學習模式</span></label>
          <label><input type="radio" name="run" value="test" ${st.run === 'test' ? 'checked' : ''}><span>測驗模式</span></label></div></div>
        ${st.run === 'test' ? testOptions() : ''}
        <hr class="divider">
        <div class="row between"><div>${p.length ? `<b>${n}</b> 題可練習${st.count !== 'all' && p.length < +st.count ? `<div class="small muted">這個範圍只有 ${p.length} 題，已自動調整題數。</div>` : ''}` : `<span class="muted">${st.mode === 'concept' ? '請先選擇一個觀念。' : '這個範圍沒有題目。'}</span>`}</div>
        <button class="btn primary" type="submit" ${!n ? 'disabled' : ''}>開始練習</button></div>
      </form>
    </div>`;
    const f = root.querySelector('#f');
    f.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name in st) st[t.name] = t.value;
      if (!['timer', 'tdict', 'thint'].includes(t.name)) draw();
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      let list = pool();
      if (st.mode === 'concept') {
        // Unseen first, then by level, so the student climbs from L1 to L5.
        list = [...list].sort((a, b) => (s.items[a.id] ? 1 : 0) - (s.items[b.id] ? 1 : 0) || a.level - b.level);
        list = list.slice(0, n).sort((a, b) => a.level - b.level);
      } else if (st.mode === 'weak') {
        const order = D.concepts.map((c) => c.id).sort((a, b) => weaknessScore(mm[b]) - weaknessScore(mm[a]));
        list = pickBalanced(sortUnseen(list, s), n, { conceptOrder: order });
      } else if (st.mode === 'mixed') list = pickBalanced(sortUnseen(shuffle(list), s), n);
      else list = shuffle(list).slice(0, n);
      const title = st.mode === 'concept' ? `觀念延伸：${D.concept[st.concept].name}` : `觀念延伸：${PRAC_MODES.find((x) => x[0] === st.mode)[1]}${st.mode === 'level' ? ` L${st.level}` : ''}`;
      startSession({ qids: list.map((q) => q.id), title, mode: st.run, kind: 'practice', ...testValues(f) });
    });
  };
  draw();
}

const sortUnseen = (list, s) => [...list].sort((a, b) => (s.items[a.id] ? 1 : 0) - (s.items[b.id] ? 1 : 0));

// ---------------- 弱點特訓 ----------------
export function weakness(root) {
  const s = store.get();
  const mm = masteryMap();
  const due = dueQuestions();
  const ranked = D.concepts.map((c) => ({ c, m: mm[c.id], p: weaknessScore(mm[c.id]) })).filter((x) => x.m.state !== 'new');
  ranked.sort((a, b) => b.p - a.p);
  const focus = ranked.filter((x) => x.m.state !== 'mastered');

  const reasons = (m) => {
    const r = [];
    const st = m.stats;
    if (st.n) r.push(`作答 ${st.n} 次，正確率 ${pct(st.acc)}`);
    if (st.confused) r.push('標記為還不懂');
    if (st.origAcc != null && st.pracAcc != null && st.pracAcc < st.origAcc) r.push('延伸題表現比原題差');
    if (st.solidQs) r.push(`${st.solidQs} 題有把握且未用提示答對`);
    return r.join('・');
  };

  root.innerHTML = `<div class="page fade-in">
    <div class="page-head"><div class="eyebrow">Weakness Training</div><h1>弱點特訓</h1><p>根據你的真實作答紀錄安排：答錯次數、最近表現、信心程度、是否用提示、原題與延伸題的差異，以及複習時間。</p></div>
    <div class="grid cols-3">
      <div class="panel"><h3>今日間隔複習</h3><p class="muted small">到了複習時間的題目，答對會延長下次間隔，答錯會縮短。</p><div class="row between"><b style="font-size:1.4rem">${due.length} 題</b><button class="btn ${due.length ? 'primary' : ''}" data-go="due" ${due.length ? '' : 'disabled'}>開始複習</button></div></div>
      <div class="panel"><h3>弱點優先特訓</h3><p class="muted small">從最需要加強的觀念開始，優先出沒做過的延伸題。</p><div class="row between"><b style="font-size:1.4rem">${focus.length} 個觀念</b><button class="btn ${focus.length ? 'primary' : ''}" data-go="weak" ${focus.length ? '' : 'disabled'}>開始特訓</button></div></div>
      <div class="panel"><h3>快速複習</h3><p class="muted small">約 5 題，優先選尚未掌握的觀念，適合零碎時間。</p><div class="row between"><b style="font-size:1.4rem">5 題</b><button class="btn primary" data-go="quick">開始</button></div></div>
    </div>
    <div class="section panel"><h2>觀念弱點排行</h2>
      ${ranked.length ? `<ul class="list">${ranked.map(({ c, m }) => `<li><a class="list-link" href="#/grammar/${c.id}"><div><div class="t">${esc(c.name)}</div><div class="d">${esc(reasons(m))}</div></div><div class="row">${stateChip(m)}<span class="arrow">${icon('right')}</span></div></a></li>`).join('')}</ul>` : `<div class="empty"><h3>還沒有作答紀錄</h3><p>先做幾題原題重練，系統才能判斷你的弱點。</p><a class="btn primary" href="#/originals">開始原題重練</a></div>`}
    </div>
    <p class="small muted">掌握度判定：「已掌握」需要在至少 ${s.settings.masterDistinctDays} 個不同日子、${s.settings.masterDistinctQuestions} 道不同題目有把握地答對（不使用提示），其中至少 ${s.settings.masterPracticeNoHint} 題是延伸題。可以在「學習紀錄」調整門檻。</p>
  </div>`;
  root.querySelectorAll('[data-go]').forEach((b) =>
    b.addEventListener('click', () => {
      const g = b.dataset.go;
      if (g === 'due') return startReview();
      if (g === 'quick') return quickReview();
      const order = focus.map((x) => x.c.id);
      const pool = D.practice.filter((q) => order.includes(q.concepts[0]));
      const origWrong = D.originals.filter((q) => order.includes(q.concepts[0]) && s.items[q.id] && s.items[q.id].lastCorrect === false);
      const list = pickBalanced([...shuffle(origWrong), ...sortUnseen(shuffle(pool), s)], 10, { conceptOrder: order });
      if (list.length < 10) toast(`這些觀念目前只有 ${list.length} 題可練`);
      startSession({ qids: list.map((q) => q.id), title: '弱點優先特訓', mode: 'study', kind: 'mixed' });
    }),
  );
}

export function quickReview() {
  const s = store.get();
  const mm = masteryMap();
  const due = dueQuestions();
  const notMastered = D.concepts.filter((c) => mm[c.id].state !== 'mastered').map((c) => c.id);
  const order = notMastered.sort((a, b) => weaknessScore(mm[b]) - weaknessScore(mm[a]));
  const pool = [...shuffle(due), ...sortUnseen(shuffle([...D.practice, ...D.originals].filter((q) => order.includes(q.concepts[0]))), s)];
  const seen = new Set();
  const uniq = pool.filter((q) => !seen.has(q.id) && seen.add(q.id));
  const list = pickBalanced(uniq, 5, { conceptOrder: order.length ? order : undefined });
  const final = list.length ? list : shuffle(D.practice).slice(0, 5);
  startSession({ qids: final.map((q) => q.id), title: '快速複習', mode: 'quick', kind: 'mixed' });
}

export { dayKey };
