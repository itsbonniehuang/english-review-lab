// Loads the static JSON content (relative paths, so it works under any GitHub Pages sub-path).
export const D = {
  originals: [],
  practice: [],
  concepts: [],
  contexts: {},
  dict: { words: {}, forms: {}, phrases: {} },
  meta: {},
  privateAnswers: null,
  q: {}, // id -> question
  concept: {}, // id -> concept
};

async function getJSON(path, optional = false) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) {
    if (optional) return null;
    throw new Error(`${path} (${res.status})`);
  }
  return res.json();
}

export async function loadData() {
  const [originals, practice, concepts, contexts, dict, meta] = await Promise.all([
    getJSON('data/original-questions.json'),
    getJSON('data/practice-questions.json'),
    getJSON('data/grammar.json'),
    getJSON('data/contexts.json'),
    getJSON('data/vocabulary.json'),
    getJSON('data/metadata.json'),
  ]);
  D.originals = originals;
  D.practice = practice;
  D.concepts = concepts;
  D.contexts = Object.fromEntries(contexts.map((c) => [c.id, c]));
  D.dict = dict;
  D.meta = meta;
  for (const q of [...originals, ...practice]) D.q[q.id] = q;
  for (const c of concepts) D.concept[c.id] = c;
  // Local private version only: the student's original paper answers (never committed).
  try {
    D.privateAnswers = await getJSON('data/private-original-answers.json', true);
  } catch {
    D.privateAnswers = null;
  }
  return D;
}

export const GROUPS = { grammar: '文法觀念', vocabulary: '單字與用法', reading: '閱讀理解' };

export const TOPICS = {
  family: '家庭', school: '學校', food: '食物', animals: '動物', travel: '旅行', 'daily-life': '日常生活', health: '健康',
  entertainment: '休閒娛樂', parties: '派對', values: '品格與價值', nature: '自然', sports: '運動', weather: '天氣', time: '時間',
  directions: '方位與路線', holidays: '節日', feelings: '情緒', friends: '朋友', birthday: '生日', work: '工作', celebration: '慶祝',
  countries: '國家', home: '居家', life: '生活', 'social-media': '社群媒體', places: '地點', transportation: '交通', jobs: '職業',
  technology: '科技', Taiwan: '臺灣', numbers: '數字', money: '金錢', cooking: '烹飪', environment: '環境', relationships: '人際關係',
  science: '科學', library: '圖書館', gifts: '禮物', music: '音樂', culture: '文化', art: '藝術',
};
export const topicName = (t) => TOPICS[t] || t;
