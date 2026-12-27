// Spaced review and concept mastery. Pure functions over the stored record.
export const DAY = 86400000;

export function dayKey(d = new Date()) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

// Update one question's review schedule after an answer.
// Confident correct → next box. Unsure/guessed correct or hint used → stay in box, review soon.
// Wrong → back to box 0, review tomorrow.
export function schedule(item, { correct, confidence, hints }, intervals, today = dayKey()) {
  const it = item ? { ...item } : { box: 0, right: 0, wrong: 0 };
  if (correct) {
    it.right = (it.right || 0) + 1;
    const solid = confidence === 'sure' && !hints;
    if (solid) it.box = Math.min((it.box || 0) + 1, intervals.length);
    else it.box = Math.max(1, Math.min(it.box || 1, intervals.length));
    const days = solid ? intervals[it.box - 1] : 1;
    it.due = addDays(today, days);
  } else {
    it.wrong = (it.wrong || 0) + 1;
    it.box = 0;
    it.due = addDays(today, 1);
  }
  it.lastAt = new Date().toISOString();
  it.lastCorrect = correct;
  return it;
}

export function isDue(item, today = dayKey()) {
  return !!item && !!item.due && item.due <= today;
}

export const MASTERY = {
  new: { label: '尚未練習', order: 0 },
  weak: { label: '待加強', order: 1 },
  learning: { label: '學習中', order: 2 },
  near: { label: '接近掌握', order: 3 },
  mastered: { label: '已掌握', order: 4 },
};

// Mastery of one concept from all attempts that include it.
// Looks at more than accuracy: distinct questions, distinct days, hint use,
// confidence, original vs. practice, and the 「還不懂」 flag.
export function conceptMastery(conceptId, attempts, flags, settings, qIndex) {
  const list = attempts.filter((a) => a.concepts && a.concepts.includes(conceptId) && !a.self);
  const selfList = attempts.filter((a) => a.concepts && a.concepts.includes(conceptId) && a.self);
  const all = [...list, ...selfList].sort((a, b) => a.at.localeCompare(b.at));
  if (!all.length) return { state: 'new', score: 0, stats: { n: 0 } };

  const n = all.length;
  const right = all.filter((a) => a.correct).length;
  const recent = all.slice(-3);
  const recentWrong = recent.filter((a) => !a.correct).length;
  const solid = all.filter((a) => a.correct && a.confidence === 'sure' && !a.hints);
  const solidQs = new Set(solid.map((a) => a.qid));
  const solidDays = new Set(solid.map((a) => a.at.slice(0, 10)));
  const practiceNoHint = new Set(solid.filter((a) => a.kind === 'practice').map((a) => a.qid));
  const confused = Object.entries(flags || {}).some(([qid, f]) => f.confused && qIndex[qid] && qIndex[qid].concepts.includes(conceptId));
  const last = all[all.length - 1];
  const origAcc = ratio(all.filter((a) => a.kind === 'original'));
  const pracAcc = ratio(all.filter((a) => a.kind === 'practice'));
  const stats = { n, right, acc: right / n, solidQs: solidQs.size, solidDays: solidDays.size, origAcc, pracAcc, lastAt: last.at, confused };

  let st;
  if (recentWrong >= 2 || (!last.correct && recentWrong >= 1 && right / n < 0.6) || (confused && !last.correct)) st = 'weak';
  else if (
    solidQs.size >= settings.masterDistinctQuestions &&
    solidDays.size >= settings.masterDistinctDays &&
    practiceNoHint.size >= settings.masterPracticeNoHint &&
    last.correct &&
    recentWrong === 0 &&
    !confused
  )
    st = 'mastered';
  else if (solidQs.size >= settings.nearDistinctQuestions && recentWrong === 0 && !confused) st = 'near';
  else if (right > 0) st = 'learning';
  else st = 'weak';
  const score = { new: 0, weak: 0.2, learning: 0.45, near: 0.75, mastered: 1 }[st];
  return { state: st, score, stats };
}

function ratio(arr) {
  return arr.length ? arr.filter((a) => a.correct).length / arr.length : null;
}

// Weakness priority (higher = practice sooner).
export function weaknessScore(m) {
  if (m.state === 'new') return 0.3;
  const s = m.stats;
  let p = { weak: 3, learning: 2, near: 1, mastered: 0.2 }[m.state];
  if (s.confused) p += 1;
  if (s.acc < 0.5) p += 0.5;
  if (s.origAcc != null && s.pracAcc != null && s.pracAcc < s.origAcc) p += 0.3; // knows the original but not new ones
  return p;
}

export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
