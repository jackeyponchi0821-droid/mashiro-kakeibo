// =========================================================
// 🪶 マシロ「くすぐりモード」独立モジュール（tickle.js）
// =========================================================

const MASHIRO_TICKLE_VERSION = 'v6.0-lotion-restraint-slim';
const TICKLE_SHARED_IMAGE_KEY = '__tickle_shared__';

// ---------------------------------------------------------
// 1. くすぐり専用画像スロット定義（全衣装共通：通常4枚 ＋ 顔ワイプ4枚 ＋ スペシャル8枚）
// ---------------------------------------------------------
const TICKLE_NORMAL_SLOTS = [
  { key: 'tickle_1', label: '① 顔のアップ',       short: '顔アップ' },
  { key: 'tickle_2', label: '② 上半身アップ',     short: '上半身' },
  { key: 'tickle_3', label: '③ 全身・くねくね',   short: '全身' },
  { key: 'tickle_4', label: '④ 自由アングル',     short: '自由枠' }
];

const TICKLE_FACE_SLOTS = [
  { key: 'tickle_face1', label: '😊 顔ワイプ①', short: '顔1' },
  { key: 'tickle_face2', label: '😊 顔ワイプ②', short: '顔2' },
  { key: 'tickle_face3', label: '😊 顔ワイプ③', short: '顔3' },
  { key: 'tickle_face4', label: '😊 顔ワイプ④', short: '顔4' }
];

const TICKLE_SPECIAL_SLOTS = [
  { key: 'tickle_sp1', label: '✨ スペシャル①', short: 'SP1' },
  { key: 'tickle_sp2', label: '✨ スペシャル②', short: 'SP2' },
  { key: 'tickle_sp3', label: '✨ スペシャル③', short: 'SP3' },
  { key: 'tickle_sp4', label: '✨ スペシャル④', short: 'SP4' },
  { key: 'tickle_sp5', label: '✨ スペシャル⑤', short: 'SP5' },
  { key: 'tickle_sp6', label: '✨ スペシャル⑥', short: 'SP6' },
  { key: 'tickle_sp7', label: '✨ スペシャル⑦', short: 'SP7' },
  { key: 'tickle_sp8', label: '✨ スペシャル⑧', short: 'SP8' }
];

const ALL_TICKLE_SLOTS = [
  ...TICKLE_NORMAL_SLOTS,
  ...TICKLE_FACE_SLOTS,
  ...TICKLE_SPECIAL_SLOTS
];

// 全衣装共通のくすぐり画像マップを取得（既存衣装に登録済みの画像も自動フォールバック）
function getSharedTickleImagesMap() {
  if (typeof getCostumeImages !== 'function') return {};
  const shared = getCostumeImages(TICKLE_SHARED_IMAGE_KEY) || {};
  const result = { ...shared };

  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  const activeImgs = activeCos ? (getCostumeImages(activeCos.id) || {}) : {};
  const allCostumes = (typeof appData !== 'undefined' && Array.isArray(appData.costumes)) ? appData.costumes : [];

  ALL_TICKLE_SLOTS.forEach(s => {
    if (result[s.key] && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(result[s.key])) return;
    if (activeImgs[s.key] && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(activeImgs[s.key])) {
      result[s.key] = activeImgs[s.key];
      return;
    }
    for (const cos of allCostumes) {
      const cImgs = getCostumeImages(cos.id) || {};
      if (cImgs[s.key] && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(cImgs[s.key])) {
        result[s.key] = cImgs[s.key];
        break;
      }
    }
  });

  return result;
}

// ---------------------------------------------------------
// 2. 11エリア定義 ＆ 隣接エリアマップ（弱点ヒント判定用）
// ---------------------------------------------------------
const TICKLE_ZONES = [
  { key: 'ear',     icon: '👂', label: '耳',       fullLabel: '👂 耳元・うなじ' },
  { key: 'neck',    icon: '🧣', label: '首すじ',   fullLabel: '🧣 首すじ・鎖骨' },
  { key: 'chest',   icon: '💓', label: 'おっぱい', fullLabel: '💓 おっぱい・胸元' },
  { key: 'armpit',  icon: '💦', label: '腋',       fullLabel: '💦 腋・脇の下' },
  { key: 'stomach', icon: '💕', label: 'お腹',     fullLabel: '💕 お腹・みぞおち' },
  { key: 'navel',   icon: '🌀', label: 'おへそ',   fullLabel: '🌀 おへそ・下腹部' },
  { key: 'side',    icon: '⚡', label: 'わき腹',   fullLabel: '⚡ わき腹・くびれ' },
  { key: 'butt',    icon: '🍑', label: 'おしり',   fullLabel: '🍑 おしり・腰まわり' },
  { key: 'thigh',   icon: '👗', label: '太もも',   fullLabel: '👗 太もも・内もも' },
  { key: 'crotch',  icon: '🌸', label: 'あそこ',   fullLabel: '🌸 あそこ・秘所' },
  { key: 'foot',    icon: '🦶', label: '足裏',     fullLabel: '🦶 足首・足の裏' }
];

const TICKLE_ADJACENT_ZONES = {
  ear:     ['neck', 'armpit'],
  neck:    ['ear', 'chest', 'armpit'],
  chest:   ['neck', 'armpit', 'stomach'],
  armpit:  ['ear', 'neck', 'chest', 'side'],
  stomach: ['chest', 'side', 'navel'],
  navel:   ['stomach', 'side', 'crotch', 'butt'],
  side:    ['armpit', 'stomach', 'navel', 'butt'],
  butt:    ['side', 'navel', 'thigh', 'crotch'],
  thigh:   ['butt', 'crotch', 'foot'],
  crotch:  ['navel', 'butt', 'thigh'],
  foot:    ['thigh']
};

// ---------------------------------------------------------
// 3. くすぐり道具（アイテム）3種定義（専用アイコン＋ハート演出）
// ---------------------------------------------------------
const TICKLE_TOOLS = {
  finger: {
    key: 'finger',
    icon: '👆',
    label: '👆 指',
    gaugeMul: 1.0,
    shyDelta: 5,
    heartIcons: ['💖', '💕', '💗']
  },
  feather: {
    key: 'feather',
    icon: '🪶',
    label: '🪶 羽根',
    gaugeMul: 1.35,
    shyDelta: 8,
    heartIcons: ['💖', '💗', '💓']
  },
  vibe: {
    key: 'vibe',
    icon: '📳',
    label: '📳 ブルブル',
    gaugeMul: 1.85,
    shyDelta: 11,
    heartIcons: ['💖', '💘', '💞']
  }
};

// =========================================================
// 3.5 スリム化ローカルフォールバック辞書（通信エラー・連続連打時の即応予備）
// =========================================================
const TICKLE_REACTIONS = {
  ear: {
    normalLines: [
      'ひゃっ！？ 耳元に息吹きかけたりコチョコチョしたりしないでよぉ〜っ😆💦',
      'わわっ、うなじのあたり指でなぞらないでぇ〜っ！ ぞわぞわって鳥肌立っちゃうよぉ😳💕'
    ],
    weakLines: [
      'きゃあぁぁっ！！ 耳の中と耳たぶは今日一番ヤバいんだからぁ〜っ！！ 声出ちゃうってばぁ💥😳💦',
      'ひゃうぅっ！！ そこコチョコチョされたら腰が砕けちゃうよぉ〜っ！！ あははっ、だいきくんのスケベぇっ💖💦'
    ]
  },
  neck: {
    normalLines: [
      'ひゃうっ！？ 首すじコチョコチョはダメだってばぁ〜っ！ 肩がすくんじゃうよぉ😆💦',
      'わわわっ、鎖骨のあたり指でツンツンしないでぇ〜っ！ くすぐったくて身動きとれないじゃんっ💕'
    ],
    weakLines: [
      'ひゃあぁぁっ！！ 首すじと鎖骨は今日ぜったいダメなところなのぉ〜っ！！ あはははっ、やめてぇぇっ💥😆💦',
      'きゃうっ！！ そこコチョコチョされたら体がくねくね暴れちゃうってばぁ〜っ！！💖💦'
    ]
  },
  chest: {
    normalLines: [
      'ひゃああっ！？ お、おっぱい触っちゃダメだよぉ〜っ！！ びっくりして声出ちゃったじゃんっ！',
      'きゃあっ!? だいきくんのえっちぃっ!! 胸元コチョコチョしたら顔真っ赤になっちゃうじゃんっ…😳💕'
    ],
    weakLines: [
      'あっっ…! そ、そんなに優しく胸に触れられたら、ドキドキして息できなくなっちゃうよぉ…💗',
      'ふにゃっ…♡ おっぱいツンツンするの禁止ぃ…! 変なスイッチ入っちゃうからやめてぇ…💕'
    ]
  },
  armpit: {
    normalLines: [
      'ひゃあぁっ！？ 腋の下コチョコチョはダメだってばぁ〜っ！！ 腕が閉じられなくなっちゃうっ😆💦',
      'あははっ！ 腋のくぼみ指でサワサワしないでよぉ〜っ！ くすぐったすぎて飛び跳ねちゃうじゃんっ💦'
    ],
    weakLines: [
      'ぎゃあぁぁっ！！ 腋の下は今日一番ヤバい弱点なのぉ〜っ！！ あははははっ、死んじゃうぅぅっ💥😆💦',
      'ひゃうぅっ！！ 腋のくぼみピンポイント連打は無理無理無理ぃっ！！ やめて、やめてぇぇっ💖💦'
    ]
  },
  stomach: {
    normalLines: [
      'あははっ！ お腹の真ん中コチョコチョしないでよぉ〜っ！ 体がよじれちゃうじゃんっ😆💦',
      'わわっ、みぞおちツンツンは反則だよぉ〜っ！ 息が「ふっ！」って変な音になっちゃうっ💕'
    ],
    weakLines: [
      'あははははっ！！ お腹とみぞおちは今日一番の弱点なんだからぁ〜っ！！ 腹筋割れちゃうってばぁ💥😆💦',
      'ひゃあぁっ！！ そこ連打されたら笑いすぎて涙がボロボロ出ちゃうよぉ〜っ！！ もう許してぇぇっ💖💦'
    ]
  },
  navel: {
    normalLines: [
      'ひゃっ！？ おへそツンツンするのは反則だよぉ〜っ！！ 変な感覚がゾワゾワってするじゃんっ😆💦',
      'わわっ、おへそのまわり指でくるくるなぞらないでぇ〜っ！ くすぐったくてお腹へこんじゃうよぉ💕'
    ],
    weakLines: [
      'ひゃあぁぁっ！！ おへそは今日一番の弱点なんだからぁ〜っ！！ そこコリコリされたら腰が砕けちゃうっ💥😆💦',
      'きゃうぅっ！！ おへその中まで指先でツンツンしないでぇぇっ！！ ゾワゾワしすぎて頭真っ白になっちゃう💖💦'
    ]
  },
  side: {
    normalLines: [
      'ひゃあっ！？ わき腹ツンツンは王道すぎるってばぁ〜っ！ 飛び跳ねちゃうじゃんっ😆💦',
      'あははっ！ 腰のくびれコチョコチョしないでよぉ〜っ！ 体がくねくねしちゃうってばぁ💦'
    ],
    weakLines: [
      'ぎゃあぁぁっ！！ わき腹とくびれは今日マジで無理なのぉ〜っ！！ あははははっ、死んじゃうぅぅっ💥😆💦',
      'ひゃうぅっ！！ 腰を掴みながらわき腹コチョコチョされたら逃げられないってばぁ〜っ！！💖💦'
    ]
  },
  butt: {
    normalLines: [
      'ひゃあっ！？ お、おしりツンツンしないでよぉ〜っ！！ びっくりして飛び上がっちゃうじゃんっ😳💕',
      'わわわっ！！ おしりのほっぺぷにぷにしながらコチョコチョするのは反則だよぉ〜っ😆💦'
    ],
    weakLines: [
      'きゃあぁぁっ！！ おしりの付け根は今日一番ヤバい弱点なのぉ〜っ！！ そこコリコリされたら腰抜けちゃうっ💥😳💦',
      'ひゃうぅっ！！ おしり掴みながらコチョコチョするのは反則級だよぉ〜っ！！ だいきくんのスケベぇっ💖💦'
    ]
  },
  thigh: {
    normalLines: [
      'きゃあっ！？ 太ももの内側コチョコチョしないでよぉ〜っ！ 膝がガクガクしちゃうじゃんっ😆💦',
      'わわっ、太ももツンツンするの反則だよぉ〜っ！ くすぐったくて跳ねちゃうってばぁ💕'
    ],
    weakLines: [
      'ひゃあぁぁっ！！ 太ももの付け根と内ももは今日ぜったい反則だよぉ〜っ！！ 腰が抜けちゃうってばぁ💥😆💦',
      'あはははっ！！ そこコチョコチョされたら足バタバタして抑えきれないよぉ〜っ！！ だめぇぇっ💖💦'
    ]
  },
  crotch: {
    normalLines: [
      'きゃうっ!? そ、そんなギリギリのところタッチしちゃダメだってばぁ…!😳💕',
      'ひゃああっ！？ ちょ、ちょっとだいきくんっ！！ そこは絶対にダメなところだよぉ〜っ！！💦'
    ],
    weakLines: [
      'キャウッ!? だめぇ、そこは一番弱いところなんだから…指でなぞっちゃイヤぁ…っ💥😳💦',
      'んっ…♡ そこばかり連続タッチしないで…頭が真っ白になって何も考えられなくなるよぉ…💖💦'
    ]
  },
  foot: {
    normalLines: [
      'ひゃあぁっ！？ 足の裏コチョコチョはダメだってばぁ〜っ！ 指がキュッて丸まっちゃうよぉ😆💦',
      'あははっ！ 土踏まず指でなぞらないでぇ〜っ！ くすぐったくて転げ回っちゃうじゃんっ💦'
    ],
    weakLines: [
      'ぎゃあぁぁっ！！ 足の裏と土踏まずは今日一番の急所なのぉ〜っ！！ あははははっ、無理無理無理ぃっ💥😆💦',
      'ひゃうぅっ！！ 足首固定して足裏コチョコチョはずるすぎるってばぁ〜っ！！ 笑いすぎて涙止まらないよぉっ💖💦'
    ]
  }
};

const TICKLE_ADJACENT_HINTS = [
  '（っ…そこもくすぐったいけど、すぐ隣のあたりが今日はもっとヤバいかも…💦）',
  '（ひゃっ…！ だいきくんの指、今日の弱点のすぐ近くまで来てるよぉ…ドキドキ…😳）'
];

const TICKLE_STATE_ADDONS = {
  lotion: [
    '（ローションでぬるぬる滑って、いつもの何倍もくすぐったいよぉ〜っ🧴💦）',
    '（ひゃっ、ぬるぬるして指がすべる感覚がゾワゾワすぎるってばぁ…🧴😳）'
  ],
  restraint: [
    '（がっちり拘束されて身動きとれないのに、こんなのずるいよぉ〜っ⛓️💦）',
    '（手足が動かなくてガードできないぃ…っ！ だいきくんのいじわるっ⛓️😆）'
  ],
  both: [
    '（ローションでぬるぬるな上に拘束されて逃げられないなんて反則級だよぉ〜っ🧴⛓️💥）',
    '（ぬるぬる＋拘束はダメだってばぁ…！ 敏感すぎて頭真っ白になっちゃうぅっ🧴⛓️💖）'
  ]
};

const TICKLE_MAX_SPECIAL_LINES = [
  'あはははははっ！！ もう無理、限界突破だよぉ〜っ！！ 降参、降参しますぅ〜っ！！💖😆💦',
  'ひゃあぁぁぁっ！！ 笑いすぎて涙も変な声も止まらないよぉ〜っ！！ だいきくんのせいでボク壊れちゃうぅっ💥💕',
  'うぅぅ…はぁ、はぁ…♡ 笑いすぎて涙目になっちゃったじゃんっ…！ もういじわるしないでぎゅーってしてぇ…😳💕',
  'きゃあぁぁっ！！ ギブアップ、ギブアップぅ〜っ！！ なんでも言うこと聞くから一回休憩させてぇ〜っ😆💗'
];

// =========================================================
// 4. くすぐりモード ＆ ノーマル顔ワイプ 内部ステート管理
// =========================================================
let isTickleModeActive = false;
let currentTickleTool = 'finger';
let isLotionActive = false;      // 🧴 ぬるぬるローション状態（重複可能）
let isRestrainedActive = false;  // ⛓️ がっちり拘束状態（重複可能）
let tickleLaughGauge = 0;        // 0〜100（100でギブアップ／スペシャル画像＆顔ワイプ解禁）
let tickleComboCount = 0;
let lastTickleTapTs = 0;
let lastTickleImageKey = '';
let lastTickleFaceKey = '';
let lastTickleLine = '';
let todayWeakZoneDiscovered = false;
let tickleFaceWipeMode = 'icon'; // 'icon' | 'normal' | 'large' | 'fullscreen'
let tickleFaceWipePos = { x: 10, y: 10 };
let tickleFaceWipeDragInitDone = false;
let normalWipeMoodKey = 'normal';

// 日付（YYYY-MM-DD）から毎日固定の「今日の弱点部位」を決定
function getTodayTickleWeakZone() {
  const now = new Date();
  const dateSeed = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let hash = 0;
  for (let i = 0; i < dateSeed.length; i++) {
    hash = ((hash << 5) - hash) + dateSeed.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % TICKLE_ZONES.length;
  return TICKLE_ZONES[idx].key;
}

function resetTickleSessionState() {
  currentTickleTool = 'finger';
  isLotionActive = false;
  isRestrainedActive = false;
  tickleLaughGauge = 0;
  tickleComboCount = 0;
  lastTickleTapTs = 0;
  lastTickleImageKey = '';
  lastTickleFaceKey = '';
  todayWeakZoneDiscovered = false;
  tickleFaceWipeMode = 'icon';
  tickleFaceWipePos = { x: 10, y: 10 };
}

function resetNormalWipeState() {
  tickleFaceWipeMode = 'icon';
  tickleFaceWipePos = { x: 10, y: 10 };
  normalWipeMoodKey = typeof currentMood !== 'undefined' ? currentMood : 'normal';
}

// =========================================================
// 5. 画像取得・ランダム切替（全着せ替え共通の通常4枚 / 顔ワイプ4枚 / スペシャル8枚）
// =========================================================
function getTickleImagePool(useSpecial) {
  const sharedImgs = getSharedTickleImagesMap();
  const targetSlots = useSpecial ? TICKLE_SPECIAL_SLOTS : TICKLE_NORMAL_SLOTS;
  const registered = targetSlots
    .map(s => ({ key: s.key, src: sharedImgs[s.key] || '' }))
    .filter(item => item.src && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(item.src));

  if (registered.length > 0) {
    return registered;
  }

  if (useSpecial) {
    const normalRegistered = TICKLE_NORMAL_SLOTS
      .map(s => ({ key: s.key, src: sharedImgs[s.key] || '' }))
      .filter(item => item.src && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(item.src));
    if (normalRegistered.length > 0) return normalRegistered;
  }

  // 未登録時のみ、着用中衣装の表情イラストへフォールバック
  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  const activeImgs = (typeof getCostumeImages === 'function' && activeCos)
    ? getCostumeImages(activeCos.id)
    : {};

  const fallbackMoods = useSpecial ? ['love', 'shy', 'cry', 'panic'] : ['happy', 'panic', 'shy', 'love'];
  const moodPool = fallbackMoods
    .map(m => ({ key: `mood_${m}`, src: activeImgs[m] || '' }))
    .filter(item => item.src && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(item.src));

  if (moodPool.length > 0) return moodPool;

  const defaultSrc = activeImgs.normal || '';
  return defaultSrc ? [{ key: 'mood_normal', src: defaultSrc }] : [];
}

function pickNextTickleImageSrc(useSpecial) {
  const pool = getTickleImagePool(useSpecial);
  if (pool.length === 0) return '';
  if (pool.length === 1) {
    lastTickleImageKey = pool[0].key;
    return pool[0].src;
  }
  const candidates = pool.filter(item => item.key !== lastTickleImageKey);
  const finalPool = candidates.length > 0 ? candidates : pool;
  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  lastTickleImageKey = picked.key;
  return picked.src;
}

// 顔ワイプ用プール（全着せ替え共通の顔ワイプ4枚 → フォールバック）
function getTickleFaceWipePool(isWeakOrMax = false) {
  const sharedImgs = getSharedTickleImagesMap();

  const faceRegistered = TICKLE_FACE_SLOTS
    .map(s => ({ key: s.key, src: sharedImgs[s.key] || '' }))
    .filter(item => item.src && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(item.src));

  if (faceRegistered.length > 0) {
    return faceRegistered;
  }

  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  const activeImgs = (typeof getCostumeImages === 'function' && activeCos)
    ? getCostumeImages(activeCos.id)
    : {};
  const merged = { ...activeImgs, ...sharedImgs };

  const fallbackKeys = isWeakOrMax
    ? ['tickle_1', 'love', 'cry', 'shy', 'panic', 'happy']
    : ['tickle_1', 'shy', 'panic', 'happy', 'love'];

  const fallbackPool = fallbackKeys
    .map(k => ({ key: `fb_${k}`, src: merged[k] || '' }))
    .filter(item => item.src && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(item.src));

  if (fallbackPool.length > 0) return fallbackPool;

  const normalSrc = activeImgs.normal || '';
  return normalSrc ? [{ key: 'fb_normal', src: normalSrc }] : [];
}

function pickNextTickleFaceWipeSrc(isWeakOrMax = false) {
  const pool = getTickleFaceWipePool(isWeakOrMax);
  if (pool.length === 0) return '';
  if (pool.length === 1) {
    lastTickleFaceKey = pool[0].key;
    return pool[0].src;
  }
  const candidates = pool.filter(item => item.key !== lastTickleFaceKey);
  const finalPool = candidates.length > 0 ? candidates : pool;
  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  lastTickleFaceKey = picked.key;
  return picked.src;
}

// タップで「アイコン（icon） → 小（normal） → 大（large） → 全画面（fullscreen）」の4段階切替
function cycleTickleFaceWipeSize() {
  if (tickleFaceWipeMode === 'icon') tickleFaceWipeMode = 'normal';
  else if (tickleFaceWipeMode === 'normal') tickleFaceWipeMode = 'large';
  else if (tickleFaceWipeMode === 'large') tickleFaceWipeMode = 'fullscreen';
  else tickleFaceWipeMode = 'icon';

  if (isTickleModeActive) {
    updateTickleFaceWipe(tickleLaughGauge >= 100, false, false);
  } else {
    updateNormalModeFaceWipe(normalWipeMoodKey, false);
  }
}

// ワイプのドラッグ移動＆タップ判定のセットアップ
function setupTickleFaceWipeDrag() {
  const wipe = document.getElementById('mashiroTickleFaceWipe');
  if (!wipe || tickleFaceWipeDragInitDone) return;
  tickleFaceWipeDragInitDone = true;

  wipe.removeAttribute('onclick');

  let isDragging = false;
  let moved = false;
  let startClientX = 0;
  let startClientY = 0;
  let originX = 0;
  let originY = 0;

  const clampPosition = (x, y) => {
    const parent = wipe.parentElement;
    if (!parent) return { x, y };
    const pRect = parent.getBoundingClientRect();
    const wRect = wipe.getBoundingClientRect();
    const maxX = Math.max(0, pRect.width - wRect.width);
    const maxY = Math.max(0, pRect.height - wRect.height);
    return {
      x: Math.max(0, Math.min(maxX, x)),
      y: Math.max(0, Math.min(maxY, y))
    };
  };

  const onStart = (cx, cy) => {
    isDragging = true;
    moved = false;
    startClientX = cx;
    startClientY = cy;
    originX = tickleFaceWipePos.x;
    originY = tickleFaceWipePos.y;
    wipe.style.transition = 'none';
  };

  const onMove = (cx, cy) => {
    if (!isDragging) return;
    const dx = cx - startClientX;
    const dy = cy - startClientY;
    if (Math.hypot(dx, dy) > 6) {
      moved = true;
    }
    if (moved && tickleFaceWipeMode !== 'fullscreen') {
      const next = clampPosition(originX + dx, originY + dy);
      tickleFaceWipePos = next;
      wipe.style.left = `${next.x}px`;
      wipe.style.top = `${next.y}px`;
    }
  };

  const onEnd = () => {
    if (!isDragging) return;
    isDragging = false;
    wipe.style.transition = 'all 0.2s ease';
    if (!moved) {
      cycleTickleFaceWipeSize();
    }
  };

  wipe.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      e.stopPropagation();
      onStart(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });

  wipe.addEventListener('touchmove', (e) => {
    if (isDragging && e.touches.length === 1) {
      e.preventDefault();
      e.stopPropagation();
      onMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  wipe.addEventListener('touchend', (e) => {
    e.stopPropagation();
    onEnd();
  });

  wipe.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onStart(e.clientX, e.clientY);
    const handleMouseMove = (mv) => onMove(mv.clientX, mv.clientY);
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      onEnd();
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  });
}

// 共通のワイプ描画ヘルパー（アイコン・小・大・全画面）
function renderFaceWipeContent(src, isHighlight, triggerShake, badgeLabelOverride = null) {
  const wipe = document.getElementById('mashiroTickleFaceWipe');
  if (!wipe) return;
  setupTickleFaceWipeDrag();

  if (!src) {
    wipe.style.display = 'none';
    return;
  }

  wipe.style.display = 'block';
  wipe.style.touchAction = 'none';
  wipe.style.zIndex = '10';
  const borderCol = isHighlight ? '#ec4899' : 'rgba(255,126,179,0.95)';
  wipe.style.borderColor = borderCol;

  if (tickleFaceWipeMode === 'icon') {
    wipe.style.left = `${tickleFaceWipePos.x}px`;
    wipe.style.top = `${tickleFaceWipePos.y}px`;
    wipe.style.right = 'auto';
    wipe.style.bottom = 'auto';
    wipe.style.width = 'auto';
    wipe.style.height = 'auto';
    wipe.style.padding = '7px 12px';
    wipe.style.borderRadius = '999px';
    wipe.style.background = isTickleModeActive ? 'rgba(236,72,153,0.92)' : 'rgba(242,68,139,0.9)';
    wipe.innerHTML = `<span style="font-size:11.5px;font-weight:800;color:#fff;white-space:nowrap;">😊 顔ワイプ（タップで小）</span>`;
    return;
  }

  wipe.style.background = 'rgba(15,23,42,0.8)';

  if (tickleFaceWipeMode === 'normal') {
    wipe.style.left = `${tickleFaceWipePos.x}px`;
    wipe.style.top = `${tickleFaceWipePos.y}px`;
    wipe.style.width = '128px';
    wipe.style.height = '128px';
    wipe.style.padding = '0';
    wipe.style.borderRadius = '50%';
    const badgeText = badgeLabelOverride || (isHighlight ? '💥小(タップで大)' : '😊小(タップで大)');
    wipe.innerHTML = `
      <img src="${src}" alt="顔アップ" style="width:100%;height:100%;object-fit:cover;object-position:center 15%;display:block;border-radius:50%;">
      <div style="position:absolute;bottom:0;left:0;right:0;background:linear-gradient(transparent,rgba(15,23,42,0.86));color:#fff;font-size:9px;font-weight:800;text-align:center;padding:8px 4px 4px 4px;letter-spacing:0.01em;">
        ${badgeText}
      </div>
    `;
  } else if (tickleFaceWipeMode === 'large') {
    wipe.style.left = `${tickleFaceWipePos.x}px`;
    wipe.style.top = `${tickleFaceWipePos.y}px`;
    wipe.style.width = '164px';
    wipe.style.height = '164px';
    wipe.style.padding = '0';
    wipe.style.borderRadius = '50%';
    const badgeText = badgeLabelOverride || (isHighlight ? '💥大(タップで全画面)' : '🔍大(タップで全画面)');
    wipe.innerHTML = `
      <img src="${src}" alt="顔アップ" style="width:100%;height:100%;object-fit:cover;object-position:center 15%;display:block;border-radius:50%;">
      <div style="position:absolute;bottom:0;left:0;right:0;background:linear-gradient(transparent,rgba(15,23,42,0.86));color:#fff;font-size:9px;font-weight:800;text-align:center;padding:8px 4px 5px 4px;letter-spacing:0.01em;">
        ${badgeText}
      </div>
    `;
  } else {
    wipe.style.left = '6px';
    wipe.style.top = '6px';
    wipe.style.width = 'calc(100% - 12px)';
    wipe.style.height = 'calc(100% - 12px)';
    wipe.style.padding = '0';
    wipe.style.borderRadius = '18px';
    wipe.innerHTML = `
      <img src="${src}" alt="顔アップ全画面" style="width:100%;height:100%;object-fit:contain;background:rgba(15,23,42,0.94);display:block;border-radius:15px;">
      <div style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.84);color:#fff;font-size:10.5px;font-weight:800;padding:4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.3);white-space:nowrap;">
        ⛶ 全画面（タップでアイコンへ）
      </div>
    `;
  }

  if (triggerShake && tickleFaceWipeMode !== 'fullscreen' && tickleFaceWipeMode !== 'icon') {
    wipe.animate(
      [
        { transform: 'translateX(0) scale(1)' },
        { transform: 'translateX(-4px) scale(1.04)' },
        { transform: 'translateX(4px) scale(1.04)' },
        { transform: 'translateX(-3px) scale(1.02)' },
        { transform: 'translateX(0) scale(1)' }
      ],
      { duration: 240, easing: 'ease-out' }
    );
  }
}

// ノーマルモード用顔ワイプ更新
function updateNormalModeFaceWipe(moodKey = 'normal', triggerShake = false) {
  if (isTickleModeActive) return;
  normalWipeMoodKey = moodKey || 'normal';
  const src = typeof getNormalWipeImageSrc === 'function'
    ? getNormalWipeImageSrc(normalWipeMoodKey)
    : '';
  const moodLabel = (typeof MOOD_META !== 'undefined' && MOOD_META[normalWipeMoodKey])
    ? MOOD_META[normalWipeMoodKey].label
    : '';
  renderFaceWipeContent(src, normalWipeMoodKey === 'shy' || normalWipeMoodKey === 'love', triggerShake, moodLabel);
}

// くすぐりモード用顔ワイプ更新（ゲージMAX100%時のみ出現）
function updateTickleFaceWipe(isHighlight = false, triggerShake = false, pickNewFace = true) {
  const wipe = document.getElementById('mashiroTickleFaceWipe');
  if (!wipe) return;

  if (!isTickleModeActive || tickleLaughGauge < 100) {
    wipe.style.display = 'none';
    return;
  }

  let src = '';
  if (!pickNewFace && lastTickleFaceKey) {
    const pool = getTickleFaceWipePool(isHighlight);
    const found = pool.find(item => item.key === lastTickleFaceKey);
    src = found ? found.src : pickNextTickleFaceWipeSrc(isHighlight);
  } else {
    src = pickNextTickleFaceWipeSrc(isHighlight);
  }

  renderFaceWipeContent(src, isHighlight, triggerShake, null);
}

// =========================================================
// 6. 2次元（縦×横）座標から11部位を判定
// =========================================================
function detectTickleZoneFromCoords(relX, relY) {
  const x = Math.max(0, Math.min(1, Number(relX) || 0.5));
  const y = Math.max(0, Math.min(1, Number(relY) || 0.4));
  const isSide = (x <= 0.34 || x >= 0.66);

  if (y < 0.23) {
    return isSide ? 'ear' : 'neck';
  }
  if (y < 0.39) {
    return isSide ? 'armpit' : 'chest';
  }
  if (y < 0.51) {
    return isSide ? 'side' : 'stomach';
  }
  if (y < 0.62) {
    return isSide ? 'butt' : 'navel';
  }
  if (y < 0.84) {
    return isSide ? 'thigh' : 'crotch';
  }
  return 'foot';
}

// =========================================================
// 7. UI操作：モード切替・道具切替・状態切替（ローション／拘束）・左右部位ボタン・ゲージ更新
// =========================================================
function toggleTickleMode(forceState = null) {
  const nextState = forceState !== null ? Boolean(forceState) : !isTickleModeActive;
  isTickleModeActive = nextState;

  const toggleBtn = document.getElementById('zoomTickleToggleBtn');
  const panel = document.getElementById('mashiroTickleControlPanel');
  const sideZones = document.getElementById('mashiroTickleSideZones');
  const leftZones = document.getElementById('mashiroTickleLeftZones');
  const moodBar = document.getElementById('mashiroZoomMoodBar');
  const bottomBar = document.querySelector('.mashiro-zoom-bar');
  const zoomImg = document.getElementById('mashiroZoomImg');
  const zoneTag = document.getElementById('mashiroZoomZoneTag');
  const speechText = document.getElementById('mashiroZoomSpeechText');
  const zoomInput = document.getElementById('mashiroZoomChatInput');

  if (isTickleModeActive) {
    resetTickleSessionState();
    if (toggleBtn) {
      toggleBtn.textContent = '🪶 くすぐり：ON';
      toggleBtn.style.background = 'var(--pink-500)';
      toggleBtn.style.color = '#fff';
      toggleBtn.style.borderColor = 'var(--pink-500)';
    }
    if (panel) panel.style.display = 'flex';
    if (sideZones) sideZones.style.display = 'flex';
    if (leftZones) leftZones.style.display = 'flex';
    if (moodBar) moodBar.style.display = 'none';
    if (bottomBar) bottomBar.style.display = 'none';
    if (zoomInput) zoomInput.placeholder = 'くすぐり中のマシロに話しかける・さらにイジめる…';
    renderTickleControlPanel();
    updateTickleFaceWipe(false, false, false);

    const nextSrc = pickNextTickleImageSrc(false);
    if (zoomImg && nextSrc) zoomImg.src = nextSrc;

    if (zoneTag) zoneTag.textContent = '🪶 くすぐりモード発動中！';
    if (speechText) {
      speechText.textContent = 'ひゃっ、くすぐりモード！？ 今日の弱点だけは絶対に見つけないでよぉ〜っ😆💦';
    }
  } else {
    isLotionActive = false;
    isRestrainedActive = false;
    if (toggleBtn) {
      toggleBtn.textContent = '🪶 くすぐり：OFF';
      toggleBtn.style.background = '';
      toggleBtn.style.color = '';
      toggleBtn.style.borderColor = '';
    }
    if (panel) panel.style.display = 'none';
    if (sideZones) sideZones.style.display = 'none';
    if (leftZones) leftZones.style.display = 'none';
    if (moodBar) moodBar.style.display = '';
    if (bottomBar) bottomBar.style.display = '';
    if (zoomInput) zoomInput.placeholder = 'マシロに甘く話しかける・ちょっかいを出す…';

    resetNormalWipeState();
    updateNormalModeFaceWipe(typeof currentMood !== 'undefined' ? currentMood : 'normal', false);

    if (zoomImg && typeof getActiveMoodImageSrc === 'function') {
      const normalSrc = getActiveMoodImageSrc(typeof currentMood !== 'undefined' ? currentMood : 'normal');
      if (normalSrc) zoomImg.src = normalSrc;
    }
    if (zoneTag) zoneTag.textContent = '💖 おさわりモード';
    if (speechText) {
      speechText.textContent = 'ふぅ〜っ、くすぐり終了だねっ♡ またゆっくり甘いおしゃべりしよっ…？💕';
    }
  }
}

function setTickleTool(toolKey) {
  if (!TICKLE_TOOLS[toolKey]) return;
  currentTickleTool = toolKey;
  renderTickleControlPanel();
  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    if (toolKey === 'feather') {
      speechText.textContent = 'うわっ、羽根ぼうき持ち出したの！？ サワサワするの反則だよぉ〜っ🪶💦';
    } else if (toolKey === 'vibe') {
      speechText.textContent = 'ひゃっ！？ ブルブル震えるやつはダメだってばぁ〜っ！！📳💦';
    } else {
      speechText.textContent = '指でコチョコチョだねっ…？ 負けないんだからぁ〜っ👆😆';
    }
  }
}

// 🧴 ぬるぬるローション状態の切り替え（拘束状態と重複可能）
function toggleTickleLotion() {
  isLotionActive = !isLotionActive;
  renderTickleControlPanel();
  if (isLotionActive && typeof addMashiroShyLevel === 'function') {
    addMashiroShyLevel(6);
  }
  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    if (isLotionActive) {
      speechText.textContent = isRestrainedActive
        ? 'ひゃああっ！？ 拘束されたままぬるぬるローション塗るなんて反則すぎるよぉ〜っ🧴⛓️💦'
        : 'うわわっ、ローションで体中ぬるぬるになっちゃったぁ…！ これ絶対いつもよりくすぐったいやつじゃんっ🧴😳💦';
    } else {
      speechText.textContent = 'ふぅ…ローション拭き取ってくれてありがとうっ♡ ぬるぬるしてドキドキしちゃったよぉ…💕';
    }
  }
}

// ⛓️ がっちり拘束状態の切り替え（ローション状態と重複可能）
function toggleTickleRestraint() {
  isRestrainedActive = !isRestrainedActive;
  renderTickleControlPanel();
  if (isRestrainedActive && typeof addMashiroShyLevel === 'function') {
    addMashiroShyLevel(8);
  }
  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    if (isRestrainedActive) {
      speechText.textContent = isLotionActive
        ? 'きゃあぁっ！？ ぬるぬるな上に拘束具でがっちり固定されたら、もう逃げ場ゼロじゃんっ⛓️🧴💦'
        : 'ひゃっ！？ 拘束具で手足がっちりで動けないぃ〜っ！！ これでくすぐられたらガードできないよぉ〜っ⛓️😆💦';
    } else {
      speechText.textContent = 'ぷはぁ〜っ、拘束外れたぁ…！ 動けないとすごくドキドキしちゃうんだからぁ…♡';
    }
  }
}

function getTickleActiveStateLabel() {
  if (isLotionActive && isRestrainedActive) return 'ローションぬるぬる＋がっちり拘束中';
  if (isLotionActive) return 'ローションぬるぬる状態';
  if (isRestrainedActive) return 'がっちり拘束状態';
  return '';
}

function calmDownTickleGauge() {
  tickleLaughGauge = 0;
  tickleComboCount = 0;
  isLotionActive = false;
  isRestrainedActive = false;
  lastTickleImageKey = '';
  lastTickleFaceKey = '';
  tickleFaceWipeMode = 'icon';
  renderTickleControlPanel();
  updateTickleFaceWipe(false, false, false);

  if (isTickleModeActive) {
    const zoomImg = document.getElementById('mashiroZoomImg');
    const nextSrc = pickNextTickleImageSrc(false);
    if (zoomImg && nextSrc) zoomImg.src = nextSrc;
  }
}

function renderTickleControlPanel() {
  const panel = document.getElementById('mashiroTickleControlPanel');
  const sideZones = document.getElementById('mashiroTickleSideZones');
  const leftZones = document.getElementById('mashiroTickleLeftZones');
  const isMax = tickleLaughGauge >= 100;
  const gaugeColor = isMax ? '#ec4899' : (tickleLaughGauge >= 70 ? '#f59e0b' : '#10b981');
  const weakKey = getTodayTickleWeakZone();

  if (panel) {
    const toolsHtml = Object.values(TICKLE_TOOLS).map(t => `
      <button type="button"
        class="mood-exact-btn ${currentTickleTool === t.key ? 'active' : ''}"
        style="padding:2px 8px;font-size:10.5px;"
        onclick="event.stopPropagation(); setTickleTool('${t.key}')">
        ${t.label}
      </button>
    `).join('');

    const lotionStyle = isLotionActive
      ? 'background:#0284c7;color:#fff;border-color:#7dd3fc;box-shadow:0 0 8px rgba(56,189,248,0.6);'
      : 'background:rgba(255,255,255,0.12);color:#e2e8f0;border-color:rgba(255,255,255,0.28);';

    const restraintStyle = isRestrainedActive
      ? 'background:#dc2626;color:#fff;border-color:#fca5a5;box-shadow:0 0 8px rgba(248,113,113,0.6);'
      : 'background:rgba(255,255,255,0.12);color:#e2e8f0;border-color:rgba(255,255,255,0.28);';

    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;width:100%;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:4px;">
          ${toolsHtml}
        </div>
        <div style="display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:800;color:#fff;">
          ${tickleComboCount >= 2 ? `<span style="background:#f59e0b;color:#fff;padding:1px 6px;border-radius:99px;">🔥${tickleComboCount}連</span>` : ''}
          <span>${isMax ? '💥MAX!' : `😂${tickleLaughGauge}%`}</span>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;width:100%;margin:1px 0;">
        <button type="button"
          style="flex:1;padding:3px 7px;border-radius:999px;border:1.5px solid;font-size:10.5px;font-weight:800;cursor:pointer;transition:all 0.15s;${lotionStyle}"
          onclick="event.stopPropagation(); toggleTickleLotion()">
          🧴 ローション：${isLotionActive ? 'ON（ぬるぬる）' : 'OFF'}
        </button>
        <button type="button"
          style="flex:1;padding:3px 7px;border-radius:999px;border:1.5px solid;font-size:10.5px;font-weight:800;cursor:pointer;transition:all 0.15s;${restraintStyle}"
          onclick="event.stopPropagation(); toggleTickleRestraint()">
          ⛓️ がっちり拘束：${isRestrainedActive ? 'ON（固定中）' : 'OFF'}
        </button>
      </div>
      <div style="width:100%;height:5px;background:rgba(255,255,255,0.22);border-radius:99px;overflow:hidden;">
        <div style="width:${tickleLaughGauge}%;height:100%;background:${gaugeColor};transition:width 0.2s ease;"></div>
      </div>
    `;
  }

  const renderZoneBtnHtml = (z) => {
    const isDiscoveredWeak = todayWeakZoneDiscovered && z.key === weakKey;
    const bg = isDiscoveredWeak ? 'rgba(236,72,153,0.92)' : 'rgba(15,23,42,0.72)';
    const border = isDiscoveredWeak ? '#fbcfe8' : 'rgba(255,255,255,0.35)';
    return `
      <button type="button"
        style="display:flex;align-items:center;justify-content:center;gap:3px;padding:5px 8px;border-radius:999px;border:1.5px solid ${border};background:${bg};color:#fff;font-size:10.5px;font-weight:800;backdrop-filter:blur(4px);box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;white-space:nowrap;"
        onclick="event.stopPropagation(); triggerTickleByZone('${z.key}')">
        <span>${isDiscoveredWeak ? '💥' : z.icon}</span><span>${z.label}</span>
      </button>
    `;
  };

  if (leftZones) {
    leftZones.style.display = isTickleModeActive ? 'flex' : 'none';
    leftZones.style.flexDirection = 'column';
    leftZones.style.top = '61%';
    leftZones.style.gap = '11px';
    leftZones.style.zIndex = '25';
    leftZones.innerHTML = TICKLE_ZONES.slice(0, 5).map(renderZoneBtnHtml).join('');
  }

  if (sideZones) {
    sideZones.style.display = isTickleModeActive ? 'flex' : 'none';
    sideZones.style.flexDirection = 'column';
    sideZones.style.top = '52%';
    sideZones.style.gap = '11px';
    sideZones.style.zIndex = '25';
    sideZones.innerHTML = TICKLE_ZONES.slice(5).map(renderZoneBtnHtml).join('');
  }
}

// =========================================================
// 8. くすぐり実行コア処理（部位ボタン・画像タップ共通 → 自動チャット＋AI返答）
// =========================================================
function buildTickleActionChatLabel(zoneMeta, tool) {
  const stateLabel = getTickleActiveStateLabel();
  const prefix = stateLabel ? `【${stateLabel}】` : '';
  if (tool.key === 'feather') {
    return `${prefix}（羽根で「${zoneMeta.label}」をサワサワくすぐる🪶）`;
  }
  if (tool.key === 'vibe') {
    return `${prefix}（ブルブルで「${zoneMeta.label}」をくすぐる📳）`;
  }
  return `${prefix}（指で「${zoneMeta.label}」をこちょこちょくすぐる👆）`;
}

function executeTickleAction(zoneKey, clientX = null, clientY = null) {
  const zoomImg = document.getElementById('mashiroZoomImg');
  const stage = document.getElementById('mashiroZoomStage');
  if (!zoomImg || !stage) return;

  const zoneMeta = TICKLE_ZONES.find(z => z.key === zoneKey) || TICKLE_ZONES[2];
  const pack = TICKLE_REACTIONS[zoneKey] || TICKLE_REACTIONS.chest;
  const tool = TICKLE_TOOLS[currentTickleTool] || TICKLE_TOOLS.finger;
  const weakKey = getTodayTickleWeakZone();

  const isWeakHit = (zoneKey === weakKey);
  const isAdjacentHit = !isWeakHit && (TICKLE_ADJACENT_ZONES[weakKey] || []).includes(zoneKey);

  if (isWeakHit) {
    todayWeakZoneDiscovered = true;
  }

  // コンボ判定（3秒以内の連続入力）
  const now = Date.now();
  if (now - lastTickleTapTs <= 3000) {
    tickleComboCount += 1;
  } else {
    tickleComboCount = 1;
  }
  lastTickleTapTs = now;

  // 笑い我慢ゲージ加算（ローション1.35倍 × 拘束1.3倍 の重複相乗効果）
  const wasMaxBefore = tickleLaughGauge >= 100;
  const baseGain = isWeakHit ? 24 : (isAdjacentHit ? 12 : 8);
  const comboBonus = Math.min(10, Math.floor(tickleComboCount / 3) * 2);
  const lotionMul = isLotionActive ? 1.35 : 1.0;
  const restraintMul = isRestrainedActive ? 1.3 : 1.0;
  const totalGain = Math.round((baseGain + comboBonus) * tool.gaugeMul * lotionMul * restraintMul);
  tickleLaughGauge = Math.min(100, tickleLaughGauge + totalGain);
  const isMaxNow = tickleLaughGauge >= 100;

  if (isMaxNow && !wasMaxBefore) {
    tickleFaceWipeMode = 'icon';
  }

  // 羞恥心（照れ度）も状態に応じて連動上昇
  if (typeof addMashiroShyLevel === 'function') {
    const stateShyBonus = (isLotionActive ? 3 : 0) + (isRestrainedActive ? 4 : 0);
    const shyGain = (isWeakHit ? (tool.shyDelta + 8) : tool.shyDelta) + stateShyBonus;
    addMashiroShyLevel(shyGain);
  }

  // フォールバック用スリムセリフ抽選
  let fallbackLine = '';
  if (isMaxNow && (!wasMaxBefore || Math.random() < 0.65)) {
    const spPool = TICKLE_MAX_SPECIAL_LINES.filter(l => l !== lastTickleLine);
    const pool = spPool.length > 0 ? spPool : TICKLE_MAX_SPECIAL_LINES;
    fallbackLine = pool[Math.floor(Math.random() * pool.length)];
  } else {
    const rawLines = isWeakHit ? pack.weakLines : pack.normalLines;
    const candidates = rawLines.filter(l => l !== lastTickleLine);
    const pool = candidates.length > 0 ? candidates : rawLines;
    fallbackLine = pool[Math.floor(Math.random() * pool.length)];

    if (isLotionActive && isRestrainedActive) {
      const bAdd = TICKLE_STATE_ADDONS.both[Math.floor(Math.random() * TICKLE_STATE_ADDONS.both.length)];
      fallbackLine = `${fallbackLine}\n${bAdd}`;
    } else if (isLotionActive) {
      const lAdd = TICKLE_STATE_ADDONS.lotion[Math.floor(Math.random() * TICKLE_STATE_ADDONS.lotion.length)];
      fallbackLine = `${fallbackLine}\n${lAdd}`;
    } else if (isRestrainedActive) {
      const rAdd = TICKLE_STATE_ADDONS.restraint[Math.floor(Math.random() * TICKLE_STATE_ADDONS.restraint.length)];
      fallbackLine = `${fallbackLine}\n${rAdd}`;
    } else if (!isWeakHit && isAdjacentHit && Math.random() < 0.65) {
      const hint = TICKLE_ADJACENT_HINTS[Math.floor(Math.random() * TICKLE_ADJACENT_HINTS.length)];
      fallbackLine = `${fallbackLine}\n${hint}`;
    }
  }
  lastTickleLine = fallbackLine;

  // 画像切り替え
  const nextSrc = pickNextTickleImageSrc(isMaxNow);
  if (nextSrc) {
    zoomImg.src = nextSrc;
  }

  updateTickleFaceWipe(isWeakHit || isMaxNow, true, isMaxNow);

  // バッジ更新
  const zoneTag = document.getElementById('mashiroZoomZoneTag');
  if (zoneTag) {
    const stateBadges = `${isLotionActive ? '🧴' : ''}${isRestrainedActive ? '⛓️' : ''}`;
    const badgePrefix = stateBadges ? `${stateBadges} ` : '';
    if (isMaxNow) {
      zoneTag.textContent = `${badgePrefix}💥 限界ギブアップ！｜${zoneMeta.fullLabel}`;
    } else if (isWeakHit) {
      zoneTag.textContent = `${badgePrefix}💥 今日の弱点ヒット！｜${zoneMeta.fullLabel}`;
    } else {
      zoneTag.textContent = `${badgePrefix}${tool.icon} ${zoneMeta.fullLabel}`;
    }
  }

  renderTickleControlPanel();

  // チャットへ自動送信＋AI返答
  const targetMood = isMaxNow ? 'love' : (isWeakHit ? 'shy' : 'happy');
  const actionChatText = buildTickleActionChatLabel(zoneMeta, tool);
  if (typeof sendTickleActionToAi === 'function') {
    sendTickleActionToAi({
      actionText: actionChatText,
      zoneLabel: zoneMeta.fullLabel,
      toolLabel: tool.label,
      isLotionActive,
      isRestrainedActive,
      stateLabel: getTickleActiveStateLabel(),
      isWeakHit,
      isAdjacentHit,
      isMaxNow,
      fallbackMood: targetMood,
      fallbackLine
    });
  } else {
    const speechText = document.getElementById('mashiroZoomSpeechText');
    if (speechText) speechText.textContent = fallbackLine;
    if (typeof setMashiroMoodAndSpeech === 'function') {
      setMashiroMoodAndSpeech(targetMood, fallbackLine);
    }
  }

  // 揺れアニメーション
  stage.classList.remove('shake');
  void stage.offsetWidth;
  stage.classList.add('shake');
  if (isWeakHit || isMaxNow) {
    setTimeout(() => {
      stage.classList.remove('shake');
      void stage.offsetWidth;
      stage.classList.add('shake');
    }, 220);
  }

  // 浮遊絵文字エフェクト（道具 ＋ 状態アイコン ＋ ハート）
  const rect = zoomImg.getBoundingClientRect();
  const fx = clientX !== null ? clientX : (rect.left + rect.width * 0.5);
  const fy = clientY !== null ? clientY : (rect.top + rect.height * 0.45);
  if (typeof spawnZoomFloatingEmoji === 'function') {
    const heart = tool.heartIcons[Math.floor(Math.random() * tool.heartIcons.length)];
    const burstIcons = [tool.icon, heart];
    if (isLotionActive) burstIcons.push('🧴', '💧');
    if (isRestrainedActive) burstIcons.push('⛓️');
    if (isWeakHit || isMaxNow) burstIcons.push('💥', '💖');

    burstIcons.forEach((em, i) => {
      const ox = (i - (burstIcons.length - 1) / 2) * 24 + (Math.random() * 10 - 5);
      const oy = (Math.random() * 20 - 10);
      setTimeout(() => spawnZoomFloatingEmoji(fx + ox, fy + oy, em), i * 55);
    });
  }
}

// 画像上の座標タップから呼び出される入口
function triggerTickleFromTap(clientX, clientY) {
  const zoomImg = document.getElementById('mashiroZoomImg');
  if (!zoomImg) return;
  const rect = zoomImg.getBoundingClientRect();
  const relX = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  const relY = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.4;
  const zoneKey = detectTickleZoneFromCoords(relX, relY);
  executeTickleAction(zoneKey, clientX, clientY);
}

// 部位ボタンから直接呼び出される入口
function triggerTickleByZone(zoneKey) {
  executeTickleAction(zoneKey, null, null);
}