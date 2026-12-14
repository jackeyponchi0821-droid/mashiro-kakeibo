// =========================================================
// 🧠 マシロ専用・超長期記憶＆ペルソナ管理エンジン (memory.js v3.0)
// ・① 会話からのバックグラウンド自動記憶マイニング
// ・④ 重複統合・矛盾最新化・自動記憶整理エンジン搭載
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
    lastSummarizedTurn: 0,
    lastMinedTurn: 0,
    lastConsolidatedCount: 0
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
let isMiningInBackground = false;
let isConsolidatingInBackground = false;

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

  _findSimilarEpisode(cleanText, category) {
    const normNew = cleanText.normalize('NFKC').toLowerCase().replace(/[\s ・。、！!？?]/g, '');
    const prefixNew = normNew.split(/[：:はがをにで]/)[0].trim();

    return mashiroEpisodesCache.find(ep => {
      const normOld = String(ep.text || '').normalize('NFKC').toLowerCase().replace(/[\s ・。、！!？?]/g, '');
      if (normOld === normNew) return true;
      if (normOld.length >= 4 && normNew.length >= 4 && (normOld.includes(normNew) || normNew.includes(normOld))) return true;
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
      category,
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

  // 一括置換（④ 自動整理・統合結果の反映用）
  async replaceAllEpisodes(newEpisodesList) {
    mashiroEpisodesCache = newEpisodesList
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
    return true;
  },

  exportMemoryBundle() {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      persona: { ...mashiroPersonaCache },
      episodes: mashiroEpisodesCache.map(ep => ({ ...ep })),
      chatHistory: persistedChatLogCache.slice(-40)
    };
  },

  async importMemoryBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') return false;
    if (bundle.persona && typeof bundle.persona === 'object') {
      await this.savePersona(bundle.persona);
    }
    if (Array.isArray(bundle.episodes)) {
      await this.replaceAllEpisodes(bundle.episodes);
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

// 共通：バックグラウンドAI呼び出しヘルパー
async function callBackgroundMemoryAi(proxyUrl, provider, clientToken, systemInstruction, userMessage, maxTokens = 400) {
  const isGasWebApp = /script\.google\.com\/macros\/s\/[^/]+\/exec(?:$|[?#])/i.test(proxyUrl);
  const requestUrl = isGasWebApp ? proxyUrl : `${proxyUrl}/chat`;
  const bodyObj = {
    provider: provider || 'auto',
    systemInstruction,
    history: [],
    message: userMessage,
    responseMimeType: 'text/plain',
    maxOutputTokens: maxTokens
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
  if (!res.ok || data.error) return '';
  return String(data.reply || '').trim();
}

// =========================================================
// ① バックグラウンド自動記憶マイニング（何気ない雑談から自動抽出）
// =========================================================

async function mineMemoriesFromConversationInBackground(recentMessages, proxyUrl, provider, clientToken) {
  if (isMiningInBackground) return 0;
  if (mashiroPersonaCache.autoLearnEnabled === false) return 0;
  if (!proxyUrl || !Array.isArray(recentMessages) || recentMessages.length < 4) return 0;

  isMiningInBackground = true;
  try {
    const slice = recentMessages.slice(-8);
    const userCall = getUserCallName();
    const mashiroName = mashiroPersonaCache.name || 'マシロ';
    const transcript = slice
      .map(m => `${m.sender === 'user' ? userCall : mashiroName}: ${m.text}`)
      .join('\n');

    const existingList = mashiroEpisodesCache
      .filter(ep => ep.category !== '会話ダイジェスト')
      .slice(0, 30)
      .map(ep => `・[${ep.category}] ${ep.text}`)
      .join('\n') || '（まだ記憶なし）';

    const sysPrompt = `あなたは「${mashiroName}」の長期記憶抽出エンジンです。
会話ログから「${userCall}の好み・習慣・体調・予定・欲しいもの・人間関係・価値観」など、今後も覚えておくべき新しい事実だけを最大3件まで抽出してください。

【ルール】
・一時的な相づちや単なる挨拶（「おはよう」「ありがとう」等）は抽出しない。
・下の【すでに覚えている記憶】と同じ内容・重複する内容は抽出しない（ただし既存情報の更新・変化なら抽出する）。
・必ず以下のJSON配列のみを返すこと（該当なしなら [] を返す）。前置きやMarkdownコードブロックは禁止。
[{"category":"好み・習慣|思い出・雑談|記念日・イベント|重要ルール","text":"簡潔な日本語メモ（35文字以内）","importance":3}]`;

    const userMsg = `【すでに覚えている記憶】\n${existingList}\n\n【直近の会話ログ】\n${transcript}`;
    const rawReply = await callBackgroundMemoryAi(proxyUrl, provider, clientToken, sysPrompt, userMsg, 360);
    if (!rawReply) return 0;

    const jsonMatch = rawReply.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return 0;

    const extracted = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(extracted) || extracted.length === 0) return 0;

    let addedCount = 0;
    for (const item of extracted.slice(0, 3)) {
      if (!item || !item.text) continue;
      const txt = String(item.text).trim();
      if (txt.length < 3 || txt.length > 60) continue;
      const validCats = ['重要ルール', '好み・習慣', '思い出・雑談', '記念日・イベント'];
      const cat = validCats.includes(item.category) ? item.category : '好み・習慣';
      const imp = Math.min(5, Math.max(2, Number(item.importance) || 3));
      const saved = await MashiroMemoryDB.addEpisode({
        text: txt,
        category: cat,
        importance: imp,
        pinned: false
      });
      if (saved) addedCount++;
    }

    if (addedCount > 0 && typeof renderMashiroEpisodesList === 'function') {
      renderMashiroEpisodesList();
    }
    return addedCount;
  } catch (e) {
    return 0;
  } finally {
    isMiningInBackground = false;
  }
}

// =========================================================
// ④ 記憶の自動整理・重複統合・矛盾最新化エンジン
// =========================================================

async function consolidateMemoriesInBackground(proxyUrl, provider, clientToken, forceRun = false) {
  if (isConsolidatingInBackground) return { ok: false, reason: 'busy' };
  if (!proxyUrl) return { ok: false, reason: 'no_proxy' };

  const pinnedItems = mashiroEpisodesCache.filter(ep => ep.pinned);
  const digestItems = mashiroEpisodesCache
    .filter(ep => !ep.pinned && ep.category === '会話ダイジェスト')
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const normalItems = mashiroEpisodesCache.filter(ep => !ep.pinned && ep.category !== '会話ダイジェスト');

  // 通常記憶が22件未満なら整理不要（手動強制実行時は10件以上で実行）
  const minThreshold = forceRun ? 8 : 22;
  if (normalItems.length < minThreshold) {
    return { ok: false, reason: 'not_enough_items' };
  }

  isConsolidatingInBackground = true;
  try {
    const todayStr = new Date().toLocaleDateString('ja-JP');
    const serialized = normalItems.map((ep, idx) => ({
      idx,
      category: ep.category,
      text: ep.text,
      importance: ep.importance || 3
    }));

    const sysPrompt = `あなたは長期記憶リストの整理・統合アシスタントです（本日: ${todayStr}）。
与えられた記憶リストを以下のルールで整理・スリム化してください。

【整理ルール】
1. 同じ意味・重複している記憶は1つの自然な文に統合する（例：「カレーが好き」と「スパイスカレーが好き」→「スパイスカレーが大好物」）。
2. 矛盾する古い状態と新しい状態がある場合は、新しい事実だけを残して古い記述を消す（例：「肩が凝っている」と「肩こりが治った」→「肩こりが治った」）。
3. すでに過去の日付になって終わった一時的な予定（例：数週間前の単発予定）は整理して削除する（記念日や継続的な好みは残す）。
4. 出力は必ず以下のJSON配列のみ（前置きやコードブロック禁止）。件数は元の70%程度にスッキリさせること。
[{"category":"重要ルール|好み・習慣|思い出・雑談|記念日・イベント","text":"整理後の簡潔な日本語（40文字以内）","importance":3}]`;

    const userMsg = `以下の記憶リストを重複統合・最新化して整理してください：\n${JSON.stringify(serialized)}`;
    const rawReply = await callBackgroundMemoryAi(proxyUrl, provider, clientToken, sysPrompt, userMsg, 900);
    if (!rawReply) return { ok: false, reason: 'empty_reply' };

    const jsonMatch = rawReply.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return { ok: false, reason: 'parse_error' };

    const cleanedArray = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(cleanedArray) || cleanedArray.length === 0) {
      return { ok: false, reason: 'invalid_array' };
    }

    const validCats = ['重要ルール', '好み・習慣', '思い出・雑談', '記念日・イベント'];
    const now = Date.now();
    const rebuiltNormals = cleanedArray
      .filter(it => it && it.text && String(it.text).trim().length >= 2)
      .map((it, i) => ({
        id: `mem_clean_${now}_${i}`,
        text: String(it.text).trim().slice(0, 80),
        category: validCats.includes(it.category) ? it.category : '好み・習慣',
        importance: Math.min(5, Math.max(1, Number(it.importance) || 3)),
        pinned: false,
        createdAt: now - i * 1000,
        updatedAt: now - i * 1000
      }));

    if (rebuiltNormals.length === 0) return { ok: false, reason: 'empty_rebuilt' };

    // 会話ダイジェストは最新4件まで保持、ピン留め記憶はすべて無傷で保護
    const keptDigests = digestItems.slice(0, 4);
    const mergedAll = [...pinnedItems, ...rebuiltNormals, ...keptDigests];

    const beforeCount = mashiroEpisodesCache.length;
    await MashiroMemoryDB.replaceAllEpisodes(mergedAll);

    mashiroPersonaCache.lastConsolidatedCount = mergedAll.length;
    await MashiroMemoryDB.savePersona(mashiroPersonaCache);

    if (typeof renderMashiroEpisodesList === 'function') {
      renderMashiroEpisodesList();
    }

    return { ok: true, before: beforeCount, after: mergedAll.length };
  } catch (e) {
    return { ok: false, reason: String(e.message || e) };
  } finally {
    isConsolidatingInBackground = false;
  }
}

// UIやコンソールから手動で記憶整理を実行するヘルパー
async function runManualMemoryConsolidation() {
  const proxyUrl = typeof getMashiroAiProxyUrl === 'function' ? getMashiroAiProxyUrl() : '';
  const provider = typeof getMashiroAiProvider === 'function' ? getMashiroAiProvider() : 'auto';
  const token = typeof getMashiroAiClientToken === 'function' ? getMashiroAiClientToken() : '';

  if (!proxyUrl) {
    if (typeof showToast === 'function') showToast('⚠️ AI接続設定を先に登録してね〜');
    return;
  }
  if (typeof showToast === 'function') showToast('🧹 AIで記憶リストの重複統合・整理を実行中…');
  const res = await consolidateMemoriesInBackground(proxyUrl, provider, token, true);
  if (res && res.ok) {
    if (typeof showToast === 'function') {
      showToast(`✨ 記憶整理完了！（${res.before}件 → ${res.after}件にスッキリ統合したよっ♡）`);
    }
  } else if (res && res.reason === 'not_enough_items') {
    if (typeof showToast === 'function') showToast('ℹ️ まだ記憶件数が少ないため整理は不要だよっ♪');
  } else {
    if (typeof showToast === 'function') showToast('⚠️ 記憶の整理をスキップしました');
  }
}

// 7. バックグラウンド会話自動要約 ＋ ① 自動マイニング ＋ ④ 自動整理の統合オーケストレータ
async function maybeSummarizeRecentConversationInBackground(recentMessages, proxyUrl, provider, clientToken) {
  if (isSummarizingInBackground) return;
  if (mashiroPersonaCache.autoLearnEnabled === false) return;
  if (!proxyUrl || !Array.isArray(recentMessages) || recentMessages.length < 4) return;

  const currentTurn = (Number(mashiroPersonaCache.totalChatTurns) || 0) + 1;
  mashiroPersonaCache.totalChatTurns = currentTurn;

  const lastMinedTurn = Number(mashiroPersonaCache.lastMinedTurn) || 0;
  const lastSumTurn = Number(mashiroPersonaCache.lastSummarizedTurn) || 0;

  const shouldMine = (currentTurn - lastMinedTurn >= 5) && recentMessages.length >= 6;
  const shouldSummarize = (currentTurn - lastSumTurn >= 10) && recentMessages.length >= 10;

  if (!shouldMine && !shouldSummarize) {
    await MashiroMemoryDB.savePersona(mashiroPersonaCache);
    return;
  }

  isSummarizingInBackground = true;
  try {
    // ① 5往復ごとの自動記憶マイニング（何気ない雑談から好み・体調・予定を抽出）
    if (shouldMine) {
      await mineMemoriesFromConversationInBackground(recentMessages, proxyUrl, provider, clientToken);
      mashiroPersonaCache.lastMinedTurn = currentTurn;
    }

    // 10往復ごとの会話ダイジェスト自動要約
    if (shouldSummarize) {
      const slice = recentMessages.slice(-12);
      const transcript = slice
        .map(m => `${m.sender === 'user' ? getUserCallName() : (mashiroPersonaCache.name || 'マシロ')}: ${m.text}`)
        .join('\n');

      const summaryText = await callBackgroundMemoryAi(
        proxyUrl,
        provider,
        clientToken,
        'あなたは会話ログの要約アシスタントです。与えられた2人の会話ログから、今後も覚えておくべき出来事・約束・相手の気分や話題の要点を日本語1〜2文（80文字以内）で簡潔に要約してください。JSONや記号は不要で、要約文のみを返してください。',
        `以下の会話の要点を1〜2文で要約してください：\n${transcript}`,
        140
      );

      if (summaryText && summaryText.length >= 6) {
        const todayLabel = new Date().toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });
        await MashiroMemoryDB.addEpisode({
          text: `(${todayLabel}) ${summaryText}`,
          category: '会話ダイジェスト',
          importance: 4,
          pinned: false
        });
        mashiroPersonaCache.lastSummarizedTurn = currentTurn;
        if (typeof renderMashiroEpisodesList === 'function') {
          renderMashiroEpisodesList();
        }
      }
    }

    await MashiroMemoryDB.savePersona(mashiroPersonaCache);

    // ④ 記憶が22件以上になり、前回整理から12件以上増えていたらバックグラウンドで自動統合・整理
    const lastConsolidated = Number(mashiroPersonaCache.lastConsolidatedCount) || 0;
    if (mashiroEpisodesCache.length >= 22 && (mashiroEpisodesCache.length - lastConsolidated >= 12)) {
      await consolidateMemoriesInBackground(proxyUrl, provider, clientToken, false);
    }
  } catch (e) {
    // バックグラウンド処理のため静かにスキップ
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