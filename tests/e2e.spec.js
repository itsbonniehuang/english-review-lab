import { test, expect } from '@playwright/test';

const KEY = 'english-review-lab:v1';

// Reads the question currently on screen from the stored session + public data.
async function currentQuestion(page) {
  return page.evaluate(async (KEY) => {
    const s = JSON.parse(localStorage.getItem(KEY));
    const id = s.current.qids[s.current.idx];
    const [o, p] = await Promise.all([fetch('data/original-questions.json').then((r) => r.json()), fetch('data/practice-questions.json').then((r) => r.json())]);
    const q = [...o, ...p].find((x) => x.id === id);
    return { q, order: s.current.order[id] };
  }, KEY);
}

// Answer the current question correctly or not, then submit.
async function answer(page, correct = true, confidence = 'sure') {
  const { q, order } = await currentQuestion(page);
  if (q.type === 'mc') {
    const key = correct ? q.answer : order.find((k) => k !== q.answer);
    await page.locator(`.opt[data-key="${key}"] .key`).click();
  } else if (q.type === 'fill') {
    await page.locator('#fill').fill(correct ? q.answer : 'zzz');
  } else if (q.type === 'order') {
    const seq = correct ? orderFor(q) : order;
    for (const i of seq) await page.locator(`.order-pool [data-add="${i}"]`).click();
  } else if (q.type === 'self') {
    await page.locator('#selfans').fill('My answer.');
  }
  if (q.type !== 'self') await page.locator(`.confidence label:has(input[value="${confidence}"])`).click();
  await page.locator('[data-act=submit]').click();
  if (q.type === 'self') await page.locator(correct ? '[data-act=self-yes]' : '[data-act=self-no]').click();
  return q;
}
function orderFor(q) {
  // Greedy: pick tokens in the order they appear in the answer.
  const left = q.tokens.map((t, i) => ({ t, i }));
  let rest = q.answer;
  const seq = [];
  while (left.length) {
    const k = left.findIndex((x) => rest.trimStart().startsWith(x.t));
    const [x] = left.splice(k < 0 ? 0 : k, 1);
    seq.push(x.i);
    rest = rest.trimStart().slice(x.t.length);
  }
  return seq;
}

async function noHorizontalScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, 'page must not scroll horizontally').toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
});

test('first visit: dashboard, empty states and every page renders without horizontal scroll', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/');
  await expect(page.locator('h1')).toContainText('歡迎');
  await expect(page.locator('.stat').first()).toContainText(String((await (await page.request.get('data/original-questions.json')).json()).length));
  await expect(page.locator('.rec').first()).toContainText('從原題重練開始');
  await noHorizontalScroll(page);
  for (const [hash, text] of [
    ['#/originals', '原題重練'],
    ['#/practice', '觀念延伸'],
    ['#/grammar', '觀念知識庫'],
    ['#/grammar/g-sv-agree', '主詞'],
    ['#/vocab', '單字本還是空的'],
    ['#/weakness', '還沒有作答紀錄'],
    ['#/progress', '還沒有學習紀錄'],
    ['#/quiz', '目前沒有進行中的練習'],
    ['#/nope', '找不到這個頁面'],
  ]) {
    await page.goto('./' + hash);
    await expect(page.locator('#view')).toContainText(text);
    await noHorizontalScroll(page);
  }
  expect(errors).toEqual([]);
});

test('original questions in study mode: grade, explain, results, mastery and review dates', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('label:has-text("5 題")').click();
  await page.locator('button:has-text("開始練習")').click();
  await expect(page).toHaveURL(/#\/quiz/);
  // Answer hidden before submitting.
  await expect(page.locator('.opt.correct')).toHaveCount(0);
  await expect(page.locator('.explain')).toHaveCount(0);
  await noHorizontalScroll(page);

  const q1 = await answer(page, false, 'guess');
  await expect(page.locator('.feedback.bad')).toBeVisible();
  await expect(page.locator('.explain')).toContainText('解題思路');
  await expect(page.locator('.explain')).toContainText('每個選項的解析');
  await expect(page.locator('.explain')).toContainText('可能的錯誤原因');
  await expect(page.locator('.opt.correct')).toHaveCount(1);
  expect(q1.kind).toBe('original');

  for (let i = 1; i < 5; i++) {
    await page.locator('[data-act=next]').click();
    await answer(page, true, i === 1 ? 'unsure' : 'sure');
    await expect(page.locator('.feedback.ok')).toBeVisible();
  }
  await page.locator('[data-act=finish]').click();
  await expect(page).toHaveURL(/#\/results\//);
  await expect(page.locator('.result-head')).toContainText('4');
  await expect(page.locator('.cat').nth(1)).toContainText('1 題'); // correct but unsure
  await expect(page.locator('.cat').nth(2)).toContainText('1 題'); // wrong

  const st = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)), KEY);
  expect(st.attempts.length).toBe(5);
  expect(st.sessions.length).toBe(1);
  const tomorrow = new Date(Date.now() + 86400000);
  const tk = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  expect(st.items[q1.id].due).toBe(tk); // wrong → review tomorrow
  expect(Object.values(st.items).every((it) => it.due >= tk)).toBe(true);

  // Make everything due today: dashboard shows it, and review starts.
  await page.evaluate((KEY) => {
    const s = JSON.parse(localStorage.getItem(KEY));
    for (const it of Object.values(s.items)) it.due = '2000-01-01';
    localStorage.setItem(KEY, JSON.stringify(s));
  }, KEY);
  await page.goto('./#/');
  await page.reload();
  await expect(page.locator('.stat.warn .v')).toHaveText('5');
  await page.goto('./#/progress');
  await expect(page.locator('#view')).toContainText('原題正確率');
  await expect(page.locator('#summary')).toContainText('本週練習：5 題');
});

test('dictionary: word lookup does not select an option, saves a word, keyboard works', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('button:has-text("開始練習")').click();
  const optWord = page.locator('.opt .w').first();
  await optWord.click();
  await expect(page.locator('.dict-pop')).toBeVisible();
  await expect(page.locator('.opt[aria-checked=true]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.dict-pop')).toHaveCount(0);

  await page.locator('.quiz .w:not(.opt .w)').first().click();
  const pop = page.locator('.dict-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('.meaning')).not.toContainText('還沒有字典資料');
  await pop.locator('[data-act=save]').click();
  await expect(pop.locator('[data-act=save]')).toContainText('已收藏');
  await page.keyboard.press('Escape');

  // Keyboard: focus the stem block, enter it, move right, open, close.
  await page.locator('.quiz [data-en]:has(.w):not(.opt [data-en])').first().focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('.dict-pop')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dict-pop')).toHaveCount(0);

  // Toggle off: clicking a word now selects the option instead.
  await page.locator('[data-act=dict]').click();
  await page.locator('.opt .w').first().click();
  await expect(page.locator('.dict-pop')).toHaveCount(0);
  await expect(page.locator('.opt[aria-checked=true]')).toHaveCount(1);

  await page.goto('./#/vocab');
  await expect(page.locator('.word-item')).toHaveCount(1);
  await page.locator('.word-item [data-fam]').selectOption('2');
  const st = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)), KEY);
  expect(Object.values(st.words)[0].fam).toBe(2);
});

test('concept practice: fill, order and self-check types grade correctly', async ({ page }) => {
  await page.goto('./#/practice?concept=g-be-do');
  await page.locator('select[name=concept]').selectOption('g-be-do');
  await page.locator('label:has-text("全部題目")').click();
  await page.locator('button:has-text("開始練習")').click();
  const types = [];
  for (let i = 0; i < 6; i++) {
    const q = await answer(page, true);
    types.push(q.type);
    if (q.type !== 'self') await expect(page.locator('.feedback.ok')).toBeVisible();
    await expect(page.locator('.explain .memo')).toBeVisible();
    if (i < 5) await page.locator('[data-act=next]').click();
  }
  expect(new Set(types)).toEqual(new Set(['mc', 'fill', 'order']));
  await page.locator('[data-act=finish]').click();
  await expect(page.locator('.result-head')).toContainText('100%');
});

test('fill-in answers tolerate case, spaces and final punctuation', async ({ page }) => {
  await page.goto('./#/practice');
  await page.evaluate((KEY) => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, created: new Date().toISOString(), attempts: [], items: {}, flags: {}, words: {}, sessions: [], current: { id: 't', title: 't', mode: 'study', kind: 'practice', qids: ['prac-g-past-04'], idx: 0, ans: {}, order: {}, started: new Date().toISOString(), dict: true, hints: true, timer: null }, settings: {} }));
  }, KEY);
  await page.goto('./#/quiz');
  await page.reload();
  await page.locator('#fill').fill('  Gave. ');
  await page.locator('[data-act=submit]').click();
  await expect(page.locator('.feedback.ok')).toBeVisible();
});

test('test mode hides answers until the end, dictionary and hints off; resume after reload', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('label:has-text("測驗模式")').click();
  await page.locator('label:has-text("5 題")').click();
  await page.locator('button:has-text("開始練習")').click();
  await expect(page.locator('[data-act=hint]')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/dict-on/);
  await answer(page, true);
  await expect(page.locator('.feedback')).toHaveCount(0);
  await expect(page.locator('.explain')).toHaveCount(0);
  await answer(page, false);
  // Leave and come back: progress kept.
  await page.reload();
  await page.goto('./#/');
  await expect(page.locator('.rec').first()).toContainText('已完成 2 / 5 題');
  await page.locator('.rec a:has-text("繼續練習")').click();
  await expect(page.locator('.quiz-top')).toContainText('第 3 / 5 題');
  await answer(page, true);
  await answer(page, true);
  await answer(page, true);
  await page.locator('[data-act=finish]').first().click();
  await expect(page).toHaveURL(/#\/results\//);
  await expect(page.locator('#view')).toContainText('完整解析');
  await expect(page.locator('.result-head')).toContainText('80%');
});

test('grammar lab from an explanation keeps the quiz position', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('label:has-text("5 題")').click();
  await page.locator('button:has-text("開始練習")').click();
  await answer(page, true);
  await page.locator('[data-act=next]').click();
  await answer(page, false);
  await page.locator('.explain a:has-text("查看完整文法講解")').click();
  await expect(page).toHaveURL(/#\/grammar\//);
  await expect(page.locator('.lab-sec').first()).toBeVisible();
  await expect(page.locator('#view')).toContainText('核心公式');
  await page.locator('.back-to-quiz a').click();
  await expect(page.locator('.quiz-top')).toContainText('第 2 / 5 題');
  await expect(page.locator('.feedback.bad')).toBeVisible();
});

test('export, import validation and two-step clear', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('label:has-text("5 題")').click();
  await page.locator('button:has-text("開始練習")').click();
  await answer(page, true);
  await page.goto('./#/progress');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=export]').click()]);
  const path = await dl.path();
  const fs = await import('node:fs');
  const backup = fs.readFileSync(path, 'utf8');
  expect(JSON.parse(backup).data.attempts.length).toBe(1);

  // Bad file is rejected and nothing changes.
  await page.locator('[data-act=import]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await page.locator('dialog button[value=yes]').click();
  await expect(page.locator('.toast').last()).toContainText('匯入失敗');
  let st = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)), KEY);
  expect(st.attempts.length).toBe(1);

  // Clear needs two confirmations.
  await page.locator('[data-act=clear]').click();
  await page.locator('dialog button[value=yes]').click();
  await page.locator('dialog button[value=no]').click();
  st = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)), KEY);
  expect(st.attempts.length).toBe(1);
  await page.locator('[data-act=clear]').click();
  await page.locator('dialog button[value=yes]').click();
  await page.locator('dialog button[value=yes]').click();
  await expect.poll(() => page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY) || '{"attempts":[]}').attempts.length, KEY)).toBe(0);

  // Valid backup restores.
  await page.locator('[data-act=import]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await page.locator('dialog button[value=yes]').click();
  await expect(page.locator('.toast').last()).toContainText('匯入完成');
  st = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)), KEY);
  expect(st.attempts.length).toBe(1);
});

test('weakness training and quick review start sessions from real records', async ({ page }) => {
  await page.goto('./#/originals');
  await page.locator('label:has-text("5 題")').click();
  await page.locator('button:has-text("開始練習")').click();
  for (let i = 0; i < 5; i++) {
    await answer(page, false);
    if (i < 4) await page.locator('[data-act=next]').click();
  }
  await page.locator('[data-act=finish]').click();
  await page.goto('./#/weakness');
  await expect(page.locator('.list-link').first()).toBeVisible();
  await page.locator('[data-go=weak]').click();
  await expect(page.locator('.quiz-top')).toContainText('第 1 /');
  await page.goto('./#/weakness');
  await page.locator('[data-go=quick]').click();
  // The weakness session has no submitted answers yet, so no confirmation is needed.
  await expect(page.locator('.quiz-top .chip.primary')).toHaveText('快速複習');
  await expect(page.locator('.quiz-top')).toContainText('/ 5 題');
  const cur = await page.evaluate((KEY) => JSON.parse(localStorage.getItem(KEY)).current, KEY);
  expect(cur.mode).toBe('quick');
  expect(new Set(cur.qids).size).toBe(5);
});

test('vocabulary practice modes run with saved words', async ({ page }) => {
  await page.goto('./#/');
  await page.evaluate(async (KEY) => {
    const d = await fetch('data/vocabulary.json').then((r) => r.json());
    const words = {};
    for (const l of ['apple', 'teacher', 'happy', 'run', 'school', 'beautiful'].filter((x) => d.words[x])) words[l] = { added: new Date().toISOString(), fam: 0, from: null };
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, created: new Date().toISOString(), attempts: [], items: {}, flags: {}, words, sessions: [], current: null, settings: {} }));
  }, KEY);
  for (const m of ['enzh', 'zhen', 'spell', 'flash', 'cloze']) {
    await page.goto(`./#/vocab/practice/${m}`);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('.quiz-top, .empty')).toBeVisible();
    if (m === 'enzh' || m === 'zhen') {
      await page.locator('.opt').first().click();
      await expect(page.locator('.feedback')).toBeVisible();
    }
    if (m === 'flash') {
      await page.locator('.flashcard').click();
      await expect(page.locator('[data-fam="3"]')).toBeVisible();
    }
    await noHorizontalScroll(page);
  }
});

test('data loading failure shows a clear message', async ({ page }) => {
  await page.route('**/data/original-questions.json', (r) => r.fulfill({ status: 500, body: 'x' }));
  await page.goto('./#/');
  await page.reload();
  await expect(page.locator('#view')).toContainText('題庫載入失敗');
});

test('mobile uses bottom navigation and a bottom-sheet dictionary', async ({ page, viewport }) => {
  test.skip(viewport.width >= 768, 'phone only');
  await page.goto('./#/');
  await expect(page.locator('.bottom-nav')).toBeVisible();
  await expect(page.locator('.sidebar')).toBeHidden();
  await page.goto('./#/originals');
  await page.locator('button:has-text("開始練習")').click();
  await page.locator('.quiz .w:not(.opt .w)').first().click();
  await expect(page.locator('.dict-pop.sheet')).toBeVisible();
  const box = await page.locator('[data-act=submit]').boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await noHorizontalScroll(page);
});
