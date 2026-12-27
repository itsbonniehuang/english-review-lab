// Learning record, kept only in this browser (localStorage).
const KEY = 'english-review-lab:v1';
export const SCHEMA = 1;

export const DEFAULT_SETTINGS = {
  dictionary: true,
  // Mastery thresholds (adjustable in 學習紀錄 → 設定).
  masterDistinctQuestions: 4, // different questions answered correctly
  masterDistinctDays: 2, // on at least this many different days
  masterPracticeNoHint: 1, // practice questions correct without hints
  nearDistinctQuestions: 3,
  intervals: [1, 3, 7, 14], // spaced review, in days
};

function blank() {
  return {
    schema: SCHEMA,
    created: new Date().toISOString(),
    attempts: [], // {qid, kind, concepts, correct, confidence, hints, dict, mode, at, self}
    items: {}, // qid -> {box, due, right, wrong, lastAt}
    flags: {}, // qid -> {fav:true, confused:true}
    words: {}, // lemma -> {added, fam, from}
    sessions: [], // finished sessions (summary)
    current: null, // in-progress session
    settings: { ...DEFAULT_SETTINGS },
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const s = JSON.parse(raw);
    if (!validate(s).ok) return blank();
    s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
    return s;
  } catch {
    return blank();
  }
}

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('save failed', e);
  }
}
// Write pending changes only, so a reload never overwrites a record changed in another tab.
window.addEventListener('pagehide', () => saveTimer && save());
window.addEventListener('storage', (e) => { if (e.key === KEY) state = load(); });

export function get() {
  return state;
}

export function update(fn) {
  fn(state);
  save();
}

export function validate(s) {
  const err = (m) => ({ ok: false, error: m });
  if (!s || typeof s !== 'object') return err('檔案內容不是學習紀錄格式。');
  if (s.schema !== SCHEMA) return err('紀錄版本不相符。');
  if (!Array.isArray(s.attempts)) return err('缺少作答紀錄。');
  if (typeof s.items !== 'object' || s.items === null) return err('缺少複習資料。');
  if (typeof s.words !== 'object' || s.words === null) return err('缺少單字本資料。');
  if (!Array.isArray(s.sessions)) return err('缺少練習紀錄。');
  for (const a of s.attempts) {
    if (typeof a.qid !== 'string' || typeof a.correct !== 'boolean' || typeof a.at !== 'string') return err('作答紀錄格式有誤。');
  }
  return { ok: true };
}

export function exportJSON() {
  save();
  return JSON.stringify({ app: 'english-review-lab', exported: new Date().toISOString(), data: state }, null, 1);
}

export function importJSON(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: '無法讀取這個檔案，請確認是從本網站匯出的 JSON 檔。' };
  }
  const data = obj && obj.app === 'english-review-lab' ? obj.data : obj;
  const v = validate(data);
  if (!v.ok) return v;
  data.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  data.flags ||= {};
  state = data;
  save();
  return { ok: true };
}

export function clearAll() {
  state = blank();
  save();
}
