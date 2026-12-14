const LAST_BACKUP_STORAGE_KEY = 'mashiro_kakeibo_last_backup_iso';
const LEARNED_SUBCAT_DICT_KEY = 'mashiro_learned_subcat_dict_v1';

function getLastBackupDate() {
  try {
    return String(localStorage.getItem(LAST_BACKUP_STORAGE_KEY) || '').trim();
  } catch (e) {
    return '';
  }
}

function setLastBackupDate(isoStr = getTodayISO()) {
  try {
    localStorage.setItem(LAST_BACKUP_STORAGE_KEY, isoStr);
  } catch (e) {}
}

// =========================================================
// 🧠 商品・店舗の自動分類学習辞書（③ 学習機能）
// =========================================================

function loadLearnedSubcatDict() {
  try {
    const raw = localStorage.getItem(LEARNED_SUBCAT_DICT_KEY);
    if (!raw) return { items: {}, stores: {} };
    const parsed = JSON.parse(raw);
    return {
      items: (parsed && typeof parsed.items === 'object') ? parsed.items : {},
      stores: (parsed && typeof parsed.stores === 'object') ? parsed.stores : {}
    };
  } catch (e) {
    return { items: {}, stores: {} };
  }
}

function saveLearnedSubcatDict(dict) {
  try {
    localStorage.setItem(LEARNED_SUBCAT_DICT_KEY, JSON.stringify(dict));
  } catch (e) {}
}

function normalizeDictKey(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s ・\-_]/g, '')
    .trim();
}

// 手入力・編集・レシート登録時に「商品名／店名 → ジャンル・細分類」を学習
function learnCategoryMapping(itemName, storeName, category, subcat) {
  if (!category || !subcat) return;
  const normItem = normalizeDictKey(itemName);
  const normStore = normalizeDictKey(storeName);
  if (!normItem && !normStore) return;

  // 汎用すぎる名前や調整行は学習しない
  if (/^(お買い物|購入品|商品|消費税|差額|調整)/.test(normItem)) return;

  const dict = loadLearnedSubcatDict();
  if (normItem && normItem.length >= 2) {
    dict.items[normItem] = { category, subcat, updatedAt: Date.now() };
    const keys = Object.keys(dict.items);
    if (keys.length > 400) {
      keys.sort((a, b) => (dict.items[a].updatedAt || 0) - (dict.items[b].updatedAt || 0));
      delete dict.items[keys[0]];
    }
  }
  if (normStore && normStore.length >= 2 && !/^(お買い物|スーパー|コンビニ)$/.test(normStore)) {
    dict.stores[normStore] = { category, subcat, updatedAt: Date.now() };
    const sKeys = Object.keys(dict.stores);
    if (sKeys.length > 150) {
      sKeys.sort((a, b) => (dict.stores[a].updatedAt || 0) - (dict.stores[b].updatedAt || 0));
      delete dict.stores[sKeys[0]];
    }
  }
  saveLearnedSubcatDict(dict);
}

function learnFromTransactionObject(tx) {
  if (!tx) return;
  const store = tx.store || '';
  if (Array.isArray(tx.items) && tx.items.length > 0) {
    tx.items.forEach(it => {
      learnCategoryMapping(it.name, store, it.category || tx.category, it.subcat);
    });
  } else {
    learnCategoryMapping(store, store, tx.category, guessSubcategory(store, store, tx.category));
  }
}

function fmtYen(n) {
  const num = Math.round(Number(n) || 0);
  const sign = num < 0 ? '-' : '';
  return sign + '¥' + Math.abs(num).toLocaleString('ja-JP');
}

function evaluatePriceExpression(raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') return Math.round(raw) || 0;

  let expr = String(raw)
    .normalize('NFKC')
    .replace(/[¥￥円,、\s]/g, '')
    .replace(/[×xX＊]/g, '*')
    .replace(/[÷／]/g, '/')
    .replace(/[−ー―]/g, '-')
    .replace(/[＋]/g, '+');

  if (!expr) return 0;
  if (!/^[0-9+\-*/().]+$/.test(expr)) {
    return parseInt(expr.replace(/[^\d\-]/g, ''), 10) || 0;
  }

  try {
    const tokens = expr.match(/(\d+(?:\.\d+)?|[+\-*/()])/g);
    if (!tokens || tokens.length === 0) return 0;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let val = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const right = parseTerm();
        val = op === '+' ? val + right : val - right;
      }
      return val;
    }

    function parseTerm() {
      let val = parseFactor();
      while (peek() === '*' || peek() === '/') {
        const op = consume();
        const right = parseFactor();
        if (op === '*') val = val * right;
        else if (right !== 0) val = val / right;
      }
      return val;
    }

    function parseFactor() {
      const tok = peek();
      if (tok === '+') { consume(); return parseFactor(); }
      if (tok === '-') { consume(); return -parseFactor(); }
      if (tok === '(') {
        consume();
        const val = parseExpr();
        if (peek() === ')') consume();
        return val;
      }
      consume();
      return parseFloat(tok) || 0;
    }

    const result = parseExpr();
    if (!Number.isFinite(result)) return 0;
    return Math.round(result);
  } catch (e) {
    return parseInt(expr.replace(/[^\d\-]/g, ''), 10) || 0;
  }
}

function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsStr(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

function genUniqueId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function getMacroForSubcat(subcat, fallbackMain = '雑費') {
  const s = String(subcat || '').trim();
  for (const g of CATEGORY_HIERARCHY) {
    if (g.subs.includes(s)) return g.macro;
  }
  if (s.includes('自販機')) return '自販機';
  if (s.includes('食') || s.includes('肉') || s.includes('魚') || s.includes('野菜') || s.includes('弁当') || s.includes('菓子') || s.includes('飲料')) return '食費';
  if (s.includes('日用') || s.includes('衛生') || s.includes('キッチン') || s.includes('洗濯')) return '日用品';
  if (s.includes('漫画') || s.includes('書籍') || s.includes('ゲーム') || s.includes('ガジェット') || s.includes('娯楽') || s.includes('推し')) return '娯楽';
  if (fallbackMain === '娯楽等') return '娯楽';
  if (fallbackMain === '食費、日用品') return '食費';
  return 'その他';
}

function guessSubcategory(itemName, storeName = '', mainCategory = '') {
  // ★ 1. 学習辞書を最優先で検索
  const dict = loadLearnedSubcatDict();
  const normItem = normalizeDictKey(itemName);
  const normStore = normalizeDictKey(storeName);

  if (normItem && dict.items[normItem] && dict.items[normItem].subcat) {
    return dict.items[normItem].subcat;
  }
  if (normItem && normItem.length >= 3) {
    for (const [k, info] of Object.entries(dict.items)) {
      if (k.length >= 3 && (normItem.includes(k) || k.includes(normItem)) && info.subcat) {
        return info.subcat;
      }
    }
  }
  if (normStore && dict.stores[normStore] && dict.stores[normStore].subcat) {
    return dict.stores[normStore].subcat;
  }

  // 2. 標準キーワードルール
  const text = `${itemName} ${storeName}`.toLowerCase();
  if (mainCategory === 'ガソリン' || /ガソリン|給油|eneos|出光|コスモ|シェル|etc/.test(text)) return 'ガソリン・車関連';
  if (/ラノベ|ライトノベル|漫画|マンガ|コミック|ジャンプ|マガジン|サンデー|書籍|文庫|小説|kindle|kobo/.test(text)) return '漫画・書籍';
  if (mainCategory === 'サブスク' || /youtube|netflix|spotify|prime|サブスク|icloud|google one|google g1ai|unlimited/.test(text)) return 'サブスク・アプリ';
  if (/自販機/.test(text)) return '自販機';
  if (/ティッシュ|トイレット|洗剤|シャンプー|ボディソープ|歯磨き|歯ブラシ|ラップ|ゴミ袋|スポンジ|柔軟剤|漂白剤|ウェット|綿棒|マスク|カイロ/.test(text)) {
    if (/シャンプー|歯|ボディ|マスク|カイロ|綿棒/.test(text)) return '衛生・ケア用品';
    if (/洗剤|スポンジ|ラップ|柔軟剤|漂白剤/.test(text)) return 'キッチン・洗濯用品';
    return '日用消耗品';
  }
  if (/豚|牛|鶏|ミンチ|挽肉|鮭|さば|マグロ|刺身|野菜|キャベツ|たまねぎ|玉ねぎ|じゃがいも|人参|にんじん|もやし|きのこ|トマト|レタス|りんご|バナナ/.test(text)) return '食材（肉・魚・野菜）';
  if (/卵|たまご|牛乳|ヨーグルト|チーズ|バター|豆腐|納豆|油揚げ|豆乳/.test(text)) return '卵・乳製品・大豆製品';
  if (/米|パン|食パン|うどん|そば|ラーメン|パスタ|スパゲッティ|麺|餅/.test(text)) return 'お米・パン・麺類';
  if (/醤油|みそ|味噌|塩|砂糖|マヨネーズ|ケチャップ|ソース|油|だし|コンソメ|カレー|スパイス|カルダモン|ガラムマサラ|クミン|カスリメティ/.test(text)) return '調味料・スパイス・乾物';
  if (/弁当|惣菜|からあげ|唐揚げ|コロッケ|おにぎり|サンドイッチ|マック|マクド|ほっともっと|吉野家|すき家|松屋|寿司|ピザ|外食|ランチ|カフェ/.test(text)) return '惣菜・弁当・外食';
  if (/チョコ|クッキー|ポテチ|アイス|ケーキ|プリン|グミ|飴|スナック|菓子|デザート/.test(text)) return 'お菓子・デザート';
  if (/お茶|コーヒー|水|ジュース|コーラ|炭酸|モンスター|エナジー|ドリンク|飲料|アクエリアス|ポカリ/.test(text)) return '飲料（スーパー・コンビニ）';
  if (/ゲーム|switch|ps5|steam|ガチャ|課金/.test(text)) return 'ゲーム・課金';
  if (/タブレット|pc|ケーブル|充電器|イヤホン|sdカード|カメラ|レンズ|フィルタ|ガジェット/.test(text)) return 'ガジェット・趣味';
  if (/消費税|税|差額|調整/.test(text)) return '消費税・調整';
  if (mainCategory === '娯楽等') return '娯楽・お出かけ';
  if (mainCategory === '食費、日用品') return '食材（肉・魚・野菜）';
  return '雑費・その他';
}

function guessMainCategoryWithDict(itemName, storeName = '', fallbackCat = '食費、日用品') {
  const dict = loadLearnedSubcatDict();
  const normItem = normalizeDictKey(itemName);
  const normStore = normalizeDictKey(storeName);

  if (normItem && dict.items[normItem] && MAIN_CATEGORIES.includes(dict.items[normItem].category)) {
    return dict.items[normItem].category;
  }
  if (normStore && dict.stores[normStore] && MAIN_CATEGORIES.includes(dict.stores[normStore].category)) {
    return dict.stores[normStore].category;
  }
  return fallbackCat;
}

// =========================================================
// 📊 AIコンテキスト用：全取引集計サマリー ＆ 過去記録編集ヘルパー（②）
// =========================================================

function buildFullMonthAnalyticsForAi(monthKey = appData.currentMonth) {
  const m = appData.months[monthKey];
  if (!m || !Array.isArray(m.transactions) || m.transactions.length === 0) {
    return '今月の全取引集計: まだ0件';
  }

  const storeTotals = {};
  const subcatTotals = {};
  const payTotals = {};

  m.transactions.forEach(tx => {
    const st = tx.store || '不明';
    const amt = Number(tx.amount) || 0;
    const pay = tx.payment || '不明';
    storeTotals[st] = (storeTotals[st] || 0) + amt;
    payTotals[pay] = (payTotals[pay] || 0) + amt;

    if (Array.isArray(tx.items) && tx.items.length > 0) {
      tx.items.forEach(it => {
        const sub = it.subcat || guessSubcategory(it.name, st, it.category || tx.category);
        subcatTotals[sub] = (subcatTotals[sub] || 0) + (Number(it.price) || 0);
      });
    } else {
      const sub = guessSubcategory(st, st, tx.category);
      subcatTotals[sub] = (subcatTotals[sub] || 0) + amt;
    }
  });

  const topStores = Object.entries(storeTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k, v]) => `${k}:${v}円`)
    .join(' / ');

  const topSubcats = Object.entries(subcatTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k, v]) => `${k}:${v}円`)
    .join(' / ');

  const recent15 = m.transactions.slice(0, 15).map(t => {
    const itemNames = Array.isArray(t.items) && t.items.length > 0
      ? ` [${t.items.map(i => `${i.name}:${i.price}円`).join(',')}]`
      : '';
    const ptStr = Number(t.pointUsed) > 0 ? ` (PT利用:${t.pointUsed}円)` : '';
    return `ID:${t.id} | ${t.date} | ${t.store} | ${t.amount}円 | ${t.payment} | ${t.category}${ptStr}${itemNames}`;
  }).join('\n  ');

  return [
    `今月の全取引件数: ${m.transactions.length}件`,
    `店舗別累計TOP: ${topStores}`,
    `細分類別累計TOP: ${topSubcats}`,
    `直近15件の明細一覧(編集・削除用ID付き):\n  ${recent15}`
  ].join('\n');
}

function executeAiKakeiboAction(actionObj) {
  if (!actionObj || typeof actionObj !== 'object' || !actionObj.type) return null;
  const monthData = getMonthData();
  if (!monthData) return null;

  const type = String(actionObj.type);

  if (type === 'delete_tx') {
    const targetId = String(actionObj.txId || '');
    const idx = monthData.transactions.findIndex(t => t.id === targetId);
    if (idx === -1) return { ok: false, msg: '対象の記録が見つかりませんでした' };
    const [removed] = monthData.transactions.splice(idx, 1);
    saveData();
    if (typeof renderAll === 'function') renderAll();
    if (typeof showToast === 'function') showToast(`🗑️「${removed.store}」を削除したよっ！`);
    return { ok: true, msg: `削除完了: ${removed.store} (${fmtYen(removed.amount)})` };
  }

  if (type === 'update_tx') {
    const targetId = String(actionObj.txId || '');
    const tx = monthData.transactions.find(t => t.id === targetId);
    if (!tx) return { ok: false, msg: '対象の記録が見つかりませんでした' };

    if (actionObj.date && /^\d{4}-\d{2}-\d{2}$/.test(String(actionObj.date))) {
      tx.date = String(actionObj.date);
    }
    if (actionObj.store) tx.store = String(actionObj.store).trim();
    if (actionObj.payment && ['楽天ペイ', 'クレジット', '現金', 'ペイペイ'].includes(actionObj.payment)) {
      tx.payment = actionObj.payment;
    }
    if (actionObj.category && MAIN_CATEGORIES.includes(actionObj.category)) {
      tx.category = actionObj.category;
    }
    if (actionObj.amount !== undefined && actionObj.amount !== null) {
      const newAmt = Math.round(Number(actionObj.amount) || 0);
      if (newAmt !== 0) {
        tx.amount = newAmt;
        if (Array.isArray(tx.items) && tx.items.length === 1) {
          tx.items[0].price = newAmt;
          if (actionObj.store) tx.items[0].name = tx.store;
          if (actionObj.category && MAIN_CATEGORIES.includes(actionObj.category)) {
            tx.items[0].category = actionObj.category;
          }
        }
      }
    }
    if (actionObj.pointUsed !== undefined && actionObj.pointUsed !== null) {
      const pt = Math.max(0, Math.round(Number(actionObj.pointUsed) || 0));
      tx.pointUsed = tx.payment === '楽天ペイ' ? Math.min(tx.amount, pt) : 0;
    }
    if (actionObj.itemName && actionObj.itemPrice !== undefined && Array.isArray(tx.items)) {
      const targetItem = tx.items.find(it => String(it.name || '').includes(String(actionObj.itemName)));
      if (targetItem) {
        targetItem.price = Math.round(Number(actionObj.itemPrice) || 0);
        tx.amount = tx.items.reduce((s, it) => s + (Number(it.price) || 0), 0);
      }
    }

    learnFromTransactionObject(tx);
    saveData();
    if (typeof renderAll === 'function') renderAll();
    if (typeof showToast === 'function') showToast(`✨「${tx.store}」を更新したよっ！`);
    return { ok: true, msg: `更新完了: ${tx.store} (${fmtYen(tx.amount)})` };
  }

  if (type === 'update_budget') {
    const cat = String(actionObj.category || '');
    const amt = Math.max(0, Math.round(Number(actionObj.amount) || 0));
    if (MAIN_CATEGORIES.includes(cat) && amt > 0) {
      monthData.variableBudgets[cat] = amt;
      saveData();
      if (typeof renderAll === 'function') renderAll();
      if (typeof showToast === 'function') showToast(`🎯「${cat}」予算を ${fmtYen(amt)} に変更したよっ！`);
      return { ok: true, msg: `予算変更: ${cat} -> ${fmtYen(amt)}` };
    }
  }

  return null;
}

function getFixedEffectiveAmount(f) {
  if (f.actual !== null && f.actual !== undefined && f.actual !== '' && !isNaN(Number(f.actual))) {
    return Number(f.actual);
  }
  return Number(f.budget) || 0;
}

function processAutoScheduledSubs(monthKey = appData.currentMonth) {
  const m = appData.months[monthKey];
  if (!m || !Array.isArray(m.scheduledSubs)) return [];

  const [curY, curM] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(curY, curM, 0).getDate();
  const todayISO = getTodayISO();
  const recordedNames = [];

  m.scheduledSubs.forEach(sub => {
    if (sub.paid || !sub.autoRecord) return;
    const clampedDay = Math.min(daysInMonth, Math.max(1, Number(sub.day) || 1));
    const dueISO = `${monthKey}-${String(clampedDay).padStart(2, '0')}`;
    if (dueISO <= todayISO) {
      sub.paid = true;
      m.transactions.unshift({
        id: genUniqueId('tx'),
        date: dueISO,
        store: sub.name,
        amount: Number(sub.amount) || 0,
        pointUsed: 0,
        payment: sub.payment || 'クレジット',
        category: sub.category || 'サブスク',
        memo: '定期引き落とし自動計上',
        items: [{
          name: sub.name,
          price: Number(sub.amount) || 0,
          category: sub.category || 'サブスク',
          subcat: sub.subcat || 'サブスク・アプリ'
        }]
      });
      recordedNames.push(sub.name);
    }
  });

  if (recordedNames.length > 0) {
    saveData();
  }
  return recordedNames;
}

function calcMonthMetrics(monthKey = appData.currentMonth) {
  const m = appData.months[monthKey];
  if (!m) return null;

  const salaryAmount = Number(m.income.salary) || 0;
  const bonusAmount = Number(m.income.bonus) || 0;
  const otherIncomeAmount = Number(m.income.other) || 0;
  const regularIncomeTotal = salaryAmount + otherIncomeAmount;
  const incomeTotal = regularIncomeTotal + bonusAmount;
  const savingsTotal = (Number(m.savings.kiyo) || 0) + (Number(m.savings.nisa) || 0);

  const fixedBudgetTotal = m.fixedCosts.reduce((s, f) => s + (Number(f.budget) || 0), 0);
  const fixedEffectiveTotal = m.fixedCosts.reduce((s, f) => s + getFixedEffectiveAmount(f), 0);
  const fixedPaidTotal = m.fixedCosts.filter(f => f.paid).reduce((s, f) => s + getFixedEffectiveAmount(f), 0);
  const fixedUnpaidTotal = m.fixedCosts.filter(f => !f.paid).reduce((s, f) => s + getFixedEffectiveAmount(f), 0);

  const rentItem = (m.fixedCosts || []).find(f => f.id === 'f1' || f.id === 'f_rent' || String(f.name || '').includes('家賃'));
  const rentAmount = rentItem ? getFixedEffectiveAmount(rentItem) : 55000;

  const varByCat = {};
  MAIN_CATEGORIES.forEach(c => varByCat[c] = 0);

  const byPay = { '楽天ペイ': 0, 'クレジット': 0, '現金': 0, 'ペイペイ': 0 };
  let varSpentConfirmed = 0;
  let rakutenPointUsedTotal = 0;
  let rakutenGrossSpentTotal = 0;

  m.transactions.forEach(tx => {
    const amt = Number(tx.amount) || 0;
    const pt = tx.payment === '楽天ペイ' ? Math.min(amt, Math.max(0, Number(tx.pointUsed) || 0)) : 0;
    varSpentConfirmed += amt;

    if (tx.payment === '楽天ペイ') {
      rakutenGrossSpentTotal += amt;
      rakutenPointUsedTotal += pt;
      byPay['楽天ペイ'] += Math.max(0, amt - pt);
    } else if (byPay[tx.payment] !== undefined) {
      byPay[tx.payment] += amt;
    } else {
      byPay[tx.payment] = amt;
    }

    if (Array.isArray(tx.items) && tx.items.length > 0) {
      tx.items.forEach(it => {
        const c = MAIN_CATEGORIES.includes(it.category) ? it.category : (MAIN_CATEGORIES.includes(tx.category) ? tx.category : '雑費');
        varByCat[c] = (varByCat[c] || 0) + (Number(it.price) || 0);
      });
    } else {
      const c = MAIN_CATEGORIES.includes(tx.category) ? tx.category : '雑費';
      varByCat[c] = (varByCat[c] || 0) + amt;
    }
  });

  const subs = Array.isArray(m.scheduledSubs) ? m.scheduledSubs : [];
  let scheduledSubsTotal = 0;
  let scheduledSubsUnpaidTotal = 0;
  const upcomingSubs = [];
  const [curY, curM] = monthKey.split('-').map(Number);
  const todayDate = new Date();
  const isCurrentRealMonth = (todayDate.getFullYear() === curY && (todayDate.getMonth() + 1) === curM);
  const todayDay = todayDate.getDate();

  subs.forEach(sub => {
    const amt = Number(sub.amount) || 0;
    scheduledSubsTotal += amt;
    if (!sub.paid) {
      scheduledSubsUnpaidTotal += amt;
      const diffDays = isCurrentRealMonth ? (Number(sub.day) - todayDay) : null;
      upcomingSubs.push({ ...sub, diffDays });
    }
  });
  upcomingSubs.sort((a, b) => Number(a.day) - Number(b.day));

  const varBudgetTotal = Object.values(m.variableBudgets).reduce((s, v) => s + (Number(v) || 0), 0);
  const varSpentProjected = varBudgetTotal;

  const rakutenTargetPool = (m.rakutenTargetPool !== undefined && m.rakutenTargetPool !== null) ? Number(m.rakutenTargetPool) : 35000;
  const rakutenCarryover = Number(m.rakutenCarryover) || 0;
  const rakutenCharge = (m.rakutenCharge !== undefined && m.rakutenCharge !== null) ? Number(m.rakutenCharge) : 35000;
  const rakutenAvailable = rakutenCarryover + rakutenCharge;
  const rakutenSpentConfirmed = byPay['楽天ペイ'] || 0;
  const rakutenBalance = rakutenAvailable - rakutenSpentConfirmed;

  const creditTxConfirmed = byPay['クレジット'] || 0;
  const creditConfirmed = creditTxConfirmed + rakutenCharge;
  const creditProjected = creditTxConfirmed + rakutenCharge;

  const totalExpenseConfirmed = fixedPaidTotal + varSpentConfirmed;
  const totalExpenseProjected = fixedEffectiveTotal + varBudgetTotal;
  const futureProjectedExpense = Math.max(0, totalExpenseProjected - totalExpenseConfirmed);

  const isActualOverProjected = totalExpenseConfirmed > totalExpenseProjected;
  const effectiveExpenseForRemaining = isActualOverProjected ? totalExpenseConfirmed : totalExpenseProjected;
  const remainingTotal = regularIncomeTotal - effectiveExpenseForRemaining;
  const remainingWithBonus = incomeTotal - effectiveExpenseForRemaining;
  const realCashRemaining = regularIncomeTotal - totalExpenseConfirmed;

  const daysInMonth = new Date(curY, curM, 0).getDate();
  const elapsedDays = isCurrentRealMonth ? Math.min(todayDay, daysInMonth) : daysInMonth;
  const remainingDays = isCurrentRealMonth ? Math.max(1, daysInMonth - todayDay + 1) : 1;
  const dailyAllowance = Math.max(0, Math.floor((varBudgetTotal - varSpentConfirmed) / remainingDays));

  const spendDates = new Set(m.transactions.map(t => t.date));
  let noSpendDays = 0;
  for (let d = 1; d <= elapsedDays; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    if (!spendDates.has(iso)) noSpendDays++;
  }

  return {
    monthKey,
    salaryAmount,
    bonusAmount,
    otherIncomeAmount,
    regularIncomeTotal,
    incomeTotal,
    savingsTotal,
    rentAmount,
    fixedBudgetTotal,
    fixedEffectiveTotal,
    fixedPaidTotal,
    fixedUnpaidTotal,
    varByCat,
    byPay,
    varSpentConfirmed,
    varSpentProjected,
    varBudgetTotal,
    scheduledSubsTotal,
    scheduledSubsUnpaidTotal,
    upcomingSubs,
    rakutenTargetPool,
    rakutenCarryover,
    rakutenCharge,
    rakutenAvailable,
    rakutenSpentConfirmed,
    rakutenGrossSpentTotal,
    rakutenPointUsedTotal,
    rakutenBalance,
    creditTxConfirmed,
    creditConfirmed,
    creditProjected,
    totalExpenseConfirmed,
    futureProjectedExpense,
    totalExpenseProjected,
    isActualOverProjected,
    effectiveExpenseForRemaining,
    remainingTotal,
    remainingWithBonus,
    realCashRemaining,
    daysInMonth,
    elapsedDays,
    remainingDays,
    dailyAllowance,
    noSpendDays,
    variableBudgets: m.variableBudgets,
    transactions: m.transactions,
    fixedCosts: m.fixedCosts
  };
}

// =========================================================
// 🧾 レシート一括連続パース ＆ 総合計検算（AI自己検証連動）エンジン
// =========================================================

function parseSingleReceiptSection(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return null;

  let date = getTodayISO();
  let store = '';
  let payment = '楽天ペイ';
  let pointUsed = 0;
  let memo = '';
  let printedTotal = null;
  let auditNote = '';
  const items = [];

  for (const line of lines) {
    if (line.startsWith('【') || line === '---' || line === '===') continue;
    if (/^日付[:：]/.test(line)) {
      const val = line.replace(/^日付[:：]/, '').trim().replace(/\//g, '-');
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(val)) {
        const [y, m, d] = val.split('-');
        date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      }
      continue;
    }
    if (/^店名[:：]/.test(line)) {
      store = line.replace(/^店名[:：]/, '').trim();
      continue;
    }
    if (/^支払[:：]/.test(line)) {
      const p = line.replace(/^支払[:：]/, '').trim();
      if (p.includes('クレ')) payment = 'クレジット';
      else if (p.includes('現金')) payment = '現金';
      else if (p.includes('ペイペイ') || p.toLowerCase().includes('paypay')) payment = 'ペイペイ';
      else payment = '楽天ペイ';
      continue;
    }
    if (/^(ポイント|ポイント利用|PT)[:：]/i.test(line)) {
      const ptRaw = line.replace(/^(ポイント|ポイント利用|PT)[:：]/i, '').trim();
      pointUsed = Math.max(0, evaluatePriceExpression(ptRaw));
      continue;
    }
    if (/^(レシート合計|総合計|記載合計|合計)[:：]/.test(line)) {
      const totRaw = line.replace(/^(レシート合計|総合計|記載合計|合計)[:：]/, '').trim();
      const val = evaluatePriceExpression(totRaw);
      if (val > 0) printedTotal = val;
      continue;
    }
    if (/^(検算メモ|検算|注意)[:：]/.test(line)) {
      auditNote = line.replace(/^(検算メモ|検算|注意)[:：]/, '').trim();
      continue;
    }
    if (/^メモ[:：]/.test(line)) {
      memo = line.replace(/^メモ[:：]/, '').trim();
      continue;
    }

    const clean = line.replace(/^[・\-\*]\s*/, '');
    if (clean.includes('|')) {
      const parts = clean.split('|').map(s => s.trim());
      const name = parts[0] || '購入品';
      const price = evaluatePriceExpression(parts[1] || '0');
      const rawCat = MAIN_CATEGORIES.includes(parts[2]) ? parts[2] : '食費、日用品';
      const cat = guessMainCategoryWithDict(name, store, rawCat);
      const subcat = parts[3] || guessSubcategory(name, store, cat);
      if (price !== 0) {
        items.push({ name, price, category: cat, subcat });
      }
    }
  }

  if (items.length === 0) return null;

  const itemsSum = items.reduce((s, it) => s + it.price, 0);
  const totalAmount = itemsSum;
  const safePointUsed = payment === '楽天ペイ' ? Math.min(totalAmount, pointUsed) : 0;

  const hasPrintedTotal = printedTotal !== null && printedTotal > 0;
  const diffFromPrinted = hasPrintedTotal ? (printedTotal - itemsSum) : 0;
  const isTotalMismatch = hasPrintedTotal && diffFromPrinted !== 0;

  const catTotals = {};
  items.forEach(it => {
    catTotals[it.category] = (catTotals[it.category] || 0) + it.price;
  });
  let mainCategory = items[0].category;
  let maxVal = -Infinity;
  Object.entries(catTotals).forEach(([c, v]) => {
    if (v > maxVal) { maxVal = v; mainCategory = c; }
  });

  return {
    date,
    store: store || 'お買い物',
    payment,
    pointUsed: safePointUsed,
    memo,
    amount: totalAmount,
    itemsSum,
    printedTotal,
    diffFromPrinted,
    isTotalMismatch,
    auditNote,
    category: mainCategory,
    items
  };
}

function parseReceiptTextBlocks(rawText) {
  const allLines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (allLines.length === 0) return [];

  const sections = [];
  let current = [];

  for (const line of allLines) {
    const isBlockStart = /^【レシート記録/.test(line) || /^===$/.test(line);
    if (isBlockStart && current.length > 0) {
      sections.push(current);
      current = [];
    }
    current.push(line);
  }
  if (current.length > 0) {
    sections.push(current);
  }

  return sections
    .map(sec => parseSingleReceiptSection(sec))
    .filter(Boolean);
}

function parseReceiptTextBlock(rawText) {
  const list = parseReceiptTextBlocks(rawText);
  return list.length > 0 ? list[0] : null;
}

function fixReceiptMismatchByIndex(targetIdx) {
  const textarea = document.getElementById('receiptTextInput');
  if (!textarea) return;
  const raw = String(textarea.value || '');
  const parsedList = parseReceiptTextBlocks(raw);
  const target = parsedList[targetIdx];
  if (!target || !target.isTotalMismatch) return;

  const diff = target.diffFromPrinted;
  const label = diff > 0 ? '消費税・差額調整' : '値引き・差額調整';
  const adjustLine = `・${label} | ${diff} | 雑費 | 消費税・調整`;

  const allLines = raw.split(/\r?\n/);
  const blockStarts = [];
  allLines.forEach((line, i) => {
    const t = line.trim();
    if (/^【レシート記録/.test(t) || /^===$/.test(t)) {
      blockStarts.push(i);
    }
  });

  if (blockStarts.length === 0) {
    textarea.value = `${raw.trim()}\n${adjustLine}`;
  } else {
    const startLine = blockStarts[targetIdx] ?? 0;
    const nextStartLine = blockStarts[targetIdx + 1] ?? allLines.length;
    let insertPos = nextStartLine;
    while (insertPos > startLine && allLines[insertPos - 1].trim() === '') {
      insertPos--;
    }
    allLines.splice(insertPos, 0, adjustLine);
    textarea.value = allLines.join('\n');
  }

  previewReceiptText();
  showToast(`✨ レシート合計（${fmtYen(target.printedTotal)}）に一致するよう調整したよっ！`);
}

function findDuplicateTransactions(parsedReceipt) {
  if (!parsedReceipt || !appData || !appData.months) return [];
  const targetMonth = parsedReceipt.date.slice(0, 7);
  const m = appData.months[targetMonth];
  if (!m || !Array.isArray(m.transactions)) return [];

  const normNewStore = normalizeStatementText(parsedReceipt.store);
  return m.transactions.filter(tx => {
    if (tx.date !== parsedReceipt.date) return false;
    const sameAmount = Math.abs((Number(tx.amount) || 0) - parsedReceipt.amount) === 0;
    const normOldStore = normalizeStatementText(tx.store);
    const sameStore = normNewStore && normOldStore && (normNewStore.includes(normOldStore) || normOldStore.includes(normNewStore));
    return sameAmount || sameStore;
  });
}

function previewReceiptText() {
  const raw = document.getElementById('receiptTextInput').value;
  const box = document.getElementById('receiptPreviewBox');
  const parsedList = parseReceiptTextBlocks(raw);
  if (parsedList.length === 0) {
    box.style.display = 'none';
    return;
  }

  let totalAll = 0;
  let duplicateCount = 0;
  let mismatchCount = 0;

  const cardsHtml = parsedList.map((parsed, idx) => {
    totalAll += parsed.amount;
    const dups = findDuplicateTransactions(parsed);
    if (dups.length > 0) duplicateCount++;
    if (parsed.isTotalMismatch) mismatchCount++;

    const netPay = Math.max(0, parsed.amount - (parsed.pointUsed || 0));
    const ptHtml = parsed.pointUsed > 0
      ? `<div style="font-size:11.5px;color:var(--mint);font-weight:800;margin-top:3px;">🎁 うち楽天ポイント利用：-${fmtYen(parsed.pointUsed)}（実質チャージ引落：${fmtYen(netPay)}）</div>`
      : '';

    const dupWarningHtml = dups.length > 0
      ? `<div style="background:var(--amber-bg);border:1.5px solid var(--amber);color:#92400e;border-radius:10px;padding:6px 9px;font-size:11.5px;font-weight:800;margin-bottom:6px;">
          ⚠️ 重複注意：同じ日付に「${escapeHtml(dups[0].store)}（${fmtYen(dups[0].amount)}）」がすでに登録済みです！
         </div>`
      : '';

    let auditBannerHtml = '';
    if (parsed.isTotalMismatch) {
      const diffSign = parsed.diffFromPrinted > 0 ? `+${fmtYen(parsed.diffFromPrinted)}` : fmtYen(parsed.diffFromPrinted);
      auditBannerHtml = `
        <div style="background:#fef2f2;border:1.5px solid var(--red);color:#991b1b;border-radius:10px;padding:8px 10px;font-size:11.5px;margin-bottom:7px;">
          <div style="font-weight:800;margin-bottom:3px;">🚨 検算不一致：レシート記載合計と商品明細の合計がズレています！</div>
          <div>・レシート記載の総合計：<b>${fmtYen(parsed.printedTotal)}</b> ／ 商品明細の合計：<b>${fmtYen(parsed.itemsSum)}</b>（差額：<b>${diffSign}</b>）</div>
          ${parsed.auditNote ? `<div style="margin-top:3px;color:#b91c1c;">🤖 AI検算メモ：${escapeHtml(parsed.auditNote)}</div>` : ''}
          <div style="margin-top:6px;">
            <button type="button" class="btn btn-primary btn-sm" style="font-size:11px;padding:4px 10px;" onclick="fixReceiptMismatchByIndex(${idx})">
              ✨ レシート記載合計（${fmtYen(parsed.printedTotal)}）に自動補正する
            </button>
          </div>
        </div>
      `;
    } else if (parsed.printedTotal !== null && parsed.printedTotal > 0) {
      auditBannerHtml = `
        <div style="background:var(--mint-bg);border:1px solid var(--mint);color:#065f46;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:800;margin-bottom:6px;">
          ✅ 検算OK：レシート記載合計（${fmtYen(parsed.printedTotal)}）と商品明細の合計が完全一致！
        </div>
      `;
    }

    const titlePrefix = parsedList.length > 1 ? `[${idx + 1}枚目] ` : '';
    const borderCol = parsed.isTotalMismatch ? 'var(--red)' : (dups.length > 0 ? 'var(--amber)' : 'var(--pink-200)');

    return `
      <div style="background:var(--card);border:1.5px solid ${borderCol};border-radius:12px;padding:9px 11px;margin-bottom:${idx < parsedList.length - 1 ? '8px' : '0'};">
        ${auditBannerHtml}
        ${dupWarningHtml}
        <div style="font-weight:800;font-size:12.5px;color:var(--pink-600);margin-bottom:5px;">
          ✨ ${titlePrefix}${escapeHtml(parsed.date)} ／ ${escapeHtml(parsed.store)}（${escapeHtml(parsed.payment)}）
        </div>
        <div style="font-size:11.5px;margin-bottom:5px;">
          ${parsed.items.map(it => `
            <div style="display:flex;justify-content:space-between;padding:2px 0;border-bottom:1px dashed var(--pink-200);">
              <span>${escapeHtml(it.name)} <span class="badge">${escapeHtml(it.subcat)}</span></span>
              <b>${fmtYen(it.price)}</b>
            </div>
          `).join('')}
        </div>
        <div style="text-align:right;font-weight:800;font-size:13.5px;color:var(--pink-600);">
          小計：${fmtYen(parsed.amount)}（${parsed.items.length}品）
          ${ptHtml}
        </div>
      </div>
    `;
  }).join('');

  const summaryBanner = (parsedList.length > 1 || mismatchCount > 0)
    ? `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px;font-size:12.5px;font-weight:800;color:var(--pink-600);margin-bottom:8px;padding-bottom:6px;border-bottom:1.5px dashed var(--pink-300);">
        <span>📑 読込プレビュー（全 ${parsedList.length}件${mismatchCount > 0 ? `・🚨金額不一致 ${mismatchCount}件` : ''}${duplicateCount > 0 ? `・⚠️重複候補 ${duplicateCount}件` : ''}）</span>
        <span>総合計：${fmtYen(totalAll)}</span>
       </div>`
    : '';

  box.style.display = 'block';
  box.innerHTML = `${summaryBanner}${cardsHtml}`;
}

function commitReceiptText() {
  const raw = document.getElementById('receiptTextInput').value;
  const parsedList = parseReceiptTextBlocks(raw);
  if (parsedList.length === 0) {
    showToast('⚠️ 読み取れるレシート形式が見つからないよ〜');
    return;
  }

  const mismatchItems = parsedList.filter(p => p.isTotalMismatch);
  if (mismatchItems.length > 0) {
    const lines = mismatchItems.map(p =>
      `・${p.store}：明細合計 ${fmtYen(p.itemsSum)} ≠ レシート記載合計 ${fmtYen(p.printedTotal)}`
    );
    const okMismatch = confirm(`🚨 レシートに記載された総合計と、読み取った商品明細の合計が一致していません！\nプレビューの「自動補正」ボタンで合わせることもできます。\n\n${lines.join('\n')}\n\nこのまま明細合計の金額で登録してもよろしいですか？`);
    if (!okMismatch) return;
  }

  const dupItems = [];
  parsedList.forEach(p => {
    const dups = findDuplicateTransactions(p);
    if (dups.length > 0) {
      dupItems.push(`・${p.date} ${p.store}（${fmtYen(p.amount)}）`);
    }
  });
  if (dupItems.length > 0) {
    const ok = confirm(`⚠️ 以下のレシートはすでに家計簿に同じ日付・金額の記録があります。二重登録してもよろしいですか？\n\n${dupItems.join('\n')}`);
    if (!ok) return;
  }

  let lastMonth = appData.currentMonth;
  let grandTotal = 0;

  [...parsedList].reverse().forEach(parsed => {
    const targetMonth = parsed.date.slice(0, 7);
    if (!appData.months[targetMonth]) {
      ensureMonthExists(targetMonth);
    }
    lastMonth = targetMonth;
    grandTotal += parsed.amount;

    const { itemsSum, printedTotal, diffFromPrinted, isTotalMismatch, auditNote, ...txClean } = parsed;
    const newTx = {
      id: genUniqueId('tx'),
      ...txClean
    };
    learnFromTransactionObject(newTx);
    appData.months[targetMonth].transactions.unshift(newTx);
  });

  appData.currentMonth = lastMonth;
  saveData();
  clearReceiptText();
  renderAll();

  if (parsedList.length === 1) {
    const p = parsedList[0];
    if (p.pointUsed > 0) {
      const net = Math.max(0, p.amount - p.pointUsed);
      setMashiroMoodAndSpeech('happy', `わぁ〜っ！${p.store}のレシート（合計 ${fmtYen(p.amount)}・うちポイント ${fmtYen(p.pointUsed)}利用）を登録したよっ♡ チャージ残高からは ${fmtYen(net)} だけ引いておいたからねっ♪`);
    } else {
      setMashiroMoodAndSpeech('happy', `わぁ〜っ！${p.store}のレシート（${p.items.length}品・合計 ${fmtYen(p.amount)}）をバッチリ登録したよっ♡ お買い物お疲れさま♪`);
    }
    showToast(`💖 ${p.store}（${fmtYen(p.amount)}）を登録したよっ！`);
  } else {
    setMashiroMoodAndSpeech('happy', `わぁ〜っ！${parsedList.length}枚のレシート（総合計 ${fmtYen(grandTotal)}）を一括でバッチリ登録したよっ♡ まとめて整理できて気持ちいいねっ♪`);
    showToast(`💖 ${parsedList.length}件（合計 ${fmtYen(grandTotal)}）を一括登録したよっ！`);
  }

  switchTab('home');
}

function clearReceiptText() {
  document.getElementById('receiptTextInput').value = '';
  document.getElementById('receiptPreviewBox').style.display = 'none';
  const st = document.getElementById('receiptOcrStatus');
  if (st) st.style.display = 'none';
}

function fillSampleReceipt() {
  document.getElementById('receiptTextInput').value = `【レシート記録】
日付: ${appData.currentMonth}-04
店名: 松源
支払: 楽天ペイ
ポイント: 150
レシート合計: 1156
---
・国産豚こま切れ | 580 | 食費、日用品 | 食材（肉・魚・野菜）
・たまご 10個パック | 248 | 食費、日用品 | 卵・乳製品・大豆製品
・ボックスティッシュ 5箱 | 328 | 食費、日用品 | 日用消耗品`;
  previewReceiptText();
}

function getAiPromptTemplate(type) {
  if (type === 'receipt') {
    return `添付したレシート（または注文履歴スクショ）を読み取って、家計簿アプリにそのまま貼り付けられる以下の形式のテキストだけを出力してください。余計な解説やMarkdownコードブロック（\`\`\`）は一切付けないでください。

【重要：AI自己検算ルール（必ず実行すること）】
1. まずレシート内で最も大きく強調印字されている「総合計（税込合計・お買上計）」の金額を正確に読み取り、「レシート合計: 金額」に必ず記載してください。
2. 次に各商品の金額をすべて読み取ります。値引き・クーポン・割引（例：-50、▲30、50円引）がある場合は必ずマイナス数値（例：-50）の行として含めてください。外税レシートの場合は消費税分も「・消費税 | 金額 | 雑費 | 消費税・調整」として最後の行に含めてください。
3. 出力を確定する前に、必ず「全商品行の金額の総和 ＝ レシート合計」になるか検算してください。
4. もし1円でも不一致になった場合は、画像の数字の誤読（1と7、3と8、6と8、桁ズレ）、値引きのマイナス漏れ、ポイント利用との混同、外税加算漏れを画像から再確認して修正してください。再確認してもどうしても一致しない場合のみ、「検算メモ: どこが怪しいか・差額理由」を1行追記してください。

※画像が複数枚ある場合や、1枚の画像に複数の注文・レシートが含まれる場合は、1件ごとに「【レシート記録】」から始まるブロックをすべて順番に出力してください。
※日付が読み取れない場合は「${getTodayISO()}」にしてください。
※ジャンルは必ず「食費、日用品」「サブスク」「娯楽等」「雑費」「ガソリン」のいずれか1つにしてください。
※レシートに「ポイント利用（楽天ポイント等）」がある場合は「ポイント: 金額」を記載し、無い場合は0にしてください（ポイント利用分は商品合計からは引かず、レシートのお買上総合計と一致させてください）。

【レシート記録】
日付: YYYY-MM-DD
店名: お店の名前
支払: 楽天ペイ（または クレジット / 現金 / ペイペイ）
ポイント: 0
レシート合計: 0
---
・商品名 | 金額(半角数字またはマイナス半角数字のみ) | ジャンル | 細分類`;
  }
  return `添付したクレジットカードの利用明細（PDFテキストまたはスクショ）から、利用日・利用店名・利用金額を抽出して、家計簿アプリの「クレカ明細照合」にそのまま貼り付けられる以下の形式のテキストだけを出力してください。余計な解説やMarkdownコードブロック（\`\`\`）は一切付けないでください。
※年が省略されている場合は「${appData.currentMonth.slice(0, 4)}」を補ってください。
※金額は半角数字のみ（カンマや円マークなし）、1行に1明細で出力してください。

YYYY-MM-DD | 利用店名 | 金額`;
}

function copyAiPrompt(type) {
  const promptText = getAiPromptTemplate(type);
  navigator.clipboard?.writeText(promptText).then(() => {
    showToast('📋 AI用指示文をコピーしたよっ！別チャットに貼り付けてね♡');
  }).catch(() => {
    alert(promptText);
  });
}

function compressImageFileForOcr(file, maxSide = 1800, quality = 0.90) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w > h) {
              h = Math.round(h * (maxSide / w));
              w = maxSide;
            } else {
              w = Math.round(w * (maxSide / h));
              h = maxSide;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64Data = dataUrl.split(',')[1] || '';
          resolve({ mimeType: 'image/jpeg', data: base64Data });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });
}

async function requestVisionOcrFromProxy(promptText, imagePayloads) {
  const proxyUrl = typeof getMashiroAiProxyUrl === 'function' ? getMashiroAiProxyUrl() : '';
  if (!proxyUrl) {
    throw new Error('「📊 抽出」タブの「🤖 マシロ AI 接続設定」でURLを先に登録してください');
  }

  const provider = typeof getMashiroAiProvider === 'function' ? getMashiroAiProvider() : 'auto';
  const clientToken = typeof getMashiroAiClientToken === 'function' ? getMashiroAiClientToken() : '';
  const isGasWebApp = /script\.google\.com\/macros\/s\/[^/]+\/exec(?:$|[?#])/i.test(proxyUrl);
  const requestUrl = isGasWebApp ? proxyUrl : `${proxyUrl}/chat`;

  const requestBody = {
    provider,
    systemInstruction: 'あなたは高精度な日本語OCR＆家計簿データ抽出アシスタントです。レシートの総合計と明細の総和が1円単位で一致するか必ず検算し、食い違う場合は画像を再確認して自己修正してから出力してください。',
    history: [],
    message: promptText,
    images: imagePayloads,
    responseMimeType: 'text/plain',
    maxOutputTokens: 2800
  };
  if (isGasWebApp) {
    requestBody.clientToken = clientToken;
  }

  const response = await fetch(requestUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: isGasWebApp
      ? { 'Content-Type': 'text/plain;charset=utf-8' }
      : {
          'Content-Type': 'application/json',
          ...(clientToken ? { 'Authorization': `Bearer ${clientToken}` } : {})
        },
    body: JSON.stringify(requestBody)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    throw new Error(String(data.error || data.message || `HTTP ${response.status}`));
  }

  const rawReply = String(data.reply || '')
    .replace(/^```[a-zA-Z]*\r?\n?/gm, '')
    .replace(/```$/gm, '')
    .trim();

  if (!rawReply) {
    throw new Error('AIから読み取り結果が返りませんでした');
  }
  return rawReply;
}

async function handleReceiptImagesUpload(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (files.length === 0) return;

  const statusEl = document.getElementById('receiptOcrStatus');
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.color = 'var(--pink-600)';
    statusEl.textContent = `⏳ レシート画像（${files.length}枚）をAIで読み取り＆検算中…`;
  }

  try {
    const targetFiles = files.slice(0, 6);
    const compressedList = await Promise.all(targetFiles.map(f => compressImageFileForOcr(f, 1800, 0.90)));
    const prompt = getAiPromptTemplate('receipt');
    const extractedText = await requestVisionOcrFromProxy(prompt, compressedList);

    const textarea = document.getElementById('receiptTextInput');
    if (textarea) {
      const existing = textarea.value.trim();
      textarea.value = existing ? `${existing}\n\n${extractedText}` : extractedText;
      previewReceiptText();
    }

    const parsedBlocks = parseReceiptTextBlocks(textarea ? textarea.value : extractedText);
    const parsedCount = parsedBlocks.length;
    const mismatchCount = parsedBlocks.filter(p => p.isTotalMismatch).length;

    if (statusEl) {
      if (mismatchCount > 0) {
        statusEl.style.color = 'var(--red)';
        statusEl.textContent = `🚨 ${parsedCount}件中 ${mismatchCount}件で「レシート記載合計」と「明細合計」の不一致を検出しました！下の赤枠パネルで確認・自動補正できます。`;
      } else {
        statusEl.style.color = 'var(--mint)';
        statusEl.textContent = `✅ ${parsedCount}件のレシートを読み取り、合計金額の検算もバッチリ一致しました！`;
      }
    }

    if (mismatchCount > 0) {
      if (typeof setMashiroMoodAndSpeech === 'function') {
        setMashiroMoodAndSpeech('worried', `あれっ？読み取った商品の合計とレシートに大きく書かれてる合計金額が合わないみたい…！下の赤枠の検算パネルを確認してみてねっ💦`);
      }
      showToast(`🚨 合計金額の不一致を検出したよっ！プレビューを確認してね`);
    } else {
      showToast(`📸 レシート（${parsedCount}件）を検算OKで読み取ったよっ！`);
    }
  } catch (err) {
    console.error('Receipt OCR error', err);
    if (statusEl) {
      statusEl.style.color = 'var(--red)';
      statusEl.textContent = `⚠️ 読み取りエラー：${String(err.message || err).slice(0, 120)}`;
    }
    showToast(`⚠️ レシート読取失敗：${String(err.message || err).slice(0, 80)}`);
  }
}

async function handleCardImagesUpload(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (files.length === 0) return;

  const statusEl = document.getElementById('cardOcrStatus');
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.color = 'var(--pink-600)';
    statusEl.textContent = `⏳ 明細スクショ（${files.length}枚）をAIで解析中…`;
  }

  try {
    const targetFiles = files.slice(0, 6);
    const compressedList = await Promise.all(targetFiles.map(f => compressImageFileForOcr(f, 1600, 0.88)));
    const prompt = getAiPromptTemplate('card');
    const extractedText = await requestVisionOcrFromProxy(prompt, compressedList);

    const textarea = document.getElementById('cardReconcileInput');
    if (textarea) {
      const existing = textarea.value.trim();
      textarea.value = existing ? `${existing}\n${extractedText}` : extractedText;
      runCardReconciliation();
    }

    if (statusEl) {
      statusEl.style.color = 'var(--mint)';
      statusEl.textContent = '✅ 明細の抽出＆自動照合が完了しました！';
    }
    showToast('💳 明細スクショを読み取って自動照合したよっ！');
  } catch (err) {
    console.error('Card statement OCR error', err);
    if (statusEl) {
      statusEl.style.color = 'var(--red)';
      statusEl.textContent = `⚠️ 読み取りエラー：${String(err.message || err).slice(0, 120)}`;
    }
    showToast(`⚠️ 明細読取失敗：${String(err.message || err).slice(0, 80)}`);
  }
}

function normalizeStatementText(str) {
  return String(str || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingAliasRule(rawStore) {
  const norm = normalizeStatementText(rawStore);
  const rules = Array.isArray(appData.cardAliases) ? appData.cardAliases : [];
  for (const r of rules) {
    for (const kw of (r.keywords || [])) {
      const nkw = normalizeStatementText(kw);
      if (nkw && norm.includes(nkw)) {
        return r;
      }
    }
  }
  return null;
}

function parseCardStatementLines(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const rows = [];

  for (const line of lines) {
    let date = '';
    let store = '';
    let amount = 0;

    if (line.includes('|')) {
      const parts = line.split('|').map(s => s.trim());
      if (parts.length >= 3) {
        date = parts[0].replace(/\//g, '-');
        store = parts[1];
        amount = parseInt(parts[2].replace(/[^\d\-]/g, ''), 10) || 0;
      }
    } else {
      const m = line.match(/(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}|\d{1,2}[\/\-]\d{1,2})\s+(.+?)\s+([¥￥]?[\d,]+円?)$/);
      if (m) {
        let dStr = m[1].replace(/\//g, '-');
        if (/^\d{1,2}-\d{1,2}$/.test(dStr)) {
          const [mm, dd] = dStr.split('-');
          dStr = `${appData.currentMonth.slice(0, 4)}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
        }
        date = dStr;
        store = m[2].trim();
        amount = parseInt(m[3].replace(/[^\d\-]/g, ''), 10) || 0;
      }
    }

    if (store && amount > 0) {
      const aliasRule = findMatchingAliasRule(store);
      rows.push({
        date: date || getTodayISO(),
        rawStore: store,
        displayStore: aliasRule ? `${aliasRule.label}（${store}）` : store,
        aliasLabel: aliasRule ? aliasRule.label : '',
        aliasCat: aliasRule ? aliasRule.category : '雑費',
        amount
      });
    }
  }
  return rows;
}

function getDateDiffDays(isoA, isoB) {
  const tA = Date.parse(String(isoA || ''));
  const tB = Date.parse(String(isoB || ''));
  if (!Number.isFinite(tA) || !Number.isFinite(tB)) return 999;
  return Math.abs(Math.round((tA - tB) / 86400000));
}

function isStoreNameRelated(txStore, row) {
  const nTx = normalizeStatementText(txStore);
  const nRaw = normalizeStatementText(row.rawStore);
  const nAlias = normalizeStatementText(row.aliasLabel);
  if (!nTx) return false;

  if (nRaw && (nTx.includes(nRaw) || nRaw.includes(nTx))) return true;
  if (nAlias && (nTx.includes(nAlias) || nAlias.includes(nTx))) return true;

  const alphaTokens = nTx.match(/[A-Z0-9]{4,}/g) || [];
  if (nRaw && alphaTokens.some(tok => nRaw.includes(tok))) return true;

  return false;
}

function runCardReconciliation() {
  const raw = document.getElementById('cardReconcileInput').value;
  const resultBox = document.getElementById('cardReconcileResult');
  const stmtRows = parseCardStatementLines(raw);

  if (stmtRows.length === 0) {
    resultBox.innerHTML = '';
    return;
  }

  const m = getMonthData();
  const cardTxs = m.transactions.filter(t => t.payment === 'クレジット');
  const usedTxIds = new Set();

  const matched = [];
  const diffAmountList = [];
  const missingInBook = [];

  stmtRows.forEach((row, idx) => {
    const avail = cardTxs.filter(tx => !usedTxIds.has(tx.id));

    const exactBoth = avail
      .filter(tx => Number(tx.amount) === row.amount && isStoreNameRelated(tx.store, row))
      .sort((a, b) => getDateDiffDays(a.date, row.date) - getDateDiffDays(b.date, row.date));

    const foundExact = exactBoth[0] || null;
    if (foundExact) {
      usedTxIds.add(foundExact.id);
      matched.push({ stmt: row, tx: foundExact });
      return;
    }

    const nameOnly = avail
      .filter(tx => isStoreNameRelated(tx.store, row) && getDateDiffDays(tx.date, row.date) <= 14)
      .sort((a, b) => getDateDiffDays(a.date, row.date) - getDateDiffDays(b.date, row.date));

    const foundNameOnly = nameOnly[0] || null;
    if (foundNameOnly) {
      usedTxIds.add(foundNameOnly.id);
      diffAmountList.push({ stmt: row, tx: foundNameOnly });
    } else {
      missingInBook.push({ stmt: row, idx });
    }
  });

  const extraInBook = cardTxs.filter(tx => !usedTxIds.has(tx.id));
  const stmtTotal = stmtRows.reduce((s, r) => s + r.amount, 0);

  let html = `
    <div style="background:var(--pink-50);border:1.5px solid var(--pink-200);border-radius:14px;padding:10px 12px;margin-bottom:10px;">
      <div style="font-weight:800;font-size:13px;color:var(--pink-600);">
        📊 照合結果（明細 ${stmtRows.length}件 ／ 合計 ${fmtYen(stmtTotal)}）
      </div>
      <div style="font-size:12px;color:var(--text-sub);margin-top:4px;">
        ✅ 完全一致：<b>${matched.length}件</b> ／ ⚠️ 金額ズレ：<b>${diffAmountList.length}件</b> ／ 🆕 家計簿に未登録：<b>${missingInBook.length}件</b>
      </div>
    </div>
  `;

  if (missingInBook.length > 0) {
    html += `<div style="font-weight:800;font-size:12.5px;color:var(--red);margin-bottom:6px;">🆕 家計簿にまだ登録されていない明細（ワンタップで追加できるよっ♪）</div>`;
    missingInBook.forEach(({ stmt }) => {
      const storeToAdd = stmt.aliasLabel || stmt.rawStore;
      const jsDate = escapeHtml(escapeJsStr(stmt.date));
      const jsStore = escapeHtml(escapeJsStr(storeToAdd));
      const jsCat = escapeHtml(escapeJsStr(stmt.aliasCat));
      html += `
        <div class="tx-item" style="border-color:var(--pink-300);background:var(--pink-50);">
          <div class="tx-top">
            <div>
              <div class="tx-store">${escapeHtml(stmt.displayStore)}</div>
              <div class="tx-meta"><span>${escapeHtml(stmt.date)}</span><span class="badge">${escapeHtml(stmt.aliasCat)}</span></div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="tx-amount">${fmtYen(stmt.amount)}</span>
              <button class="btn btn-primary btn-sm" onclick="addMissingCardTx('${jsDate}','${jsStore}',${stmt.amount},'${jsCat}')">＋登録</button>
            </div>
          </div>
        </div>
      `;
    });
  }

  if (diffAmountList.length > 0) {
    html += `<div style="font-weight:800;font-size:12.5px;color:var(--amber);margin:10px 0 6px;">⚠️ お店は同じだけど金額が違う明細（確定額に合わせられるよっ）</div>`;
    diffAmountList.forEach(({ stmt, tx }) => {
      html += `
        <div class="tx-item" style="border-color:var(--amber);background:var(--amber-bg);">
          <div class="tx-top">
            <div>
              <div class="tx-store">${escapeHtml(tx.store)} → ${escapeHtml(stmt.displayStore)}</div>
              <div class="tx-meta"><span>家計簿: ${fmtYen(tx.amount)}</span><span>／</span><span>明細確定額: <b>${fmtYen(stmt.amount)}</b></span></div>
            </div>
            <button class="btn btn-mint btn-sm" onclick="syncTxAmountWithStatement('${escapeHtml(escapeJsStr(tx.id))}', ${stmt.amount})">確定額に更新</button>
          </div>
        </div>
      `;
    });
  }

  if (matched.length > 0) {
    html += `<div style="font-weight:800;font-size:12.5px;color:var(--mint);margin:10px 0 6px;">✅ 家計簿とバッチリ一致した明細（${matched.length}件）</div>`;
    matched.forEach(({ stmt, tx }) => {
      html += `
        <div class="tx-item" style="padding:7px 11px;border-color:var(--mint);">
          <div class="tx-top">
            <span style="font-size:12.5px;font-weight:700;">${escapeHtml(stmt.date)} ${escapeHtml(tx.store)}</span>
            <span style="font-size:13px;font-weight:800;color:var(--mint);">${fmtYen(stmt.amount)} ✓</span>
          </div>
        </div>
      `;
    });
  }

  if (extraInBook.length > 0) {
    html += `<div style="font-weight:800;font-size:12px;color:var(--text-sub);margin:10px 0 6px;">📌 家計簿にはあるけど今回の明細テキストに無かったクレカ記録（${extraInBook.length}件）</div>`;
    extraInBook.forEach(tx => {
      html += `
        <div class="tx-item" style="padding:7px 11px;opacity:0.85;">
          <div class="tx-top">
            <span style="font-size:12px;">${escapeHtml(tx.date)} ${escapeHtml(tx.store)}</span>
            <span style="font-size:12.5px;font-weight:700;">${fmtYen(tx.amount)}</span>
          </div>
        </div>
      `;
    });
  }

  resultBox.innerHTML = html;
}

function addMissingCardTx(date, store, amount, category) {
  const m = getMonthData();
  const subcat = guessSubcategory(store, store, category);
  const newTx = {
    id: genUniqueId('tx'),
    date,
    store,
    amount: Number(amount),
    pointUsed: 0,
    payment: 'クレジット',
    category,
    memo: 'クレカ明細照合より追加',
    items: [{ name: store, price: Number(amount), category, subcat }]
  };
  learnFromTransactionObject(newTx);
  m.transactions.unshift(newTx);
  saveData();
  renderAll();
  runCardReconciliation();
  showToast(`💖 ${store}（${fmtYen(amount)}）を家計簿に追加したよっ！`);
}

function syncTxAmountWithStatement(txId, newAmount) {
  const m = getMonthData();
  const tx = m.transactions.find(t => t.id === txId);
  if (!tx) return;
  tx.amount = Number(newAmount);
  if (Array.isArray(tx.items) && tx.items.length === 1) {
    tx.items[0].price = Number(newAmount);
  }
  saveData();
  renderAll();
  runCardReconciliation();
  showToast(`✨ 金額を確定額（${fmtYen(newAmount)}）に更新したよっ！`);
}

function clearCardReconcile() {
  document.getElementById('cardReconcileInput').value = '';
  document.getElementById('cardReconcileResult').innerHTML = '';
  const st = document.getElementById('cardOcrStatus');
  if (st) st.style.display = 'none';
}

function ensureMonthExists(monthKey) {
  if (appData.months[monthKey]) return;
  const keys = Object.keys(appData.months).sort();
  const prevKey = keys[keys.length - 1];
  const prev = appData.months[prevKey];
  const prevMetrics = calcMonthMetrics(prevKey);
  const carry = prevMetrics ? Math.max(0, Math.round(prevMetrics.rakutenBalance)) : 0;
  const targetPool = prev ? (Number(prev.rakutenTargetPool) || 35000) : 35000;
  const suggestedCharge = Math.max(0, targetPool - carry);

  appData.months[monthKey] = {
    income: prev ? { ...prev.income, bonus: 0 } : { salary: 200140, bonus: 0, other: 0 },
    savings: prev ? { ...prev.savings } : { kiyo: 119138, nisa: 0 },
    rakutenTargetPool: targetPool,
    rakutenCarryover: carry,
    rakutenCharge: suggestedCharge,
    scheduledSubs: prev && Array.isArray(prev.scheduledSubs)
      ? prev.scheduledSubs.map(s => ({ ...s, paid: false }))
      : getDefaultScheduledSubs(),
    fixedCosts: prev
      ? prev.fixedCosts.map(f => ({ ...f, actual: null, paid: false }))
      : getInitialData().months['2026-12'].fixedCosts,
    variableBudgets: prev
      ? { ...prev.variableBudgets }
      : { '食費、日用品': 35000, 'サブスク': 3585, '娯楽等': 20000, '雑費': 5000, 'ガソリン': 3000 },
    transactions: []
  };
}

function buildSheetRows(type) {
  const m = calcMonthMetrics();
  if (type === 'variable') {
    const header = ['日付', '項目', '詳細', '金額', '支払方法', 'メモ'];
    const rows = m.transactions.map(t => {
      const ptNote = (t.payment === '楽天ペイ' && Number(t.pointUsed) > 0)
        ? ` [PT利用:${Number(t.pointUsed)}円]`
        : '';
      return [
        t.date,
        t.category,
        t.store,
        Number(t.amount) || 0,
        t.payment,
        (t.memo || '') + ptNote
      ];
    });
    return [header, ...rows];
  } else if (type === 'items') {
    const header = ['日付', '店名', '大ジャンル', '細分類', '商品名', '金額', '支払方法'];
    const rows = [];
    m.transactions.forEach(t => {
      const list = (Array.isArray(t.items) && t.items.length > 0)
        ? t.items
        : [{ name: t.store, price: t.amount, category: t.category, subcat: guessSubcategory(t.store, t.store, t.category) }];
      list.forEach(it => {
        rows.push([
          t.date,
          t.store,
          it.category || t.category,
          it.subcat || guessSubcategory(it.name, t.store, it.category || t.category),
          it.name,
          Number(it.price) || 0,
          t.payment
        ]);
      });
    });
    return [header, ...rows];
  } else {
    const rows = [
      ['対象年月', m.monthKey],
      ['通常収入合計（賞与除く）', m.regularIncomeTotal],
      ['賞与（別枠）', m.bonusAmount],
      ['貯蓄合計', m.savingsTotal],
      ['家賃（基準額）', m.rentAmount],
      ['固定費合計（実績・見込）', m.fixedEffectiveTotal],
      ['変動費予算合計', m.varBudgetTotal],
      ['変動費支出合計（確定）', m.varSpentConfirmed],
      ['変動費支出合計（予定込）', m.varSpentProjected],
      ['楽天ペイ残高（実質キャッシュ）', m.rakutenBalance],
      ['うち楽天ポイント利用節約額', m.rakutenPointUsedTotal],
      ['クレカ使用額（楽天チャージ・予定込）', m.creditProjected],
      [m.isActualOverProjected ? '残り使えるお金（通常収入−実際の支出）' : '残り使えるお金（通常収入−見込み支出）', m.remainingTotal],
      ['', ''],
      ['ジャンル別内訳', '予算', '支出（予定込）', '残り']
    ];
    MAIN_CATEGORIES.forEach(cat => {
      const b = Number(m.variableBudgets[cat]) || 0;
      const s = Number(m.varByCat[cat]) || 0;
      rows.push([cat, b, s, b - s]);
    });
    return rows;
  }
}

function copySheetTSV(type) {
  const rows = buildSheetRows(type);
  const tsv = rows.map(r => r.join('\t')).join('\n');
  navigator.clipboard?.writeText(tsv).then(() => {
    showToast('📋 スプレッドシート貼り付け用データをコピーしたよっ♡');
  }).catch(() => {
    showToast('⚠️ クリップボードのコピーに失敗しちゃった…');
  });
}

function downloadCSV(type) {
  const rows = buildSheetRows(type);
  const csv = '\uFEFF' + rows.map(r =>
    r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `マシロ家計簿_${appData.currentMonth}_${type}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📥 CSVファイルをダウンロードしたよっ♪');
}

async function exportFullBackup() {
  const allCostumeImgs = await MashiroImageDB.getAll();
  const aiSettings = {
    proxyUrl: typeof getMashiroAiProxyUrl === 'function' ? getMashiroAiProxyUrl() : (localStorage.getItem('mashiro_ai_proxy_url') || ''),
    clientToken: typeof getMashiroAiClientToken === 'function' ? getMashiroAiClientToken() : (localStorage.getItem('mashiro_ai_client_token') || ''),
    provider: typeof getMashiroAiProvider === 'function' ? getMashiroAiProvider() : (localStorage.getItem('mashiro_ai_provider') || 'auto')
  };
  const mashiroMemory = (typeof MashiroMemoryDB !== 'undefined' && typeof MashiroMemoryDB.exportMemoryBundle === 'function')
    ? MashiroMemoryDB.exportMemoryBundle()
    : null;
  const learnedDict = loadLearnedSubcatDict();
  const payload = {
    ...appData,
    aiSettings,
    mashiroMemory,
    learnedSubcatDict: learnedDict,
    costumeImages: { ...costumeImagesCache, ...allCostumeImgs }
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mashiro_kakeibo_backup_${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  setLastBackupDate(getTodayISO());
  if (typeof renderExportTab === 'function') renderExportTab();
  showToast('💾 全データ・記憶＆学習辞書・着せ替え画像をバックアップ保存したよっ♡');
}

function importFullBackup(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object' || !parsed.months || Object.keys(parsed.months).length === 0) {
        showToast('⚠️ バックアップファイルの形式が違うみたい…');
        return;
      }
      if (!confirm('現在の家計簿データ・マシロの記憶・AI接続設定・衣装画像をバックアップの内容で上書き復元しますか？')) {
        return;
      }
      const rawCostumeImages = (parsed.costumeImages && typeof parsed.costumeImages === 'object')
        ? parsed.costumeImages
        : null;
      const rawAiSettings = (parsed.aiSettings && typeof parsed.aiSettings === 'object')
        ? parsed.aiSettings
        : null;
      const rawMashiroMemory = (parsed.mashiroMemory && typeof parsed.mashiroMemory === 'object')
        ? parsed.mashiroMemory
        : null;
      const rawLearnedDict = (parsed.learnedSubcatDict && typeof parsed.learnedSubcatDict === 'object')
        ? parsed.learnedSubcatDict
        : null;
      delete parsed.costumeImages;
      delete parsed.aiSettings;
      delete parsed.mashiroMemory;
      delete parsed.learnedSubcatDict;

      appData = migrateAppData(parsed);

      if (rawLearnedDict) {
        saveLearnedSubcatDict(rawLearnedDict);
      }

      if (rawAiSettings) {
        try {
          if (rawAiSettings.proxyUrl) {
            localStorage.setItem('mashiro_ai_proxy_url', String(rawAiSettings.proxyUrl).trim().replace(/\/$/, ''));
          } else {
            localStorage.removeItem('mashiro_ai_proxy_url');
          }
          if (rawAiSettings.clientToken) {
            localStorage.setItem('mashiro_ai_client_token', String(rawAiSettings.clientToken).trim());
          } else {
            localStorage.removeItem('mashiro_ai_client_token');
          }
          if (rawAiSettings.provider) {
            localStorage.setItem('mashiro_ai_provider', String(rawAiSettings.provider).trim());
          }
          if (typeof updateMashiroAiSettingsUi === 'function') {
            updateMashiroAiSettingsUi();
          }
        } catch (err) {}
      }

      if (rawMashiroMemory && typeof MashiroMemoryDB !== 'undefined' && typeof MashiroMemoryDB.importMemoryBundle === 'function') {
        await MashiroMemoryDB.importMemoryBundle(rawMashiroMemory);
      }

      if (rawCostumeImages) {
        const sanitizedImages = {};
        const sharedKey = typeof TICKLE_SHARED_IMAGE_KEY !== 'undefined' ? TICKLE_SHARED_IMAGE_KEY : '__tickle_shared__';
        Object.entries(rawCostumeImages).forEach(([cid, moodMap]) => {
          if (moodMap && typeof moodMap === 'object') {
            const cleanMoodMap = cid === sharedKey ? {} : getEmptyImagesMap();
            Object.entries(moodMap).forEach(([mKey, val]) => {
              const isAllowedKey = (mKey in cleanMoodMap) || String(mKey).startsWith('tickle_') || String(mKey).startsWith('normal_wipe_');
              if (isAllowedKey && typeof val === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(val)) {
                cleanMoodMap[mKey] = val;
              }
            });
            sanitizedImages[cid] = cleanMoodMap;
          }
        });
        costumeImagesCache = sanitizedImages;
        await MashiroImageDB.replaceAll(costumeImagesCache);
      } else {
        costumeImagesCache = await MashiroImageDB.getAll();
      }
      saveData();
      applyStealthUIState();
      renderAll();
      renderExportTab();
      setMashiroMoodAndSpeech(currentMood, '', { skipChat: true });
      showToast('💖 バックアップから全データ・記憶・学習辞書・画像を復元したよっ！');
    } catch (err) {
      showToast('⚠️ 読み込みに失敗しちゃった…');
    }
  };
  reader.readAsText(file);
}