function yen(n) {
  return '¥' + Number(n || 0).toLocaleString('ja-JP');
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

function getMacroInfo(subcat, mainCategory = '', store = '') {
  const sc = String(subcat || '').trim();
  const st = String(store || '').trim();
  if (sc === '自販機' || st.includes('自販機')) {
    return { macro: '自販機', icon: '🥤', color: '#3b82f6' };
  }
  if (sc === '飲料') {
    return { macro: '食費', icon: '🍱', color: '#f2448b' };
  }
  for (const g of CATEGORY_HIERARCHY) {
    if (g.subs.includes(sc)) {
      if (g.macro === 'その他') {
        if (sc === 'サブスク・アプリ') return { macro: 'サブスク', icon: '📱', color: '#ec4899' };
        if (sc === 'ガソリン・車関連') return { macro: 'ガソリン', icon: '⛽', color: '#f97316' };
        return { macro: '雑費', icon: '📦', color: '#f59e0b' };
      }
      return { macro: g.macro, icon: g.icon, color: g.color };
    }
  }
  if (mainCategory === '娯楽等') return { macro: '娯楽', icon: '🎮', color: '#8b5cf6' };
  if (mainCategory === 'サブスク') return { macro: 'サブスク', icon: '📱', color: '#ec4899' };
  if (mainCategory === 'ガソリン') return { macro: 'ガソリン', icon: '⛽', color: '#f97316' };
  if (mainCategory === '食費、日用品') {
    if (/ティッシュ|洗剤|シャンプー|歯ブラシ|マスク|ゴミ袋|ラップ|スポンジ|日用|衛生/.test(sc)) {
      return { macro: '日用品', icon: '🧻', color: '#10b981' };
    }
    return { macro: '食費', icon: '🍱', color: '#f2448b' };
  }
  return { macro: '雑費', icon: '📦', color: '#f59e0b' };
}

function getRoutineBucket(rt) {
  const info = getMacroInfo(rt.subcat || '', rt.category || '', rt.store || rt.label || '');
  if (['サブスク', 'ガソリン', '雑費'].includes(info.macro)) return 'その他';
  return info.macro;
}

function getDefaultMainCatForSubcat(subcat) {
  if (subcat === 'サブスク・アプリ') return 'サブスク';
  if (subcat === 'ガソリン・車関連') return 'ガソリン';
  for (const g of CATEGORY_HIERARCHY) {
    if (g.subs.includes(subcat)) return g.defaultMain;
  }
  return '食費、日用品';
}

function inferSubcatFromKeyword(text, fallbackCategory = '') {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return null;

  for (const g of CATEGORY_HIERARCHY) {
    for (const s of g.subs) {
      if (t.includes(s.toLowerCase())) return s;
    }
  }

  if (/マンガ|まんが|マンカ|漫画|コミック|コミックス|本|書籍|雑誌|小説|ラノベ|文庫/.test(t)) return '漫画・書籍';
  if (/ゲーム|課金|ガチャ|スイッチ|switch|ps5|steam|アプリ課金|ジェム|石/.test(t)) return 'ゲーム・課金';
  if (/推し|アクスタ|トレカ|缶バッジ|グッズ|ライブ|映画|カラオケ|レジャー|遊園地|お出かけ|娯楽/.test(t)) {
    return /推し|アクスタ|トレカ|缶バッジ|グッズ/.test(t) ? '推し活・グッズ' : '娯楽・お出かけ';
  }
  if (/タブレット|pc|パソコン|イヤホン|ヘッドホン|カメラ|レンズ|ガジェット|趣味/.test(t)) return 'ガジェット・趣味';
  if (/自販機|ベンダー/.test(t)) return '自販機';
  if (/ガソリン|給油|ハイオク|レギュラー|軽油|洗車|車検|オイル|駐車|etc/.test(t)) return 'ガソリン・車関連';
  if (/サブスク|netflix|youtube|amazon prime|spotify|apple|google one|kindle unlimited|月額/.test(t)) return 'サブスク・アプリ';
  if (/ティッシュ|トイレットペーパー|洗剤|柔軟剤|漂白剤|ゴミ袋|ラップ|アルミホイル|スポンジ|日用品|消耗品/.test(t)) {
    return /キッチン|ラップ|アルミホイル|スポンジ|食器/.test(t) ? 'キッチン・洗濯用品' : '日用消耗品';
  }
  if (/歯ブラシ|歯磨き|シャンプー|コンディショナー|ボディソープ|ハンドソープ|マスク|化粧水|乳液|絆創膏|衛生/.test(t)) return '衛生・ケア用品';
  if (/弁当|ほっともっと|マック|マクドナルド|ケンタッキー|牛丼|すき家|吉野家|松屋|ラーメン|外食|惣菜|おにぎり|サンドイッチ|パン|uber eats/.test(t)) {
    return /パン|お米|米|麺|うどん|そば|パスタ/.test(t) ? 'お米・パン・麺類' : '惣菜・弁当・外食';
  }
  if (/牛乳|卵|たまご|ヨーグルト|チーズ|バター|豆腐|納豆|豆乳/.test(t)) return '卵・乳製品・大豆製品';
  if (/肉|豚|牛|鶏|魚|鮭|サバ|野菜|キャベツ|レタス|玉ねぎ|じゃがいも|トマト|食材|松源/.test(t)) return '食材（肉・魚・野菜）';
  if (/お菓子|スナック|チョコ|クッキー|アイス|ケーキ|プリン|デザート|スイーツ/.test(t)) return 'お菓子・デザート';
  if (/お茶|緑茶|麦茶|紅茶|コーヒー|珈琲|ジュース|ソーダ|コーラ|水|ドリンク|飲料/.test(t)) return '飲料（スーパー・コンビニ）';
  if (/醤油|しょうゆ|味噌|みそ|砂糖|塩|油|マヨネーズ|ケチャップ|ソース|だし|スパイス|調味料|乾物/.test(t)) return '調味料・スパイス・乾物';

  if (fallbackCategory === '娯楽等') return '娯楽・お出かけ';
  if (fallbackCategory === 'サブスク') return 'サブスク・アプリ';
  if (fallbackCategory === 'ガソリン') return 'ガソリン・車関連';
  if (fallbackCategory === '雑費') return '雑費・その他';
  return null;
}

function getFixedEffectiveActual(f) {
  if (f.actual !== null && f.actual !== undefined && f.actual !== '') {
    return Number(f.actual);
  }
  return Number(f.budget || 0);
}

function calcMonthStats(mData) {
  const incTotal = Number(mData.income.salary || 0) + Number(mData.income.bonus || 0) + Number(mData.income.other || 0);
  const fixedBudgetTotal = mData.fixedCosts.reduce((s, f) => s + Number(f.budget || 0), 0);
  const fixedActualTotal = mData.fixedCosts.reduce((s, f) => s + (f.paid ? getFixedEffectiveActual(f) : 0), 0);
  const fixedUnpaidScheduledTotal = mData.fixedCosts.reduce((s, f) => s + (!f.paid ? getFixedEffectiveActual(f) : 0), 0);

  const schedSubs = Array.isArray(mData.scheduledSubs) ? mData.scheduledSubs : [];
  const subsPaidTotal = schedSubs.reduce((s, sub) => s + (sub.paid ? Number(sub.amount || 0) : 0), 0);
  const subsUnpaidTotal = schedSubs.reduce((s, sub) => s + (!sub.paid ? Number(sub.amount || 0) : 0), 0);
  const subsUnpaidCreditTotal = schedSubs.reduce((s, sub) => s + (!sub.paid && sub.payment === 'クレジット' ? Number(sub.amount || 0) : 0), 0);
  const subsUnpaidRakutenTotal = schedSubs.reduce((s, sub) => s + (!sub.paid && sub.payment === '楽天ペイ' ? Number(sub.amount || 0) : 0), 0);

  const varActualByCat = {};
  MAIN_CATEGORIES.forEach(c => varActualByCat[c] = 0);

  const payTotals = { '現金': 0, 'クレジット': 0, '楽天ペイ': 0, 'ペイペイ': 0 };
  let vendingTotal = 0;
  const subcatTotals = {};

  mData.transactions.forEach(tx => {
    const amt = Number(tx.amount || 0);
    if (varActualByCat[tx.category] !== undefined) {
      varActualByCat[tx.category] += amt;
    } else {
      varActualByCat['雑費'] += amt;
    }
    if (payTotals[tx.payment] !== undefined) {
      payTotals[tx.payment] += amt;
    }
    if (Array.isArray(tx.items) && tx.items.length > 0) {
      tx.items.forEach(it => {
        const p = Number(it.price || 0);
        const sc = it.subcat || '雑費・その他';
        subcatTotals[sc] = (subcatTotals[sc] || 0) + p;
        if (sc === '自販機' || (tx.store && tx.store.includes('自販機'))) {
          vendingTotal += p;
        }
      });
    } else {
      subcatTotals[tx.category] = (subcatTotals[tx.category] || 0) + amt;
      if (tx.store && tx.store.includes('自販機')) vendingTotal += amt;
    }
  });

  const varBudgetTotal = Object.values(mData.variableBudgets).reduce((s, v) => s + Number(v || 0), 0);

  schedSubs.forEach(sub => {
    if (sub.paid) {
      const amt = Number(sub.amount || 0);
      const cat = MAIN_CATEGORIES.includes(sub.category) ? sub.category : 'サブスク';
      varActualByCat[cat] = (varActualByCat[cat] || 0) + amt;
      if (payTotals[sub.payment] !== undefined) payTotals[sub.payment] += amt;
      const sc = sub.subcat || 'サブスク・アプリ';
      subcatTotals[sc] = (subcatTotals[sc] || 0) + amt;
    }
  });
  const varActualWithPaidSubs = Object.values(varActualByCat).reduce((s, v) => s + Number(v || 0), 0);

  const totalBudget = fixedBudgetTotal + varBudgetTotal;
  const totalActual = fixedActualTotal + varActualWithPaidSubs;
  const totalProjected = totalActual + fixedUnpaidScheduledTotal + subsUnpaidTotal;

  const savingsBudget = Number(mData.income.salary || 0) - totalBudget;
  const actualBalanceSalary = Number(mData.income.salary || 0) - totalActual;
  const projectedBalanceSalary = Number(mData.income.salary || 0) - totalProjected;
  const actualBalanceAll = incTotal - totalActual;
  const projectedBalanceAll = incTotal - totalProjected;

  const foodDailyBudget = Number(mData.variableBudgets['食費、日用品'] || 35000);
  const foodDailyRemaining = foodDailyBudget - varActualByCat['食費、日用品'];

  const rakutenTargetPool = Number(mData.rakutenTargetPool ?? 35000);
  const rakutenCarryover = Number(mData.rakutenCarryover ?? 0);
  const rakutenCharge = Number(mData.rakutenCharge ?? 35000);
  const rakutenStartBalance = rakutenCarryover + rakutenCharge;
  const rakutenPayRemaining = rakutenStartBalance - payTotals['楽天ペイ'];
  const rakutenPayProjectedRemaining = rakutenPayRemaining - subsUnpaidRakutenTotal;
  const nextMonthRecommendedCharge = Math.max(0, rakutenTargetPool - Math.max(0, rakutenPayRemaining));

  const creditCardBillTotal = payTotals['クレジット'] + rakutenCharge;
  const creditCardProjectedTotal = creditCardBillTotal + subsUnpaidCreditTotal;

  return {
    incTotal, fixedBudgetTotal, fixedActualTotal, varBudgetTotal,
    fixedUnpaidScheduledTotal, subsPaidTotal, subsUnpaidTotal,
    subsUnpaidCreditTotal, subsUnpaidRakutenTotal,
    varActualTotal: varActualWithPaidSubs, varActualByCat,
    totalBudget, totalActual, totalProjected,
    savingsBudget, actualBalanceSalary, projectedBalanceSalary,
    actualBalanceAll, projectedBalanceAll,
    payTotals, vendingTotal, foodDailyRemaining,
    rakutenTargetPool, rakutenCharge, rakutenCarryover, rakutenStartBalance,
    rakutenPayRemaining, rakutenPayProjectedRemaining,
    nextMonthRecommendedCharge, creditCardBillTotal,
    creditCardProjectedTotal, subcatTotals
  };
}

function parseReceiptText(raw) {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let date = new Date().toISOString().slice(0, 10);
  let store = 'お買い物';
  let payment = '楽天ペイ';
  let memo = '';
  const items = [];

  for (const line of lines) {
    if (line.startsWith('【') || line.startsWith('---')) continue;
    const dateMatch = line.match(/^(?:日付|Date)\s*[:：]\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2})/i);
    if (dateMatch) {
      const parts = dateMatch[1].replace(/\//g, '-').split('-');
      date = `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}`;
      continue;
    }
    const storeMatch = line.match(/^(?:店名|店舗|詳細|Store)\s*[:：]\s*(.+)$/i);
    if (storeMatch) { store = storeMatch[1].trim(); continue; }
    const payMatch = line.match(/^(?:支払|支払方法|決済|Payment)\s*[:：]\s*(.+)$/i);
    if (payMatch) {
      const p = payMatch[1].trim();
      if (p.includes('楽天')) payment = '楽天ペイ';
      else if (p.includes('クレ')) payment = 'クレジット';
      else if (p.includes('ペイペイ') || p.toLowerCase().includes('paypay')) payment = 'ペイペイ';
      else if (p.includes('現金')) payment = '現金';
      else payment = p;
      continue;
    }
    const memoMatch = line.match(/^(?:メモ|備考|Memo)\s*[:：]\s*(.+)$/i);
    if (memoMatch) { memo = memoMatch[1].trim(); continue; }

    if (line.includes('|') || line.includes('｜')) {
      const cleaned = line.replace(/^[・\-\*\d\.\s]+/, '');
      const cols = cleaned.split(/[|｜]/).map(c => c.trim());
      if (cols.length >= 2) {
        const name = cols[0];
        const priceNum = Number(cols[1].replace(/[^\d\-]/g, ''));
        if (!isNaN(priceNum) && name) {
          let cat = cols[2] || '食費、日用品';
          if (!MAIN_CATEGORIES.includes(cat)) {
            if (cat.includes('食') || cat.includes('日用') || cat.includes('飲')) cat = '食費、日用品';
            else if (cat.includes('サブスク')) cat = 'サブスク';
            else if (cat.includes('娯楽') || cat.includes('趣味')) cat = '娯楽等';
            else if (cat.includes('ガソリン') || cat.includes('車')) cat = 'ガソリン';
            else cat = '雑費';
          }
          const subcat = cols[3] || inferSubcatFromKeyword(`${name} ${store}`, cat) || (cat === '食費、日用品' ? '食材（肉・魚・野菜）' : cat);
          items.push({ name, price: priceNum, category: cat, subcat });
        }
      }
    }
  }
  return { date, store, payment, memo, items };
}

function normalizeAliasStr(s) {
  return String(s || '')
    .toUpperCase()
    .replace(/Α/g, 'A')
    .replace(/[\s\.\-\*＿_・\/]/g, '');
}

function resolveCardAliasInfo(rawStore) {
  const normStore = normalizeAliasStr(rawStore);
  if (!normStore) return null;
  const aliases = appData.cardAliases || [];
  for (const rule of aliases) {
    for (const kw of (rule.keywords || [])) {
      const normKw = normalizeAliasStr(kw);
      if (normKw && (normStore.includes(normKw) || normKw.includes(normStore))) {
        return { label: rule.label, category: rule.category || '娯楽等' };
      }
    }
  }
  return null;
}

function areStoresAliasMatched(txStore, cardStore, aliasInfo) {
  const nTx = normalizeAliasStr(txStore);
  const nCard = normalizeAliasStr(cardStore);
  if (!nTx || !nCard) return false;

  if (nTx.length >= 2 && nCard.length >= 2) {
    if (nTx.includes(nCard.slice(0, 3)) || nCard.includes(nTx.slice(0, 3))) return true;
  }

  if (aliasInfo) {
    const nLabel = normalizeAliasStr(aliasInfo.label);
    if (nLabel && (nTx.includes(nLabel) || nLabel.includes(nTx))) return true;
    for (const rule of (appData.cardAliases || [])) {
      const rLabel = normalizeAliasStr(rule.label);
      if (rLabel === nLabel) {
        for (const kw of (rule.keywords || [])) {
          const nKw = normalizeAliasStr(kw);
          if (nKw && (nTx.includes(nKw) || nKw.includes(nTx))) return true;
        }
      }
    }
  }
  return false;
}

function parseCleanNumberToken(str) {
  if (!str) return NaN;
  const cleaned = String(str)
    .replace(/[¥￥円]/g, '')
    .replace(/,\s+/g, '')
    .replace(/\.\s+/g, '')
    .replace(/(\d)\s+(\d{3})(?!\d)/g, '$1$2')
    .replace(/,/g, '')
    .trim();
  if (!/^-?\d+$/.test(cleaned)) return NaN;
  return Number(cleaned);
}

function parseCardStatementLines(raw) {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const entries = [];
  const defaultYear = appData.currentMonth.slice(0, 4);

  for (const line of lines) {
    if (line.startsWith('【') || line.startsWith('---')) continue;

    if (line.includes('|') || line.includes('｜')) {
      const cols = line.split(/[|｜]/).map(c => c.trim());
      const dateMatch = cols[0].match(/(?:(20\d{2})[\/\-年])?(\d{1,2})[\/\-月](\d{1,2})日?/);
      if (dateMatch && cols.length >= 3) {
        const yr = dateMatch[1] || defaultYear;
        const mo = dateMatch[2].padStart(2, '0');
        const dy = dateMatch[3].padStart(2, '0');
        const dateStr = `${yr}-${mo}-${dy}`;

        let store = cols[1] || '';
        let amount = NaN;

        for (let i = 2; i < cols.length; i++) {
          const val = parseCleanNumberToken(cols[i]);
          if (!isNaN(val) && val !== 0) {
            if (i === 2 && val === 1 && cols.length > 3) continue;
            amount = val;
            break;
          }
        }
        if (isNaN(amount)) {
          const valCol1 = parseCleanNumberToken(cols[1]);
          if (!isNaN(valCol1) && valCol1 !== 0) {
            amount = valCol1;
            store = '';
          }
        }

        if (!isNaN(amount) && amount !== 0) {
          if (!store) store = 'カード利用（明細店名空欄）';
          const aliasInfo = resolveCardAliasInfo(store);
          entries.push({ date: dateStr, store, amount, aliasInfo });
          continue;
        }
      }
    }

    const dateMatch = line.match(/(?:(20\d{2})[\/\-年])?(\d{1,2})[\/\-月](\d{1,2})日?/);
    const amtMatches = [...line.matchAll(/(?:[¥￥]\s*(-?[0-9,\.\s]+)|(-?[0-9,\.\s]+)\s*円|\|\s*(-?[0-9,\.\s]+))/g)];
    let amount = NaN;
    if (amtMatches.length > 0) {
      const last = amtMatches[amtMatches.length - 1];
      amount = parseCleanNumberToken(last[1] || last[2] || last[3]);
    } else {
      const endNum = line.match(/(?:\t|\s{2,}|\|)\s*(-?[0-9,\.\s]{2,})\s*$/);
      if (endNum) amount = parseCleanNumberToken(endNum[1]);
    }

    if (dateMatch && !isNaN(amount) && amount !== 0) {
      const yr = dateMatch[1] || defaultYear;
      const mo = dateMatch[2].padStart(2, '0');
      const dy = dateMatch[3].padStart(2, '0');
      const dateStr = `${yr}-${mo}-${dy}`;

      let store = line
        .replace(dateMatch[0], '')
        .replace(/(?:[¥￥]\s*-?[0-9,\.\s]+|-?[0-9,\.\s]+\s*円|\|\s*-?[0-9,\.\s]+)/g, '')
        .replace(/^[・\-\*\s|｜]+|[・\-\*\s|｜]+$/g, '')
        .replace(/\s+(?:本人|家族|1回払い|一回払い|リボ|分割).*$/, '')
        .trim();
      if (!store) store = 'カード利用（明細店名空欄）';
      const aliasInfo = resolveCardAliasInfo(store);
      entries.push({ date: dateStr, store, amount, aliasInfo });
    }
  }
  return entries;
}

function dayDiffAbs(d1, d2) {
  const t1 = new Date(d1 + 'T00:00:00').getTime();
  const t2 = new Date(d2 + 'T00:00:00').getTime();
  if (isNaN(t1) || isNaN(t2)) return 999;
  return Math.round(Math.abs(t1 - t2) / 86400000);
}

function buildVariableRows(mData) {
  const header = ['日付', '品目', '詳細', '金額', '支払方法', 'メモ'];
  const rows = [...mData.transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(tx => {
      const autoDetail = (tx.items && tx.items.length > 1)
        ? tx.items.map(i => `${i.name}:${i.price}円`).join(' / ')
        : '';
      const memoStr = [tx.memo, autoDetail].filter(Boolean).join(' | ');
      return [tx.date, tx.category, tx.store, tx.amount, tx.payment, memoStr];
    });
  return [header, ...rows];
}

function buildItemDetailRows(mData) {
  const header = ['日付', '店名', '商品名', '大分類', '詳細ジャンル', '金額', '支払方法', 'メモ'];
  const rows = [];
  [...mData.transactions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach(tx => {
      if (tx.items && tx.items.length > 0) {
        tx.items.forEach(it => {
          rows.push([tx.date, tx.store, it.name, it.category, it.subcat || '', it.price, tx.payment, tx.memo || '']);
        });
      } else {
        rows.push([tx.date, tx.store, tx.store, tx.category, '', tx.amount, tx.payment, tx.memo || '']);
      }
    });
  return [header, ...rows];
}

function buildSummaryRows(mData) {
  const s = calcMonthStats(mData);
  const rows = [
    ['収入項目', '金額'],
    ['給料', mData.income.salary || 0],
    ['賞与', mData.income.bonus || 0],
    ['その他', mData.income.other || 0],
    ['支出合計', '予算', '実際の支出', '差額']
  ];
  mData.fixedCosts.forEach(f => {
    const act = f.paid ? getFixedEffectiveActual(f) : 0;
    rows.push([f.name, f.budget, act, f.budget - act]);
  });
  MAIN_CATEGORIES.forEach(cat => {
    const b = mData.variableBudgets[cat] || 0;
    const a = s.varActualByCat[cat] || 0;
    rows.push([cat, b, a, b - a]);
  });
  rows.push(['貯蓄項目', '金額']);
  rows.push(['紀陽', mData.savings.kiyo || 0]);
  rows.push(['NISA', mData.savings.nisa || 0]);
  rows.push(['支払方法', '金額']);
  Object.entries(s.payTotals).forEach(([k, v]) => rows.push([k, v]));
  rows.push(['楽天ペイ満額目標', s.rakutenTargetPool, '楽天ペイ前月繰越', s.rakutenCarryover]);
  rows.push(['楽天ペイチャージ額', s.rakutenCharge, 'クレカ請求予定合計', s.creditCardBillTotal]);
  rows.push(['自販機合計', s.vendingTotal, '貯金予算', s.savingsBudget]);
  rows.push(['楽天ペイ残金', s.rakutenPayRemaining, '実際の貯金', s.actualBalanceSalary]);
  rows.push(['予算合計', '支出合計', '差額', '収入－支出']);
  rows.push([s.totalBudget, s.totalActual, s.totalBudget - s.totalActual, s.actualBalanceSalary]);
  return rows;
}