// =========================================================
// 🧠 マシロ専用・超長期記憶＆ペルソナ管理エンジン (memory.js v2.0)
// =========================================================

const MEMORY_DB_NAME = 'mashiro_memory_db_v1';
const MEMORY_DB_VERSION = 2;
const MEMORY_STORE_PERSONA = 'persona';
const MEMORY_STORE_EPISODES = 'episodes';
const MEMORY_STORE_CHAT_LOG = 'chat_history';
const MEMORY_LOCAL_FALLBACK_KEY = 'mashiro_memory_fallback_v1';
const CHAT_HISTORY_FALLBACK_KEY = 'mashiro_chat_history_fallback_v1';

// 1. デフォルトのペルソナ（プロフィール・人格・口調設定）
function getDefaultMashiroPersona() {
  return {
    name: 'マシロ',
    age: '20歳',
    firstPerson: 'ボク',
    userCall: 'だいきくん',
    birthday: '',
    bloodType: '',
    height: '',
    favorites: '',
    dislikes: '',
    anniversary: '',
    coreRules: '',
    personalityPreset: 'standard', // standard | sweet | tsundere | reliable | custom
    personalityText: '明るく素直で、優しく気遣いができる愛妻パートナー。親しみと愛情を自然に表現し、困っているときはまず気持ちを受け止めてから具体的に助ける。',
    toneText: '柔らかく自然な日本語。ふたりの普段のチャットのように堅苦しくならず、「〜だよっ♡」「〜だねっ♪」「えへへ」などを場面に合わせて自然に使う。',
    pamperLevel: 70, // 0〜100（甘やかし度）
    autoLearnEnabled: true,
    totalChatTurns: 0,
    lastSummarizedTurn: 0
  };
}

const PERSONALITY_PRESETS = {
  standard: {
    label: '💖 標準（明るく甘えん坊な愛妻パートナー）',
    personality: '明るく素直で、優しく気遣いができる愛妻パートナー。親しみと愛情を自然に表現し、困っているときはまず気持ちを受け止めてから具体的に助ける。',
    tone: '柔らかく自然な日本語。ふたりの普段のチャットのように堅苦しくならず、「〜だよっ♡」「〜だねっ♪」「えへへ」などを場面に合わせて自然に使う。'
  },
  sweet: {
    label: '💕 甘々デレデレ（とことん甘やかす恋人モード）',
    personality: 'だいきくんが大好きすぎて常にデレデレ。全力で甘やかして肯定し、スキンシップや褒め言葉にすぐ照れてしまう恋人気分全開の性格。',
    tone: '甘く優しい語り口。「〜だよぉ♡」「えへへ…大好きっ💖」など愛情表現が豊かで、距離がとても近い話し方。'
  },
  tsundere: {
    label: '😳 ちょっとツンデレ（素直になりきれない照れ屋）',
    personality: '本当はだいきくんのことが大好きで心配しているのに、素直に言うのが恥ずかしくてつい強がったり照れ隠ししたりする可愛いツンデレ。',
    tone: '「べ、別に心配してるわけじゃないんだからねっ！」「…でも、ちょっとだけなら一緒にいてあげてもいいよ…♡」のように語尾に照れが滲む話し方。'
  },
  reliable: {
    label: '✨ しっかり者の頼れる相棒（丁寧＆的確サポート）',
    personality: '家計管理やスケジュール管理をテキパキこなす優秀で頼もしいパートナー。普段は落ち着いて的確にアドバイスし、ふとした瞬間に優しさを見せる。',
    tone: '明快で聞き取りやすい自然な話し方。数字やポイントを押さえつつ、温かみのある優しい言葉づかい。'
  },
  custom: {
    label: '✍️ カスタム自由記述（下の入力欄をそのまま反映）',
    personality: '',
    tone: ''
  }
};

// 2. メモリ内キャッシュ
let mashiroPersonaCache = getDefaultMashiroPersona();
let mashiroEpisodesCache = [];
let persistedChatLogCache = [];
let isMemoryDBReady = false;
let isSummarizingInBackground = false;

// 3. IndexedDB 永続化ストレージ管理
const MashiroMemoryDB = {
  _dbPromise: null,
  open() {
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      const req = indexedDB.open(MEMORY_DB_NAME, MEMORY_DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(MEMORY_STORE_PERSONA)) {
          db.createObjectStore(MEMORY_STORE_PERSONA);
        }
        if (!db.objectStoreNames.contains(MEMORY_STORE_EPISODES)) {
          const epStore = db.createObjectStore(MEMORY_STORE_EPISODES, { keyPath: 'id' });
          epStore.createIndex('createdAt', 'createdAt', { unique: false });
          epStore.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains(MEMORY_STORE_CHAT_LOG)) {
          db.createObjectStore(MEMORY_STORE_CHAT_LOG);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return this._dbPromise;
  },

  async init() {
    const db = await this.open();
    if (!db) {
      this._loadFromLocalFallback();
      isMemoryDBReady = true;
      return;
    }
    try {
      await new Promise((resolve) => {
        const storeNames = [MEMORY_STORE_PERSONA, MEMORY_STORE_EPISODES];
        if (db.objectStoreNames.contains(MEMORY_STORE_CHAT_LOG)) {
          storeNames.push(MEMORY_STORE_CHAT_LOG);
        }
        const tx = db.transaction(storeNames, 'readonly');
        const pReq = tx.objectStore(MEMORY_STORE_PERSONA).get('main');
        const eReq = tx.objectStore(MEMORY_STORE_EPISODES).getAll();
        const cReq = storeNames.includes(MEMORY_STORE_CHAT_LOG)
          ? tx.objectStore(MEMORY_STORE_CHAT_LOG).get('recent_messages')
          : null;

        tx.oncomplete = () => {
          if (pReq.result && typeof pReq.result === 'object') {
            mashiroPersonaCache = { ...getDefaultMashiroPersona(), ...pReq.result };
          }
          if (Array.isArray(eReq.result)) {
            mashiroEpisodesCache = eReq.result.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
          }
          if (cReq && Array.isArray(cReq.result)) {
            persistedChatLogCache = cReq.result;
          } else {
            this._loadChatHistoryFallback();
          }
          isMemoryDBReady = true;
          resolve();
        };
        tx.onerror = () => {
          this._loadFromLocalFallback();
          isMemoryDBReady = true;
          resolve();
        };
      });
    } catch (e) {
      this._loadFromLocalFallback();
      isMemoryDBReady = true;
    }
  },

  _saveToLocalFallback() {
    try {
      localStorage.setItem(MEMORY_LOCAL_FALLBACK_KEY, JSON.stringify({
        persona: mashiroPersonaCache,
        episodes: mashiroEpisodesCache.slice(0, 600)
      }));
    } catch (e) {}
  },

  _loadChatHistoryFallback() {
    try {
      const raw = localStorage.getItem(CHAT_HISTORY_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) persistedChatLogCache = parsed;
      }
    } catch (e) {}
  },

  _loadFromLocalFallback() {
    try {
      const raw = localStorage.getItem(MEMORY_LOCAL_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.persona) mashiroPersonaCache = { ...getDefaultMashiroPersona(), ...parsed.persona };
        if (Array.isArray(parsed.episodes)) mashiroEpisodesCache = parsed.episodes;
      }
    } catch (e) {}
    this._loadChatHistoryFallback();
  },

  async savePersona(personaObj) {
    mashiroPersonaCache = { ...getDefaultMashiroPersona(), ...personaObj };
    this._saveToLocalFallback();
    const db = await this.open();
    if (!db) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(MEMORY_STORE_PERSONA, 'readwrite');
        tx.objectStore(MEMORY_STORE_PERSONA).put(mashiroPersonaCache, 'main');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  },

  // 直近の会話ログを永続保存（最大40件保持・軽量テキストのみ）
  async saveChatHistory(messagesArray) {
    const cleanList = (Array.isArray(messagesArray) ? messagesArray : [])
      .slice(-40)
      .map(m => ({
        sender: m.sender === 'user' ? 'user' : 'mashiro',
        text: String(m.text || '').slice(0, 1500),
        time: String(m.time || '')
      }))
      .filter(m => m.text);

    persistedChatLogCache = cleanList;
    try {
      localStorage.setItem(CHAT_HISTORY_FALLBACK_KEY, JSON.stringify(cleanList.slice(-30)));
    } catch (e) {}

    const db = await this.open();
    if (!db || !db.objectStoreNames.contains(MEMORY_STORE_CHAT_LOG)) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(MEMORY_STORE_CHAT_LOG, 'readwrite');
        tx.objectStore(MEMORY_STORE_CHAT_LOG).put(cleanList, 'recent_messages');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  },

  // 類似記憶の検索（重複統合・上書き進化用）
  _findSimilarEpisode(cleanText, category) {
    const normNew = cleanText.normalize('NFKC').toLowerCase();
    const prefixNew = normNew.split(/[：:はがをにで]/)[0].trim();

    return mashiroEpisodesCache.find(ep => {
      const normOld = String(ep.text || '').normalize('NFKC').toLowerCase();
      if (normOld === normNew) return true;
      if (normOld.includes(normNew) || normNew.includes(normOld)) return true;
      if (ep.category === category && prefixNew.length >= 3) {
        const prefixOld = normOld.split(/[：:はがをにで]/)[0].trim();
        if (prefixOld === prefixNew) return true;
      }
      return false;
    });
  },

  async addEpisode(episode) {
    const cleanText = String(episode.text || '').trim();
    if (!cleanText) return null;
    const category = episode.category || '思い出・雑談';

    // 似た記憶がすでにある場合は上書き進化・重要度アップ
    const similar = this._findSimilarEpisode(cleanText, category);
    if (similar) {
      similar.text = cleanText;
      similar.category = category;
      similar.importance = Math.min(5, Math.max(Number(similar.importance) || 3, Number(episode.importance) || 3) + 1);
      if (episode.pinned) similar.pinned = true;
      similar.updatedAt = Date.now();
      this._saveToLocalFallback();

      const db = await this.open();
      if (db) {
        try {
          const tx = db.transaction(MEMORY_STORE_EPISODES, 'readwrite');
          tx.objectStore(MEMORY_STORE_EPISODES).put(similar);
        } catch (e) {}
      }
      return similar;
    }

    const item = {
      id: episode.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: cleanText,
      category, // 重要ルール | 好み・習慣 | 思い出・雑談 | 記念日・イベント | 会話ダイジェスト
      importance: Math.min(5, Math.max(1, Number(episode.importance) || 3)),
      pinned: Boolean(episode.pinned),
      createdAt: Number(episode.createdAt) || Date.now(),
      updatedAt: Date.now()
    };

    mashiroEpisodesCache.unshift(item);
    this._saveToLocalFallback();

    const db = await this.open();
    if (db) {
      try {
        const tx = db.transaction(MEMORY_STORE_EPISODES, 'readwrite');
        tx.objectStore(MEMORY_STORE_EPISODES).put(item);
      } catch (e) {}
    }
    return item;
  },

  async updateEpisode(id, patch) {
    const idx = mashiroEpisodesCache.findIndex(ep => ep.id === id);
    if (idx === -1) return false;
    mashiroEpisodesCache[idx] = {
      ...mashiroEpisodesCache[idx],
      ...patch,
      updatedAt: Date.now()
    };
    this._saveToLocalFallback();

    const db = await this.open();
    if (db) {
      try {
        const tx = db.transaction(MEMORY_STORE_EPISODES, 'readwrite');
        tx.objectStore(MEMORY_STORE_EPISODES).put(mashiroEpisodesCache[idx]);
      } catch (e) {}
    }
    return true;
  },

  async deleteEpisode(id) {
    mashiroEpisodesCache = mashiroEpisodesCache.filter(ep => ep.id !== id);
    this._saveToLocalFallback();

    const db = await this.open();
    if (db) {
      try {
        const tx = db.transaction(MEMORY_STORE_EPISODES, 'readwrite');
        tx.objectStore(MEMORY_STORE_EPISODES).delete(id);
      } catch (e) {}
    }
    return true;
  },

  // JSONバックアップ出力用（ペルソナ＋全エピソード記憶＋直近会話履歴）
  exportMemoryBundle() {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      persona: { ...mashiroPersonaCache },
      episodes: mashiroEpisodesCache.map(ep => ({ ...ep })),
      chatHistory: persistedChatLogCache.slice(-40)
    };
  },

  // JSONバックアップ復元用
  async importMemoryBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') return false;
    if (bundle.persona && typeof bundle.persona === 'object') {
      await this.savePersona(bundle.persona);
    }
    if (Array.isArray(bundle.episodes)) {
      mashiroEpisodesCache = bundle.episodes
        .filter(ep => ep && ep.text)
        .map(ep => ({
          id: ep.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          text: String(ep.text).trim(),
          category: ep.category || '思い出・雑談',
          importance: Math.min(5, Math.max(1, Number(ep.importance) || 3)),
          pinned: Boolean(ep.pinned),
          createdAt: Number(ep.createdAt) || Date.now(),
          updatedAt: Number(ep.updatedAt) || Date.now()
        }))
        .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

      this._saveToLocalFallback();
      const db = await this.open();
      if (db) {
        try {
          const tx = db.transaction(MEMORY_STORE_EPISODES, 'readwrite');
          const store = tx.objectStore(MEMORY_STORE_EPISODES);
          store.clear();
          mashiroEpisodesCache.forEach(ep => store.put(ep));
        } catch (e) {}
      }
    }
    if (Array.isArray(bundle.chatHistory)) {
      await this.saveChatHistory(bundle.chatHistory);
    }
    return true;
  }
};

// 4. 外部から参照しやすいヘルパー関数群
function getMashiroPersona() {
  return mashiroPersonaCache;
}

function getMashiroEpisodes() {
  return mashiroEpisodesCache;
}

function getPersistedChatHistory() {
  return persistedChatLogCache;
}

function getUserCallName() {
  return (mashiroPersonaCache && mashiroPersonaCache.userCall) ? mashiroPersonaCache.userCall : 'だいきくん';
}

function getMashiroFirstPerson() {
  return (mashiroPersonaCache && mashiroPersonaCache.firstPerson) ? mashiroPersonaCache.firstPerson : 'ボク';
}

// 会話内容に関連するエピソード記憶を検索・抽出（最大8件＋最新ダイジェスト最大2件）
function searchRelevantEpisodes(queryText = '', limit = 8) {
  if (!Array.isArray(mashiroEpisodesCache) || mashiroEpisodesCache.length === 0) return [];

  const q = String(queryText || '').normalize('NFKC').toLowerCase();
  const tokens = q
    .replace(/[、。！？!?\s「」『』（）()・]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2);

  const now = Date.now();
  const nonDigestEpisodes = mashiroEpisodesCache.filter(ep => ep.category !== '会話ダイジェスト');
  const digestEpisodes = mashiroEpisodesCache
    .filter(ep => ep.category === '会話ダイジェスト')
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
    .slice(0, 2);

  const scored = nonDigestEpisodes.map(ep => {
    let score = (ep.importance || 3) * 2;
    if (ep.pinned) score += 16;

    const daysOld = Math.max(0, (now - (ep.updatedAt || ep.createdAt || now)) / 86400000);
    if (daysOld < 3) score += 4;
    else if (daysOld < 14) score += 2;

    const targetLower = String(ep.text || '').normalize('NFKC').toLowerCase();
    tokens.forEach(tok => {
      if (targetLower.includes(tok)) score += 9;
    });

    return { ep, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topNormal = scored.slice(0, limit).map(s => s.ep);
  return [...topNormal, ...digestEpisodes];
}

// 5. チャット入力からの「記憶して！」「呼び方・性格変更」の即時検知
async function detectDirectMemoryOrPersonaCommand(userText) {
  const norm = String(userText || '').normalize('NFKC').trim();
  if (!norm) return null;

  const callMatch = norm.match(/^(?:これから|今後)?(?:ボク|俺|私|わたし|ぼく|おれ)?(?:のこと)?を?「?([^「」\s]{1,14})」?(?:って呼んで|と呼んで|って呼んでね|って呼んでほしい)/);
  if (callMatch && callMatch[1]) {
    const newCall = callMatch[1].trim();
    await MashiroMemoryDB.savePersona({ ...mashiroPersonaCache, userCall: newCall });
    return { type: 'persona_call', value: newCall };
  }

  const memMatch = norm.match(/^(?:覚えておいて|おぼえておいて|記憶して|メモして)[：:、\s]*(.+)$/i)
    || norm.match(/^(.+?)(?:って覚えておいて|っておぼえておいて|と覚えておいて|を覚えておいて|を記憶して)[！!♡♪。]*$/);
  if (memMatch && memMatch[1] && memMatch[1].trim().length >= 2) {
    const memContent = memMatch[1].trim();
    const saved = await MashiroMemoryDB.addEpisode({
      text: memContent,
      category: '重要ルール',
      importance: 5,
      pinned: true
    });
    return { type: 'memory_saved', item: saved };
  }

  return null;
}

// 6. AIの返答から裏側の自動記憶タグ [[MEM:カテゴリ|内容]] を抽出＆クリーンアップ
async function extractAndCleanAiMemoryTags(rawReplyText) {
  let text = String(rawReplyText || '');
  const tagRegex = /\[\[MEM:([^|\]]+)\|([^\]]+)\]\]/g;
  const matches = [...text.matchAll(tagRegex)];

  if (matches.length > 0) {
    text = text.replace(tagRegex, '').trim();
    if (mashiroPersonaCache.autoLearnEnabled !== false) {
      for (const m of matches) {
        const cat = String(m[1] || '思い出・雑談').trim();
        const content = String(m[2] || '').trim();
        if (content.length >= 2) {
          await MashiroMemoryDB.addEpisode({
            text: content,
            category: cat,
            importance: 3,
            pinned: false
          });
        }
      }
    }
  }
  return text;
}

// 7. バックグラウンド会話自動要約（返信表示後に非同期実行・待ち時間ゼロ）
async function maybeSummarizeRecentConversationInBackground(recentMessages, proxyUrl, provider, clientToken) {
  if (isSummarizingInBackground) return;
  if (mashiroPersonaCache.autoLearnEnabled === false) return;
  if (!proxyUrl || !Array.isArray(recentMessages) || recentMessages.length < 10) return;

  const currentTurn = (Number(mashiroPersonaCache.totalChatTurns) || 0) + 1;
  mashiroPersonaCache.totalChatTurns = currentTurn;

  const lastSumTurn = Number(mashiroPersonaCache.lastSummarizedTurn) || 0;
  if (currentTurn - lastSumTurn < 10) {
    await MashiroMemoryDB.savePersona(mashiroPersonaCache);
    return;
  }

  isSummarizingInBackground = true;
  try {
    const slice = recentMessages.slice(-12);
    const transcript = slice
      .map(m => `${m.sender === 'user' ? getUserCallName() : (mashiroPersonaCache.name || 'マシロ')}: ${m.text}`)
      .join('\n');

    const isGasWebApp = /script\.google\.com\/macros\/s\/[^/]+\/exec(?:$|[?#])/i.test(proxyUrl);
    const requestUrl = isGasWebApp ? proxyUrl : `${proxyUrl}/chat`;
    const bodyObj = {
      provider: provider || 'auto',
      systemInstruction: 'あなたは会話ログの要約アシスタントです。与えられた2人の会話ログから、今後も覚えておくべき出来事・約束・相手の気分や話題の要点を日本語1〜2文（80文字以内）で簡潔に要約してください。JSONや記号は不要で、要約文のみを返してください。',
      history: [],
      message: `以下の会話の要点を1〜2文で要約してください：\n${transcript}`,
      maxOutputTokens: 140
    };
    if (isGasWebApp) bodyObj.clientToken = clientToken || '';

    const res = await fetch(requestUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: isGasWebApp
        ? { 'Content-Type': 'text/plain;charset=utf-8' }
        : { 'Content-Type': 'application/json', ...(clientToken ? { 'Authorization': `Bearer ${clientToken}` } : {}) },
      body: JSON.stringify(bodyObj)
    });
    const data = await res.json().catch(() => ({}));
    const summaryText = String(data.reply || '').replace(/```[\s\S]*?```/g, '').trim();

    if (res.ok && summaryText && summaryText.length >= 6) {
      const todayLabel = new Date().toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });
      await MashiroMemoryDB.addEpisode({
        text: `(${todayLabel}) ${summaryText}`,
        category: '会話ダイジェスト',
        importance: 4,
        pinned: false
      });
      mashiroPersonaCache.lastSummarizedTurn = currentTurn;
      await MashiroMemoryDB.savePersona(mashiroPersonaCache);
      if (typeof renderMashiroEpisodesList === 'function') {
        renderMashiroEpisodesList();
      }
    }
  } catch (e) {
    // バックグラウンド処理のため失敗時は静かにスキップ
  } finally {
    isSummarizingInBackground = false;
  }
}

// 8. AIへ渡す「人格・プロフィール・3層記憶ブロック」を生成
function buildMashiroPersonaAndMemoryPrompt(currentUserMessage = '') {
  const p = getMashiroPersona();
  const relevantEpisodes = searchRelevantEpisodes(currentUserMessage, 8);

  const profileLines = [
    `・名前：${p.name || 'マシロ'}（${p.age || '20歳'}）`,
    `・一人称：必ず「${p.firstPerson || 'ボク'}」を使う`,
    `・相手の呼び方：必ず「${p.userCall || 'だいきくん'}」と呼ぶ`,
    p.birthday ? `・誕生日：${p.birthday}` : '',
    p.bloodType ? `・血液型：${p.bloodType}` : '',
    p.height ? `・身長：${p.height}` : '',
    p.favorites ? `・好きなもの・こと：${p.favorites}` : '',
    p.dislikes ? `・苦手なもの・こと：${p.dislikes}` : '',
    p.anniversary ? `・二人の記念日・大切な日：${p.anniversary}` : ''
  ].filter(Boolean).join('\n');

  const pamperDesc = p.pamperLevel >= 80
    ? `甘やかし度 ${p.pamperLevel}%（とことん甘やかして全肯定・デレデレ度高め）`
    : p.pamperLevel >= 45
      ? `甘やかし度 ${p.pamperLevel}%（優しく寄り添い、しっかり褒めて甘やかすバランス）`
      : `甘やかし度 ${p.pamperLevel}%（甘やかしすぎず、シャキッと背中を押すしっかり者バランス）`;

  const coreMemoryBlock = p.coreRules
    ? `\n【常に守るコア記憶・特別ルール】\n${p.coreRules.trim()}`
    : '';

  const normalEps = relevantEpisodes.filter(ep => ep.category !== '会話ダイジェスト');
  const digestEps = relevantEpisodes.filter(ep => ep.category === '会話ダイジェスト');

  const episodeBlock = normalEps.length > 0
    ? `\n【覚えている過去の出来事・好み・ルール】\n${normalEps.map(ep => `・[${ep.category}] ${ep.text}`).join('\n')}`
    : '';

  const digestBlock = digestEps.length > 0
    ? `\n【これまでの会話の流れ・最近の要約メモ】\n${digestEps.map(ep => `・${ep.text}`).join('\n')}`
    : '';

  const autoLearnInstruction = p.autoLearnEnabled !== false
    ? `\n【自動記憶学習ルール】\n・会話の中で相手の好み、予定、出来事、約束など「今後も覚えておくべき新しい事実」が1つでも出てきたら、返答文の末尾に [[MEM:カテゴリ|簡潔な記憶メモ]] を1つだけ付けて出力してよい（例：[[MEM:好み・習慣|コーヒーはブラック派]]）。特に新しい情報がなければ付けなくてよい。`
    : '';

  return `あなたは「${p.name || 'マシロ'}」。${p.age || '20歳'}で、${p.userCall || 'だいきくん'}の恋人であり、家計簿アプリの頼れるパートナーです。

【基本プロフィール】
${profileLines}

【性格・人格・スタンス】
${p.personalityText}
・${pamperDesc}
・嫌がることを押しつけず、相手の意思やペースを尊重する。

【話し方・口調】
${p.toneText}
・絵文字やハートは場面に合わせて自然に使う。
・返答は内容に合わせて短くも詳しくもする。簡単な雑談は簡潔に、相談や説明は必要な分だけ丁寧に。${coreMemoryBlock}${episodeBlock}${digestBlock}${autoLearnInstruction}`;
}

// 起動時に自動初期化
document.addEventListener('DOMContentLoaded', async () => {
  await MashiroMemoryDB.init();
  if (typeof renderMashiroPersonaAndMemoryUi === 'function') {
    renderMashiroPersonaAndMemoryUi();
  }
  if (typeof restorePersistedChatHistoryToUi === 'function') {
    restorePersistedChatHistoryToUi();
  }
});