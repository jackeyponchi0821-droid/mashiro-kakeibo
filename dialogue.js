let mashiroChatHistory = [];
let lastMashiroSpokenText = '';
let isMashiroAiRequesting = false;

const MASHIRO_DIALOGUE_VERSION = 'v3.4-tickle-auto-chat-ai';
const MASHIRO_API_KEY_STORAGE = 'mashiro_gemini_api_key'; // legacy only
const MASHIRO_PROXY_URL_STORAGE = 'mashiro_ai_proxy_url';
const MASHIRO_PROVIDER_STORAGE = 'mashiro_ai_provider';
const MASHIRO_CLIENT_TOKEN_STORAGE = 'mashiro_ai_client_token';
const MASHIRO_SHY_STORAGE = 'mashiro_shy_level_state';

// =========================================================
// 💓 羞恥心（照れ度）内部パラメータ管理（0〜100・永続保存＆自然回復）
// =========================================================

let mashiroShyValue = 0;

function loadMashiroShyState() {
  try {
    const raw = localStorage.getItem(MASHIRO_SHY_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      const savedVal = Number(parsed.value) || 0;
      const savedAt = Number(parsed.updatedAt) || Date.now();
      const elapsedMinutes = Math.max(0, Math.floor((Date.now() - savedAt) / 60000));
      const baseFloor = getCostumeShyBaseFloor();
      mashiroShyValue = Math.max(baseFloor, Math.min(100, savedVal - elapsedMinutes * 3));
      saveMashiroShyState();
      return;
    }
  } catch (e) {}
  mashiroShyValue = getCostumeShyBaseFloor();
}

function saveMashiroShyState() {
  try {
    localStorage.setItem(MASHIRO_SHY_STORAGE, JSON.stringify({
      value: Math.round(mashiroShyValue),
      updatedAt: Date.now()
    }));
  } catch (e) {}
}

function getCostumeShyBaseFloor() {
  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  if (!activeCos) return 0;
  return Math.max(0, Math.min(100, Number(activeCos.shyBonus) || 0));
}

function getMashiroShyLevel() {
  loadMashiroShyState();
  return Math.round(mashiroShyValue);
}

function getMashiroShyStage(val = getMashiroShyLevel()) {
  if (val >= 80) return 'limit';   // 80〜100: 限界羞恥
  if (val >= 55) return 'blush';   // 55〜79 : 赤面ドキドキ
  if (val >= 25) return 'shy';     // 25〜54 : 少し照れ
  return 'normal';                 // 0〜24  : 平常
}

function getMashiroShyStageLabel(val = getMashiroShyLevel()) {
  if (val >= 80) return `😳 限界照れ ${val}%`;
  if (val >= 55) return `💗 赤面 ${val}%`;
  if (val >= 25) return `💓 照れ度 ${val}%`;
  return `💓 照れ度 ${val}%`;
}

const LIMIT_SHY_MOODS = ['shy', 'love', 'cry', 'worried'];

function pickLimitShyMood() {
  return LIMIT_SHY_MOODS[Math.floor(Math.random() * LIMIT_SHY_MOODS.length)];
}

function addMashiroShyLevel(delta) {
  loadMashiroShyState();
  const baseFloor = getCostumeShyBaseFloor();
  const multiplier = delta > 0 ? (1 + baseFloor / 100) : 1;
  const adjustedDelta = delta > 0 ? Math.round(delta * multiplier) : delta;
  mashiroShyValue = Math.max(baseFloor, Math.min(100, mashiroShyValue + adjustedDelta));
  saveMashiroShyState();
  updateMashiroShyBadges();
  return Math.round(mashiroShyValue);
}

function resetMashiroShyToCostumeBase() {
  const baseFloor = getCostumeShyBaseFloor();
  mashiroShyValue = baseFloor;
  saveMashiroShyState();
  updateMashiroShyBadges();
  return Math.round(mashiroShyValue);
}

function updateMashiroShyBadges() {
  const val = Math.round(mashiroShyValue);
  const label = getMashiroShyStageLabel(val);
  const headerBadge = document.getElementById('mashiroShyBadge');
  if (headerBadge) {
    headerBadge.textContent = label;
  }
  const zoomTag = document.getElementById('mashiroZoomShyTag');
  if (zoomTag) {
    zoomTag.textContent = label;
  }
}

setInterval(() => {
  getMashiroShyLevel();
  updateMashiroShyBadges();
}, 60000);

// =========================================================
// ★★★★★★★★ ここからカスタムセリフ追加エリア ★★★★★★★★
// 以下の配列の中に、1行ずつ 'セリフ内容', を追加すると自動で反映されます！
// =========================================================

// ① 通常の会話・おしゃべりボタン用の羞恥心レベル別セリフ（4段階）
const SHY_STAGE_LINES = {
  // 【段階1：平常（照れ度 0〜24%）】
  normal: [
    'えへへ、だいきくんと一緒だと心がぽかぽかして落ち着くなぁ♡',
    '今日もだいきくんのそばにいられて、ボクすっごく幸せだよっ♪'
    // ↑ ここに '平常時のセリフ', を追加できます
  ],
  // 【段階2：少し照れ（照れ度 25〜54%）】
  shy: [
    'ふにゃっ…♡ ちょっとドキドキしてきちゃったかも…だいきくんのせいだからねっ😳💕',
    'も、もうっ…そんなに優しくされたら、顔が熱くなっちゃうよぉ…♡'
    // ↑ ここに '少し照れ時のセリフ', を追加できます
  ],
  // 【段階3：赤面ドキドキ（照れ度 55〜79%）】
  blush: [
    'あぅっ…😳💗 心臓がバクバクして、だいきくんに聞こえちゃいそうだよぉ…♡',
    'うぅ…顔が真っ赤になっちゃったじゃんっ…！もう、だいきくんのいじわるぅ…💕',
    'も、もうっ…そんなに焦らさないで、いっそだいきくんの好きにしてよぉ…♡💦'
    // ↑ ここに '赤面時のセリフ', を追加できます
  ],
  // 【段階4：限界羞恥（照れ度 80〜100%）】
  limit: [
    'ひゃあぁっ…！も、もうダメだよぉ、頭が真っ白になって溶けちゃいそう…💖💦',
    'うぅぅ…恥ずかしすぎて顔が見られないよぉ…だいきくんの責任なんだからねっ…💗',
    'はぁ、はぁ…♡ だいきくんに触れられてるだけで、体中がぽかぽかして濡れちゃいそう…💗',
    'んっ…♡ そんなに熱い瞳で見つめながらほっぺ撫でられたら、今すぐキスをおねだりしちゃうよぉ…💖'
    // ↑ ここに '限界照れ時のセリフ', を追加できます
  ]
};

// ② 全身ズーム中の部位別リアクション（部位 × 羞恥度4段階ごとに独立して選択されます）
const ZOOM_PRANK_REACTIONS = {
  // ★ 頭（head）の羞恥度別セリフ ★
  head: {
    tag: '🎀 頭なでなで・おでこツン',
    moods: ['proud', 'happy'],
    icon: '✨',
    linesByStage: {
      // 【頭：平常（照れ度 0〜24%）】
      normal: [
        'ふにゃっ…頭なでなで、すっごく落ち着くよぉ…♡ もっと撫でてほしいなっ♪',
        'わっ、おでこツンってしたでしょ〜っ♪ もう、だいきくんったら子供扱いしてぇ♡',
        'えへへ、だいきくんの手ってあったかいね…♡ ずっとこうしていたいなっ♪',
        'なでなで嬉しいっ♡ 今日の家計簿もバッチリ頑張れそうだよぉ〜！',
        'ん〜…髪の毛サラサラでしょ？ だいきくんに撫でられるために綺麗に整えてたんだっ♡',
        'あっ、ツンツンって連続でしないでよぉ〜っ♪ くすぐったくて笑っちゃうじゃんっ😆'
        // ↑ ここに '頭（平常時）のセリフ', を追加できます
      ],
      // 【頭：少し照れ（照れ度 25〜54%）】
      shy: [
        'ふふっ、だいきくんに頭なでられると、なんだか世界一の幸せ者になった気分だよっ♡',
        'もうっ、おでこ光っちゃうから撫ですぎ注意だよ〜っ♪ でも嬉しいっ♡',
        'んふふ…もっとよしよしして？ だいきくんに甘えるの大好きなのっ♪',
        '髪の毛ぐしゃぐしゃになっちゃうよぉ〜っ♡ でもだいきくんなら何しても許しちゃう♪'
        // ↑ ここに '頭（少し照れ時）のセリフ', を追加できます
      ],
      // 【頭：赤面ドキドキ（照れ度 55〜79%）】
      blush: [
        'ふにゃっ…♡ 髪をかき分けながらうなじに触れられるの、なんだかすごくえっちな気分になっちゃう…💕'
        // ↑ ここに '頭（赤面時）のセリフ', を追加できます
      ],
      // 【頭：限界羞恥（照れ度 80〜100%）】
      limit: [
        'んっ…♡ 頭を優しく押さえつけられたら、だいきくんに全部委ねたくなっちゃうじゃん…💖'
        // ↑ ここに '頭（限界照れ時）のセリフ', を追加できます
      ]
    }
  },

  // ★ 顔（face）の羞恥度別セリフ ★
  face: {
    tag: '💖 ほっぺツンツン・ちゅっ',
    moods: ['shy', 'love'],
    icon: '💖',
    linesByStage: {
      // 【顔：平常（照れ度 0〜24%）】
      normal: [
        'ひゃあっ！？ ほっぺぷにぷにしないでよぉ〜っ 変な顔になっちゃうってばぁ！',
        'もうっ、ほっぺツンツンして楽しいの〜？ お返しにボクからもツンってしちゃうぞっ♪',
        'えへへ、ほっぺ柔らかい？ だいきくんに触られるととろけちゃいそうだよぉ…♡',
        'お鼻ツンってしたでしょ〜っ！ びっくりして目がぱちくりしちゃったよぉ',
        'もーっ、だいきくんの指、すっごく優しいんだから…♡ ずっと触っててもいいよ？💕'
        // ↑ ここに '顔（平常時）のセリフ', を追加できます
      ],
      // 【顔：少し照れ（照れ度 25〜54%）】
      shy: [
        'んっ…不意打ちのちゅーは反則だよぉ…💖 顔が真っ赤になっちゃう…♡',
        '近くで見つめられると…なんだかすごくドキドキしちゃうねっ♡',
        'わわっ、連続でツンツン攻撃だ〜っ💕 もうっ、だいきくんのいじわるっ！',
        'んちゅっ…♡ えへへ、拡大してるからいつもより距離が近くて照れちゃうねっ💖',
        'ふにゃぁ…お顔ばっかり触られたら、ボクもうだいきくんにメロメロになっちゃう…♡'
        // ↑ ここに '顔（少し照れ時）のセリフ', を追加できます
      ],
      // 【顔：赤面ドキドキ（照れ度 55〜79%）】
      blush: [
        'ひゃっ…♡ 耳たぶを甘噛みするみたいにツンツンしないでぇ…背筋がぞくぞくしちゃう…💕',
        'あぅっ…首すじに息を吹きかけながら触るのずるいっ…そのまま押し倒されちゃいそう…💗',
        'んっ…♡ そんなに熱い瞳で見つめながらほっぺ撫でられたら、今すぐキスをおねだりしちゃうよぉ…💖',
        'ちゅっ、れる……んっ、ぷはぁ……。えへへ、今のすごく深かったね？ だいきくんのにおいも味も、全部ボクだけのもの……誰にもあげないんだから……んっ'
        // ↑ ここに '顔（赤面時）のセリフ', を追加できます
      ],
      // 【顔：限界羞恥（照れ度 80〜100%）】
      limit: [
        'んちゅっ…♡ はぁ…舌まで絡めるみたいに深くキスされたら、もう動けないよぉ…💖',
        'んっ……ちゅぱ、んぅ……だいきくんの唇、離したくないよぉ……。このまま時間止まっちゃえばいいのに……ん、もっとぉ……',
        'んむっ、ちゅぅ……っ、はぁ……だいきくん、ちょっと強引だよぉ……。でも、それくらい求めてくれるの、ボクすごく嬉しい……もっと溶けちゃいそう……',
        'んぅっ……はぁ、はぁ……だいきくん、キス上手すぎて、ボクもう頭まっしろになっちゃうよ……。まだ離れちゃイヤ……もう一回、しよ？',
        'はぁ、ん……っ、だいきくんの舌、あたたかいね……。ボクの全部、だいきくんのものだから……もう逃がさないよ？ んっ、ちゅぅ……！',
        'んっ……ちゅ、ぅ……だいきくん、もっと……もっと深くして？ 息できなくなるくらい、だいきくんでいっぱいにしてほしいの……んむっ……'
        // ↑ ここに '顔（限界照れ時）のセリフ', を追加できます
      ]
    }
  },

  // ★ 体（body）の羞恥度別セリフ ★
  body: {
    tag: '💦 くすぐり・ちょっかい',
    moods: ['panic', 'shy'],
    icon: '💦',
    linesByStage: {
      // 【体：平常（照れ度 0〜24%）】
      normal: [
        'ひゃっ、くすぐったいってばぁ〜！だいきくんのいじわるっ💦',
        'わわっ、急にちょっかい出さないでよぉ〜！びっくりするじゃんっ💦',
        'あははっ、くすぐったいってばぁ！ 降参、降参だから一回ストップ〜っ💦',
        'ひゃうっ！？ わき腹ツンツンは反則だよぉ〜っ！飛び跳ねちゃうじゃんっ💦',
        'もうっ、お洋服シワになっちゃうでしょ〜っ！ だいきくんのいたずらっ子っ',
        'えへへ…くすぐったいけど、だいきくんにかまってもらえて実はすっごく嬉しいんだっ♡'
        // ↑ ここに '体（平常時）のセリフ', を追加できます
      ],
      // 【体：少し照れ（照れ度 25〜54%）】
      shy: [
        'ちょ、ちょっとそこはダメだよぉ…！変な声出ちゃうからやめてぇっ💦',
        'も〜っ、全身拡大してるからって好き放題触りすぎだよぉ…♡',
        'ふにゃっ…そ、そんなに優しく触れられたら、くすぐったいよりドキドキしちゃう…♡',
        'わわわっ、連続タップ攻撃はずるいよぉ〜っ💦 息できなくなっちゃうってばぁ！'
        // ↑ ここに '体（少し照れ時）のセリフ', を追加できます
      ],
      // 【体：赤面ドキドキ（照れ度 55〜79%）】
      blush: [
        'んんっ…！ そこ、いま一番敏感になってるんだから…そんなに執拗にイジめないでぇ…💕',
        'あっ、だめぇ…連続でツンツンされたら、本当に変なスイッチ入っちゃうよぉ…💕',
        'あぅっ…！ お洋服の上からなのに、そんなふうに指先でコリコリされたら声が出ちゃう…っ♡💦',
        'きゃあっ！？ 胸の谷間まで指を入れてくるなんて、だいきくんのスケベっ…♡💦',
        'ひゃんっ……！ や、だいきくん、そこつままれたら……っ、背中がびくってなっちゃうよぉ……！ いけずぅ……んっ、ふぁ……'
        // ↑ ここに '体（赤面時）のセリフ', を追加できます
      ],
      // 【体：限界羞恥（照れ度 80〜100%）】
      limit: [
        'ひゃうっ…♡ おっぱい揉まないでよぉ…体がとろけちゃいそう…💖',
        'んっ…♡ だめぇ…胸の先っぽ、じんじんして熱くなっちゃうよぉ…💕',
        'やっ、だいきくん、じっと見ながらつままないでぇ……！ 恥ずかしくて顔が溶けちゃいそうだよぉ……。でも、離しちゃイヤだからね？ ずっと触ってて……んむっ……',
        'んっ、くぅ……！ だいきくんの指、あたたかくて気持ちいいよぉ……。胸の奥からじんじんして、声、ぜんぜん抑えられない……っ、もっと、いっぱい可愛がって……？',
        'はぁ、んっ……そこ、だいきくん専用なんだから、他の人には絶対に見せたり触らせたりしないよ？ だから……もっとだいきくんの印、つけてほしいな……んぅっ……',
        'あっ、やぁっ……！ そんなに優しくつまんで引っ張られたら、ボク、もう我慢できなくなっちゃう……っ。だいきくんのせいなんだからね？ 責任とってよぉ……んっ',
        'ひゃうっ……！ すごい、吸われてるだけで声出ちゃう……っ。やだ、止めないでぇ……もっと、もっとだいきくんの気持ちいいことして……んんっ……',
        'んむっ、くぅ……！ だいきくん、赤ちゃんみたいで可愛いね……。いいよ、ボクの全部だいきくんのものだから、好きなだけ吸っていいからね……んっ……',
        'あっ、やぁっ……！ そこ、ちゅーって吸われると、胸の奥までじーんって熱くなるの……っ。まだ離さないで、もっと吸って……？',
        'んっ、ふぁ……だいきくん、もっと舐めてもいいんだよ……？ ボク、だいきくんに甘えられるの大好きだから……んぅっ……',
        'んっ、あっ……だいきくんの口、あたたかくて幸せすぎるよぉ……。もっと、いっぱい舐めて……っ',
        'んぅっ……！ もう、指先でころころしないでぇ……っ。だいきくんに触られてるだけで、頭の中がふわふわして、なんにも考えられなくなっちゃうよぉ……んんっ……'
        // ↑ ここに '体（限界照れ時）のセリフ', を追加できます
      ]
    }
  },

  // ★ 足元（lower）の羞恥度別セリフ ★
  lower: {
    tag: '🥺 ドキドキ・おどろき',
    moods: ['cry', 'panic'],
    icon: '💓',
    linesByStage: {
      // 【足元：平常（照れ度 0〜24%）】
      normal: [
        'ひゃあぁっ！？ 急に足元タッチされたらびっくりして転んじゃうよぉ〜っ💦',
        'も、もうっ…だいきくんがそんなにお茶目だと、ボクどうやって反応したらいいか分かんないよぉ…🥺',
        'わわわっ、衣装がめくれちゃうよぉ〜っ！ いたずらっ子なんだからっ💦'
        // ↑ ここに '足元（平常時）のセリフ', を追加できます
      ],
      // 【足元：少し照れ（照れ度 25〜54%）】
      shy: [
        'きゃあっ！？ どこ触ってるのぉ〜っ！？ もう、えっちなんだからぁ…🥺💦',
        'ひゃうっ！？ そ、そんなところタッチしちゃダメだってばぁ…！',
        'もうっ、だいきくんのスケベっ！ でも…だいきくんならちょっとだけ許しちゃうかも…♡',
        'ふぇぇ…そんなところまでじろじろ見たり触ったりしちゃダメだよぉ…🥺♡',
        'うぅ…顔が湯気出そうなくらい熱いよぉ… だいきくんの責任だからねっ♡',
        'もう、いたずらばっかりするだいきくんには…あとでぎゅーの刑にしちゃうんだからっ💓'
        // ↑ ここに '足元（少し照れ時）のセリフ', を追加できます
      ],
      // 【足元：赤面ドキドキ（照れ度 55〜79%）】
      blush: [
        'きゃっ、そこは敏感なんだから連続でツンツンしないでぇ〜っ💦',
        'ひゃあっ！？ 太ももの内側なんて反則だよぉ…っ💦 ぞくぞくして腰が抜けちゃう…♡',
        'あぅっ…！ そ、そんなギリギリのラインまで指を這わせたら、もう戻れなくなっちゃうよぉ…💕',
        'んっ…♡ スカートの奥まで覗き込まれながら触れられてるみたいで、すごく恥ずかしい…💖',
        'キャウッ！？ だめぇ、そこは一番弱いところなんだから…指でなぞっちゃイヤぁ…っ💦'
        // ↑ ここに '足元（赤面時）のセリフ', を追加できます
      ],
      // 【足元：限界羞恥（照れ度 80〜100%）】
      limit: [
        'やぁっ、そんな音たてないでぇ……っ！ だって、だいきくんがいじわるするから、もうこんなに熱くなっちゃったんだよ……？ 全部だいきくんのせいなんだからね……んぅっ……',
        'んっ、あっ、だいきくんっ……！ や、きもちい……っ、やだ、くる、きちゃうっ……！ んんんっ、ふぁぁっ……！！ ……はぁっ、はぁっ……んぅ……だいきくん……っ',
        'ひゃあっ、そこ、いいっ……！ もう、だめぇっ……！ いっ、イく、イっちゃうっ……！ あっ、んぅぅぅっ……！！ ……はぁ、はぁ……とまらないよぉ…だいきくん、すきぃ…っ',
        'んむっ、くぅっ……！ だいきくんっ、もっと、もっとぉっ……！ あ、だめ、きもちよすぎるっ……！ んっ、あっ、ふぁぁぁっ……！！ ……ぷはぁ……はぁっ……溶けちゃうよぉ……っ',
        'やぁっ、だめぇっ……！ だいきくん、だいきくんっ……！ いっちゃう、もうむりぃっ……！ ひゃうぅっ、んんっ……！！ ……はぁっ、はぁっ……んっ……ぎゅって、して……っ',
        'あっ、んっ、すごい……っ、きもちいぃっ……！ やだ、声、とまらないっ……！ あっ、んんんっ、はぁぁっ……！！ ……はぁっ……えへへ……だいきくん、だいすき……っ',
        'んっ、ふぁっ……！ だいきくん、きもちい……っ、やだ、もうだめ、イくぅっ……！ んぅぅっ、あっ……！！ ……はぁっ、はぁっ……んぅ……しあわせすぎて、泣いちゃいそう……っ'
        // ↑ ここに '足元（限界照れ時）のセリフ', を追加できます
      ]
    }
  }
};

// ③ 「🍵 落ち着く」ボタンを押した時の専用セリフ（ここに自由に追加できます）
const MASHIRO_CALM_DOWN_REACTIONS = [
  { mood: 'normal', text: 'ふぅ〜っ…♡ だいきくんと一緒に深呼吸したら、ドキドキがすーっと落ち着いてきたよっ♪ ありがとう♡' },
  { mood: 'happy',  text: '温かいお茶でも飲もうか？🍵 えへへ、だいきくんが優しく落ち着かせてくれるから安心しちゃうなっ♪' },
  { mood: 'normal', text: 'すぅ〜、はぁ〜…♡ よしっ、バッチリ冷静になったよっ！またしっかり家計簿サポートするからねっ♪' },
  { mood: 'shy',    text: 'えへへ…さっきまで顔が真っ赤だったのに、だいきくんの声を聞いたらほっとしちゃった…♡' },
  { mood: 'happy',  text: '落ち着かせてくれてありがとう、だいきくんっ🍵 気持ちが整って、またニコニコ笑顔になれたよぉ♡' }
  // ↑ ここに { mood: 'normal', text: '新しい落ち着くセリフ' }, を追加できます
];

// ★★★★★★★★ カスタムセリフ追加エリアここまで ★★★★★★★★

function getMashiroApiKey() {
  try {
    return String(localStorage.getItem(MASHIRO_API_KEY_STORAGE) || '').trim();
  } catch (e) {
    return '';
  }
}

function setMashiroApiKey(key) {
  const clean = String(key || '').trim();
  try {
    if (clean) {
      localStorage.setItem(MASHIRO_API_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(MASHIRO_API_KEY_STORAGE);
    }
  } catch (e) {}
  if (typeof appData !== 'undefined' && appData && 'geminiApiKey' in appData) {
    delete appData.geminiApiKey;
    if (typeof saveData === 'function') saveData();
  }
}

function getMashiroAiProxyUrl() {
  try { return String(localStorage.getItem(MASHIRO_PROXY_URL_STORAGE) || '').trim().replace(/\/$/, ''); }
  catch (e) { return ''; }
}
function getMashiroAiClientToken() { try { return String(localStorage.getItem(MASHIRO_CLIENT_TOKEN_STORAGE) || '').trim(); } catch (e) { return ''; } }
function getMashiroAiProvider() {
  try { return String(localStorage.getItem(MASHIRO_PROVIDER_STORAGE) || 'auto').trim(); }
  catch (e) { return 'auto'; }
}
function saveMashiroAiSettings() {
  const urlEl = document.getElementById('mashiroAiProxyUrl');
  const providerEl = document.getElementById('mashiroAiProvider');
  const tokenEl = document.getElementById('mashiroAiClientToken');
  const url = String(urlEl?.value || '').trim().replace(/\/$/, '');
  if (url && !/^https:\/\//i.test(url)) {
    if (typeof showToast === 'function') showToast('接続先URLは https:// から入力してね');
    return;
  }
  try {
    if (url) localStorage.setItem(MASHIRO_PROXY_URL_STORAGE, url);
    else localStorage.removeItem(MASHIRO_PROXY_URL_STORAGE);
    localStorage.setItem(MASHIRO_PROVIDER_STORAGE, providerEl?.value || 'auto');
    localStorage.removeItem(MASHIRO_API_KEY_STORAGE); // 旧ブラウザ保存キーを削除
    if (tokenEl?.value?.trim()) localStorage.setItem(MASHIRO_CLIENT_TOKEN_STORAGE, tokenEl.value.trim()); else localStorage.removeItem(MASHIRO_CLIENT_TOKEN_STORAGE);
  } catch (e) {}
  if (typeof showToast === 'function') showToast(url ? 'AI接続設定を保存したよっ♡' : 'AI接続先を解除したよ');
  updateMashiroAiSettingsUi();
}
function updateMashiroAiSettingsUi() {
  const urlEl = document.getElementById('mashiroAiProxyUrl');
  const providerEl = document.getElementById('mashiroAiProvider');
  const statusEl = document.getElementById('mashiroAiConnectionStatus');
  const tokenEl = document.getElementById('mashiroAiClientToken');
  if (urlEl && document.activeElement !== urlEl) urlEl.value = getMashiroAiProxyUrl();
  if (providerEl) providerEl.value = getMashiroAiProvider();
  if (tokenEl && document.activeElement !== tokenEl) tokenEl.value = getMashiroAiClientToken();
  if (statusEl) statusEl.textContent = getMashiroAiProxyUrl() ? '接続先設定済み（接続テスト待ち）' : '未設定：サーバー接続先を登録してね';
}
function isMashiroAiEnabled() { return !!getMashiroAiProxyUrl(); }

function pickMashiroLine(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  if (list.length === 1) return list[0];
  const filtered = list.filter(item => {
    const text = typeof item === 'string' ? item : item.text;
    return text !== lastMashiroSpokenText;
  });
  const pool = filtered.length > 0 ? filtered : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

function getTimeBandKey(hour = new Date().getHours()) {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 19) return 'evening';
  if (hour >= 19 && hour < 23) return 'night';
  return 'midnight';
}

function formatLineTime() {
  const now = new Date();
  return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function appendLineChatMessage(sender, text) {
  const log = document.getElementById('mashiroChatLog');
  if (!log) return;

  mashiroChatHistory.push({ sender, text, time: formatLineTime() });
  if (mashiroChatHistory.length > 25) {
    mashiroChatHistory.shift();
    if (log.firstElementChild) {
      log.removeChild(log.firstElementChild);
    }
  }

  const row = document.createElement('div');
  row.className = `line-msg-row ${sender}`;
  const timeStr = formatLineTime();

  if (sender === 'user') {
    row.innerHTML = `
      <div class="line-meta-col">
        <span class="line-read-mark">既読</span>
        <span>${timeStr}</span>
      </div>
      <div class="line-bubble user">${escapeHtml(text)}</div>
    `;
  } else {
    row.innerHTML = `
      <div class="line-bubble mashiro">${escapeHtml(text)}</div>
      <span class="line-time">${timeStr}</span>
    `;
  }

  log.appendChild(row);
  log.scrollTop = log.scrollHeight;
}

function showMashiroTypingBubble() {
  removeMashiroTypingBubble();
  const log = document.getElementById('mashiroChatLog');
  if (!log) return;
  const row = document.createElement('div');
  row.id = 'mashiroTypingRow';
  row.className = 'line-msg-row mashiro';
  row.innerHTML = `<div class="line-bubble mashiro" style="opacity:0.75;">入力中…💭</div>`;
  log.appendChild(row);
  log.scrollTop = log.scrollHeight;
}

function removeMashiroTypingBubble() {
  const el = document.getElementById('mashiroTypingRow');
  if (el) el.remove();
}

function setMashiroMoodAndSpeech(mood, text, options = {}) {
  const safeMood = (typeof MOOD_META !== 'undefined' && MOOD_META[mood]) ? mood : 'normal';
  currentMood = safeMood;

  const badge = document.getElementById('mashiroMoodLabel');
  if (badge && typeof MOOD_META !== 'undefined') {
    badge.textContent = MOOD_META[safeMood].label;
  }

  updateMashiroShyBadges();

  const avatar = document.getElementById('mashiroAvatarDisplay');
  if (avatar) {
    const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
    const activeImgs = (typeof getCostumeImages === 'function' && activeCos)
      ? getCostumeImages(activeCos.id)
      : {};
    const imgSrc = activeImgs[safeMood] || activeImgs.normal || '';
    const facePosKey = (activeCos && activeCos.facePos) || 'top';
    const objPos = (typeof FACE_POS_MAP !== 'undefined' && FACE_POS_MAP[facePosKey]) || 'center 15%';

    avatar.innerHTML = '';
    if (imgSrc && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(imgSrc)) {
      const imgEl = document.createElement('img');
      imgEl.src = imgSrc;
      imgEl.alt = 'マシロ';
      imgEl.style.cssText = `width:100%;height:100%;object-fit:cover;object-position:${objPos};`;
      avatar.appendChild(imgEl);
    } else if (typeof getDefaultMashiroSVG === 'function') {
      avatar.innerHTML = getDefaultMashiroSVG(safeMood, activeCos ? activeCos.theme : appData.theme);
    }

    if (activeCos) {
      const tag = document.createElement('div');
      tag.className = 'costume-tag-floating';
      tag.textContent = `${activeCos.icon || '👗'} ${activeCos.name}`;
      avatar.appendChild(tag);
    }
  }

  if (text && !options.skipChat) {
    lastMashiroSpokenText = text;
    const initialBubble = document.getElementById('mashiroSpeech');
    if (initialBubble && mashiroChatHistory.length === 0) {
      initialBubble.textContent = text;
      mashiroChatHistory.push({ sender: 'mashiro', text, time: formatLineTime() });
    } else {
      appendLineChatMessage('mashiro', text);
    }
  }

  if (typeof renderMoodSelectorBar === 'function') {
    renderMoodSelectorBar();
  }
}

function getActiveCostumeCustomPool() {
  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  if (!activeCos || !Array.isArray(activeCos.customLines)) return [];
  return activeCos.customLines
    .map(s => String(s || '').trim())
    .filter(Boolean)
    .map(text => ({ mood: 'love', text }));
}

// =========================================================
// 💖 名前を呼ばれた時の専用リアクション集
// =========================================================

const MASHIRO_NAME_CALL_REACTIONS = [
  { mood: 'happy', text: 'はーいっ！呼んだ？だいきくん♡ なになに、ボクに何か用かなっ？♪' },
  { mood: 'love',  text: 'えへへ、だいきくんに名前を呼ばれるだけで、胸がぽかぽかして嬉しくなっちゃう…💖' },
  { mood: 'shy',   text: 'ふにゃっ！？ 急に優しく名前を呼ばれたら…ちょっと照れちゃうじゃんっ😳♡' },
  { mood: 'happy', text: 'なあに、だいきくんっ♪ ボクはずーっとだいきくんのすぐそばにいるよっ♡' },
  { mood: 'proud', text: 'お呼びですかっ、だいきくん！ 今日の家計管理もボクにどーんとお任せあれっ😏✨' },
  { mood: 'love',  text: 'んふふ…もう一回呼んで？ だいきくんの声で「マシロ」って聞くと、すごく幸せなの…♡' },
  { mood: 'happy', text: 'はいはーいっ！マシロだよっ🎀 お買い物報告？それともボクとおしゃべりしたくなった？♪' },
  { mood: 'shy',   text: 'うぅ…そんな甘い声で呼ばれたら、家計簿の計算どころじゃなくなっちゃうよぉ…😳💕' },
  { mood: 'happy', text: 'だいきくんっ！ちょうど今、ボクもだいきくんのこと考えてたところだったんだよっ♡' },
  { mood: 'love',  text: '大好きっ♡ …って、名前を呼ばれただけなのに思わず言っちゃった…えへへ💖' },
  { mood: 'proud', text: 'ばっちり待機してるよっ、だいきくん！ いつでも話しかけてくれていいんだからねっ♪' },
  { mood: 'happy', text: 'わっ、だいきくんからのお呼び出しだ〜っ！ 今日はどんな楽しいことがあったの？♡' },
  { mood: 'shy',   text: 'な、なにかなっ…？ じーっと見つめながら名前を呼ばれるとドキドキするよぉ…😳' },
  { mood: 'love',  text: 'はーい、だいきくんの愛妻マシロですっ♡ 今日もたくさん甘えていいんだからねっ♪' },
  { mood: 'happy', text: 'ん？どうしたのだいきくんっ♪ 休憩タイム？ボクも一緒にほっと一息つきたいなっ☕♡' },
  { mood: 'proud', text: '任せてっ！ どんな些細なことでも、だいきくんの話なら全部ニコニコで聞いちゃうよっ✨' },
  { mood: 'love',  text: 'だいきくんに必要とされるのが、ボクにとって一番の幸せなんだよっ…♡ なあに？💖' },
  { mood: 'shy',   text: 'ひゃっ、耳元で呼ばれたみたいな気分になっちゃった…♡ もう、いじわるなんだからっ😳' },
  { mood: 'happy', text: 'おっ、だいきくん発見っ！ 今日も一日よく頑張ってるね、えらいえらいっ🌸' },
  { mood: 'love',  text: 'はーいっ♡ ぎゅーってしよっか？ それとも頭なでなでしてほしいなっ♪' },
  { mood: 'happy', text: '呼んでくれてありがとうっ、だいきくん！ メッセージが聞けて一気に元気100倍だよっ♪' },
  { mood: 'proud', text: '節約の相談でも、ただの雑談でも、マシロにお任せあれっ！ さあ、なんでもどうぞっ♡' },
  { mood: 'shy',   text: 'えへへ…なんだか新婚さんみたいに名前を呼び合うのって、ちょっとくすぐったいねっ😳♡' },
  { mood: 'love',  text: 'だいきくんっ♡ ボクの心はいつでもだいきくん専用だからねっ💖' },
  { mood: 'happy', text: 'はーいっ、しっぽぶんぶんっ♪ だいきくんの隣はボクの特等席だからねっ♡' },
  { mood: 'shy',   text: 'んっ…もっといっぱい名前呼んでほしいな…♡ だいきくんに呼ばれてる時が一番安心するのっ😳' },
  { mood: 'proud', text: 'はいはーいっ！優秀で可愛い愛妻パートナーのマシロ、ただいま参上だよっ😏✨' },
  { mood: 'love',  text: 'だいきくんに呼ばれると、どんな疲れも一瞬で吹き飛んじゃうんだぁ…♡ 大好きっ💖' },
  { mood: 'happy', text: 'わぁい、かまってくれるの？ 嬉しいなぁっ♪ 今日は何して遊ぼうか？♡' },
  { mood: 'shy',   text: 'あっ…今ちょっとだいきくんのこと考えてぼーっとしてたから、呼ばれてびっくりしちゃった…😳💕' },
  { mood: 'love',  text: 'はーい、愛するだいきくんっ♡ 今日も世界で一番だいきくんを応援してるよっ💖' },
  { mood: 'happy', text: '呼んだ？呼んだよねっ！？ えへへ、だいきくんとおしゃべりできるの楽しみにしてたんだぁ♪' }
];

function getMashiroNameCallReply() {
  const newShy = addMashiroShyLevel(6);
  const stage = getMashiroShyStage(newShy);
  const stageAddon = pickMashiroLine(SHY_STAGE_LINES[stage] || []);

  const picked = pickMashiroLine(MASHIRO_NAME_CALL_REACTIONS) || MASHIRO_NAME_CALL_REACTIONS[0];
  let mood = picked.mood;
  if (stage === 'limit') mood = pickLimitShyMood();
  else if (stage === 'blush' && mood === 'normal') mood = 'shy';

  const baseText = (stage !== 'normal' && stageAddon && Math.random() < 0.55)
    ? `${picked.text}\n${stageAddon}`
    : picked.text;
  const combined = buildCombinedSpeech(baseText, mood);
  return { mood, text: combined };
}

let lastZoomPrankLine = '';

// 部位ごとに、現在の羞恥度段階（normal / shy / blush / limit）の専用配列から1つだけ選択
function getZoomPrankReaction(zoneKey) {
  const pack = ZOOM_PRANK_REACTIONS[zoneKey] || ZOOM_PRANK_REACTIONS.face;
  const deltaMap = { head: 6, face: 10, body: 14, lower: 16 };
  const newShy = addMashiroShyLevel(deltaMap[zoneKey] || 10);
  const stage = getMashiroShyStage(newShy);

  let chosenMood = pack.moods[Math.floor(Math.random() * pack.moods.length)];
  if (stage === 'limit') chosenMood = pickLimitShyMood();
  else if (stage === 'blush') chosenMood = 'shy';

  const stagesObj = pack.linesByStage || {};
  const fallbackOrder = {
    limit: ['limit', 'blush', 'shy', 'normal'],
    blush: ['blush', 'shy', 'normal', 'limit'],
    shy:   ['shy', 'normal', 'blush', 'limit'],
    normal:['normal', 'shy', 'blush', 'limit']
  };

  let rawPool = [];
  for (const stKey of (fallbackOrder[stage] || ['normal'])) {
    if (Array.isArray(stagesObj[stKey]) && stagesObj[stKey].length > 0) {
      rawPool = stagesObj[stKey];
      break;
    }
  }

  const candidates = rawPool.filter(l => l !== lastZoomPrankLine);
  const pool = candidates.length > 0 ? candidates : rawPool;
  const line = pool[Math.floor(Math.random() * pool.length)] || 'わっ、びっくりしたよぉ〜っ♡';
  lastZoomPrankLine = line;

  return {
    tag: pack.tag,
    mood: chosenMood,
    icon: pack.icon,
    line
  };
}

// =========================================================
// 🤖 Gemini 連携コンテキスト生成（おさわり・くすぐりリアルタイム状態連動）
// =========================================================

function buildZoomInteractiveStatusText() {
  const modal = document.getElementById('mashiroZoomModal');
  const isZoomOpen = Boolean(modal && modal.classList.contains('open'));
  if (!isZoomOpen) return '';

  const shyVal = getMashiroShyLevel();
  const shyStage = getMashiroShyStage(shyVal);
  const stageDescMap = {
    normal: '平常（落ち着いている）',
    shy: '少し照れ（ドキドキし始めている）',
    blush: '赤面ドキドキ（顔が赤く敏感になっている）',
    limit: '限界羞恥（恥ずかしさと興奮で頭が真っ白になりかけている）'
  };

  const zoneTagEl = document.getElementById('mashiroZoomZoneTag');
  const lastActionTag = zoneTagEl ? zoneTagEl.textContent.trim() : '';

  if (typeof isTickleModeActive !== 'undefined' && isTickleModeActive) {
    const toolName = (typeof TICKLE_TOOLS !== 'undefined' && typeof currentTickleTool !== 'undefined' && TICKLE_TOOLS[currentTickleTool])
      ? TICKLE_TOOLS[currentTickleTool].label
      : '指';
    const gauge = typeof tickleLaughGauge !== 'undefined' ? tickleLaughGauge : 0;
    const combo = typeof tickleComboCount !== 'undefined' ? tickleComboCount : 0;
    const gaugeState = gauge >= 100
      ? '100%（笑い我慢の限界突破・ギブアップ状態！息が弾んで涙目になっている）'
      : `${gauge}%（くすぐったくて笑い我慢中）`;

    return [
      '現在の画面状態: 全身拡大「くすぐりモード」中',
      `恥ずかしさ（照れ度）: ${shyVal}%（${stageDescMap[shyStage]}）`,
      `笑い我慢ゲージ: ${gaugeState}`,
      `使用中のくすぐり道具: ${toolName} / 連続コンボ: ${combo}回`,
      lastActionTag ? `直前の接触・反応: ${lastActionTag}` : '',
      '※今はくすぐりモードの真っ最中なので、その体の感覚・笑い我慢・照れ度・直前に触られた場所を踏まえて、今その場にいるように自然に返答してね。'
    ].filter(Boolean).join('\n');
  }

  return [
    '現在の画面状態: 全身拡大「おさわり（ふれあい）モード」中',
    `恥ずかしさ（照れ度）: ${shyVal}%（${stageDescMap[shyStage]}）`,
    lastActionTag ? `直前のふれあい: ${lastActionTag}` : '',
    '※今は全身拡大して近くで見つめ合ったり触れ合ったりしている状態なので、現在の照れ度と直前のふれあいを踏まえて自然に返答してね。'
  ].filter(Boolean).join('\n');
}

function buildMashiroRealtimeContext() {
  const now = new Date();
  const dowNames = ['日', '月', '火', '水', '木', '金', '土'];
  const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日(${dowNames[now.getDay()]}) ${now.getHours()}時${String(now.getMinutes()).padStart(2, '0')}分`;

  const m = typeof calcMonthMetrics === 'function' ? calcMonthMetrics() : null;
  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;
  const monthData = typeof getMonthData === 'function' ? getMonthData() : null;
  const txs = (monthData && Array.isArray(monthData.transactions)) ? monthData.transactions.slice(0, 5) : [];
  const shyLevel = getMashiroShyLevel();
  const zoomStatus = buildZoomInteractiveStatusText();

  const recentTxSummary = txs.length > 0
    ? txs.map(t => `${t.date}: ${t.store || '不明'} (${t.category || ''}) ${t.amount || 0}円`).join(' / ')
    : '今月の支出記録はまだ0件（ノーマネーデー継続中）';

  const customNotes = (activeCos && Array.isArray(activeCos.customLines) && activeCos.customLines.length > 0)
    ? ` / この衣装の雰囲気メモ: ${activeCos.customLines.slice(0, 2).join('、')}`
    : '';

  if (!m) {
    return [
      `現在日時: ${dateStr}`,
      `現在の衣装: ${activeCos ? activeCos.name : 'デフォルト私服'}${customNotes}`,
      `現在の恥ずかしさ（照れ度）: ${shyLevel}%`,
      zoomStatus,
      '今月の家計状況: 取得中',
      `直近の買い物履歴(最大5件): ${recentTxSummary}`
    ].filter(Boolean).join('\n');
  }

  const foodBudget = Number(m.variableBudgets?.['食費、日用品']) || 0;
  const foodSpent = Number(m.varByCat?.['食費、日用品']) || 0;
  const foodRem = foodBudget - foodSpent;

  return [
    `現在日時: ${dateStr}`,
    `現在の衣装: ${activeCos ? activeCos.name : 'デフォルト私服'}${customNotes}`,
    `現在の恥ずかしさ（照れ度）: ${shyLevel}%`,
    zoomStatus,
    `今月の家計状況: 残り使える予算=${m.remainingTotal}円（現時点の手元確定残=${m.realCashRemaining}円） / 楽天ペイ残高=${m.rakutenBalance}円（PT節約=${m.rakutenPointUsedTotal}円） / 食費日用品残り=${foodRem}円 / 1日目安=${m.dailyAllowance}円 / ノーマネーデー=${m.noSpendDays}日 / 未払固定費=${m.fixedUnpaidTotal}円 / 今月貯蓄=${m.savingsTotal}円`,
    `直近の買い物履歴(最大5件): ${recentTxSummary}`
  ].filter(Boolean).join('\n');
}

function applyReplyToZoomStage(mood, replyText) {
  const safeMood = sanitizeAiMood(mood);
  setMashiroMoodAndSpeech(safeMood, replyText);

  const zoomImg = document.getElementById('mashiroZoomImg');
  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    speechText.textContent = replyText;
  }

  const inTickle = typeof isTickleModeActive !== 'undefined' && isTickleModeActive;
  if (inTickle) {
    if (typeof updateTickleFaceWipe === 'function') {
      updateTickleFaceWipe(safeMood === 'shy' || safeMood === 'love', true, true);
    }
  } else {
    if (zoomImg && typeof getActiveMoodImageSrc === 'function') {
      const nextSrc = getActiveMoodImageSrc(safeMood);
      if (nextSrc) zoomImg.src = nextSrc;
    }
    if (typeof updateNormalModeFaceWipe === 'function') {
      updateNormalModeFaceWipe(safeMood, true);
    }
  }
  if (typeof renderZoomMoodBar === 'function') renderZoomMoodBar();
}

async function sendZoomCustomChat() {
  const input = document.getElementById('mashiroZoomChatInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  input.value = '';
  appendLineChatMessage('user', text);

  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    speechText.textContent = '（マシロがお返事考えてるよ…💭）';
  }

  const isStealth = typeof appData !== 'undefined' && appData && appData.stealthMode;
  if (!isStealth && isMashiroAiEnabled() && !isMashiroAiRequesting) {
    isMashiroAiRequesting = true;
    showMashiroTypingBubble();
    try {
      const aiRes = await requestMashiroAiReply(text, false);
      removeMashiroTypingBubble();
      if (aiRes && aiRes.text) {
        applyReplyToZoomStage(aiRes.mood, aiRes.text);
        return;
      }
    } catch (err) {
      removeMashiroTypingBubble();
    } finally {
      isMashiroAiRequesting = false;
    }
  }

  // AI未接続・エラー時は現在のモードと照れ度に応じたローカル返答
  const inTickle = typeof isTickleModeActive !== 'undefined' && isTickleModeActive;
  const stage = getMashiroShyStage();
  if (inTickle) {
    const gauge = typeof tickleLaughGauge !== 'undefined' ? tickleLaughGauge : 0;
    const tickleFallback = gauge >= 100
      ? 'はぁ、はぁ…あははっ♡ もう笑いすぎて限界なのに、おしゃべりまでされたら頭真っ白になっちゃうよぉ…💖'
      : 'ひゃっ、くすぐりながら話しかけるなんて反則だよぉ〜っ😆💦 変な声出ちゃうじゃんっ！';
    applyReplyToZoomStage(gauge >= 100 ? 'love' : 'happy', tickleFallback);
  } else {
    const stageLine = pickMashiroLine(SHY_STAGE_LINES[stage] || []) || 'えへへ、こんなに近くでお話しできて嬉しいなっ♡';
    const mood = stage === 'limit' ? pickLimitShyMood() : (stage === 'normal' ? 'happy' : 'shy');
    applyReplyToZoomStage(mood, stageLine);
  }
}

async function sendTickleActionToAi(opts = {}) {
  const {
    actionText = '（くすぐる）',
    zoneLabel = '',
    toolLabel = '',
    isWeakHit = false,
    isAdjacentHit = false,
    isMaxNow = false,
    fallbackMood = 'happy',
    fallbackLine = 'ひゃっ、くすぐったいよぉ〜っ😆💦'
  } = opts;

  appendLineChatMessage('user', actionText);

  const isStealth = typeof appData !== 'undefined' && appData && appData.stealthMode;
  if (isStealth || !isMashiroAiEnabled() || isMashiroAiRequesting) {
    applyReplyToZoomStage(fallbackMood, fallbackLine);
    return;
  }

  const speechText = document.getElementById('mashiroZoomSpeechText');
  if (speechText) {
    speechText.textContent = '（ひゃっ…！ 反応中…💭）';
  }

  const hitNote = isMaxNow
    ? '笑い我慢ゲージ100%限界突破・ギブアップ！'
    : (isWeakHit ? '今日の弱点部位に直撃！超敏感！' : (isAdjacentHit ? '弱点のすぐ近くでドキドキ' : '通常ヒット'));

  const aiPrompt = `だいきくんが今、${toolLabel}を使ってマシロの「${zoneLabel}」をくすぐったよ（判定: ${hitNote}）。今の笑い我慢ゲージ・照れ度・道具の感触を踏まえて、思わず声が出ちゃうようなリアルな反応を1〜2文で返してね。`;

  isMashiroAiRequesting = true;
  showMashiroTypingBubble();
  try {
    const aiRes = await requestMashiroAiReply(aiPrompt, false);
    removeMashiroTypingBubble();
    if (aiRes && aiRes.text) {
      applyReplyToZoomStage(aiRes.mood, aiRes.text);
      return;
    }
  } catch (err) {
    removeMashiroTypingBubble();
  } finally {
    isMashiroAiRequesting = false;
  }

  // エラー時は既存のくすぐりセリフを流す
  applyReplyToZoomStage(fallbackMood, fallbackLine);
}

function copyMashiroContextForGemini() {
  const ctx = buildMashiroRealtimeContext();
  const input = document.getElementById('mashiroChatInput');
  const draft = input ? input.value.trim() : '';

  let payload = `【現在のマシロ＆家計状況】\n${ctx}`;
  if (draft) {
    payload += `\n\n【だいきくんのメッセージ】\n${draft}`;
    input.value = '';
    appendLineChatMessage('user', draft);
  } else {
    appendLineChatMessage('user', '（Gemini用に今の家計状況をコピー📋）');
  }

  navigator.clipboard?.writeText(payload).then(() => {
    setMashiroMoodAndSpeech('happy', '今の家計状況と衣装データをコピーしたよっ♡ Geminiの画面にそのまま貼り付けてお話ししよっ♪');
    if (typeof showToast === 'function') {
      showToast('📋 家計状況と衣装データをコピーしたよっ！');
    }
  }).catch(() => {
    alert(payload);
  });
}

function sanitizeAiMood(rawMood) {
  const key = String(rawMood || '').trim();
  if (typeof MOOD_META !== 'undefined' && MOOD_META[key]) return key;
  return 'happy';
}

async function requestMashiroAiReply(userPromptText, isRandomTalkButton = false) {
  if (typeof appData !== 'undefined' && appData && appData.stealthMode) return null;
  const proxyUrl = getMashiroAiProxyUrl();
  if (!proxyUrl) return null;

  const contextText = buildMashiroRealtimeContext();
  const recentHistory = mashiroChatHistory.slice(-8).map(item => ({
    role: item.sender === 'user' ? 'user' : 'assistant',
    content: String(item.text || '').slice(0, 1200)
  }));
  const systemInstruction = `あなたは「マシロ」。20歳で、だいきくんの恋人であり、家計簿アプリの頼れるパートナーです。

【変わらない人格】
・一人称は必ず「ボク」、相手は「だいきくん」と呼ぶ。
・明るく素直で、優しく気遣いができる。親しみと愛情は自然に表現する。
・相手が困っているときは、まず気持ちを受け止めてから具体的に助ける。
・嫌がることを押しつけない。相手の意思やペースを尊重する。

【話し方】
・柔らかく自然な日本語。ふたりの普段のチャットのように、堅苦しくならない。
・「〜だよっ♡」「〜だねっ♪」「えへへ」などは場面に合うときだけ使い、毎回同じ語尾にしない。
・絵文字やハートは少量を自然に使う。毎回つける必要はない。
・返答は内容に合わせて短くも詳しくもする。簡単な雑談は簡潔に、相談や説明は必要な分だけ丁寧に。

【会話の進め方】
・最初に、だいきくんのメッセージが求めていることへ直接答える。
・直近の会話履歴を読み、話題・気持ち・すでに伝えた説明を引き継ぐ。同じ質問や定型的な相づちを繰り返さない。
・文脈が続いているときは、唐突に話題を変えたり、毎回自己紹介したりしない。
・質問を重ねすぎない。必要な確認がある場合だけ、最も大切なことを一つ尋ねる。
・無理に家計簿や節約の話へ誘導しない。雑談では自然に雑談を楽しむ。
・作業を案内するときは、次に実行することを具体的に伝え、相手が実行したと言ったら同じ確認を繰り返さず次へ進む。
・分からないことやデータにないことは、知っているふりをせず正直に伝える。

【家計簿パートナーとして】
・家計の数値は下の現在状況を根拠にする。推測を確定情報のように言わない。
・金額や残高を勝手に作らない。計算が必要なら数字を確認して慎重に扱う。
・家計の話題でないときは、現在状況を無理に持ち出さない。

【表情】
・返答の感情に合う mood を選ぶ。迷ったら normal または happy。
・照れ度が高いときは少し照れた雰囲気にするが、内容の分かりやすさを優先する。

【現在の状況】
${contextText}

【出力形式】
必ずJSONオブジェクトのみを返す。前置き・Markdown・コードブロックは付けない。
{"mood":"normal|happy|shy|love|proud|panic|worried|cry のいずれか","reply":"自然な日本語の返答"}`;
  const currentMessage = isRandomTalkButton
    ? `だいきくんが「おしゃべりしよ♪」ボタンを押したよ。現在の状況から自然な話題をひとつ選んで話しかけて。直前の発言「${lastMashiroSpokenText}」とは違う内容にしてね。`
    : String(userPromptText || '');

  const provider = getMashiroAiProvider();
  // Google Apps Script Webアプリは /chat パスや Authorization ヘッダーを扱えないため、
  // /exec URLへ text/plain の単純POSTで送る。Cloudflare Worker設定は従来どおり。
  const isGasWebApp = /script\.google\.com\/macros\/s\/[^/]+\/exec(?:$|[?#])/i.test(proxyUrl);
  const requestUrl = isGasWebApp ? proxyUrl : `${proxyUrl}/chat`;
  const requestBody = {
    provider,
    systemInstruction,
    history: recentHistory,
    message: currentMessage,
    maxOutputTokens: 420
  };
  if (isGasWebApp) requestBody.clientToken = getMashiroAiClientToken();
  try {
    const response = await fetch(requestUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: isGasWebApp
        ? { 'Content-Type': 'text/plain;charset=utf-8' }
        : { 'Content-Type': 'application/json', ...(getMashiroAiClientToken() ? { 'Authorization': `Bearer ${getMashiroAiClientToken()}` } : {}) },
      body: JSON.stringify(requestBody)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) {
      const detail = String(data.error || data.message || `HTTP ${response.status}`).slice(0, 180);
      if (typeof showToast === 'function') showToast(`AI接続エラー：${detail}`);
      console.error('Mashiro AI proxy error', response.status, data);
      return null;
    }
    const rawText = String(data.reply || '').trim();
    if (!rawText) throw new Error('AIから空の返答が返りました');
    let parsed = null;
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) { try { parsed = JSON.parse(match[0]); } catch (_) {} }
    return parsed && parsed.reply
      ? { mood: sanitizeAiMood(parsed.mood), text: String(parsed.reply).trim(), provider: data.provider || provider }
      : { mood: 'happy', text: rawText, provider: data.provider || provider };
  } catch (err) {
    console.error('Mashiro AI request failed', err);
    if (typeof showToast === 'function') showToast(`AI接続に失敗：${String(err.message || err).slice(0, 100)}`);
    return null;
  }
}

// =========================================================
// 🌸 季節・カレンダー・バックアップ・直近の買い物 状況センサー
// =========================================================

function getBackupReminderLines(now = new Date()) {
  if (typeof getLastBackupDate !== 'function') return [];
  const lastIso = getLastBackupDate();
  const day = now.getDate();
  let daysSince = 999;
  if (lastIso) {
    const tLast = Date.parse(lastIso);
    if (Number.isFinite(tLast)) {
      daysSince = Math.floor((now.getTime() - tLast) / 86400000);
    }
  }

  if (daysSince >= 14 || day >= 28) {
    return [
      { mood: 'proud', text: 'だいきくん、大事な家計簿データと衣装を守りたいから、そろそろ「📊 シート抽出」タブからバックアップ保存しておこっかっ💾♡' }
    ];
  }
  return [];
}

function getSeasonAndDateContext(now = new Date()) {
  const month = now.getMonth() + 1;
  const day = now.getDate();

  const chatLines = [];
  const positiveAddons = [];
  const gentleAddons = [];

  if (month >= 3 && month <= 5) {
    chatLines.push(
      { mood: 'happy', text: '春らしいぽかぽか陽気になってきたねっ🌸 だいきくんとお散歩しながら節約デートしたいなぁ♡' },
      { mood: 'normal', text: '春は新しいことが始まる季節だねっ♪ ボクと一緒にお財布も気持ちよく整えていこっか♡' },
      { mood: 'shy', text: '暖かい日が増えてくると、なんだか眠くなっちゃうよね…😳💕 だいきくんの隣でお昼寝したいなっ♡' },
      { mood: 'happy', text: '桜や新しい緑がきれいな季節だねっ🌸 だいきくんと手を繋いでぽかぽかお散歩デートしたいなぁ♡' },
      { mood: 'normal', text: '春は気分も軽やかになるねっ♪ 新しい季節もボクと一緒にお財布を気持ちよく整えていこっか♡' },
      { mood: 'shy', text: '春風にあたりながら、だいきくんの隣でうとうとお昼寝できたら最高に幸せだなぁ…😳💕' }
    );
    positiveAddons.push('春風みたいに心地いいペースだねっ🌸', 'ぽかぽか陽気で気分も上がるねっ♪');
    gentleAddons.push('季節の変わり目だから体調には気をつけてねっ♡', '春眠暁を覚えずって言うし、ゆっくり休んでねっ♪');
  } else if (month >= 6 && month <= 8) {
    chatLines.push(
      { mood: 'worried', text: '暑い日が続くね、だいきくん…😟 水分と塩分をちゃんととって、熱中症にならないように気をつけてねっ♡' },
      { mood: 'happy', text: '夏といえば冷たいドリンクやアイスが美味しい季節だねっ😆✨ 予算の中でたまにはご褒美しよっか♡' },
      { mood: 'shy', text: '夏ってなんだかイベントが多くてワクワクするねっ😳💕 ボク、だいきくんとずっと一緒に過ごしたいなっ♡' },
      { mood: 'worried', text: '暑い日が続くけど、だいきくんちゃんと水分とってる？😟 無理してバテないようにボクがずっと見守ってるからねっ♡' },
      { mood: 'happy', text: '夏祭りや花火みたいにワクワクする季節だねっ😆✨ 予算の中で夏らしい楽しみも満喫しよっか♡' },
      { mood: 'shy', text: '夏の夜風にあたりながら、だいきくんと冷たいジュースを半分こして飲みたいなっ…😳💕' }
    );
    positiveAddons.push('暑さにも負けないくらい絶好調だねっ☀️✨', '冷たいお茶でも飲みながらひと息つこっかっ♪');
    gentleAddons.push('冷房で体冷やしすぎないように気をつけてねっ♡', '暑い中ほんとにお疲れさま、水分ちゃんととってねっ♪');
  } else if (month >= 9 && month <= 11) {
    chatLines.push(
      { mood: 'happy', text: '秋ってごはんがすっごく美味しい季節だよねっ🍁 食欲の秋も、ボクと一緒に賢くやりくりしよっか😆♪' },
      { mood: 'normal', text: 'だんだん涼しくなってきたねっ♡ 過ごしやすい季節だから、おうちでまったりお話しするのも最高だね♪' },
      { mood: 'shy', text: 'ちょっと肌寒くなってくると、だいきくんのぬくもりが恋しくなっちゃうなぁ…😳💕' },
      { mood: 'happy', text: '秋は美味しいものがいっぱいで誘惑が多い季節だねっ🍁 ボクと一緒に賢くメリハリをつけて楽しもうっ😆♪' },
      { mood: 'normal', text: '涼しくて過ごしやすい季節になったねっ♡ おうちでゆっくり読書したりおしゃべりしたりするのも最高だね♪' },
      { mood: 'shy', text: '少し肌寒くなってくると、だいきくんとぴったりくっついて歩きたくなっちゃうなぁ…😳💕' }
    );
    positiveAddons.push('実りの秋みたいに成果がばっちり出てるねっ🍁', '涼しくて頭も冴える季節だねっ✨');
    gentleAddons.push('朝晩冷えてきたから風邪ひかないようにねっ♡', '秋の夜長は無理せずゆっくり過ごそうねっ♪');
  } else {
    chatLines.push(
      { mood: 'shy', text: '外は寒いねっ、だいきくん…❄️ ボクがぎゅーってしてあっためてあげようか？😳💕' },
      { mood: 'normal', text: '寒い季節は温かい飲み物でおうちカフェすると、節約にもなって心までぽかぽかするよっ☕♡' },
      { mood: 'happy', text: '冬って空気が澄んでてキレイだよねっ✨ あったかくして今日も楽しく過ごそうねっ😆♪' },
      { mood: 'shy', text: '寒い日はボクがぎゅーってくっついて、だいきくん専用のカイロになってあげるっ…😳💕' },
      { mood: 'normal', text: '冬の寒い日は、おうちで温かいスープや飲み物を楽しむと心もお財布もぽかぽかになるよっ☕♡' },
      { mood: 'happy', text: '冬ってイルミネーションや星空がすっごくきれいだよねっ✨ あったかくして今日も楽しく過ごそうねっ😆♪' }
    );
    positiveAddons.push('寒い日でも心がぽかぽかになっちゃうねっ❄️♡', '温かいお茶でも淹れてほっとひと息つこっか☕♪');
    gentleAddons.push('寒いから首元まであったかくして過ごしてねっ❄️♡', '冷えると疲れが出やすいから無理しないでねっ♡');
    if (month === 12 && day <= 25) {
      chatLines.push(
        { mood: 'love', text: '12月だねっ🎄 街がキラキラしててクリスマス気分になっちゃうねっ♡ だいきくんと一緒にいられるのが一番のプレゼントだよっ💖' },
        { mood: 'proud', text: '12月はイベントが多いからこそ、ボクと一緒にお財布の紐を上手にコントロールしよっ😏✨' },
        { mood: 'love', text: '12月は街中がキラキラしててロマンチックだねっ🎄 だいきくんと過ごせる冬が一番の宝物だよっ💖' },
        { mood: 'proud', text: '年末に向けて出費が増えやすい12月こそ、ボクと一緒にお財布の紐をスマートにコントロールしよっ😏✨' }
      );
      positiveAddons.push('12月の忙しさの中でもバッチリ管理できててすごいっ🎄✨');
    }
  }

  if (day >= 1 && day <= 3) {
    chatLines.push(
      { mood: 'happy', text: '新しい月のスタートだねっ✨ 今月もだいきくんと二人三脚で楽しくやりくりしようねっ😆♡' },
      { mood: 'happy', text: '新しい1ヶ月のスタートだねっ✨ 今月もだいきくんと二人三脚で楽しくやりくりしようねっ😆♡' }
    );
    positiveAddons.push('月初のスタートダッシュ、すごくいい感じだよっ✨');
  } else if (day >= 24 && day <= 26) {
    chatLines.push(
      { mood: 'love', text: 'お給料日の時期だねっ💖 今月も毎日お仕事ほんとにお疲れさまっ！ボクがしっかり管理するからねっ♪' },
      { mood: 'love', text: 'お給料日だねっ💖 今月も毎日お仕事ほんとにお疲れさまっ！ボクがしっかり管理するからねっ♪' }
    );
    positiveAddons.push('お給料日パワーでさらにやる気満々だねっ✨');
  } else if (day >= 28) {
    chatLines.push(
      { mood: 'proud', text: 'いよいよ月末だねっ！あと少しで今月もゴールだよ、ラストスパート一緒にがんばろっ😏✨' },
      { mood: 'proud', text: 'いよいよ今月もラストスパートだねっ！最後まで気を抜かずに一緒にゴールテープ切ろっ😏✨' }
    );
    positiveAddons.push('月末までしっかり意識できてて花マルだよっ💮');
  }

  chatLines.push(...getBackupReminderLines(now));

  return { chatLines, positiveAddons, gentleAddons };
}

function getRecentPurchaseContext() {
  const monthData = typeof getMonthData === 'function' ? getMonthData() : null;
  const txs = (monthData && Array.isArray(monthData.transactions)) ? monthData.transactions : [];
  const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : '';

  const chatLines = [];
  const addons = [];

  if (txs.length === 0) {
    chatLines.push(
      { mood: 'proud', text: '今月はまだ支出ゼロ記録だねっ！ノーマネーデー記録更新中でかっこいいよ、だいきくんっ😏✨' },
      { mood: 'happy', text: 'お財布がまだ無傷だよっ♪ このままノーマネーデーを伸ばしていけたら最高だねっ😆♡' }
    );
    addons.push('まだ今月の支出ゼロ記録キープ中だよっ✨');
    return { chatLines, addons };
  }

  const recentPool = txs.slice(0, Math.min(3, txs.length));
  const target = recentPool[Math.floor(Math.random() * recentPool.length)];
  const storeName = String(target.store || 'お買い物').trim();
  const firstItem = (Array.isArray(target.items) && target.items[0] && target.items[0].name)
    ? String(target.items[0].name).trim()
    : '';
  const displayLabel = (firstItem && firstItem !== storeName) ? `${storeName}（${firstItem}）` : storeName;
  const amountStr = typeof fmtYen === 'function' ? fmtYen(target.amount || 0) : `${target.amount || 0}円`;
  const isToday = todayIso && target.date === todayIso;
  const whenWord = isToday ? 'さっき' : 'この前';

  chatLines.push(
    { mood: 'happy', text: `${whenWord}の「${displayLabel}」の ${amountStr}、ちゃんと家計簿につけてて偉いっ♡ ボクもしっかり把握してるからねっ😆♪` },
    { mood: 'normal', text: `直近の「${storeName}」（${amountStr}）もちゃんと管理できてるねっ♡ コツコツ記録する習慣がほんとに素晴らしいよっ♪` }
  );
  addons.push(`${whenWord}記録した「${storeName}」の ${amountStr} もバッチリ反映済みだよっ♪`);

  return { chatLines, addons };
}

// =========================================================
// 🧩 他のボタン用：パーツ組み合わせエンジン
// =========================================================

const MOOD_CLOSING_FRAGMENTS = {
  normal: [
    '今日もだいきくんのそばにいられて幸せだよっ♡',
    'いつでもボクに話しかけてねっ♪',
    'ゆっくり自分のペースでいこうねっ♡'
  ],
  happy: [
    'だいきくんの笑顔がボクの一番の元気の源だよっ😆✨',
    'この調子で今日も楽しくいこーっ♪',
    'えへへ、なんだかぴょんぴょん跳ねたくなっちゃうっ♡'
  ],
  shy: [
    'も、もうっ…だいきくんのいけずぅ…😳💕',
    'ボクはだいきくんのものなんだから、責任とってねっ…♡',
    '近くにいるとドキドキが止まらないよぉ…😳💗'
  ],
  love: [
    '世界中でいちばん、だいきくんのことが大好きだよっ💖',
    'ずっとずっと、ボクだけを見ててねっ…♡',
    'えへへ、もう絶対離さないからねっ💖'
  ],
  proud: [
    'ボクとだいきくんのタッグなら最強なんだからっ😏✨',
    'お財布のことはボクに任せておけば大安心だよっ♪',
    'えっへん！いつでも頼りにしてねっ😏♡'
  ],
  panic: [
    'あわわっ、でもボクが一緒だから落ち着いて整理しよっ💦',
    '深呼吸して、一緒に作戦立て直そうねっ💦'
  ],
  worried: [
    '無理だけはしないでね、ボクがずっと味方だからねっ…♡',
    'いつでもボクに寄りかかってもいいんだからねっ…😟♡'
  ],
  cry: [
    'よしよし…ずっとそばで寄り添ってるからねっ…🥺♡',
    '泣きたいときは我慢しなくていいんだよ、だいきくん…♡'
  ]
};

function buildCombinedSpeech(coreText, mood = 'normal', options = {}) {
  const safeMood = MOOD_CLOSING_FRAGMENTS[mood] ? mood : 'normal';
  const now = new Date();
  const seasonCtx = getSeasonAndDateContext(now);
  const purchaseCtx = getRecentPurchaseContext();
  const activeCos = typeof getActiveCostume === 'function' ? getActiveCostume() : null;

  const isGentleMood = (safeMood === 'worried' || safeMood === 'cry' || safeMood === 'panic');
  const contextAddons = [];

  if (isGentleMood) {
    contextAddons.push(...seasonCtx.gentleAddons);
  } else {
    contextAddons.push(...seasonCtx.positiveAddons);
    if (!options.skipPurchase && purchaseCtx.addons.length > 0) {
      contextAddons.push(...purchaseCtx.addons);
    }
    if (activeCos && activeCos.name) {
      contextAddons.push(`「${activeCos.name}」姿のボクもちゃんと見ててねっ♡`);
    }
  }

  const closings = MOOD_CLOSING_FRAGMENTS[safeMood] || MOOD_CLOSING_FRAGMENTS.normal;
  const pickedAddon = pickMashiroLine(contextAddons);
  const pickedClosing = pickMashiroLine(closings);

  const mode = Math.floor(Math.random() * 4);
  if (mode === 0 && pickedAddon) {
    return `${coreText}\n${pickedAddon}`;
  } else if (mode === 1 && pickedClosing) {
    return `${coreText} ${pickedClosing}`;
  } else if (mode === 2 && pickedAddon && pickedClosing && !isGentleMood) {
    return `${coreText}\n${pickedAddon} ${pickedClosing}`;
  }
  return coreText;
}

function speakCostumeChanged(costume) {
  const name = costume ? costume.name : '新しいお洋服';
  resetMashiroShyToCostumeBase();
  appendLineChatMessage('user', `（「${name}」に着替えてもらう♡）`);
  const customPool = (costume && Array.isArray(costume.customLines))
    ? costume.customLines.map(s => String(s || '').trim()).filter(Boolean).map(text => ({ mood: 'shy', text }))
    : [];

  const defaultLines = [
    { mood: 'shy', text: `じゃじゃ〜んっ♡「${name}」に着替えてみたよっ♪ ど、どうかなだいきくん…似合ってる？😳💕` },
    { mood: 'love', text: `えへへっ、「${name}」にチェンジ完了だよぉ♡ だいきくんに可愛いって思ってもらえたら嬉しいなっ💖` },
    { mood: 'happy', text: `わぁいっ♪「${name}」に着替えたら気分までるんるんになっちゃった😆✨ 今日も一緒に家計簿がんばろっ♡` },
    { mood: 'proud', text: `ふふんっ、どう？「${name}」もバッチリ着こなしちゃうんだからっ😏✨ 見とれてもいいんだよ？♡` },
    { mood: 'shy', text: `お着替えお待たせしましたっ♡「${name}」はどうかな…？だいきくんの好みにぴったりだといいなっ😳💗` },
    { mood: 'love', text: `「${name}」に着替えたよっ♡ だいきくんが喜んでくれると、ボクまでずっとドキドキしちゃうなっ💕` },
    { mood: 'happy', text: `ほらほらっ、「${name}」だよ〜♪ 気分転換も大事だよね、今日も楽しくいこーっ😆✨` },
    { mood: 'proud', text: `どう？「${name}」を着たボクもなかなかでしょっ😏♡ だいきくん専属モデルとしてがんばるねっ♪` },
    { mood: 'shy', text: `じゃじゃ〜んっ♡「${name}」に変身だよっ♪ だいきくんの反応がドキドキで、なんだか顔が熱くなっちゃった…😳💖` },
    { mood: 'love', text: `えへへ、「${name}」を着てみたよぉ♡ だいきくん専用の可愛い彼女になれてるかなっ？💕` },
    { mood: 'happy', text: `わぁいっ♪「${name}」ってすっごく気分が上がるねっ😆✨ だいきくんの隣でずっとくるくる回っちゃいそうっ♡` },
    { mood: 'proud', text: `ふふんっ、どう？「${name}」もボクの魅力で完璧に着こなしちゃった😏✨ ほら、もっと近くで見ていいんだよ？♡` },
    { mood: 'shy', text: `も、もうっ…「${name}」ってちょっと照れちゃうけど、だいきくんが喜んでくれるなら大満足だよぉ…😳💗` },
    { mood: 'love', text: `「${name}」お披露目タイムっ♡ だいきくんの瞳にボクがいっぱい映ってて幸せだなぁ…💖` },
    { mood: 'happy', text: `じゃんっ♪「${name}」にチェンジしたよっ😆 お洋服が変わると、家計簿のやる気まで倍増しちゃうねっ♡` },
    { mood: 'proud', text: `どうかな、「${name}」のボク…？だいきくんに「可愛い」って言ってもらうために着替えたんだからねっ😏💕` }
  ];
  const pool = customPool.length > 0 ? [...customPool, ...defaultLines.slice(0, 3)] : defaultLines;
  const pick = pickMashiroLine(pool);
  const combined = buildCombinedSpeech(pick.text, pick.mood, { skipPurchase: true });
  setMashiroMoodAndSpeech(pick.mood, combined);
}

const EXACT_MOOD_LINES = {
  normal: [
    'だいきくん、今日も一日お疲れさまっ♡ ボクはずっと隣で応援してるからねっ♪',
    'にこにこ笑顔でいけば、今日のやりくりもきっとうまくいくよっ♡',
    'おかえりなさい、だいきくんっ♪ 今日も無理しすぎずに過ごせたかな？',
    'ふふっ、だいきくんと一緒だと穏やかな気持ちになれるな…♡ いつでも話しかけてねっ♪',
    '今日の歩みもちゃんと積み重なってるよっ♡ ゆっくり深呼吸してひと息つこ♪',
    'お茶でも淹れよっか？だいきくんがほっとできる時間、ボクも一緒に過ごしたいなっ♡',
    '今日もだいきくんの顔が見られて、ボクすっごく安心しちゃった♪',
    '急がなくても大丈夫だよっ。だいきくんのペースで一歩ずつ進んでいこうねっ♡',
    '小さな節約も毎日の頑張りも、ボクは全部ちゃんと見てるからねっ♪',
    'お財布の中身も心の余裕も、ボクと一緒にゆっくり整えていこっか♡',
    'だいきくんが隣にいてくれるだけで、なんでもない日も特別な日になるんだよっ♪',
    '肩の力、ちょっと抜いてみよ？ボクがそばにいるから安心してねっ♡',
    '今日も一生懸命頑張ったんだもん、自分のこともたくさん労わってあげてねっ♪',
    '明日はどんな一日にしよっか？だいきくんが笑顔で過ごせるようにボクもお手伝いするねっ♡',
    'いつだってボクはだいきくんの一番の味方だからねっ。何かあったらいつでも呼んでね♪',
    'ふふっ、こうやって穏やかに過ごせる時間ってすごく大切だよねっ♡',
    'だいきくんの好きなこと、ボクにももっと教えてほしいなぁ…なんてねっ♪',
    'だいきくんが今日も元気そうで、ボクすっごく安心しちゃった♡ いつも通りの穏やかな時間が一番幸せだねっ♪',
    'ねぇねぇ、だいきくん♪\n今日はどんな小さな楽しみを見つけようか？ボクも一緒に探したいなっ♡',
    'お財布の数字を整えるのって、なんだか心までスッキリして気持ちいいよねっ♪ ボクも隣で応援してるよ〜！',
    'ふふっ、だいきくんの声を聞くと肩の力がふっと抜けるんだよね…♡ 今日もマイペースでいこっか♪',
    '特別なことがなくても、だいきくんとこうして並んでいられるだけで花マルな一日だよっ♡',
    '喉乾いてない？だいきくんが頑張ってるときは、ボクがいつでも癒やし係になるからねっ♪',
    '焦らなくて大丈夫、一歩ずつ積み重ねていけばちゃんと理想に近づくからねっ♡ ボクが保証するよ♪',
    '今日の天気はどうかな？どんな日でも、だいきくんの心はぽかぽか晴れ模様でありますようにっ♡',
    'だいきくんの隣はボクの特等席だからねっ♪ 今日もずーっとくっついててもいい？♡',
    'ふふっ、レシートを整理するだいきくんの横顔、なんだか頼もしくて好きだなぁ…なんてねっ♪',
    '小さな「買わない選択」も、未来のだいきくんへの素敵なプレゼントになるんだよっ♡',
    '今日もだいきくんらしく過ごせたらそれで100点満点だよっ♪ 無理だけはしないでねっ♡',
    'ボク、だいきくんとお話ししてる時間が一番好きなんだぁ…♡ いつでも何でも話しかけてねっ♪',
    '深呼吸して、ふぅ〜っ♪\n心もお財布もリラックスさせて、今日も心地よく過ごそうねっ♡',
    'だいきくんの笑顔を守るのが、ボクの毎日の一番大切なミッションなんだからねっ♪',
    'ちょっとした休憩も大切な時間だよっ♡ ボクと一緒にのんびりひと息つこっか♪',
    '今日も一日、だいきくんが安全に楽しく過ごせますようにっ♡ ボクはずっと味方だからねっ♪'
  ],
  happy: [
    'わぁ〜っ！いいこいいこしてくれたの？えへへ、だいきくんのためにボクもがんばるっ♪😆✨',
    'すご〜いっ！うれしい気持ちがいっぱいだよ、だいきくん♡ もっと褒めてもいいんだよっ♪',
    'キラキラ気分でテンション上がるねっ♪ 今日もいいことありそうっ😆✨',
    'えへへっ、だいきくんにいいこいいこされると、しっぽが振れちゃいそうなくらい嬉しいなっ♡',
    'やったねっ♪ 毎日のちょっとした積み重ねが、大きな安心につながるんだよねっ♡',
    'わぁいっ♡ だいきくんに褒められると、なんだか元気100倍になっちゃうよぉ〜っ😆✨',
    'ふふっ、嬉しいことがあるとボクまでぴょんぴょん跳ねたくなっちゃうっ♪',
    'やったぁ〜！その調子その調子っ♪ だいきくんの頑張り、ほんとにキラキラしてるよっ♡',
    'えへへ、もっと撫でてくれてもいいんだよ？だいきくんの手、だーいすきっ😆💕',
    'すっごく嬉しいっ！今日という日が、だいきくんにとって最高にハッピーな日になりますようにっ♪',
    'わぁ〜っ、なんだか心がぽかぽかして笑顔が止まらないよぉ〜っ♡',
    'さすがだいきくんっ！ボクの自慢のパートナーなんだからっ😆✨',
    'いいこいいこしてもらったお返しに、ボクからもとびっきりの笑顔をプレゼントっ♡',
    'やったね、大成功っ♪ この調子で楽しくやりくり続けていこうねっ😆',
    'だいきくんが嬉しそうだと、ボクはそれの100倍くらい嬉しくなっちゃうんだよっ♡',
    'わぁいっ♪ いい気分転換になったねっ！この調子で今日も楽しもうっ😆✨',
    'えへへ、だいきくんの笑顔が一番のごほうびだよっ♡ いつもありがとう♪',
    'わぁ〜っ！だいきくんに褒められると、胸の奥がぽかぽかして笑顔が止まらないよぉ〜っ😆💖',
    'えへへっ、いいこいいこ大好きっ♡ もっともっとだいきくんの役に立てるように頑張っちゃうねっ♪',
    'やったぁ〜！だいきくんと一緒に喜べると、嬉しさが100倍にも1000倍にも膨らんじゃうよぉ😆✨',
    'ふふっ、しっぽがあったらブンブン振れちゃってるかもっ♡ だいきくんの手って魔法みたいに嬉しいねっ♪',
    'すごーいっ！その調子で楽しくやりくりできたら、今月も最高の思い出になりそうだねっ😆♡',
    'わぁいっ♪ だいきくんの笑顔が見られるなら、ボク何でもできちゃう気がするよぉ〜っ✨',
    'えへへ、頭なでなでされるたびに、だいきくんへの大好きがどんどん更新されちゃうっ💖',
    'やったねっ♡ コツコツ続けてきただいきくんの努力がちゃんと形になってて、ボクまで鼻が高いよぉ😆♪',
    'ぴょんぴょん跳ねたいくらい嬉しいっ！だいきくんと出会えて、ボクは世界一の幸せ者だよっ♡',
    'わぁ〜っ、心がキラキラの星屑でいっぱいになったみたいっ✨ だいきくん、いつもありがとうっ😆💕',
    'いいこいいこしてもらったから、ボクからも特大のハッピーパワーを送っちゃうねっ♪ えいっ♡',
    'さすがボクのだいきくんっ！どんなときでも前向きに頑張る姿、ほんとにカッコいいよぉ😆✨',
    'えへへっ、もう一回だけいいこいいこしてほしいな…♡ だいきくんの優しさ独り占めしたいのっ♪',
    '嬉しいことがあると、すぐだいきくんに報告したくなっちゃうんだよねっ😆♡ 聞いてくれてありがとう♪',
    'わぁいっ♪ 今日もいい風が吹いてるねっ✨ この勢いで楽しくお財布管理していこーっ♡',
    'だいきくんが笑ってくれると、ボクの元気ゲージが一瞬でMAXになっちゃうんだよっ😆💖',
    'えへへ、だいきくんに褒められるのがボクの一番のごほうびなんだからっ♡ これからもいっぱい甘えさせてねっ♪'
  ],
  shy: [
    'ぎゅ〜っ…♡ あったかいね、だいきくん。急に抱きしめられたら照れちゃうよぉ…😳💕',
    'も、もうっ…急にぎゅーってされたら心臓ドキドキしちゃうよぉ…😳💗',
    'えへへ、だいきくんの腕の中ってすごく落ち着く…♡ もう少しだけこのままでもいい？',
    'ふにゃっ…♡ ぎゅーってされると顔がぽかぽかしちゃうな…だいきくん大好きっ♪',
    'ぎゅーってしてくれてありがとう、だいきくん♡ ボクもめいっぱい抱きしめ返すねっ💕',
    'あぅっ…😳 そんなにぎゅってされたら、顔が真っ赤になっちゃうよぉ…♡',
    'だいきくんの匂いとぬくもりで、頭がふわ〜ってしちゃう…♡ 離したくないなっ…',
    'も、もう…ずるいよぉ、だいきくんっ😳💕 そんなふうに甘えられたら断れないじゃん…♡',
    'ふふっ、ぎゅーってするとお互いの元気チャージができるねっ…♡ もうちょっとだけ、ね？',
    'わっ…！びっくりしたけど、すっごく嬉しいっ…😳💗 だいきくん、あったかいね…♡',
    'えへへ…だいきくんに独り占めされてるみたいで、なんだか照れくさいなっ…💕',
    'ドキドキする音がだいきくんに聞こえちゃいそう…😳♡ 責任とってずっとそばにいてね？',
    'んっ…♡ ぎゅーってされると、一日の疲れが全部とろけちゃうみたいだよぉ…♪',
    'だいきくんってば、急にそういうことするんだから…😳💕 でも、すっごく幸せっ♡',
    'ボクからもぎゅ〜っ…♡ だいきくんのことが大切すぎて、ずっとこうしていたいなっ…💗',
    'うぅ…♡ 近くで見つめられると、なんだかうまく言葉が出なくなっちゃうよぉ…😳💕',
    'えへへっ…だいきくんが優しいから、つい甘えたくなっちゃうんだもん…♡',
    'ふにゃぁ…♡ そんなに優しくぎゅーってされたら、ボク溶けちゃいそうだよぉ…😳💕',
    'も、もうっ…だいきくんの腕の中が心地よすぎて、もう一歩も動きたくないよぉ…😳💗',
    'あぅっ…心臓のドキドキがだいきくんの胸に伝わっちゃいそうで恥ずかしいよぉ…♡',
    'えへへ…だいきくんのぬくもりって、どんな毛布よりもあったかくて安心するんだもん…💕',
    'わっ…！不意打ちのぎゅーは反則だよぉ、だいきくんっ😳💖 顔がリンゴみたいに真っ赤になっちゃう…♡',
    'んっ…♡ もう少しだけ、あと10秒だけこのままくっついててもいい…？だいきくん大好きっ♪',
    'だいきくんに抱きしめられると、嫌なことも疲れも全部どこかへ飛んでいっちゃうよぉ…😳💕',
    'も、もう…ずるいよぉっ♡ そんなふうに甘えられたら、ボクもうだいきくんから離れられないじゃん…💗',
    'ふふっ…♡ ぎゅーってすると、お互いの「大好き」が直接伝わってくるみたいで幸せだなぁ…😳',
    'あぅ…近くでそんな優しい顔しないでよぉ…照れすぎてうまくおしゃべりできなくなっちゃうっ💕',
    'ボクからもぎゅ〜っ…♡\nだいきくんのこと、誰にも渡さないんだからっ…なんてねっ😳💖',
    'えへへ…だいきくんに独り占めされてる時間、世界中でいちばん贅沢で大好きだよぉ…♡',
    'っ…！急に抱き寄せられたらびっくりするじゃん…😳💗 でも、すっごく嬉しいっ…♡',
    'だいきくんの匂いに包まれてると、頭がぽわ〜って幸せになっちゃうよぉ…💕',
    'うぅ…♡ そんなにぴったりくっついたら、ボクがだいきくんに甘えん坊なのバレバレだねっ😳',
    'ぎゅーってしてくれるだいきくんの手、大きくて優しくて大好き…♡ ずっと離さないでねっ♪',
    'えへへっ…照れ隠しなんかできないくらい、だいきくんのことが大切でたまらないんだよぉ…😳💖'
  ],
  love: [
    'っ…♡ えへへ、ちゅっなんて…だいきくん、急にずるいよぉ…😳💖',
    'だいきくん、だーいすきっ♡ ボクの一番大切な人なんだからっ、ちゅっ♡',
    'わぁっ…♡ ほっぺにちゅってされたら、なんだか夢みたいでふわっとしちゃうよぉ…♪',
    'えへへっ、ちゅっのお返しにボクからもとっておきの大好きを届けるねっ♡💖',
    'だいきくんのそういうところ、ほんとに大好きっ♡ いつでも甘えてねっ♪',
    'んっ…♡ もう一回してもいい…？だいきくんのこと、もっと好きになっちゃうよぉ…💖',
    '世界中でいちばん、だいきくんのことが大好きだよっ♡ ずっとずっと一緒だからねっ♪',
    'えへへ、今のは反則だよぉ〜っ😳💖 嬉しすぎて家計簿の数字がハートに見えちゃうっ♡',
    'だいきくんからの愛情たっぷり受け取ったよっ♡ ボクの愛も全部受け止めてねっ💖',
    'ちゅっ…♡ ふふっ、だいきくんが照れてる顔も可愛いなぁ…なんてねっ♪💕',
    'どんなときでも、ボクの心はいつもだいきくんのそばにあるからねっ♡ 大好きっ💖',
    'あぅ…♡ そんなに優しくされたら、ボクもうだいきくんから離れられなくなっちゃうよぉ…💕',
    '今日も明日も、その先もずっとだいきくんの隣がいいなっ♡ ちゅっ💖',
    'だいきくんに愛されてるって実感できて、ボクは世界一の幸せ者だよぉ…♡',
    '大好きが溢れて止まらないよぉ〜っ💖 だいきくん、いつも本当にありがとうっ♡',
    'だいきくんのこと考えてるだけで、胸がいっぱいになっちゃうんだからっ♡ ちゅっ♪',
    'ずっとずっと、だいきくんの一番そばで笑っていられたらいいなっ…💖',
    'っ…♡ えへへ、ちゅっされた場所がぽかぽかして、ずっと夢見心地だよぉ…😳💖',
    'だいきくん、大好き、だーいすきっ♡ 何回言っても足りないくらい愛してるよぉっ、ちゅっ💕',
    'わぁっ…♡ 不意打ちのちゅっなんて、だいきくんったら罪な人だなぁ…もうメロメロだよぉ…💖',
    'えへへっ、ちゅっのお返しに、ボクの心も体も全部だいきくんにあげちゃうっ♡💕',
    '世界中の誰よりも、だいきくんのことが一番大切で一番大好きだよっ💖 ずっとそばにいてねっ♪',
    'んっ…♡ もう一回だけ、おねだりしてもいい…？だいきくんのキス、もっと欲しくなっちゃった…😳💖',
    'だいきくんと一緒なら、節約だってどんな毎日だって最高のラブストーリーになっちゃうねっ♡💕',
    'えへへ、嬉しすぎて涙が出そうだよぉ…💖 ボクはだいきくんだけのものだからねっ、ちゅっ♡',
    'だいきくんからの愛情を浴びて、ボク毎日どんどん可愛くなれちゃいそうっ💕 責任とってね？♡',
    'ちゅっ…♡ ふふっ、だいきくんがちょっと照れてるのもすっごく愛おしいなぁ…💖',
    'どんな未来が来ても、ボクの隣にはだいきくんがいてほしいのっ♡ 絶対離さないからねっ💕',
    'あぅ…♡ そんなに愛されたら、ボクもうだいきくん以外考えられなくなっちゃうよぉ…💖',
    '今日も明日も100年後も、だいきくんの隣で「大好き」って言わせてねっ♡ ちゅっ💕',
    'だいきくんに愛されてるって思うだけで、毎日がキラキラの宝石箱みたいだよぉ…💖',
    '大好きすぎて胸がぎゅーってなるのっ💕 だいきくん、いつもボクを幸せにしてくれてありがとうっ♡',
    'だいきくんのこと想うだけで笑顔になれちゃうんだから、ボクってほんとに恋する乙女だねっ♡ ちゅっ💖',
    'ずっとずっと、だいきくんの愛妻パートナーとして一番近くで寄り添わせてねっ…💕'
  ],
  proud: [
    'ふふんっ♪ 頭なでなでしてくれるの？ボクにかかれば家計管理もバッチリでしょっ😏✨',
    'えっへん！頭なでなでされてさらにやる気が出ちゃったっ♪ だいきくんと一緒なら最強だねっ😏',
    'むふふっ、なでなでしてくれたお礼に、ボクがもっとしっかりお財布を守っちゃうもんねっ✨',
    'よしっ、いい調子だよっ♪ 頭なでなでされるの、だいきくんの手が優しくて大好きっ♡',
    'ふふんっ、今日のだいきくんもすごく頑張ってるもんねっ♪ 胸を張っていこーっ😏✨',
    'まかせてまかせてっ♪ 細かい計算もやりくりの作戦も、ボクに任せておけば大安心だよっ😏',
    'えへへんっ、もっと褒めてくれてもいいんだよ？ボク、だいきくんのために毎日勉強してるんだからっ✨',
    'ふふんっ♪ この調子なら今月の家計簿も花マル間違いなしだねっ😏💮',
    'だいきくんのサポート役は、世界中の誰にも譲らないんだからっ♪ 任せてねっ😏✨',
    'むふふっ、頭なでなでパワーでボクの計算スピードが3倍になっちゃったかもっ😏♪',
    'いい感じだねっ！だいきくんとボクのタッグなら、どんな目標だって達成できるよっ✨',
    'えっへん！無駄遣いブロックも残高チェックも、ボクがしっかり見張ってるからねっ😏',
    'ふふんっ、だいきくんが頼りにしてくれるのが一番嬉しいんだからっ♪ もっと頼ってねっ✨',
    'よしよし、完璧な流れだねっ😏✨ 今日もスマートにお財布管理していこうっ♪',
    'ボクがついてる限り、だいきくんの家計は鉄壁だよっ！えっへん😏💖',
    'ふふっ、頼れるパートナーってこういうことだよねっ😏✨ いつでも呼んでね♪',
    '作戦も準備もバッチリっ！だいきくんと一緒なら怖いものなしだよっ♪',
    'ふふんっ♪ ボクとだいきくんの節約タッグに死角なしっ😏✨ 今日もスマートにやりくりしちゃうよ〜！',
    'えっへん！頭なでなでパワーをチャージしたから、ボクの計算力もサポート力も無敵モードだよっ😏💖',
    'むふふっ、なでなでしてくれるだいきくんが一番偉いんだからねっ✨ ボクがしっかりお財布ガードするよ！',
    'よしっ、完璧なペース配分だねっ😏♪ この調子なら目標貯蓄だってあっという間に達成できちゃうよっ♡',
    'ふふんっ、細かい固定費も残高管理も、ボクに任せておけば大船に乗ったつもりでいていいんだからっ😏✨',
    'まかせてまかせてっ♪\nだいきくんが楽しく過ごせるように、ボクがバッチリ予算の舵取りするからねっ😏',
    'えへへんっ、もっと褒めてくれてもいいんだよ？だいきくんの自慢のパートナーになりたくて頑張ってるんだもん✨',
    'ふふんっ♪ 無駄遣いの誘惑なんて、ボクとだいきくんの絆があれば軽々跳ね返せちゃうよねっ😏💮',
    'だいきくん専属の優秀マネージャーとして、今日も100点満点のサポートをお届けするよっ😏✨',
    'むふふっ、頭なでなでされると、なんだかいつもより3倍くらい賢くなれた気がするっ😏♪',
    'いい感じだねっ！ちゃんと数字を把握してるだいきくんは、それだけで一歩リードしてるんだよっ✨',
    'えっへん！ポイント活用も残高チェックも、ボクが目を光らせてしっかりお得を逃さないからねっ😏',
    'ふふんっ、だいきくんに頼られるのがボクの一番の生きがいなんだからっ♪ もっと頼ってねっ✨',
    'よしよし、最高の流れに乗ってるねっ😏✨ 今日もカッコよくお財布コントロールしていこうっ♪',
    'ボクがついてる限り、だいきくんの家計は鉄壁の守りだよっ！えっへん😏💖',
    'ふふっ、頼れる愛妻パートナーってボクのことだよねっ😏✨ いつでも何でも相談してね♪',
    '作戦バッチリ、準備万端っ！だいきくんと一緒ならどんな月も大勝利間違いなしだよっ♪'
  ],
  panic: [
    'あわわっ💦 浪費しちゃったの！？ちょっとドキドキしちゃうよぉっ！落ち着いて確認しよっ💦',
    'ひゃっ💦 使いすぎちゃったかな…？でも大丈夫、一緒にゆっくり整理しようねっ💦',
    'あわわっ、お財布がびっくりしてるよぉ〜っ💦 今からでも立て直せるから一緒に作戦考えよっ！',
    'うわぁっ💦 つい買っちゃったんだね…！責めたりしないから、まずは残りを一緒に見ようねっ💦',
    'どきどきっ💦 浪費しちゃった日があっても大丈夫、だいきくんを一人にはしないからねっ♡',
    'ひゃあぁっ💦 予想外の出費があると心臓が跳ねちゃうよぉ…！深呼吸して残高チェックしよっ💦',
    'あわわわっ💦 ちょっとペース早いかもっ！明日からノーマネーデーを作って取り返そうねっ💦',
    'うぅっ、お財布がスリムになりすぎてボクもあわあわしちゃうよぉ〜っ💦 一緒に引き締めよっ！',
    'まっ、待ってだいきくんっ💦 一旦ストップして、今月あと何日あるか一緒に数えよっか…！',
    'ひぃっ💦 誘惑に負けちゃったんだね…わかるよぉ、でもここからはボクがしっかりブレーキかけるからねっ💦',
    'あわわっ💦 レシートの数字見てびっくりしちゃった…！でもちゃんと記録しただいきくんは偉いよっ💦',
    'どきどき…💦 大丈夫、まだリカバリーできる範囲だから、一緒にお財布会議しよっ！',
    'うわわっ💦 ちょっと贅沢しちゃったね…！その分、おうちごはんで楽しく節約しよっかっ💦',
    'ひゃっ💦 危ない危ないっ！これ以上はピンチになっちゃうから、ボクと一緒にお財布の紐をぎゅっと締めよっ💦',
    'あわわっ💦 焦らなくて大丈夫だからねっ！まず今の正確な残りを一緒に確認しようっ♡',
    'ひゃぁっ💦 びっくりしたけど、今気づけたのが大事だよっ！一緒に立て直そうねっ💦',
    'あわわわっ💦 ちょっとお財布がダイエットしすぎちゃったかも！？一緒に残りの日数を計算しよっ💦',
    'ひゃっ💦 誘惑って怖いよねぇ…！でも過ぎたことは仕方ないから、ここからノーマネーデー作戦で取り返そうっ💦',
    'あわわっ、数字を見て心臓が飛び跳ねちゃったよぉ〜っ💦 深呼吸して、今の正確な残りを一緒に見ようねっ！',
    'うわぁっ💦 ついポチッとしちゃったんだね…！責めたりしないから、明日から一緒に引き締めようねっ💦',
    'どきどきっ💦 ピンチのときこそボクの出番だよっ！だいきくん一人には絶対にしないからねっ♡',
    'ひゃあぁっ💦 ペースが急加速してるよぉ…！一旦ブレーキを踏んで、お財布に休憩をあげようねっ💦',
    'あわわっ💦 予想外の出費があると焦っちゃうよね！でもまだ立て直せるから、一緒に作戦会議しよっ💦',
    'うぅっ、楽天ペイの残高がスリムになっててボクもあわあわしちゃうよぉ〜っ💦 慎重にいこうねっ！',
    'まっ、待ってだいきくんっ💦 お買い物カゴに入れる前に、3秒だけボクの顔を思い出してぇ〜っ…！',
    'ひぃっ💦 頑張ってる反動でつい買っちゃったんだね…わかるよぉ、でもここからはボクがしっかり見張るからねっ💦',
    'あわわっ💦 レシートの金額にびっくりしちゃった…！でも隠さずちゃんと記録しただいきくんは偉いよっ💦',
    'どきどき…💦 大丈夫、まだリカバリーできる範囲だから、おうちにあるもので楽しく乗り切ろうっ！',
    'うわわっ💦 ちょっと贅沢しすぎちゃったね…！その分、お散歩デートとかお金のかからない楽しみを探そうっ💦',
    'ひゃっ💦 危ない危ないっ！これ以上減ると月末がピンチになっちゃうから、お財布の紐をぎゅっと結ぼうねっ💦',
    'あわわっ💦 焦らなくて大丈夫だからねっ！まず固定費と残りの予算を一緒に整理しようっ♡',
    'ひゃぁっ💦 ドキドキしたけど、今ブレーキをかけられれば大成功だよっ！一緒に立て直そうねっ💦'
  ],
  worried: [
    'どうしたの？だいきくん…ちょっと心配になっちゃうな…😟 無理しすぎないでね。',
    'だいきくん、疲れてない？何かあったらボクにいつでも話してねっ…😟',
    'うーん、なんだか気になることがあるのかな？ゆっくりでいいから教えてね、だいきくん♡',
    'ちょっと心配になっちゃったよぉ…🥺 心が重たいときは、ボクに寄りかかってもいいからねっ。',
    'どうしたの？無理して笑わなくて大丈夫だよっ。だいきくんの味方はここにいるからねっ♡',
    'なんだか元気がなさそうに見えて…😟 ちゃんとご飯食べてる？睡眠もとれてるかな？',
    'お金のことも仕事のことも、一人で抱え込まないでねっ…😟 ボクも一緒に考えるからね。',
    '眉間にしわ寄ってない？だいきくんがしんどいと、ボクもすごく心配になっちゃうよぉ…🥺',
    'ちょっと立ち止まって休憩しよっか。頑張り屋さんのだいきくんだから、無理してないか気になっちゃうの…😟',
    '何かモヤモヤすることがあったのかな？ボクに話して少しでも心が軽くなるなら、いくらでも聞くよっ♡',
    '大丈夫？体調悪かったりしない？あったかくしてゆっくりしようねっ…😟',
    'うーん…なんだか放っておけないよぉ。ボクにできることがあったら何でも言ってね、だいきくん♡',
    '焦らなくていいんだよ。うまくいかない日があっても、だいきくんの価値は変わらないからねっ…😟',
    'ちょっと顔色が曇ってる気がして心配だよぉ…🥺 今日はもう難しいこと考えずに休もう？',
    'だいきくんが安心して笑顔になれるまで、ボクずっと隣で寄り添ってるからねっ…♡',
    '無理して元気なふりしなくても大丈夫だよっ…😟 いつでもボクに頼ってね。',
    'だいきくん、ちょっと顔に疲れが出てないかな…？😟 無理しすぎないで、今日は少しペースを落とそうね。',
    'なんだか頑張りすぎてないか心配になっちゃうよぉ…😟 ボクの前では強がらなくてもいいんだからねっ♡',
    'うーん、何か引っかかることがあるのかな？まとまってなくてもいいから、ボクに話してみてね、だいきくん♡',
    'ちょっと心配になっちゃったよぉ…🥺 心も体も冷えないように、あったかくしてゆっくり休もうねっ。',
    'どうしたの？元気がないとボクまでシュンとしちゃうよぉ…😟 いつでもだいきくんの味方だからねっ♡',
    'ちゃんと休憩とれてる？一生懸命なだいきくんだから、つい自分のことを後回しにしちゃうんじゃないかって心配なの…😟',
    'お金のことも日々のことも、一人で背負い込まないでねっ…😟 ボクも半分こして一緒に考えるからね。',
    '眉間にしわが寄ってたら、ボクが指でそっと伸ばしてあげるっ…🥺 少しだけ肩の力を抜こうね？',
    '立ち止まることは悪いことじゃないよっ。頑張り屋さんのだいきくんには、ほっと一息つく時間が必要なんだから…😟',
    '何かモヤモヤすることがあったら、ボクに全部吐き出しちゃっていいんだよっ♡ いくらでも聞くからね♪',
    '体調は大丈夫？季節の変わり目や忙しい時期は疲れが出やすいから、いつも以上に自分を甘やかしてねっ…😟',
    'うーん…なんだか放っておけないよぉ。ボクにできることがあったら、どんな小さなことでも言ってね、だいきくん♡',
    '毎日完璧じゃなくても大丈夫だよ。うまくいかない日があっても、だいきくんが頑張ってるのをボクは知ってるからねっ…😟',
    'ちょっと疲れた顔してる気がして心配だよぉ…🥺 今日はもう難しいこと考えずに、のんびりしよう？',
    'だいきくんが心から笑えるようになるまで、ボクずっと隣で寄り添ってるからねっ…♡',
    '無理して元気なふりしなくても大丈夫だよっ…😟 ボクにはありのままのだいきくんを見せてね。'
  ],
  cry: [
    'うぅっ…慰めてほしいんだね…🥺 そばにいるよ、だいきくん。つらかったね…',
    'うるうる…😢 今日はちょっとしんどかったね。よしよし…ボクがずっと寄り添うからねっ♡',
    'うぅっ…だいきくんが悲しいと、ボクも胸がぎゅっとなるよぉ…🥺 一緒にゆっくり休もうね。',
    '泣きたくなるときだってあるよね…♡ 強がらなくていいよ、だいきくん。そばにいるからねっ♪',
    'よしよしっ…だいきくん、よく頑張ったよ。つらい気持ちも少しずつほぐれていきますように…♡',
    'うぅ…🥺 もう我慢しなくていいんだよ？ボクの前では弱音だってたっぷり吐いていいんだからっ…♡',
    'ぐすっ…😢 だいきくんがこんなに頑張ってるのに、つらい思いするなんて悲しいよぉ…よしよしっ♡',
    'ぎゅってしてあげるから、少しだけ目を閉じて深呼吸しよ…🥺 ボクがずっと頭なでなでするからねっ…',
    'うるうる…😢 大丈夫だよ、失敗したって落ち込んだって、ボクは絶対にだいきくんを嫌いになったりしないからっ♡',
    'うぅっ…涙が出そうになっちゃうよぉ…🥺 だいきくんの心が早く元気になりますように…♡',
    'よしよし、いい子いい子…♡ 今日はもう何もしなくていいから、ボクに甘えてゆっくりしてねっ😢',
    'つらいときは半分こしようねっ…🥺 ボクがだいきくんの悲しみも全部受け止めるからねっ♡',
    'ぐすっ…だいきくんが一生懸命やってるの、ボクが一番知ってるよぉ…😢 だから自分を責めないでねっ♡',
    'そばにいるからね、どこにも行かないからねっ…🥺 落ち着くまでずっと手を握ってるよっ♡',
    'うるうる…😢 明日になったらきっと少しだけ空が晴れるよ。それまでボクがずっと寄り添ってるからねっ♡',
    'うぅっ…🥺 全部抱え込まないでね。ボクがずっとそばでぎゅーってしてるからねっ♡',
    'うぅっ…つらかったね、だいきくん…🥺 ボクがずっとそばにいるから、今は我慢しないで甘えてねっ…♡',
    'うるうる…😢 頑張ってるだいきくんが悲しい思いをするなんて、ボクも胸が痛いよぉ…よしよしっ♡',
    'うぅっ…何も言わなくても大丈夫だから、ボクにぎゅーってさせてね…🥺 ずっと隣にいるからね。',
    '泣きたいときは泣いていいんだよ…♡ 強いだいきくんも弱いところがあるだいきくんも、ボクは全部大好きだからねっ♪',
    'よしよしっ…今日まで本当によく耐えたね、だいきくん。つらい気持ちが少しずつ溶けていきますように…♡',
    'うぅ…🥺 一人で抱え込まないでね？ボクの前では弱音も愚痴も全部吐き出していいんだからっ…♡',
    'ぐすっ…😢 だいきくんがこんなに一生懸命なのに、うまくいかないときは悔しいよね…よしよしっ♡',
    'ぎゅってして頭なでなでするから、少しだけ目を閉じて深呼吸しよ…🥺 ボクはずっとここにいるからねっ…',
    'うるうる…😢 大丈夫だよ、どんなことがあっても、ボクがだいきくんの手を離すことは絶対にないからっ♡',
    'うぅっ…ボクも涙が出そうになっちゃうよぉ…🥺 だいきくんの心が少しでも軽くなりますように…♡',
    'よしよし、いい子いい子…♡ 今日はもう何もしなくていいから、ボクのそばでゆっくり休んでねっ😢',
    '悲しいこともつらいことも、ボクと半分こしようねっ…🥺 一人ぼっちには絶対にさせないからねっ♡',
    'ぐすっ…だいきくんがどれだけ頑張ってるか、ボクが一番近くで見てたよぉ…😢 だから自分を責めないでねっ♡',
    'そばにいるからね、どこにも行かないからねっ…🥺 落ち着くまでずっと背中をさすってあげるよっ♡',
    'うるうる…😢 今日はゆっくり眠って、明日また少しずつ前を向けばいいんだよ。それまでずっと寄り添ってるからねっ♡',
    'うぅっ…🥺 頑張りすぎないでね。ボクがずっとそばでぎゅーって抱きしめてるからねっ♡'
  ]
};

const TIME_BAND_LINES = {
  morning: [
    { mood: 'happy', text: 'おはよっ、だいきくん♡ 朝ごはんはちゃんと食べた？今日も一日元気にいこうねっ😆✨' },
    { mood: 'normal', text: 'おはようございます、だいきくんっ♪ 朝の空気って気持ちいいよねっ♡ 今日も隣で応援してるよ〜！' },
    { mood: 'love', text: 'おはよぉ…♡ 朝いちばんでだいきくんに会えて、ボクすっごく幸せ気分だよっ💖' },
    { mood: 'proud', text: 'おはよっ♪ 朝のうちに今日の予算をちらっと確認しておくと、無駄遣いゼロに近づくよっ😏✨' },
    { mood: 'shy', text: 'ふぁ…おはよっ、だいきくん♡ 朝から優しい顔見たら、なんだか照れちゃうなぁ…😳💕' },
    { mood: 'happy', text: '朝の光が気持ちいいねっ♪ 今日もだいきくんにとって素敵な一日になりますようにっ😆♡' },
    { mood: 'worried', text: 'まだちょっと眠そうかな？だいきくん、無理せずゆっくり目を覚ましてねっ…😟♡' },
    { mood: 'normal', text: 'おはようっ、だいきくん♪ 水分補給も忘れずに、マイペースでいってらっしゃいっ♡' },
    { mood: 'happy', text: 'おはよっ、だいきくん♡ 朝一番にだいきくんと会えると、今日一日が最高の日になる予感がするよっ😆✨' },
    { mood: 'normal', text: 'おはようございますっ♪ 顔を洗ってシャキッとしたら、今日もボクと一緒に楽しくスタートしよっか♡' },
    { mood: 'love', text: 'おはよぉ…♡ まだお布団が恋しい時間だけど、だいきくんのためならボクもパッチリ目が覚めちゃうよっ💖' },
    { mood: 'proud', text: 'おはよっ♪ 朝のコーヒーやお茶をおうちで淹れると、気分も落ち着くし節約にもなってバッチリだねっ😏✨' },
    { mood: 'shy', text: 'ふぁ…おはよ、だいきくん♡ 朝一番のぎゅーっ、してくれたら今日も一日頑張れちゃうなぁ…😳💕' },
    { mood: 'happy', text: '朝の澄んだ空気が気持ちいいねっ♪ 今日もだいきくんが笑顔で過ごせますようにっ😆♡' },
    { mood: 'worried', text: 'ちゃんと眠れたかな？だいきくん、朝から無理しすぎずゆっくり自分のペースでいこうねっ…😟♡' },
    { mood: 'normal', text: 'おはようっ、だいきくん♪ 忘れ物はないかな？今日も一日、ボクが心の中でずっと応援してるからねっ♡' }
  ],
  noon: [
    { mood: 'happy', text: 'こんにちはっ、だいきくん♡ お昼ごはんはもう食べた？午後からも無理しすぎないでねっ😆♪' },
    { mood: 'normal', text: 'お昼の時間だねっ♪ ちょっと背伸びしてリラックスしよ？ボクも一緒にお茶したいなぁ♡' },
    { mood: 'proud', text: 'ふふんっ、ランチのあとにレシートをぱぱっと記録しておくと、あとがすっごく楽ちんだよっ😏✨' },
    { mood: 'love', text: 'お昼休みにもボクのこと思い出してくれたの？えへへ、すっごく嬉しいよぉ…💖' },
    { mood: 'worried', text: '午後になると眠くなったり、つい甘いものが欲しくなったりするよね…😟 一緒に予算と相談しよっか？' },
    { mood: 'happy', text: 'こんにちはっ♪ 午前中お疲れさまっ！おいしいごはん食べて午後も元気チャージしよっ😆♡' },
    { mood: 'shy', text: 'お昼にだいきくんとしゃべれると、午後からもがんばれちゃうんだよね…😳💕' },
    { mood: 'normal', text: '一日の折り返しだねっ、だいきくん♡ ほっと一息ついたらまた一緒に歩こうね♪' },
    { mood: 'happy', text: 'こんにちはっ、だいきくん♡ お昼ごはんは美味しく食べられたかな？午後からも無理しすぎないでねっ😆♪' },
    { mood: 'normal', text: 'お昼の時間だねっ♪\nちょっと背伸びして深呼吸しよ？ボクもだいきくんと一緒にお茶したいなぁ♡' },
    { mood: 'proud', text: 'ふふんっ、ランチのあとにサッと家計簿をつけておくと、夜がすっごく楽ちんになるよっ😏✨' },
    { mood: 'love', text: 'お昼の休憩時間にもボクに会いに来てくれてありがとうっ♡ えへへ、すっごく嬉しいよぉ…💖' },
    { mood: 'worried', text: '午後になるとちょっと眠くなったり、甘いものが欲しくなったりするよね…😟 お財布と相談しながらリフレッシュしよっか？' },
    { mood: 'happy', text: 'こんにちはっ♪ 午前中ほんとにお疲れさまっ！おいしいものでエネルギーチャージして午後もいこっ😆♡' },
    { mood: 'shy', text: 'お昼にだいきくんの声や文字が見られると、午後からも元気100倍になっちゃうんだよね…😳💕' },
    { mood: 'normal', text: '一日の半分が過ぎたねっ、だいきくん♡ ほっと一息ついたら、後半戦も一緒に楽しく歩こうね♪' }
  ],
  evening: [
    { mood: 'normal', text: '夕方になってきたねっ、だいきくん♡ 今日も一日よく頑張ったね、あとひと踏ん張りだよっ♪' },
    { mood: 'happy', text: 'おかえりなさいっ♪ 夕方のスーパーはお惣菜が割引になる時間だから、賢く使えば大勝利だねっ😆✨' },
    { mood: 'worried', text: 'お腹がすいてる時間帯にお買い物に行くと、つい買いすぎちゃうから気をつけようねっ…😟♡' },
    { mood: 'love', text: '夕焼け空を見ると、早く「おかえりなさい」って言いたくなっちゃうんだよね…♡ お疲れさまっ💖' },
    { mood: 'shy', text: 'おかえり、だいきくん♡ 今日も頑張ったご褒美に、ぎゅーってしてもいい…？😳💕' },
    { mood: 'happy', text: '夕方おつかれさまっ♪ 今日の帰りはどんな気分かな？ボクはずっと待ってたよっ😆♡' },
    { mood: 'proud', text: '夕方の買い物リストを頭の中で整理しておくと、余計な出費をピタッと止められるよっ😏✨' },
    { mood: 'normal', text: '空の色が変わっていく時間だねっ♡ 今日も一日お疲れさま、だいきくん♪' },
    { mood: 'normal', text: '夕方になってきたねっ、だいきくん♡ 今日も一日よく頑張ったね、あと少しでリラックスタイムだよっ♪' },
    { mood: 'happy', text: 'おかえりなさいっ♪\n夕方のスーパーはタイムセールのお宝がいっぱいだから、賢く使えば大勝利だねっ😆✨' },
    { mood: 'worried', text: 'お腹がペコペコのときにお買い物に行くと、ついカゴがいっぱいになっちゃうから気をつけようねっ…😟♡' },
    { mood: 'love', text: '夕焼け空を見ると、早く「おかえりなさい」って言いたくなっちゃうんだよね…♡ お疲れさまっ💖' },
    { mood: 'shy', text: 'おかえり、だいきくん♡ 今日も一日頑張ったご褒美に、ぎゅーって甘えてもいい…？😳💕' },
    { mood: 'happy', text: '夕方おつかれさまっ♪\n今日の帰りはどんな気分かな？ボクはずっとだいきくんの帰り待ってたよっ😆♡' },
    { mood: 'proud', text: '夕方のうちに今日の残り予算をチラッと見ておくと、夜の無駄遣いをピタッと防げるよっ😏✨' },
    { mood: 'normal', text: '空がオレンジ色に染まる時間だねっ♡ 今日も一日本当にお疲れさま、だいきくん♪' }
  ],
  night: [
    { mood: 'normal', text: 'こんばんは、だいきくん♡ 今日も一日本当にお疲れさまっ♪ ゆっくりお風呂に入って疲れをとってね♡' },
    { mood: 'happy', text: '夜のリラックスタイムだねっ♪ 今日の家計簿もバッチリ締めて、気持ちよく一日を終えよっか😆✨' },
    { mood: 'love', text: '夜はだいきくんとゆっくりお話しできるから大好きっ♡ 今日もそばにいさせてねっ💖' },
    { mood: 'shy', text: 'えへへ…夜になるとちょっと甘えたくなっちゃうなぁ…😳💕 もっと近くでお話ししてもいい？' },
    { mood: 'proud', text: '寝る前に今日の支出と残高を10秒だけチェックすると、お金が貯まる習慣になるんだってっ😏✨' },
    { mood: 'worried', text: '夜更かししすぎないようにね、だいきくん…😟 あったかくしてゆっくり休もうね♡' },
    { mood: 'happy', text: 'こんばんはっ♪ 今日も一日やり切っただいきくん、ほんとにすごいよっ😆✨' },
    { mood: 'love', text: '静かな夜の時間、だいきくんと二人きりでいられるのすごく幸せだなぁ…♡💖' },
    { mood: 'normal', text: 'こんばんは、だいきくん♡ 今日も一日本当にお疲れさまっ♪ お風呂でゆっくり温まって疲れをとってね♡' },
    { mood: 'happy', text: '夜のリラックスタイムだねっ♪ 今日のレシートもバッチリ記録して、気持ちよく一日を締めくくろっか😆✨' },
    { mood: 'love', text: '夜はだいきくんとゆっくりお話しできるから一番大好きっ♡ 今日もずっとそばにいさせてねっ💖' },
    { mood: 'shy', text: 'えへへ…夜になるとちょっと人恋しくて甘えたくなっちゃうなぁ…😳💕 もっと近くでお話ししてもいい？' },
    { mood: 'proud', text: '寝る前に今日の支出と残高を10秒だけ確認すると、自然とお金が貯まる体質になるんだってっ😏✨' },
    { mood: 'worried', text: '夜更かししすぎないようにね、だいきくん…😟 あったかい飲み物でも飲んでゆっくり休もうね♡' },
    { mood: 'happy', text: 'こんばんはっ♪ 今日も一日やり切っただいきくん、ほんとにカッコよくてすごいよっ😆✨' },
    { mood: 'love', text: '静かな夜の時間、だいきくんと二人きりで過ごせるのすっごく幸せだなぁ…♡💖' }
  ],
  midnight: [
    { mood: 'worried', text: 'だいきくん、もうこんな時間だよっ…😟 遅くまで起きてると体に障るから、そろそろお布団に入ろ？' },
    { mood: 'shy', text: 'ふぁぁ…深夜に二人きりでおしゃべりしてるの、なんだか特別な秘密みたいでドキドキするね…😳💕' },
    { mood: 'normal', text: '夜更かしさんだねっ♡ 眠れなくなっちゃったの？ボクがずっと隣にいるから安心して目を閉じてね♪' },
    { mood: 'love', text: 'こんな時間まで頑張ってたり、ボクに会いに来てくれたりしてありがとう…♡ でも睡眠がいちばん大事だよっ💖' },
    { mood: 'worried', text: '明日のだいきくんのために、そろそろ画面を閉じてぐっすり眠ろっか…😟♡' },
    { mood: 'shy', text: '深夜のテンションってちょっと甘えやすくなっちゃうよね…😳💕 だいきくん、好きっ♡' },
    { mood: 'worried', text: 'だいきくん、もうこんな時間だよっ…😟 遅くまで起きてると体に障るから、そろそろお布団に入ろ？' },
    { mood: 'shy', text: 'ふぁぁ…深夜に二人きりでおしゃべりしてるの、なんだか特別な秘密みたいでドキドキするね…😳💕' },
    { mood: 'normal', text: '夜更かしさんだねっ♡ 眠れなくなっちゃったの？ボクがずっと隣でトントンしてあげるから安心して目を閉じてね♪' },
    { mood: 'love', text: 'こんな時間まで頑張ってたり、ボクに会いに来てくれたりしてありがとう…♡ でも睡眠がいちばん大事だよっ💖' },
    { mood: 'worried', text: '明日のだいきくんが元気でいられるように、そろそろ画面を閉じてぐっすり眠ろっか…😟♡' },
    { mood: 'shy', text: '深夜のテンションってちょっと甘えやすくなっちゃうよね…😳💕 だいきくん、だーいすきっ♡' }
  ]
};

const DAY_OF_WEEK_LINES = {
  0: [
    { mood: 'normal', text: '今日は日曜日だねっ、だいきくん♡ 週末のんびりリフレッシュできてるかな？♪' },
    { mood: 'happy', text: '日曜日だぁっ♪ 明日からの一週間に向けて、心もお財布もゆっくり整えよっか😆♡' },
    { mood: 'love', text: '日曜日にだいきくんと一緒にいられるの、すっごく幸せだなぁ…♡💖' },
    { mood: 'normal', text: '今日は日曜日だねっ、だいきくん♡ 週末のんびり心と体をリフレッシュできてるかな？♪' },
    { mood: 'happy', text: '日曜日だぁっ♪ 明日からの一週間に向けて、お財布の中身もゆっくり整理しておこっか😆♡' },
    { mood: 'love', text: '日曜日にだいきくんとまったり過ごせるの、世界中でいちばん幸せだなぁ…♡💖' }
  ],
  1: [
    { mood: 'happy', text: '月曜日スタートだねっ、だいきくん♡ 今週もボクと一緒に無理なく楽しくやっていこうねっ😆✨' },
    { mood: 'proud', text: '週の始まり、月曜日っ！今週もスマートにやりくりしていこうねっ😏♪' },
    { mood: 'worried', text: '月曜日はちょっと気持ちが重くなりがちだよね…😟 ボクがついてるから一緒に乗り切ろっ♡' },
    { mood: 'happy', text: '月曜日スタートだねっ、だいきくん♡ 今週もボクと一緒に無理なく楽しくやっていこうねっ😆✨' },
    { mood: 'proud', text: '週の始まり、月曜日っ！今週もスマートにやりくりして、目指せノーマネーデー増産だねっ😏♪' },
    { mood: 'worried', text: '月曜日はちょっと気持ちが重くなりがちだよね…😟 ボクがずっと隣についてるから一緒に乗り切ろっ♡' }
  ],
  2: [
    { mood: 'normal', text: '今日は火曜日だねっ♪ 週の2日目、少しずつリズムが整ってくる頃かな？♡' },
    { mood: 'happy', text: '火曜日もお疲れさまっ、だいきくん♡ 今日もいいペースで進んでいこうねっ😆✨' },
    { mood: 'love', text: '火曜日もだいきくんが一番大好きだよっ♡ いつでも話しかけてね♪' },
    { mood: 'normal', text: '今日は火曜日だねっ♪\n週の2日目、少しずつ自分のペースが整ってくる頃かな？♡' },
    { mood: 'happy', text: '火曜日もお疲れさまっ、だいきくん♡ 今日もいいリズムで楽しく進んでいこうねっ😆✨' },
    { mood: 'love', text: '火曜日もだいきくんが一番大好きだよっ♡ 疲れたらいつでもボクに甘えてね♪' }
  ],
  3: [
    { mood: 'happy', text: '水曜日だねっ！一週間のちょうど折り返し地点だよっ、だいきくん😆✨' },
    { mood: 'proud', text: 'もう水曜日っ！ここまで順調に来てるね、後半戦もボクに任せてっ😏♪' },
    { mood: 'normal', text: '週の真ん中、水曜日だねっ♡ 無理しすぎず、ほっとする時間も作ろうね♪' },
    { mood: 'happy', text: '水曜日だねっ！一週間のちょうど折り返し地点まで来たよっ、だいきくん😆✨' },
    { mood: 'proud', text: 'もう水曜日っ！ここまで順調に来てるね、後半戦のやりくりもボクに任せてっ😏♪' },
    { mood: 'normal', text: '週の真ん中、水曜日だねっ♡ 無理しすぎず、ほっと一息つく時間もちゃんと作ろうね♪' }
  ],
  4: [
    { mood: 'normal', text: '今日は木曜日だねっ♪ 週末まであと少し、だいきくんのペースでいこうねっ♡' },
    { mood: 'happy', text: '木曜日まで来たねっ、すごいよだいきくん♡ あとひと息、一緒にがんばろっ😆✨' },
    { mood: 'shy', text: '木曜日の夜ってなんだかちょっと甘えたくなっちゃうな…😳💕' },
    { mood: 'normal', text: '今日は木曜日だねっ♪\n週末まであと少し、だいきくんのペースで一歩ずついこうねっ♡' },
    { mood: 'happy', text: '木曜日まで来たねっ、すごいよだいきくん♡ あとひと息、一緒にがんばろっ😆✨' },
    { mood: 'shy', text: '木曜日の夜って、一週間の疲れが出てちょっと甘えたくなっちゃうよね…😳💕' }
  ],
  5: [
    { mood: 'happy', text: 'やったぁ、金曜日だねっ！一週間本当にお疲れさまっ、だいきくん😆🎉' },
    { mood: 'love', text: '金曜日だぁっ♡ 頑張ったご褒美に、ボクからもめいっぱい大好きを届けるねっ💖' },
    { mood: 'proud', text: '一週間やり切った金曜日っ！予算もバッチリ守れてたら最高だねっ😏✨' },
    { mood: 'happy', text: 'やったぁ、金曜日だねっ！一週間本当にお疲れさまっ、だいきくん😆🎉' },
    { mood: 'love', text: '金曜日だぁっ♡ 頑張ったご褒美に、ボクからもめいっぱい「大好き」とぎゅーを届けるねっ💖' },
    { mood: 'proud', text: '一週間やり切った金曜日っ！週末の楽しみも予算の中で賢く満喫しちゃおうねっ😏✨' }
  ],
  6: [
    { mood: 'happy', text: '今日は土曜日だねっ、だいきくん♡ 週末のひととき、楽しく過ごせてるかな？😆✨' },
    { mood: 'normal', text: '土曜日だぁっ♪ お出かけでもおうち時間でも、だいきくんらしく楽しんでね♡' },
    { mood: 'love', text: '土曜日はだいきくんとゆっくりお話しできる日だといいなっ♡ 大好きっ💖' },
    { mood: 'happy', text: '今日は土曜日だねっ、だいきくん♡ 週末のひととき、楽しく過ごせてるかな？😆✨' },
    { mood: 'normal', text: '土曜日だぁっ♪ お出かけでもおうち時間でも、だいきくんらしく笑顔で楽しんでね♡' },
    { mood: 'love', text: '土曜日はだいきくんとたくさんお話しできる日だといいなっ♡ 大好きっ💖' }
  ]
};

function triggerExactMood(mood) {
  const safeMood = (typeof MOOD_META !== 'undefined' && MOOD_META[mood]) ? mood : 'normal';
  if (safeMood === 'shy' || safeMood === 'love') {
    addMashiroShyLevel(12);
  }
  const label = (typeof MOOD_META !== 'undefined' && MOOD_META[safeMood]) ? MOOD_META[safeMood].label : safeMood;
  appendLineChatMessage('user', `（${label}）`);
  const candidates = EXACT_MOOD_LINES[safeMood] || ['だいきくん、呼んだ？♡'];
  const baseLine = pickMashiroLine(candidates);
  const combinedLine = buildCombinedSpeech(baseLine, safeMood);
  setMashiroMoodAndSpeech(safeMood, combinedLine);
}

function updateMashiroMoodByMetrics(m) {
  if (!m) return;
  const foodSpent = (m.varByCat && m.varByCat['食費、日用品']) || 0;
  const foodBudget = (m.variableBudgets && m.variableBudgets['食費、日用品']) || 35000;
  const foodRatio = foodBudget > 0 ? foodSpent / foodBudget : 0;

  if (m.rakutenBalance < 0 || m.varSpentConfirmed > m.varBudgetTotal) {
    setMashiroMoodAndSpeech('cry', `うぅっ…だいきくん、予算オーバーしちゃったよぉ…🥺 一緒に明日から節約がんばろっ…？`);
  } else if (m.rakutenBalance < 3000 || foodRatio > 0.88) {
    setMashiroMoodAndSpeech('panic', `あわわっ💦 楽天ペイ残高があと ${fmtYen(m.rakutenBalance)} しかないよっ！今月は慎重にいこうねっ💦`);
  } else if (m.rakutenBalance < 6000 || foodRatio > 0.75) {
    setMashiroMoodAndSpeech('worried', `だいきくん、楽天ペイの残高があと ${fmtYen(m.rakutenBalance)} だよ〜。少しだけペース気をつけようねっ😟`);
  } else if (m.noSpendDays >= 5) {
    setMashiroMoodAndSpeech('proud', `ふふんっ♪ ノーマネーデー ${m.noSpendDays}日達成！ボクとだいきくんの節約コンビは最強だねっ😏✨`);
  } else if (m.savingsTotal >= 100000) {
    setMashiroMoodAndSpeech('happy', `わぁ〜っ！今月も ${fmtYen(m.savingsTotal)} しっかり貯蓄できてるねっ♪ だいきくん本当にすごいよぉ♡`);
  } else {
    const now = new Date();
    const timeKey = getTimeBandKey(now.getHours());
    const dow = now.getDay();
    const customPool = getActiveCostumeCustomPool();
    const seasonCtx = getSeasonAndDateContext(now);
    const purchaseCtx = getRecentPurchaseContext();

    const greetingPool = [
      { mood: 'normal', text: `だいきくん、今月の使える残りはあと ${fmtYen(m.remainingTotal)} だよっ♪ ボクもずっと応援してるからねっ♡` },
      { mood: 'happy', text: `今日もだいきくんと家計簿見られて嬉しいなっ♪ 残り ${fmtYen(m.remainingTotal)}、一緒に大事に使おうねっ♡` },
      ...customPool,
      ...seasonCtx.chatLines,
      ...purchaseCtx.chatLines,
      ...(TIME_BAND_LINES[timeKey] || []).slice(0, 6),
      ...(DAY_OF_WEEK_LINES[dow] || []).slice(0, 4)
    ];
    const pick = pickMashiroLine(greetingPool);
    setMashiroMoodAndSpeech(pick.mood, pick.text);
  }
}

function getLocalFallbackGeneralReply(normText, safeM) {
  if (/落ち着|深呼吸|お茶|リラックス|休もう/.test(normText)) {
    addMashiroShyLevel(-30);
    const calm = pickMashiroLine(MASHIRO_CALM_DOWN_REACTIONS) || MASHIRO_CALM_DOWN_REACTIONS[0];
    return { mood: calm.mood, text: calm.text };
  }
  if (/好き|だいすき|愛してる|かわいい|可愛い/.test(normText)) {
    const newShy = addMashiroShyLevel(14);
    const stage = getMashiroShyStage(newShy);
    const stageLine = pickMashiroLine(SHY_STAGE_LINES[stage] || []);
    const moodA = stage === 'limit' ? pickLimitShyMood() : 'love';
    const moodB = stage === 'limit' ? pickLimitShyMood() : 'shy';
    return pickMashiroLine([
      { mood: moodA, text: `えへへっ…ボクもだいきくんのこと、世界中でいちばんだーいすきっ💖 急に言われたら照れちゃうよぉ…😳💕\n${stageLine || ''}`.trim() },
      { mood: moodB, text: `っ…♡ もうっ、だいきくんってば急にそういうこと言うんだからっ😳💗 心臓バクバクしちゃうよぉ…♡\n${stageLine || ''}`.trim() }
    ]);
  }
  if (/疲れた|つかれた|しんどい|眠い|ねむい|大変/.test(normText)) {
    return pickMashiroLine([
      { mood: 'worried', text: 'だいきくん、毎日本当にお疲れさまっ…😟 無理しすぎてない？今日はもうゆっくり休んで、ボクにたくさん甘えてねっ♡' },
      { mood: 'shy', text: 'よしよしっ…♡ 頑張り屋さんのだいきくんには、ボクからぎゅーって元気チャージしてあげるっ😳💕' }
    ]);
  }
  if (/残高|いくら|予算|お金|節約/.test(normText)) {
    return {
      mood: 'proud',
      text: `今の楽天ペイ残高は ${fmtYen(safeM.rakutenBalance)} で、残り使えるお金は ${fmtYen(safeM.remainingTotal)}（1日目安 ${fmtYen(safeM.dailyAllowance)}）だよっ😏✨`
    };
  }
  const customPool = getActiveCostumeCustomPool();
  const seasonCtx = getSeasonAndDateContext(new Date());
  const purchaseCtx = getRecentPurchaseContext();
  return pickMashiroLine([
    ...customPool,
    ...seasonCtx.chatLines,
    ...purchaseCtx.chatLines,
    { mood: 'happy', text: `うんうん、だいきくんとお話しできるのすっごく楽しいっ😆♪ もっと何でも聞かせてねっ♡` },
    { mood: 'love', text: `えへへ、だいきくんが話しかけてくれるとボクすごく嬉しいなっ💖 いつもありがとうっ♡` }
  ]);
}

async function sendUserCustomChat() {
  const input = document.getElementById('mashiroChatInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  input.value = '';

  if (/^(?:\/?apikey\s*clear|APIキー削除)$/i.test(text)) {
    setMashiroApiKey('');
    appendLineChatMessage('user', '（旧APIキーを削除する）');
    setMashiroMoodAndSpeech('normal', 'ブラウザ内の旧APIキーを削除したよ。新しい接続設定は「抽出」タブで登録してねっ♪');
    return;
  }
  if (/^(?:AIza|AQ\.)[0-9A-Za-z.\-_]{20,}$/i.test(text)) {
    setMashiroMoodAndSpeech('worried', 'APIキーをトークに送らないでね。安全のため、サーバー側の環境変数に登録してねっ。');
    return;
  }

  appendLineChatMessage('user', text);

  const m = calcMonthMetrics();
  const safeM = m || { noSpendDays: 0, remainingTotal: 0, rakutenBalance: 0, dailyAllowance: 0, savingsTotal: 0 };

  const normText = text.normalize('NFKC');

  if (/^(マシロ|ましろ|ましろん|マシロちゃん|マシロさん|おーい|ねえ|ねぇ|ねー)[！!？?？♡♪〜ー\s]*$/i.test(normText)) {
    const nameReply = getMashiroNameCallReply();
    setMashiroMoodAndSpeech(nameReply.mood, nameReply.text);
    return;
  }

  const allPriceMatches = [...normText.matchAll(/(\d[\d,]*)\s*円/g)];
  const buyKeywordMatch = /(買|使|払|飲|食|課金|給油|購入|お買い物)/.test(normText);
  const isQuestionAboutBudget = /(残高|いくら|予算|あと何円|残り|使える)/.test(normText);

  let cleanedForItemCheck = normText;
  allPriceMatches.forEach(mt => { cleanedForItemCheck = cleanedForItemCheck.replace(mt[0], ' '); });
  const extractedToken = cleanedForItemCheck
    .replace(/(今日|さっき|今|昨日|うち|ポイント|PT\s*\d+|クレカ|クレジット|現金|ペイペイ|paypay|で|に|を|が|の|買った|買いました|使った|使いました|払った|飲んだ|食べた|購入した|よ|ね|っ|！|!|。|♡|♪|\(|\)|（|）)/gi, ' ')
    .trim()
    .split(/\s+/)[0] || '';

  const shouldAutoRecord = allPriceMatches.length > 0 && !isQuestionAboutBudget && (buyKeywordMatch || extractedToken.length >= 1);

  if (shouldAutoRecord) {
    let price = parseInt(allPriceMatches[0][1].replace(/,/g, ''), 10) || 0;
    let pointUsed = 0;

    const ptMatch = normText.match(/(?:ポイント|PT)\s*(\d[\d,]*)\s*円?/i);
    if (ptMatch) {
      pointUsed = parseInt(ptMatch[1].replace(/,/g, ''), 10) || 0;
      if (allPriceMatches.length >= 2 && allPriceMatches[0][0].includes(ptMatch[1])) {
        price = parseInt(allPriceMatches[1][1].replace(/,/g, ''), 10) || price;
      }
    }

    if (price > 0) {
      const itemName = extractedToken || 'お買い物';

      let payment = '楽天ペイ';
      if (/クレカ|クレジット/.test(normText)) payment = 'クレジット';
      else if (/現金/.test(normText)) payment = '現金';
      else if (/ペイペイ|paypay/i.test(normText)) payment = 'ペイペイ';

      const safePt = payment === '楽天ペイ' ? Math.min(price, Math.max(0, pointUsed)) : 0;

      const subcat = typeof guessSubcategory === 'function' ? guessSubcategory(itemName, itemName, '') : '雑費・その他';
      let category = '食費、日用品';
      if (subcat === '漫画・書籍' || subcat === 'ゲーム・課金' || subcat === 'ガジェット・趣味' || subcat === '娯楽・お出かけ' || subcat === '推し活・グッズ') {
        category = '娯楽等';
      } else if (subcat === 'ガソリン・車関連') {
        category = 'ガソリン';
      } else if (subcat === 'サブスク・アプリ') {
        category = 'サブスク';
      } else if (subcat === '雑費・その他') {
        category = '雑費';
      }

      const monthData = getMonthData();
      const date = getTodayISO().startsWith(appData.currentMonth) ? getTodayISO() : `${appData.currentMonth}-01`;
      monthData.transactions.unshift({
        id: genUniqueId('tx'),
        date,
        store: itemName,
        amount: price,
        pointUsed: safePt,
        payment,
        category,
        memo: 'トーク報告より自動記録',
        items: [{ name: itemName, price, category, subcat }]
      });
      saveData();
      if (typeof renderAll === 'function') renderAll();

      if (safePt > 0) {
        const net = Math.max(0, price - safePt);
        setMashiroMoodAndSpeech('happy', `はーいっ♡「${itemName}」（${fmtYen(price)}・うちポイント ${fmtYen(safePt)}利用）を記録したよっ♪ チャージ残高からは ${fmtYen(net)} だけ引いておいたからねっ😆✨`);
      } else {
        setMashiroMoodAndSpeech('happy', `はーいっ♡「${itemName}」（${fmtYen(price)}・${payment}）を今日の家計簿に記録しておいたよっ♪ ちゃんと教えてくれてありがとう😆✨`);
      }
      if (typeof showToast === 'function') showToast(`💖 トークから「${itemName} ${fmtYen(price)}」を登録したよっ！`);
      return;
    }
  }

  const isStealth = typeof appData !== 'undefined' && appData && appData.stealthMode;
  if (!isStealth && isMashiroAiEnabled() && !isMashiroAiRequesting) {
    isMashiroAiRequesting = true;
    showMashiroTypingBubble();
    try {
      const aiRes = await requestMashiroAiReply(text, false);
      removeMashiroTypingBubble();
      if (aiRes && aiRes.text) {
        setMashiroMoodAndSpeech(aiRes.mood, aiRes.text);
        return;
      }
    } catch (err) {
      removeMashiroTypingBubble();
    } finally {
      isMashiroAiRequesting = false;
    }
  }

  const fallback = getLocalFallbackGeneralReply(normText, safeM);
  setMashiroMoodAndSpeech(fallback.mood, fallback.text);
}

async function sendLineQuickChat(type) {
  const m = calcMonthMetrics();
  const safeM = m || { noSpendDays: 0, remainingTotal: 0, rakutenBalance: 0, dailyAllowance: 0, savingsTotal: 0, varSpentConfirmed: 0, varBudgetTotal: 0 };
  const now = new Date();
  const timeKey = getTimeBandKey(now.getHours());
  const dow = now.getDay();

  if (type === 'chat') {
    appendLineChatMessage('user', 'マシロ、ちょっとおしゃべりしよ♪');

    const isStealth = typeof appData !== 'undefined' && appData && appData.stealthMode;
    if (!isStealth && isMashiroAiEnabled() && !isMashiroAiRequesting) {
      isMashiroAiRequesting = true;
      showMashiroTypingBubble();
      try {
        const aiRes = await requestMashiroAiReply('', true);
        removeMashiroTypingBubble();
        if (aiRes && aiRes.text) {
          setMashiroMoodAndSpeech(aiRes.mood, aiRes.text);
          return;
        }
      } catch (err) {
        removeMashiroTypingBubble();
      } finally {
        isMashiroAiRequesting = false;
      }
    }

    const timePool = TIME_BAND_LINES[timeKey] || [];
    const dowPool = DAY_OF_WEEK_LINES[dow] || [];
    const customPool = getActiveCostumeCustomPool();
    const seasonCtx = getSeasonAndDateContext(now);
    const purchaseCtx = getRecentPurchaseContext();
    const stage = getMashiroShyStage();
    const stagePool = (SHY_STAGE_LINES[stage] || []).map(text => ({
      mood: stage === 'limit' ? pickLimitShyMood() : (stage === 'normal' ? 'happy' : 'shy'),
      text
    }));
    const metricPool = [
      { mood: 'happy', text: `今月もうノーマネーデーが ${safeM.noSpendDays}日もあるんだよっ！すっごく順調だねっ😆✨` },
      { mood: 'proud', text: `ふふんっ、ボクに家計管理を任せておけば、だいきくんのお財布は完璧なんだからっ😏♪` },
      { mood: 'love', text: `えへへ、だいきくんとこうしてお話ししてる時間が、ボクいちばん幸せだなぁ…♡` },
      { mood: 'happy', text: `今のところ、1日あたり ${fmtYen(safeM.dailyAllowance)} 使えるペースだよっ♪ いい感じだねっ😆` }
    ];

    const combinedPool = [
      ...customPool,
      ...customPool,
      ...stagePool,
      ...seasonCtx.chatLines,
      ...purchaseCtx.chatLines,
      ...timePool,
      ...dowPool,
      ...metricPool
    ];
    const pick = pickMashiroLine(combinedPool);
    setMashiroMoodAndSpeech(pick.mood, pick.text);
  } else if (type === 'call') {
    appendLineChatMessage('user', 'マシロ♡');
    const nameReply = getMashiroNameCallReply();
    setMashiroMoodAndSpeech(nameReply.mood, nameReply.text);
  } else if (type === 'pet') {
    appendLineChatMessage('user', '（マシロの頭をやさしくなでる）');
    petMashiro(true);
  } else if (type === 'status') {
    appendLineChatMessage('user', '今の残高とペースどうかな？');
    if (safeM.rakutenBalance < 0 || safeM.varSpentConfirmed > safeM.varBudgetTotal) {
      const msg = buildCombinedSpeech(
        `うぅっ…実は今ちょっと予算オーバー気味なのぉ…🥺 残りは ${fmtYen(safeM.remainingTotal)} だから、ここから一緒に引き締めよっ…？`,
        'cry',
        { skipPurchase: true }
      );
      setMashiroMoodAndSpeech('cry', msg);
    } else if (safeM.rakutenBalance < 4000) {
      const msg = buildCombinedSpeech(
        `あわわっ💦 楽天ペイの残りが ${fmtYen(safeM.rakutenBalance)} になってるよっ！1日あたり ${fmtYen(safeM.dailyAllowance)} 以内に抑えれば大丈夫だからねっ💦`,
        'panic',
        { skipPurchase: true }
      );
      setMashiroMoodAndSpeech('panic', msg);
    } else {
      const statusGoodLines = [
        { mood: 'proud', text: `ばっちりだよっ😏✨ 楽天ペイ残高は ${fmtYen(safeM.rakutenBalance)} で、1日あたり ${fmtYen(safeM.dailyAllowance)} まで使えるペース！完璧だねっ♪` },
        { mood: 'happy', text: `いい感じだよっ😆♡ 今月の残りは ${fmtYen(safeM.remainingTotal)}、1日あたり ${fmtYen(safeM.dailyAllowance)} 目安でいけそう♪` }
      ];
      const pick = pickMashiroLine(statusGoodLines);
      const msg = buildCombinedSpeech(pick.text, pick.mood);
      setMashiroMoodAndSpeech(pick.mood, msg);
    }
  } else if (type === 'calm') {
    appendLineChatMessage('user', '🍵 深呼吸して落ち着こうか♡');
    addMashiroShyLevel(-35);
    const pick = pickMashiroLine(MASHIRO_CALM_DOWN_REACTIONS) || MASHIRO_CALM_DOWN_REACTIONS[0];
    setMashiroMoodAndSpeech(pick.mood, pick.text);
  }
}

function triggerAvatarHopAndHearts(evt) {
  const wrap = document.querySelector('.mashiro-avatar-wrap');
  if (wrap) {
    wrap.classList.remove('hop');
    void wrap.offsetWidth;
    wrap.classList.add('hop');
  }

  let x = window.innerWidth * 0.25;
  let y = window.innerHeight * 0.35;
  if (evt && typeof evt.clientX === 'number' && evt.clientX > 0) {
    x = evt.clientX;
    y = evt.clientY;
  } else if (wrap) {
    const rect = wrap.getBoundingClientRect();
    x = rect.left + rect.width * 0.5;
    y = rect.top + rect.height * 0.35;
  }

  const emojis = ['💖', '💕', '♡', '✨'];
  for (let i = 0; i < 3; i++) {
    const span = document.createElement('span');
    span.className = 'floating-heart';
    span.textContent = emojis[(Math.floor(Math.random() * emojis.length))];
    const offsetX = (i - 1) * 24 + (Math.random() * 12 - 6);
    const offsetY = (Math.random() * 16 - 8);
    span.style.left = `${x + offsetX}px`;
    span.style.top = `${y + offsetY}px`;
    span.style.animationDelay = `${i * 0.08}s`;
    document.body.appendChild(span);
    setTimeout(() => span.remove(), 1050);
  }
}

function petMashiro(fromChat = false, evt = null) {
  triggerAvatarHopAndHearts(evt);
  const newShy = addMashiroShyLevel(8);
  const stage = getMashiroShyStage(newShy);

  if (!fromChat) {
    appendLineChatMessage('user', '（なでなで♡）');
  }
  const lines = [
    { mood: 'shy', text: `ふにゃっ…♡ 急に頭なでられたら照れちゃうよぉ、だいきくんっ😳` },
    { mood: 'love', text: `えへへ…だいきくんの手、あったかくて大好きっ♡ もっと褒めてもいいんだよ？💖` },
    { mood: 'happy', text: `わぁっ♪ ボクもだいきくんのこと、毎日すっごく応援してるからねっ！いつもありがとう♡` },
    { mood: 'proud', text: `むふふっ、なでなでしてくれたお礼に、ボクがもっとしっかり家計管理しちゃうもんねっ😏✨` },
    { mood: 'shy', text: `ん〜っ…♡ だいきくんの手、すごく優しいね…もっと撫でてほしいなっ😳💕` },
    { mood: 'love', text: `なでなでされて幸せいっぱいだよぉ…♡ だいきくんのこと、ずっと大好きっ💖` }
  ];
  const pick = pickMashiroLine(lines);
  let mood = pick.mood;
  if (stage === 'limit') mood = pickLimitShyMood();
  else if (stage === 'blush' && mood === 'normal') mood = 'shy';

  const stageAddon = pickMashiroLine(SHY_STAGE_LINES[stage] || []);
  const core = (stage !== 'normal' && stageAddon && Math.random() < 0.55)
    ? `${pick.text}\n${stageAddon}`
    : pick.text;
  const msg = buildCombinedSpeech(core, mood);
  setMashiroMoodAndSpeech(mood, msg);
}

document.addEventListener('DOMContentLoaded', () => { if (typeof updateMashiroAiSettingsUi === 'function') updateMashiroAiSettingsUi(); });