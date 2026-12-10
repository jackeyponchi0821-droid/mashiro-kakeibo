const STORAGE_KEY = 'mashiro_kakeibo_dx_v1';
const IMAGE_DB_NAME = 'mashiro_kakeibo_img_db_v1';
const IMAGE_STORE_NAME = 'costume_images';

const THEME_META = {
  pink:     { label: '🌸 スイートピンク', dot: '#f2448b', metaColor: '#ff7eb3', bg: '#fff0f6', dress: '#ff85b3' },
  mint:     { label: '🌿 フレッシュミント', dot: '#10b981', metaColor: '#10b981', bg: '#ecfdf5', dress: '#34d399' },
  lavender: { label: '💜 ドリーミーラベンダー', dot: '#8b5cf6', metaColor: '#8b5cf6', bg: '#f5f3ff', dress: '#a78bfa' },
  sky:      { label: '🩵 クリアスカイ', dot: '#0ea5e9', metaColor: '#0ea5e9', bg: '#f0f9ff', dress: '#38bdf8' },
  night:    { label: '🌙 ロマンチックナイト', dot: '#3b2654', metaColor: '#241e36', bg: '#2d2445', dress: '#c084fc' }
};

const FACE_POS_MAP = {
  top:    'center 5%',
  center: 'center center',
  bottom: 'center 85%'
};

const CATEGORY_HIERARCHY = [
  {
    macro: '食費',
    icon: '🍱',
    color: '#f2448b',
    defaultMain: '食費、日用品',
    subs: [
      '食材（肉・魚・野菜）',
      '卵・乳製品・大豆製品',
      'お米・パン・麺類',
      '調味料・スパイス・乾物',
      '惣菜・弁当・外食',
      'お菓子・デザート',
      '飲料（スーパー・コンビニ）'
    ]
  },
  {
    macro: '日用品',
    icon: '🧻',
    color: '#10b981',
    defaultMain: '食費、日用品',
    subs: [
      '日用消耗品',
      '衛生・ケア用品',
      'キッチン・洗濯用品'
    ]
  },
  {
    macro: '娯楽',
    icon: '🎮',
    color: '#8b5cf6',
    defaultMain: '娯楽等',
    subs: [
      '漫画・書籍',
      'ゲーム・課金',
      'ガジェット・趣味',
      '娯楽・お出かけ',
      '推し活・グッズ'
    ]
  },
  {
    macro: '自販機',
    icon: '🥤',
    color: '#3b82f6',
    defaultMain: '食費、日用品',
    subs: ['自販機']
  },
  {
    macro: 'その他',
    icon: '📦',
    color: '#f59e0b',
    defaultMain: '雑費',
    subs: [
      'サブスク・アプリ',
      'ガソリン・車関連',
      '雑費・その他',
      '消費税・調整'
    ]
  }
];

const MAIN_CATEGORIES = ['食費、日用品', 'サブスク', '娯楽等', '雑費', 'ガソリン'];

const MOOD_META = {
  normal:  { label: 'おつかれさま', slotName: '🌸 通常・にこにこ' },
  happy:   { label: 'いいこいいこ', slotName: '😆 節約達成・キラキラ' },
  shy:     { label: 'ぎゅー',       slotName: '😳 照れ・ほめられ' },
  love:    { label: 'ちゅ',         slotName: '💖 ご褒美・らぶらぶ' },
  proud:   { label: '頭なでなで',   slotName: '😏 得意げ・ドヤ顔' },
  panic:   { label: 'しまった',     slotName: '💦 あわあわ・おろおろ' },
  worried: { label: 'どうしたの？', slotName: '😟 心配・しょんぼり' },
  cry:     { label: '慰めて',       slotName: '🥺 うるうる・泣きそう' }
};

function getEmptyImagesMap() {
  return { normal: '', happy: '', shy: '', love: '', proud: '', panic: '', worried: '', cry: '' };
}

function getDefaultCostumes() {
  return [
    {
      id: 'cos_default',
      icon: '🎀',
      name: 'いつもの私服',
      theme: 'pink',
      facePos: 'top',
      customLines: [
        'いつものお洋服が一番落ち着くねっ♡ 今日もだいきくんと一緒に家計簿がんばるぞ〜♪'
      ]
    },
    {
      id: 'cos_date',
      icon: '👗',
      name: 'おめかしデート',
      theme: 'lavender',
      facePos: 'top',
      customLines: [
        'えへへ、おめかしデート服だよっ♪ だいきくんとお出かけする日は、予算の計画もバッチリ立てちゃうねっ♡',
        'どうかな、このお洋服…？だいきくんに可愛いって思ってもらえたらそれだけで大満足だよぉ💖'
      ]
    },
    {
      id: 'cos_room',
      icon: '🌙',
      name: 'おやすみ部屋着',
      theme: 'night',
      facePos: 'top',
      customLines: [
        'ふにゃっ…部屋着に着替えたら、なんだかだいきくんにもっと甘えたくなっちゃった…♡',
        '今夜はゆっくり二人きりでリラックスしよっ♪ 今日の家計簿もお疲れさまっ♡'
      ]
    }
  ];
}

let costumeImagesCache = {};
let isImageDBLoaded = false;

const MashiroImageDB = {
  _dbPromise: null,
  open() {
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IMAGE_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) {
          db.createObjectStore(IMAGE_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return this._dbPromise;
  },
  async getAll() {
    const db = await this.open();
    if (!db) return {};
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE_NAME, 'readonly');
        const store = tx.objectStore(IMAGE_STORE_NAME);
        const out = {};
        const req = store.openCursor();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            out[cursor.key] = { ...getEmptyImagesMap(), ...(cursor.value || {}) };
            cursor.continue();
          } else {
            resolve(out);
          }
        };
        req.onerror = () => resolve(out);
      } catch (err) {
        resolve({});
      }
    });
  },
  async setCostumeImages(costumeId, mapObj) {
    const cleanObj = { ...getEmptyImagesMap(), ...(mapObj || {}) };
    costumeImagesCache[costumeId] = cleanObj;
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE_NAME, 'readwrite');
        tx.objectStore(IMAGE_STORE_NAME).put(cleanObj, costumeId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (err) {
        resolve(false);
      }
    });
  },
  async deleteCostumeImages(costumeId) {
    delete costumeImagesCache[costumeId];
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE_NAME, 'readwrite');
        tx.objectStore(IMAGE_STORE_NAME).delete(costumeId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (err) {
        resolve(false);
      }
    });
  },
  async replaceAll(allMap) {
    const normalized = {};
    Object.entries(allMap || {}).forEach(([cid, mapObj]) => {
      normalized[cid] = { ...getEmptyImagesMap(), ...(mapObj || {}) };
    });
    costumeImagesCache = normalized;
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IMAGE_STORE_NAME);
        store.clear();
        Object.entries(normalized).forEach(([cid, mapObj]) => {
          store.put(mapObj, cid);
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (err) {
        resolve(false);
      }
    });
  }
};

function getActiveCostume() {
  const list = Array.isArray(appData.costumes) && appData.costumes.length > 0
    ? appData.costumes
    : getDefaultCostumes();
  return list.find(c => c.id === appData.activeCostumeId) || list[0];
}

function getCostumeImages(costumeId = appData.activeCostumeId) {
  if (!costumeImagesCache[costumeId]) {
    costumeImagesCache[costumeId] = getEmptyImagesMap();
  }
  return costumeImagesCache[costumeId];
}

function getDefaultCardAliases() {
  return [
    {
      id: 'al_manga',
      label: 'マンガ',
      category: '娯楽等',
      keywords: [
        'AMAZON DOWNLOADS',
        'AMAZON DOVIKLOADS',
        'ΑMAZON DOWNLOADS',
        'GOOGLE PLAY JAPAN',
        'GOOGLE KODANSHA',
        'GOOGLE SQUARE ENI',
        'GOOGLE LINE MANGA',
        'GOOGLE KAKAO PICC',
        'GOOGLE KAKAO PI OC'
      ]
    },
    {
      id: 'al_ranobe',
      label: 'ラノベ',
      category: '娯楽等',
      keywords: [
        'AMAZON DOWNLOADS',
        'AMAZON DOVIKLOADS',
        'ΑMAZON DOWNLOADS'
      ]
    },
    {
      id: 'al_kindle_unl',
      label: 'Kindle Unlimited',
      category: 'サブスク',
      keywords: ['AMAZON DOWNLOADS', 'AMAZON DOVIKLOADS']
    },
    {
      id: 'al_amazon',
      label: 'Amazon',
      category: '食費、日用品',
      keywords: ['AMAZON CO JP', 'AMAZON.CO.JP', 'ｱﾏｿﾞﾝ']
    },
    {
      id: 'al_ubereats',
      label: 'Uber Eats',
      category: '食費、日用品',
      keywords: ['UBER EATS']
    },
    {
      id: 'al_youtube',
      label: 'YouTube Premium',
      category: 'サブスク',
      keywords: ['GOOGLE YOUTUBEPRE', 'YOUTUBE']
    },
    {
      id: 'al_googleone',
      label: 'Google One',
      category: 'サブスク',
      keywords: ['GOOGLE G1AI', 'GOOGLE ONE']
    },
    {
      id: 'al_etc',
      label: 'ETC・高速代',
      category: 'ガソリン',
      keywords: ['ETC']
    }
  ];
}

function getDefaultMashiroSVG(mood = 'normal', themeKey = null) {
  const activeCos = typeof appData !== 'undefined' ? getActiveCostume() : null;
  const tKey = themeKey || (typeof appData !== 'undefined' && appData.theme) || (activeCos && activeCos.theme) || 'pink';
  const tMeta = THEME_META[tKey] || THEME_META.pink;
  const blush = (mood === 'shy' || mood === 'love' || mood === 'cry') ? '#ff7eb3' : '#ffb3d1';

  let mouth = '<path d="M44 59 Q50 64 56 59" stroke="#d62872" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
  if (mood === 'worried' || mood === 'cry') {
    mouth = '<path d="M44 63 Q50 58 56 63" stroke="#d62872" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
  } else if (mood === 'panic') {
    mouth = '<ellipse cx="50" cy="61" rx="4.5" ry="3.5" fill="#ff69a5" stroke="#d62872" stroke-width="1.5"/>';
  } else if (mood === 'proud') {
    mouth = '<path d="M43 59 Q50 65 58 57" stroke="#d62872" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  } else if (mood === 'happy' || mood === 'love') {
    mouth = '<path d="M42 58 Q50 68 58 58 Z" fill="#ff69a5"/>';
  }

  let eyes = '<circle cx="38" cy="47" r="4.2" fill="#3b2832"/><circle cx="39.5" cy="45.5" r="1.4" fill="#fff"/><circle cx="62" cy="47" r="4.2" fill="#3b2832"/><circle cx="63.5" cy="45.5" r="1.4" fill="#fff"/>';
  if (mood === 'happy' || mood === 'proud') {
    eyes = '<path d="M33 47 Q38 41 43 47" stroke="#3b2832" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M57 47 Q62 41 67 47" stroke="#3b2832" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    if (mood === 'proud') {
      eyes += '<path d="M32 39 L43 42" stroke="#3b2832" stroke-width="2.2" stroke-linecap="round"/><path d="M68 39 L57 42" stroke="#3b2832" stroke-width="2.2" stroke-linecap="round"/>';
    }
  } else if (mood === 'worried') {
    eyes = '<circle cx="38" cy="47" r="4" fill="#3b2832"/><circle cx="62" cy="47" r="4" fill="#3b2832"/><path d="M32 39 L42 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/><path d="M68 39 L58 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/>';
  } else if (mood === 'panic') {
    eyes = '<circle cx="38" cy="47" r="4.6" fill="#fff" stroke="#3b2832" stroke-width="2"/><circle cx="38" cy="47" r="2" fill="#3b2832"/><circle cx="62" cy="47" r="4.6" fill="#fff" stroke="#3b2832" stroke-width="2"/><circle cx="62" cy="47" r="2" fill="#3b2832"/><path d="M31 38 L42 41" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/><path d="M69 38 L58 41" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/>';
  } else if (mood === 'cry') {
    eyes = '<circle cx="38" cy="47" r="4.4" fill="#3b2832"/><circle cx="39.5" cy="45" r="1.6" fill="#fff"/><circle cx="36.5" cy="49" r="1.2" fill="#93c5fd"/><circle cx="62" cy="47" r="4.4" fill="#3b2832"/><circle cx="63.5" cy="45" r="1.6" fill="#fff"/><circle cx="60.5" cy="49" r="1.2" fill="#93c5fd"/><path d="M32 39 L42 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/><path d="M68 39 L58 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/><path d="M33 51 Q31 57 33 61" stroke="#60a5fa" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M67 51 Q69 57 67 61" stroke="#60a5fa" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  }

  let badge = '<text x="72" y="28" font-size="14">🎀</text>';
  if (mood === 'love') badge = '<text x="72" y="28" font-size="16">💖</text>';
  else if (mood === 'proud') badge = '<text x="72" y="28" font-size="16">✨</text>';
  else if (mood === 'panic') badge = '<text x="72" y="28" font-size="16">💦</text>';
  else if (mood === 'cry') badge = '<text x="72" y="28" font-size="15">💧</text>';

  return `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" fill="${tMeta.bg}"/>
    <path d="M20 45 C18 75, 25 92, 32 95 L68 95 C75 92, 82 75, 80 45 C80 22, 66 12, 50 12 C34 12, 20 22, 20 45 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
    <path d="M33 74 Q50 82 67 74 L72 98 L28 98 Z" fill="${tMeta.dress}"/>
    <path d="M44 76 L50 84 L56 76" fill="#ffffff" opacity="0.9"/>
    <ellipse cx="50" cy="50" rx="23" ry="21" fill="#ffe9df"/>
    <path d="M26 44 C28 24, 42 16, 50 16 C58 16, 72 24, 74 44 C69 34, 62 30, 56 41 C52 31, 48 31, 44 41 C38 30, 31 34, 26 44 Z" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
    <ellipse cx="33" cy="54" rx="4.5" ry="2.5" fill="${blush}" opacity="0.65"/>
    <ellipse cx="67" cy="54" rx="4.5" ry="2.5" fill="${blush}" opacity="0.65"/>
    ${eyes}
    ${mouth}
    ${badge}
  </svg>`;
}

function getDefaultRoutines() {
  return [
    { id: 'rt_manga', icon: '📚', label: 'マンガ', store: 'マンガ', amount: 300, payment: 'クレジット', category: '娯楽等', subcat: '漫画・書籍', pinned: true },
    { id: 'rt_ranobe', icon: '📖', label: 'ラノベ', store: 'ラノベ', amount: 750, payment: 'クレジット', category: '娯楽等', subcat: '漫画・書籍', pinned: true },
    { id: 'rt_1', icon: '☕', label: '自販機ドリンク', store: '自販機', amount: 150, payment: '楽天ペイ', category: '食費、日用品', subcat: '自販機', pinned: true },
    { id: 'rt_2', icon: '🍱', label: 'ほっともっと弁当', store: 'ほっともっと', amount: 650, payment: '楽天ペイ', category: '食費、日用品', subcat: '惣菜・弁当・外食', pinned: false },
    { id: 'rt_3', icon: '🍔', label: 'マック定番セット', store: 'マクドナルド', amount: 750, payment: '楽天ペイ', category: '食費、日用品', subcat: '惣菜・弁当・外食', pinned: false },
    { id: 'rt_4', icon: '⛽', label: 'ガソリン給油', store: 'ガソリンスタンド', amount: 3000, payment: 'クレジット', category: 'ガソリン', subcat: 'ガソリン・車関連', pinned: false }
  ];
}

function getDefaultScheduledSubs() {
  return [
    { id: 'sub_1', name: 'Google Play / ゲーム課金枠', day: 5, amount: 120, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false, autoRecord: false },
    { id: 'sub_2', name: 'YouTube Premium', day: 10, amount: 1280, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false, autoRecord: true },
    { id: 'sub_3', name: 'Kindle Unlimited', day: 21, amount: 980, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false, autoRecord: true },
    { id: 'sub_4', name: 'Google One (100GB)', day: 30, amount: 180, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false, autoRecord: true }
  ];
}

function getInitialData() {
  return {
    currentMonth: '2026-12',
    passcode: '',
    stealthPasscode: '',
    stealthMode: false,
    theme: 'pink',
    activeCostumeId: 'cos_default',
    costumes: getDefaultCostumes(),
    itemMemos: {},
    cardAliases: getDefaultCardAliases(),
    routines: getDefaultRoutines(),
    months: {
      '2026-12': {
        income: { salary: 200140, bonus: 110330, other: 0 },
        savings: { kiyo: 119138, nisa: 0 },
        rakutenTargetPool: 35000,
        rakutenCarryover: 0,
        rakutenCharge: 35000,
        scheduledSubs: getDefaultScheduledSubs(),
        fixedCosts: [
          { id: 'f1', name: '家賃', budget: 55000, actual: null, paid: true },
          { id: 'f2', name: 'ネット', budget: 5154, actual: null, paid: false },
          { id: 'f3', name: '水道', budget: 3000, actual: null, paid: false },
          { id: 'f4', name: 'ガス', budget: 3000, actual: null, paid: false },
          { id: 'f5', name: '電気', budget: 10000, actual: null, paid: false },
          { id: 'f6', name: '県民共済', budget: 3000, actual: null, paid: false },
          { id: 'f7', name: '携帯', budget: 4801, actual: null, paid: false },
          { id: 'f8', name: 'NISA', budget: 10000, actual: null, paid: false },
          { id: 'f9', name: '保険', budget: 7480, actual: null, paid: false },
          { id: 'f10', name: 'その他', budget: 500, actual: null, paid: false }
        ],
        variableBudgets: {
          '食費、日用品': 35000,
          'サブスク': 3585,
          '娯楽等': 20000,
          '雑費': 5000,
          'ガソリン': 3000
        },
        transactions: []
      }
    }
  };
}

function migrateAppData(parsed) {
  if (typeof parsed.stealthMode !== 'boolean') {
    parsed.stealthMode = false;
  }
  if (typeof parsed.stealthPasscode !== 'string') {
    parsed.stealthPasscode = '';
  }
  if (!Array.isArray(parsed.costumes) || parsed.costumes.length === 0) {
    parsed.costumes = getDefaultCostumes();
  } else {
    parsed.costumes = parsed.costumes.map(c => ({
      ...c,
      facePos: FACE_POS_MAP[c.facePos] ? c.facePos : 'top',
      customLines: Array.isArray(c.customLines) ? c.customLines : []
    }));
  }
  if (!parsed.activeCostumeId || !parsed.costumes.some(c => c.id === parsed.activeCostumeId)) {
    parsed.activeCostumeId = parsed.costumes[0].id;
  }
  if (!parsed.theme || !THEME_META[parsed.theme]) {
    parsed.theme = 'pink';
  }

  if (parsed.images && typeof parsed.images === 'object') {
    const hasLegacy = Object.values(parsed.images).some(v => typeof v === 'string' && v.length > 0);
    if (hasLegacy) {
      const targetId = parsed.activeCostumeId;
      const merged = { ...getEmptyImagesMap(), ...parsed.images };
      costumeImagesCache[targetId] = merged;
      MashiroImageDB.setCostumeImages(targetId, merged);
    }
    delete parsed.images;
  }

  if (!parsed.itemMemos || typeof parsed.itemMemos !== 'object') {
    parsed.itemMemos = {};
  }
  if (!Array.isArray(parsed.cardAliases)) {
    parsed.cardAliases = getDefaultCardAliases();
  }
  if (!Array.isArray(parsed.routines)) {
    parsed.routines = getDefaultRoutines();
  } else {
    parsed.routines = parsed.routines.map((r, idx) => ({
      ...r,
      pinned: typeof r.pinned === 'boolean' ? r.pinned : (idx < 3)
    }));
  }
  Object.values(parsed.months).forEach(m => {
    if (typeof m.rakutenTargetPool !== 'number') m.rakutenTargetPool = 35000;
    if (typeof m.rakutenCharge !== 'number') m.rakutenCharge = 35000;
    if (typeof m.rakutenCarryover !== 'number') {
      m.rakutenCarryover = Math.max(0, m.rakutenTargetPool - m.rakutenCharge);
    }
    if (!Array.isArray(m.scheduledSubs)) {
      m.scheduledSubs = getDefaultScheduledSubs();
    } else {
      m.scheduledSubs.forEach(s => {
        if (typeof s.autoRecord !== 'boolean') s.autoRecord = false;
      });
    }
    if (Array.isArray(m.fixedCosts)) {
      m.fixedCosts.forEach(f => {
        if (!('actual' in f)) f.actual = null;
      });
    }
    if (!Array.isArray(m.transactions)) {
      m.transactions = [];
    }
  });
  if (!parsed.currentMonth || !parsed.months[parsed.currentMonth]) {
    const keys = Object.keys(parsed.months).sort();
    parsed.currentMonth = keys[keys.length - 1] || '2026-12';
  }
  return parsed;
}

function saveData(dataObj = appData) {
  try {
    const clone = { ...dataObj };
    delete clone.images;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clone));
  } catch (e) {
    if (typeof showToast === 'function') {
      showToast('⚠️ データの保存に失敗しました');
    }
  }
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.months && Object.keys(parsed.months).length > 0) {
        const migrated = migrateAppData(parsed);
        saveData(migrated);
        return migrated;
      }
    }
  } catch (e) {}
  const init = getInitialData();
  saveData(init);
  return init;
}

let appData = loadData();
let currentMood = 'normal';
let pinBuffer = '';
let pendingUnlockAction = null;
let showAllRecentTx = false;
let expandedTxIds = new Set();
let editingRoutineId = null;

function getMonthData() {
  return appData.months[appData.currentMonth];
}