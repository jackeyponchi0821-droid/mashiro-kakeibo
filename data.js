const STORAGE_KEY = 'mashiro_kakeibo_dx_v1';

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
  normal: { label: 'にこにこ', slotName: '🌸 通常・にこにこ' },
  happy:  { label: 'キラキラ', slotName: '😆 節約達成・キラキラ' },
  shy:    { label: 'てれてれ', slotName: '😳 照れ・ほめられ' },
  worried:{ label: 'おろおろ', slotName: '🥺 予算ピンチ・おろおろ' },
  love:   { label: 'らぶらぶ', slotName: '💖 ご褒美・らぶらぶ' }
};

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

function getDefaultMashiroSVG(mood = 'normal') {
  const blush = (mood === 'shy' || mood === 'love') ? '#ff7eb3' : '#ffb3d1';
  const mouth = mood === 'worried'
    ? '<path d="M44 63 Q50 58 56 63" stroke="#d62872" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
    : (mood === 'happy' || mood === 'love')
    ? '<path d="M42 58 Q50 68 58 58 Z" fill="#ff69a5"/>'
    : '<path d="M44 59 Q50 64 56 59" stroke="#d62872" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
  const eyes = mood === 'happy'
    ? '<path d="M33 47 Q38 41 43 47" stroke="#3b2832" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M57 47 Q62 41 67 47" stroke="#3b2832" stroke-width="2.8" fill="none" stroke-linecap="round"/>'
    : mood === 'worried'
    ? '<circle cx="38" cy="47" r="4" fill="#3b2832"/><circle cx="62" cy="47" r="4" fill="#3b2832"/><path d="M32 39 L42 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/><path d="M68 39 L58 42" stroke="#3b2832" stroke-width="2" stroke-linecap="round"/>'
    : '<circle cx="38" cy="47" r="4.2" fill="#3b2832"/><circle cx="39.5" cy="45.5" r="1.4" fill="#fff"/><circle cx="62" cy="47" r="4.2" fill="#3b2832"/><circle cx="63.5" cy="45.5" r="1.4" fill="#fff"/>';
  const heart = mood === 'love'
    ? '<text x="72" y="28" font-size="16">💖</text>'
    : '<text x="72" y="28" font-size="14">🎀</text>';

  return `<svg viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" fill="#fff0f6"/>
    <path d="M20 45 C18 75, 25 92, 32 95 L68 95 C75 92, 82 75, 80 45 C80 22, 66 12, 50 12 C34 12, 20 22, 20 45 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
    <ellipse cx="50" cy="50" rx="23" ry="21" fill="#ffe9df"/>
    <path d="M26 44 C28 24, 42 16, 50 16 C58 16, 72 24, 74 44 C69 34, 62 30, 56 41 C52 31, 48 31, 44 41 C38 30, 31 34, 26 44 Z" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
    <ellipse cx="33" cy="54" rx="4.5" ry="2.5" fill="${blush}" opacity="0.65"/>
    <ellipse cx="67" cy="54" rx="4.5" ry="2.5" fill="${blush}" opacity="0.65"/>
    ${eyes}
    ${mouth}
    ${heart}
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
    { id: 'sub_1', name: 'Google Play / ゲーム課金枠', day: 5, amount: 120, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false },
    { id: 'sub_2', name: 'YouTube Premium', day: 10, amount: 1280, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false },
    { id: 'sub_3', name: 'Kindle Unlimited', day: 21, amount: 980, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false },
    { id: 'sub_4', name: 'Google One (100GB)', day: 30, amount: 180, payment: 'クレジット', category: 'サブスク', subcat: 'サブスク・アプリ', paid: false }
  ];
}

function getInitialData() {
  return {
    currentMonth: '2026-12',
    passcode: '',
    images: { normal: '', happy: '', shy: '', worried: '', love: '' },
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
        transactions: [
          {
            id: 'tx_init_1',
            date: '2026-12-01',
            category: '娯楽等',
            store: 'タブレット',
            amount: 22100,
            payment: 'クレジット',
            memo: '初期データ引継',
            items: [{ name: 'タブレット本体', price: 22100, category: '娯楽等', subcat: 'ガジェット・趣味' }]
          },
          {
            id: 'tx_init_2',
            date: '2026-12-01',
            category: '食費、日用品',
            store: '自販機',
            amount: 150,
            payment: '楽天ペイ',
            memo: '',
            items: [{ name: '自販機ドリンク', price: 150, category: '食費、日用品', subcat: '自販機' }]
          },
          {
            id: 'tx_init_3',
            date: '2026-12-02',
            category: '食費、日用品',
            store: 'ローソン',
            amount: 658,
            payment: '楽天ペイ',
            memo: '',
            items: [{ name: 'ローソン購入分', price: 658, category: '食費、日用品', subcat: '惣菜・弁当・外食' }]
          },
          {
            id: 'tx_init_4',
            date: '2026-12-02',
            category: '食費、日用品',
            store: '松源',
            amount: 3094,
            payment: '楽天ペイ',
            memo: '',
            items: [{ name: '松源お買い物分', price: 3094, category: '食費、日用品', subcat: '食材（肉・魚・野菜）' }]
          }
        ]
      }
    }
  };
}

let appData = loadData();
let currentMood = 'normal';
let pinBuffer = '';
let showAllRecentTx = false;
let expandedTxIds = new Set();
let editingRoutineId = null;

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.months) {
        if (!parsed.images) parsed.images = { normal: '', happy: '', shy: '', worried: '', love: '' };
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
          if (!Array.isArray(m.scheduledSubs)) m.scheduledSubs = getDefaultScheduledSubs();
          if (Array.isArray(m.fixedCosts)) {
            m.fixedCosts.forEach(f => {
              if (!('actual' in f)) f.actual = null;
            });
          }
        });
        return parsed;
      }
    }
  } catch (e) {}
  const init = getInitialData();
  saveData(init);
  return init;
}

function saveData(dataObj = appData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataObj));
  } catch (e) {
    if (typeof showToast === 'function') {
      showToast('⚠️ 保存容量がいっぱいかも！画像を少し減らしてね');
    }
  }
}

function getMonthData() {
  return appData.months[appData.currentMonth];
}
