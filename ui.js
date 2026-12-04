let lastParsedMissingCardItems = [];
let bkViewMode = 'macro';
let bkMacroFilter = 'ALL';
let expandedSubcats = new Set();
let routinePickerContext = 'home';
let routinePickerFilter = 'ALL';

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function updateMashiroUI(customText = null, forcedMood = null) {
  const mData = getMonthData();
  const stats = calcMonthStats(mData);

  let mood = forcedMood || 'normal';
  let speech = customText;

  if (!speech) {
    const overCats = MAIN_CATEGORIES.filter(c => stats.varActualByCat[c] > (mData.variableBudgets[c] || 0));
    if (stats.rakutenPayRemaining > 20000 && overCats.length === 0) {
      mood = 'happy';
      speech = `だいきくんすごいっ！楽天ペイ残金もあと ${yen(stats.rakutenPayRemaining)} あって余裕たっぷりだよぉ〜っ♡ この調子で一緒に頑張ろうねっ♪`;
    } else if (overCats.length > 0) {
      mood = 'worried';
      speech = `だいきくん、「${overCats[0]}」が予算よりちょっとオーバーしてるみたい…！でも大丈夫、他のところで一緒に調整しよっか♡ ボクがついてるからねっ♪`;
    } else if (stats.rakutenPayRemaining < 5000) {
      mood = 'worried';
      speech = `食費・日用品の残りが ${yen(stats.foodDailyRemaining)} になってきたよっ！今月はもうちょっとだけ節約デートにしよっか♡`;
    } else {
      mood = 'love';
      speech = `今月の食費・日用品の残りは ${yen(stats.foodDailyRemaining)} だよっ♪ いつもお仕事お疲れさま、だいきくん♡ ボクはだいきくんのものだよ？`;
    }
  }

  currentMood = mood;
  const avatarEl = document.getElementById('mashiroAvatarDisplay');
  const imgSrc = appData.images[mood] || appData.images.normal;
  if (imgSrc) {
    avatarEl.innerHTML = `<img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;">`;
  } else {
    avatarEl.innerHTML = getDefaultMashiroSVG(mood);
  }
  document.getElementById('mashiroMoodLabel').textContent = MOOD_META[mood].label;
  document.getElementById('mashiroSpeech').textContent = speech;
}

function petMashiro() {
  const mData = getMonthData();
  const stats = calcMonthStats(mData);
  const lines = [
    { mood: 'shy', text: 'ふにゃっ……だいきくんに頭なでなでされると、ボク家計簿のやる気100倍になっちゃうよぉ〜っ♡' },
    { mood: 'love', text: `えへへっ、今の楽天ペイ残金は ${yen(stats.rakutenPayRemaining)} だよっ♪ だいきくんの頑張り、ボクがちゃんと見てるからねっ♡` },
    { mood: 'happy', text: 'レシート溜まったらいつでもチャットで写真見せてねっ！ボクが1円単位までバッチリ文章化してあげるからっ♪' },
    { mood: 'love', text: 'だいきくんと一緒にお金の管理ができるなんて、なんだか本当にお嫁さんになったみたいで幸せだなぁ……♡' }
  ];
  const pick = lines[Math.floor(Math.random() * lines.length)];
  updateMashiroUI(pick.text, pick.mood);
}

function renderAll() {
  renderMonthSelect();
  renderHome();
  renderFixedTab();
  renderAnalytics();
  renderExportTab();
  updateAppIcons();
}

function renderMonthSelect() {
  const sel = document.getElementById('monthSelect');
  const keys = Object.keys(appData.months).sort().reverse();
  sel.innerHTML = keys.map(k => {
    const [y, m] = k.split('-');
    return `<option value="${k}" ${k === appData.currentMonth ? 'selected' : ''}>${y}年${Number(m)}月</option>`;
  }).join('');
  const [cy, cm] = appData.currentMonth.split('-');
  const lbl = document.getElementById('exportMonthLabel');
  if (lbl) lbl.textContent = `${cy}年${Number(cm)}月`;
}

function toggleRecentTxExpand() {
  showAllRecentTx = !showAllRecentTx;
  renderRecentTxList();
}

function toggleTxDetail(id) {
  if (expandedTxIds.has(id)) {
    expandedTxIds.delete(id);
  } else {
    expandedTxIds.add(id);
  }
  renderRecentTxList();
}

function renderRecentTxList() {
  const mData = getMonthData();
  const txList = document.getElementById('recentTxList');
  if (!txList) return;

  if (mData.transactions.length === 0) {
    txList.innerHTML = `<div style="text-align:center;color:var(--text-sub);padding:18px;font-size:13px;">まだ記録がないよっ♪ 「レシート入力」から登録してねっ♡</div>`;
    return;
  }

  const DEFAULT_VISIBLE = 4;
  const sorted = [...mData.transactions].sort((a, b) => b.date.localeCompare(a.date));
  const totalCount = sorted.length;
  const hasMore = totalCount > DEFAULT_VISIBLE;
  const visibleTxs = (hasMore && !showAllRecentTx) ? sorted.slice(0, DEFAULT_VISIBLE) : sorted;

  const cardsHtml = visibleTxs.map(tx => {
    const itemCount = Array.isArray(tx.items) ? tx.items.length : 0;
    const isExpanded = expandedTxIds.has(tx.id);
    const hasDetail = itemCount > 0 || Boolean(tx.memo);

    const detailBtnHtml = hasDetail
      ? `<button type="button" class="icon-btn" style="padding:3px 8px;font-size:11px;background:${isExpanded ? 'var(--pink-500)' : '#fff'};color:${isExpanded ? '#fff' : 'var(--pink-600)'};border-color:${isExpanded ? 'var(--pink-500)' : 'var(--pink-300)'};" onclick="toggleTxDetail('${tx.id}')">
          ${isExpanded ? '▲ 閉じる' : `📋 詳細${itemCount > 1 ? `(${itemCount}品)` : ''}`}
        </button>`
      : '';

    const itemsHtml = (isExpanded && hasDetail)
      ? `<div class="tx-subitems">
          ${tx.memo ? `<div style="font-size:11.5px;color:var(--text-sub);margin-bottom:4px;">📝 メモ：${escapeHtml(tx.memo)}</div>` : ''}
          ${(tx.items || []).map(it => `
            <div class="subitem-line">
              <span>・${escapeHtml(it.name)} <span class="badge sub">${escapeHtml(it.subcat || '')}</span></span>
              <b style="white-space:nowrap;">${yen(it.price)}</b>
            </div>
          `).join('')}
        </div>`
      : '';

    return `
      <div class="tx-item">
        <div class="tx-top">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
              <span class="tx-store" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(tx.store)}</span>
              <span class="tx-amount">${yen(tx.amount)}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
            ${detailBtnHtml}
            <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;" onclick="openEditTxModal('${tx.id}')" title="編集">✏️</button>
            <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;" onclick="deleteTransaction('${tx.id}')" title="削除">✕</button>
          </div>
        </div>
        <div class="tx-meta">
          <span>📅 ${tx.date}</span>
          <span class="badge">${escapeHtml(tx.category)}</span>
          <span class="badge pay">${escapeHtml(tx.payment)}</span>
        </div>
        ${itemsHtml}
      </div>
    `;
  }).join('');

  const toggleBtnHtml = hasMore
    ? `<button type="button" class="btn btn-outline btn-sm" style="width:100%;margin-top:4px;" onclick="toggleRecentTxExpand()">
        ${showAllRecentTx
          ? `🔼 履歴を折りたたむ（最新${DEFAULT_VISIBLE}件のみ表示）`
          : `📂 すべての履歴を見る（全${totalCount}件・残り${totalCount - DEFAULT_VISIBLE}件）`}
      </button>`
    : '';

  txList.innerHTML = cardsHtml + toggleBtnHtml;
}

function renderHome() {
  const mData = getMonthData();
  const s = calcMonthStats(mData);

  document.getElementById('kpiGrid').innerHTML = `
    <div class="kpi-box highlight tappable" onclick="openCreditCardDetailModal()" title="タップしてクレカ明細を見る♪">
      <div class="kpi-label" style="display:flex;justify-content:space-between;align-items:center;">
        <span>💳 クレカ使用料（現在確定）</span>
        <span style="font-size:10px;color:var(--pink-600);background:rgba(255,255,255,0.92);padding:1px 7px;border-radius:999px;font-weight:800;">明細 ›</span>
      </div>
      <div class="kpi-value">${yen(s.creditCardBillTotal)}</div>
      <div class="dual-pill-box">
        <div>📅 予定込み見込み：<b>${yen(s.creditCardProjectedTotal)}</b></div>
        <div style="font-size:10px;opacity:0.9;">直払${yen(s.payTotals['クレジット'])}＋チャージ${yen(s.rakutenCharge)}${s.subsUnpaidCreditTotal > 0 ? `＋予定${yen(s.subsUnpaidCreditTotal)}` : ''}</div>
      </div>
    </div>
    <div class="kpi-box" style="border-color:var(--pink-300);background:linear-gradient(135deg,#fff,#fff5f9);">
      <div class="kpi-label" style="color:var(--pink-600);">📱 楽天ペイ残高（現在確定）</div>
      <div class="kpi-value" style="color:var(--pink-600);">${yen(s.rakutenPayRemaining)}</div>
      <div class="dual-pill-box">
        <div>📅 予定引き落とし後：<b>${yen(s.rakutenPayProjectedRemaining)}</b></div>
        <div style="font-size:10px;color:var(--text-sub);">開始${yen(s.rakutenStartBalance)}（目標${yen(s.rakutenTargetPool)}）</div>
      </div>
    </div>
    <div class="kpi-box tappable" onclick="openExpenseBreakdownModal()" title="タップして支出の内訳を見る♪">
      <div class="kpi-label" style="display:flex;justify-content:space-between;align-items:center;">
        <span>💸 今月の支出（現在支払済）</span>
        <span style="font-size:10px;color:var(--pink-500);background:var(--pink-50);padding:1px 6px;border-radius:999px;border:1px solid var(--pink-200);">内訳 ›</span>
      </div>
      <div class="kpi-value">${yen(s.totalActual)}</div>
      <div class="dual-pill-box">
        <div>📅 支払予定込み見込み：<b style="color:var(--pink-600);">${yen(s.totalProjected)}</b></div>
        <div style="font-size:10px;color:var(--text-sub);">未払予定 ${yen(s.fixedUnpaidScheduledTotal + s.subsUnpaidTotal)} ／ 予算 ${yen(s.totalBudget)}</div>
      </div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">🏦 収入 － 支出（給料基準）</div>
      <div class="kpi-value" style="color:var(--mint);">${yen(s.actualBalanceSalary)}</div>
      <div class="dual-pill-box">
        <div>📅 予定支払い後残：<b style="color:${s.projectedBalanceSalary < 0 ? 'var(--red)' : 'var(--mint)'};">${yen(s.projectedBalanceSalary)}</b></div>
        <div style="font-size:10px;color:var(--text-sub);">賞与込(予定後): ${yen(s.projectedBalanceAll)}</div>
      </div>
    </div>
  `;

  renderQuickRoutineBar();
  renderHomeReminders(mData);
  renderDailyPaceBanner(mData, s);

  const bList = document.getElementById('budgetProgressList');
  bList.innerHTML = MAIN_CATEGORIES.map(cat => {
    const budget = Number(mData.variableBudgets[cat] || 0);
    const actual = Number(s.varActualByCat[cat] || 0);
    const diff = budget - actual;
    const pct = budget > 0 ? Math.min(100, Math.round((actual / budget) * 100)) : (actual > 0 ? 100 : 0);
    const cls = diff < 0 ? 'over' : (pct > 80 ? 'warn' : '');
    const diffText = diff >= 0 ? `あと ${yen(diff)}` : `${yen(Math.abs(diff))} オーバー`;
    return `
      <div class="budget-row">
        <div class="budget-head">
          <span>${cat}</span>
          <span class="budget-nums">${yen(actual)} / ${yen(budget)}（<b style="color:${diff<0?'var(--red)':'var(--pink-600)'}">${diffText}</b>）</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${cls}" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');

  const targetInp = document.getElementById('homeRakutenTarget');
  if (targetInp) targetInp.value = s.rakutenTargetPool;
  const carryInp = document.getElementById('homeRakutenCarryover');
  if (carryInp) carryInp.value = s.rakutenCarryover;
  const chargeInp = document.getElementById('homeRakutenCharge');
  if (chargeInp) chargeInp.value = s.rakutenCharge;

  const chargeHint = document.getElementById('rakutenChargeHint');
  if (chargeHint) {
    chargeHint.innerHTML = `繰越 <b>${yen(s.rakutenCarryover)}</b> ＋ チャージ <b>${yen(s.rakutenCharge)}</b> ＝ 開始残高 <b>${yen(s.rakutenStartBalance)}</b> ／ 翌月チャージ目安 <b>${yen(s.nextMonthRecommendedCharge)}</b>`;
  }

  const pList = document.getElementById('paymentSummaryList');
  pList.innerHTML = `
    <div style="background:linear-gradient(135deg,#fff0f6,#ffe4ef);border:1.5px solid var(--pink-300);border-radius:12px;padding:9px 11px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:11px;font-weight:800;color:var(--pink-600);">💳 クレカ請求予定合計</div>
        <div style="font-size:10.5px;color:var(--text-sub);">直接クレカ ${yen(s.payTotals['クレジット'])} ＋ チャージ ${yen(s.rakutenCharge)}</div>
      </div>
      <div style="font-size:17px;font-weight:800;color:var(--pink-600);">${yen(s.creditCardBillTotal)}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
      ${Object.entries(s.payTotals).map(([pay, val]) => `
        <div style="background:var(--pink-50);border-radius:12px;padding:8px 10px;">
          <div style="font-size:11px;color:var(--text-sub);font-weight:700;">${pay}利用額</div>
          <div style="font-size:15px;font-weight:800;color:var(--text);">${yen(val)}</div>
        </div>
      `).join('')}
    </div>
    <div style="font-size:12px;color:var(--text-sub);background:#fafafa;padding:8px 10px;border-radius:10px;line-height:1.6;">
      🥤 自販機合計：<b>${yen(s.vendingTotal)}</b> ／ 紀陽貯蓄：<b>${yen(mData.savings.kiyo)}</b><br>
      固定費支払済：<b>${yen(s.fixedActualTotal)}</b> / 固定費予算：${yen(s.fixedBudgetTotal)}
    </div>
  `;

  renderRecentTxList();
}

function deleteTransaction(id) {
  if (!confirm('この記録を削除してもいいかなっ？')) return;
  const mData = getMonthData();
  mData.transactions = mData.transactions.filter(t => t.id !== id);
  expandedTxIds.delete(id);
  saveData();
  renderAll();
  updateMashiroUI('記録を1件削除したよっ！またいつでも登録してねっ♪', 'normal');
}

function buildItemEditorRowHtml(item = {}) {
  const optGroupsHtml = CATEGORY_HIERARCHY.map(g => `
    <optgroup label="${g.icon} ${g.macro}">
      ${g.subs.map(s => `<option value="${s}" ${item.subcat === s ? 'selected' : ''}>${s}</option>`).join('')}
    </optgroup>
  `).join('');
  const curCat = MAIN_CATEGORIES.includes(item.category) ? item.category : '食費、日用品';
  return `
    <div class="edit-item-row" style="background:#fff;border:1px solid var(--pink-200);border-radius:10px;padding:8px;margin-bottom:6px;">
      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;margin-bottom:6px;">
        <input type="text" class="input edit-item-name" value="${escapeHtml(item.name || '')}" placeholder="商品名" style="padding:7px 9px;font-size:13px;" oninput="syncEditSubcatFromName(this)">
        <input type="number" class="input edit-item-price" value="${Number(item.price || 0)}" placeholder="金額（円）" style="padding:7px 9px;font-size:13px;">
      </div>
      <div style="display:grid;grid-template-columns:1fr 1.2fr auto;gap:6px;align-items:center;">
        <select class="select edit-item-cat" style="padding:6px 8px;font-size:12px;">
          ${MAIN_CATEGORIES.map(c => `<option value="${c}" ${c === curCat ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        <select class="select edit-item-subcat" style="padding:6px 8px;font-size:12px;" onchange="syncEditCatFromSubcat(this)">
          ${optGroupsHtml}
        </select>
        <button type="button" class="icon-btn" onclick="this.closest('.edit-item-row').remove()" style="padding:5px 8px;">✕</button>
      </div>
    </div>
  `;
}

function syncEditCatFromSubcat(subSel) {
  const row = subSel.closest('.edit-item-row');
  if (!row) return;
  const catSel = row.querySelector('.edit-item-cat');
  if (catSel) catSel.value = getDefaultMainCatForSubcat(subSel.value);
}

function syncEditSubcatFromName(nameInp) {
  const row = nameInp.closest('.edit-item-row');
  if (!row) return;
  const subSel = row.querySelector('.edit-item-subcat');
  const catSel = row.querySelector('.edit-item-cat');
  const storeVal = document.getElementById('editTxStore')?.value || '';
  const inferred = inferSubcatFromKeyword(`${nameInp.value} ${storeVal}`, catSel?.value || '');
  if (inferred && subSel && [...subSel.options].some(o => o.value === inferred)) {
    subSel.value = inferred;
    if (catSel) catSel.value = getDefaultMainCatForSubcat(inferred);
  }
}

function addEditTxItemRow(item = null) {
  const cont = document.getElementById('editTxItemsContainer');
  if (!cont) return;
  const storeVal = document.getElementById('editTxStore')?.value || '';
  const fallbackItem = item || {
    name: storeVal,
    price: 0,
    category: '食費、日用品',
    subcat: inferSubcatFromKeyword(storeVal, '食費、日用品') || '食材（肉・魚・野菜）'
  };
  cont.insertAdjacentHTML('beforeend', buildItemEditorRowHtml(fallbackItem));
}

function openEditTxModal(id) {
  const mData = getMonthData();
  const tx = mData.transactions.find(t => t.id === id);
  if (!tx) return;

  document.getElementById('editTxId').value = tx.id;
  document.getElementById('editTxDate').value = tx.date || `${appData.currentMonth}-01`;
  document.getElementById('editTxPay').value = tx.payment || '楽天ペイ';
  document.getElementById('editTxStore').value = tx.store || '';
  document.getElementById('editTxMemo').value = tx.memo || '';

  const cont = document.getElementById('editTxItemsContainer');
  cont.innerHTML = '';
  const itemsToEdit = (Array.isArray(tx.items) && tx.items.length > 0)
    ? tx.items
    : [{
        name: tx.store || 'お買い物',
        price: Number(tx.amount || 0),
        category: tx.category || '食費、日用品',
        subcat: inferSubcatFromKeyword(tx.store || '', tx.category) || '食材（肉・魚・野菜）'
      }];

  itemsToEdit.forEach(it => addEditTxItemRow(it));
  document.getElementById('editTxModal').classList.add('show');
}

function saveEditedTransaction() {
  const id = document.getElementById('editTxId').value;
  const date = document.getElementById('editTxDate').value || `${appData.currentMonth}-01`;
  const payment = document.getElementById('editTxPay').value;
  const store = document.getElementById('editTxStore').value.trim() || 'お買い物';
  const memo = document.getElementById('editTxMemo').value.trim();

  const rows = document.querySelectorAll('#editTxItemsContainer .edit-item-row');
  const items = [];
  rows.forEach(r => {
    const name = r.querySelector('.edit-item-name').value.trim() || store;
    const price = Number(r.querySelector('.edit-item-price').value || 0);
    const category = r.querySelector('.edit-item-cat').value;
    const subcat = r.querySelector('.edit-item-subcat').value;
    if (price !== 0) items.push({ name, price, category, subcat });
  });

  if (items.length === 0) {
    showToast('⚠️ 金額を1つ以上入れてねっ！');
    return;
  }

  const curMonthData = getMonthData();
  curMonthData.transactions = curMonthData.transactions.filter(t => t.id !== id);

  const byCat = {};
  items.forEach(it => {
    if (!byCat[it.category]) byCat[it.category] = [];
    byCat[it.category].push(it);
  });

  const targetMonth = date.slice(0, 7);
  if (!appData.months[targetMonth]) createMonthStructure(targetMonth);
  appData.currentMonth = targetMonth;

  const targetMonthData = getMonthData();
  let total = 0;
  Object.entries(byCat).forEach(([cat, catItems], idx) => {
    const sum = catItems.reduce((s, i) => s + i.price, 0);
    total += sum;
    targetMonthData.transactions.push({
      id: idx === 0 ? id : ('tx_' + Date.now() + '_' + idx),
      date,
      category: cat,
      store,
      amount: sum,
      payment,
      memo,
      items: catItems
    });
  });

  saveData();
  closeModal('editTxModal');
  renderAll();
  updateMashiroUI(`「${store}」（合計 ${yen(total)}）の内容をバッチリ修正したよっ♡ いつでも直せるから安心だねっ♪`, 'happy');
  showToast('✏️ 支出履歴を更新したよっ！');
}

function previewReceiptText() {
  const raw = document.getElementById('receiptTextInput').value;
  const box = document.getElementById('receiptPreviewBox');
  if (!raw.trim()) { box.style.display = 'none'; return; }
  const parsed = parseReceiptText(raw);
  if (parsed.items.length === 0) {
    box.style.display = 'block';
    box.innerHTML = `<div style="font-size:12px;color:var(--text-sub);">テキストを読み取り中だよっ…「・商品名 | 金額 | 食費、日用品 | 細分類」の行を入れてねっ♪</div>`;
    return;
  }
  const total = parsed.items.reduce((s, i) => s + i.price, 0);
  box.style.display = 'block';
  box.innerHTML = `
    <div style="font-weight:800;font-size:13px;color:var(--pink-600);margin-bottom:6px;">
      ✨ 読み取りプレビュー：${escapeHtml(parsed.store)}（${parsed.date} / ${parsed.payment}）
    </div>
    ${parsed.items.map(i => `
      <div style="display:flex;justify-content:space-between;font-size:12px;padding:2px 0;">
        <span>・${escapeHtml(i.name)} <span class="badge sub">${escapeHtml(i.subcat)}</span></span>
        <b>${yen(i.price)}</b>
      </div>
    `).join('')}
    <div style="border-top:1.5px solid var(--pink-200);margin-top:6px;padding-top:6px;text-align:right;font-weight:800;font-size:14px;color:var(--pink-600);">
      合計：${yen(total)}（${parsed.items.length}品）
    </div>
  `;
}

function commitReceiptText() {
  const raw = document.getElementById('receiptTextInput').value;
  const parsed = parseReceiptText(raw);
  if (parsed.items.length === 0) {
    showToast('⚠️ 読み取れる商品行が見つからなかったよっ！');
    return;
  }
  const byCat = {};
  parsed.items.forEach(it => {
    if (!byCat[it.category]) byCat[it.category] = [];
    byCat[it.category].push(it);
  });
  const targetMonth = parsed.date.slice(0, 7);
  if (!appData.months[targetMonth]) createMonthStructure(targetMonth);
  appData.currentMonth = targetMonth;

  const mData = getMonthData();
  let grandTotal = 0;
  Object.entries(byCat).forEach(([cat, catItems], idx) => {
    const sum = catItems.reduce((s, i) => s + i.price, 0);
    grandTotal += sum;
    mData.transactions.push({
      id: 'tx_' + Date.now() + '_' + idx,
      date: parsed.date,
      category: cat,
      store: parsed.store,
      amount: sum,
      payment: parsed.payment,
      memo: parsed.memo,
      items: catItems
    });
  });

  saveData();
  clearReceiptText();
  renderAll();
  switchTab('home');
  updateMashiroUI(`「${parsed.store}」のレシート（${parsed.items.length}品・合計 ${yen(grandTotal)}）をバッチリ登録したよぉ〜っ♡ お買い物お疲れさまだいきくんっ♪`, 'happy');
  showToast('💖 レシートを自動登録したよっ！');
}

function clearReceiptText() {
  document.getElementById('receiptTextInput').value = '';
  document.getElementById('receiptPreviewBox').style.display = 'none';
}

function fillSampleReceipt() {
  document.getElementById('receiptTextInput').value = `【レシート記録】
日付: 2026-12-03
店名: 松源
支払: 楽天ペイ
---
・国産豚こま切れ | 580 | 食費、日用品 | 食材（肉・魚・野菜）
・カットキャベツ | 138 | 食費、日用品 | 食材（肉・魚・野菜）
・緑茶 2L | 128 | 食費、日用品 | 飲料（スーパー・コンビニ）
・ボックスティッシュ 5箱 | 348 | 食費、日用品 | 日用消耗品`;
  previewReceiptText();
}

function initManualForm() {
  document.getElementById('manDate').value = new Date().toISOString().slice(0, 10);
  const cont = document.getElementById('manualItemsContainer');
  cont.innerHTML = '';
  addManualItemRow();
}

function setStoreChip(name) {
  document.getElementById('manStore').value = name;
  const firstRow = document.querySelector('.man-item-row');
  if (!firstRow) return;
  const firstSub = firstRow.querySelector('.man-item-subcat');
  const firstCat = firstRow.querySelector('.man-item-cat');
  const firstName = firstRow.querySelector('.man-item-name');

  if (name === '自販機') {
    if (firstSub) firstSub.value = '自販機';
    if (firstCat) firstCat.value = getDefaultMainCatForSubcat('自販機');
    if (firstName && !firstName.value) firstName.value = '自販機ドリンク';
  } else {
    const inferred = inferSubcatFromKeyword(`${firstName?.value || ''} ${name}`, firstCat?.value || '');
    if (inferred && firstSub && [...firstSub.options].some(o => o.value === inferred)) {
      firstSub.value = inferred;
      if (firstCat) firstCat.value = getDefaultMainCatForSubcat(inferred);
    }
  }
}

function syncCatFromSubcat(subSel) {
  const row = subSel.closest('.man-item-row');
  if (!row) return;
  const catSel = row.querySelector('.man-item-cat');
  if (catSel) catSel.value = getDefaultMainCatForSubcat(subSel.value);
}

function syncSubcatFromItemName(nameInp) {
  const row = nameInp.closest('.man-item-row');
  if (!row) return;
  const subSel = row.querySelector('.man-item-subcat');
  const catSel = row.querySelector('.man-item-cat');
  const storeVal = document.getElementById('manStore')?.value || '';
  const inferred = inferSubcatFromKeyword(`${nameInp.value} ${storeVal}`, catSel?.value || '');
  if (inferred && subSel && [...subSel.options].some(o => o.value === inferred)) {
    subSel.value = inferred;
    if (catSel) catSel.value = getDefaultMainCatForSubcat(inferred);
  }
}

function syncSubcatFromStoreInput() {
  const firstRow = document.querySelector('.man-item-row');
  if (!firstRow) return;
  const nameInp = firstRow.querySelector('.man-item-name');
  syncSubcatFromItemName(nameInp || { value: '' });
}

function addManualItemRow() {
  const cont = document.getElementById('manualItemsContainer');
  const row = document.createElement('div');
  row.className = 'man-item-row';
  row.style.cssText = 'background:#fff;border:1px solid var(--pink-200);border-radius:10px;padding:8px;margin-bottom:6px;';
  const optGroupsHtml = CATEGORY_HIERARCHY.map(g => `
    <optgroup label="${g.icon} ${g.macro}">
      ${g.subs.map(s => `<option value="${s}">${s}</option>`).join('')}
    </optgroup>
  `).join('');
  row.innerHTML = `
    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;margin-bottom:6px;">
      <input type="text" class="input man-item-name" placeholder="商品名（例：おにぎり）" style="padding:7px 9px;font-size:13px;" oninput="syncSubcatFromItemName(this)">
      <input type="number" class="input man-item-price" placeholder="金額（円）" style="padding:7px 9px;font-size:13px;">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1.2fr auto;gap:6px;align-items:center;">
      <select class="select man-item-cat" style="padding:6px 8px;font-size:12px;">
        ${MAIN_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
      </select>
      <select class="select man-item-subcat" style="padding:6px 8px;font-size:12px;" onchange="syncCatFromSubcat(this)">
        ${optGroupsHtml}
      </select>
      <button type="button" class="icon-btn" onclick="this.closest('.man-item-row').remove()" style="padding:5px 8px;">✕</button>
    </div>
  `;
  cont.appendChild(row);
}

function applyRoutineToManualForm(rt) {
  switchTab('input');
  switchInputMode('manual');
  if (!document.getElementById('manDate').value) {
    document.getElementById('manDate').value = new Date().toISOString().slice(0, 10);
  }
  document.getElementById('manStore').value = rt.store || rt.label || '';
  if (rt.payment) document.getElementById('manPay').value = rt.payment;

  let firstRow = document.querySelector('.man-item-row');
  if (!firstRow) {
    initManualForm();
    firstRow = document.querySelector('.man-item-row');
  }
  if (firstRow) {
    const nameInp = firstRow.querySelector('.man-item-name');
    const priceInp = firstRow.querySelector('.man-item-price');
    const catSel = firstRow.querySelector('.man-item-cat');
    const subSel = firstRow.querySelector('.man-item-subcat');

    const itemName = rt.label || rt.store || '';
    if (nameInp) nameInp.value = itemName;
    if (priceInp) priceInp.value = Number(rt.amount || 0);

    const resolvedCat = MAIN_CATEGORIES.includes(rt.category)
      ? rt.category
      : getDefaultMainCatForSubcat(rt.subcat || '');

    const inferredSub = inferSubcatFromKeyword(`${itemName} ${rt.store || ''} ${rt.subcat || ''}`, resolvedCat);
    const candidateSub = inferredSub || rt.subcat || '';

    if (subSel && candidateSub) {
      const hasSub = [...subSel.options].some(o => o.value === candidateSub);
      if (hasSub) subSel.value = candidateSub;
    }
    if (catSel) {
      catSel.value = subSel?.value ? getDefaultMainCatForSubcat(subSel.value) : resolvedCat;
    }
    if (priceInp) {
      priceInp.focus();
      priceInp.select?.();
    }
  }
  updateMashiroUI(`「${rt.label}」をフォームにセットしたよっ♡ ジャンルも自動で合わせたから、金額を確認して登録してねっ♪`, 'love');
  showToast(`✍️ 「${rt.label}」をセットしたよっ！`);
}

function saveManualTransaction() {
  const date = document.getElementById('manDate').value || new Date().toISOString().slice(0, 10);
  const payment = document.getElementById('manPay').value;
  const store = document.getElementById('manStore').value.trim() || 'お買い物';
  const memo = document.getElementById('manMemo').value.trim();

  const rows = document.querySelectorAll('.man-item-row');
  const items = [];
  rows.forEach(r => {
    const name = r.querySelector('.man-item-name').value.trim() || store;
    const price = Number(r.querySelector('.man-item-price').value || 0);
    const category = r.querySelector('.man-item-cat').value;
    const subcat = r.querySelector('.man-item-subcat').value;
    if (price !== 0) items.push({ name, price, category, subcat });
  });

  if (items.length === 0) {
    showToast('⚠️ 金額を入力してねっ！');
    return;
  }

  const byCat = {};
  items.forEach(it => {
    if (!byCat[it.category]) byCat[it.category] = [];
    byCat[it.category].push(it);
  });

  const targetMonth = date.slice(0, 7);
  if (!appData.months[targetMonth]) createMonthStructure(targetMonth);
  appData.currentMonth = targetMonth;

  const mData = getMonthData();
  let total = 0;
  Object.entries(byCat).forEach(([cat, catItems], idx) => {
    const sum = catItems.reduce((s, i) => s + i.price, 0);
    total += sum;
    mData.transactions.push({
      id: 'tx_' + Date.now() + '_' + idx,
      date,
      category: cat,
      store,
      amount: sum,
      payment,
      memo,
      items: catItems
    });
  });

  saveData();
  document.getElementById('manStore').value = '';
  document.getElementById('manMemo').value = '';
  initManualForm();
  renderAll();
  switchTab('home');
  updateMashiroUI(`「${store}」の ${yen(total)} を記録したよっ♡ ちゃんと家計簿つけててえらいねぇ〜っ♪`, 'happy');
  showToast('💖 支出を登録したよっ！');
}

function renderFixedTab() {
  renderScheduledSubsInFixedTab();
  const mData = getMonthData();
  document.getElementById('incSalary').value = mData.income.salary || 0;
  document.getElementById('incBonus').value = mData.income.bonus || 0;
  document.getElementById('incOther').value = mData.income.other || 0;
  document.getElementById('savKiyo').value = mData.savings.kiyo || 0;
  document.getElementById('savNisa').value = mData.savings.nisa || 0;

  const fTarget = document.getElementById('fixedRakutenTarget');
  if (fTarget) fTarget.value = mData.rakutenTargetPool ?? 35000;
  const fCarry = document.getElementById('fixedRakutenCarryover');
  if (fCarry) fCarry.value = mData.rakutenCarryover ?? 0;
  const fCharge = document.getElementById('fixedRakutenCharge');
  if (fCharge) fCharge.value = mData.rakutenCharge ?? 35000;

  const list = document.getElementById('fixedCostList');
  list.innerHTML = mData.fixedCosts.map(f => {
    const effActual = getFixedEffectiveActual(f);
    const hasCustomActual = f.actual !== null && f.actual !== undefined && f.actual !== '';
    return `
      <div class="fixed-row">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <input type="checkbox" class="fixed-check" ${f.paid ? 'checked' : ''} onchange="toggleFixedPaid('${f.id}', this.checked)">
          <div style="min-width:0;">
            <div style="font-weight:800;font-size:14px;${f.paid ? 'text-decoration:line-through;color:var(--text-sub);' : ''}">${escapeHtml(f.name)}</div>
            <div style="font-size:11px;color:${f.paid ? 'var(--mint)' : 'var(--text-sub)'};font-weight:700;">
              ${f.paid ? `✅ 支払済（${yen(effActual)} 計上中）` : `⏳ 未払い（実際 ${yen(effActual)}）`}
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <div class="fixed-num-col">
            <div class="fixed-num-pair">
              <span class="fixed-mini-label">予算</span>
              <input type="number" value="${f.budget}" class="input" style="width:94px;padding:5px 7px;text-align:right;font-weight:700;font-size:12.5px;" onchange="updateFixedBudget('${f.id}', this.value)">
            </div>
            <div class="fixed-num-pair">
              <span class="fixed-mini-label actual-lbl">実際</span>
              <input type="number" value="${hasCustomActual ? f.actual : ''}" placeholder="${f.budget}" class="input" style="width:94px;padding:5px 7px;text-align:right;font-weight:700;font-size:12.5px;border-color:${hasCustomActual ? 'var(--pink-400)' : 'var(--pink-200)'};background:${hasCustomActual ? 'var(--pink-50)' : '#fff'};" onchange="updateFixedActual('${f.id}', this.value)">
            </div>
          </div>
          <button class="icon-btn" style="padding:5px 7px;" onclick="deleteFixedItem('${f.id}')">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

function saveIncomeSavings() {
  const mData = getMonthData();
  mData.income.salary = Number(document.getElementById('incSalary').value || 0);
  mData.income.bonus = Number(document.getElementById('incBonus').value || 0);
  mData.income.other = Number(document.getElementById('incOther').value || 0);
  mData.savings.kiyo = Number(document.getElementById('savKiyo').value || 0);
  mData.savings.nisa = Number(document.getElementById('savNisa').value || 0);

  const fTarget = document.getElementById('fixedRakutenTarget');
  if (fTarget) mData.rakutenTargetPool = Math.max(0, Number(fTarget.value || 0));
  const fCarry = document.getElementById('fixedRakutenCarryover');
  if (fCarry) mData.rakutenCarryover = Math.max(0, Number(fCarry.value || 0));
  const fCharge = document.getElementById('fixedRakutenCharge');
  if (fCharge) mData.rakutenCharge = Math.max(0, Number(fCharge.value || 0));

  saveData();
  renderAll();
  showToast('💖 収入と貯蓄・楽天ペイ設定を更新したよっ！');
}

function updateRakutenTargetPool(val) {
  const mData = getMonthData();
  mData.rakutenTargetPool = Math.max(0, Number(val || 0));
  saveData();
  renderAll();
  const s = calcMonthStats(mData);
  updateMashiroUI(`楽天ペイの満額（目標プール）を ${yen(mData.rakutenTargetPool)} に変更したよっ♪ 翌月のチャージ目安は ${yen(s.nextMonthRecommendedCharge)} だよ♡`, 'happy');
  showToast('🎯 楽天ペイの満額を更新したよっ！');
}

function updateRakutenCarryover(val) {
  const mData = getMonthData();
  mData.rakutenCarryover = Math.max(0, Number(val || 0));
  saveData();
  renderAll();
  const s = calcMonthStats(mData);
  updateMashiroUI(`前月繰越額を ${yen(mData.rakutenCarryover)} に設定したよっ♪ 今月の楽天ペイ開始残高は ${yen(s.rakutenStartBalance)} だよ♡`, 'happy');
  showToast('🔄 前月繰越額を更新したよっ！');
}

function updateRakutenCharge(val) {
  const mData = getMonthData();
  mData.rakutenCharge = Math.max(0, Number(val || 0));
  saveData();
  renderAll();
  const s = calcMonthStats(mData);
  updateMashiroUI(`今月の楽天ペイチャージ額を ${yen(mData.rakutenCharge)} に設定したよっ♪ 現在のクレカ使用料は ${yen(s.creditCardBillTotal)} だよ♡`, 'happy');
  showToast('⚡ 楽天ペイチャージ額を更新したよっ！');
}

function autoFillChargeFromPool() {
  const mData = getMonthData();
  const target = Number(mData.rakutenTargetPool ?? 35000);
  const carry = Number(mData.rakutenCarryover ?? 0);
  mData.rakutenCharge = Math.max(0, target - carry);
  saveData();
  renderAll();
  const s = calcMonthStats(mData);
  updateMashiroUI(`満額 ${yen(target)} から前月繰越 ${yen(carry)} を引いて、今月のチャージ額を ${yen(mData.rakutenCharge)} に自動計算したよっ♡`, 'happy');
  showToast(`⚡ チャージ額を ${yen(s.rakutenCharge)} に自動セットしたよっ！`);
}

function toggleFixedPaid(id, checked) {
  const mData = getMonthData();
  const item = mData.fixedCosts.find(f => f.id === id);
  if (item) {
    item.paid = checked;
    saveData();
    renderAll();
  }
}

function updateFixedBudget(id, val) {
  const mData = getMonthData();
  const item = mData.fixedCosts.find(f => f.id === id);
  if (item) {
    item.budget = Number(val || 0);
    saveData();
    renderAll();
    showToast('🎯 固定費の予算を更新したよっ！');
  }
}

function updateFixedActual(id, val) {
  const mData = getMonthData();
  const item = mData.fixedCosts.find(f => f.id === id);
  if (item) {
    const trimmed = String(val ?? '').trim();
    item.actual = trimmed === '' ? null : Number(trimmed || 0);
    saveData();
    renderAll();
    showToast('💸 固定費の実際の金額を更新したよっ！');
  }
}

function deleteFixedItem(id) {
  if (!confirm('この固定費項目を削除する？')) return;
  const mData = getMonthData();
  mData.fixedCosts = mData.fixedCosts.filter(f => f.id !== id);
  saveData();
  renderAll();
}

function openAddFixedModal() {
  document.getElementById('newFixedName').value = '';
  document.getElementById('newFixedBudget').value = '';
  document.getElementById('newFixedActual').value = '';
  document.getElementById('addFixedModal').classList.add('show');
}

function addFixedCostItem() {
  const name = document.getElementById('newFixedName').value.trim();
  const budget = Number(document.getElementById('newFixedBudget').value || 0);
  const actRaw = document.getElementById('newFixedActual').value.trim();
  const actual = actRaw === '' ? null : Number(actRaw || 0);
  if (!name) return;
  getMonthData().fixedCosts.push({ id: 'f_' + Date.now(), name, budget, actual, paid: false });
  saveData();
  closeModal('addFixedModal');
  renderAll();
  showToast('🏠 固定費を追加したよっ！');
}

function renderAnalytics() {
  renderCharts();
  renderStoreRanking();
  renderItemDictionary();
}

function setBreakdownViewMode(mode) {
  bkViewMode = mode;
  if (mode === 'macro') bkMacroFilter = 'ALL';
  renderSubcatBreakdown();
}

function drillIntoMacro(macroName) {
  bkViewMode = 'detail';
  bkMacroFilter = macroName;
  renderSubcatBreakdown();
}

function setBkMacroFilter(filterVal) {
  bkMacroFilter = filterVal;
  renderSubcatBreakdown();
}

function toggleSubcatExpand(subName) {
  if (expandedSubcats.has(subName)) expandedSubcats.delete(subName);
  else expandedSubcats.add(subName);
  renderSubcatBreakdown();
}

function renderSubcatBreakdown() {
  const mData = getMonthData();
  const cont = document.getElementById('subcatBreakdownContainer');
  const filterRow = document.getElementById('bkFilterRow');
  const filterChips = document.getElementById('bkFilterChips');
  const btnMacro = document.getElementById('bkModeMacroBtn');
  const btnDetail = document.getElementById('bkModeDetailBtn');
  if (!cont) return;

  btnMacro.classList.toggle('active', bkViewMode === 'macro');
  btnDetail.classList.toggle('active', bkViewMode === 'detail');

  const subTotals = {};
  const subItemsMap = {};
  const macroTotals = { '食費': 0, '日用品': 0, '娯楽': 0, '自販機': 0, 'サブスク': 0, 'ガソリン': 0, '雑費': 0 };

  mData.transactions.forEach(tx => {
    const list = (Array.isArray(tx.items) && tx.items.length > 0)
      ? tx.items
      : [{ name: tx.store, price: tx.amount, category: tx.category, subcat: tx.category }];
    list.forEach(it => {
      const p = Number(it.price || 0);
      let sc = (it.subcat || it.category || '雑費・その他').trim();
      if (sc === '飲料') sc = '飲料（スーパー・コンビニ）';
      const mInfo = getMacroInfo(sc, it.category || tx.category, tx.store);
      macroTotals[mInfo.macro] = (macroTotals[mInfo.macro] || 0) + p;
      subTotals[sc] = (subTotals[sc] || 0) + p;
      if (!subItemsMap[sc]) subItemsMap[sc] = [];
      subItemsMap[sc].push({ date: tx.date, store: tx.store, name: it.name || tx.store, price: p });
    });
  });

  const grandTotal = Object.values(macroTotals).reduce((s, v) => s + v, 0);

  if (bkViewMode === 'macro') {
    filterRow.style.display = 'none';
    const coreMacros = [
      { key: '食費', icon: '🍱', color: '#f2448b' },
      { key: '日用品', icon: '🧻', color: '#10b981' },
      { key: '娯楽', icon: '🎮', color: '#8b5cf6' },
      { key: '自販機', icon: '🥤', color: '#3b82f6' }
    ];
    const extraMacros = [
      { key: 'サブスク', icon: '📱', color: '#ec4899' },
      { key: 'ガソリン', icon: '⛽', color: '#f97316' },
      { key: '雑費', icon: '📦', color: '#f59e0b' }
    ].filter(x => (macroTotals[x.key] || 0) > 0);

    const rows = [...coreMacros, ...extraMacros];
    const maxVal = Math.max(...rows.map(r => macroTotals[r.key] || 0), 1);

    cont.innerHTML = `
      <div style="font-size:11.5px;color:var(--text-sub);margin-bottom:10px;">
        普段はざっくり4項目で表示中♪ タップすると細かい内訳が見られるよっ♡
      </div>
      ${rows.map(r => {
        const val = macroTotals[r.key] || 0;
        const pct = grandTotal > 0 ? Math.round((val / grandTotal) * 100) : 0;
        const barW = val > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
        const filterTarget = ['サブスク', 'ガソリン', '雑費'].includes(r.key) ? 'その他' : r.key;
        return `
          <div onclick="drillIntoMacro('${filterTarget}')" style="background:var(--pink-50);border:1.5px solid var(--pink-200);border-radius:14px;padding:10px 12px;margin-bottom:8px;cursor:pointer;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <span style="font-weight:800;font-size:14px;color:var(--text);">${r.icon} ${r.key}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-weight:800;font-size:14px;color:${r.color};">${yen(val)}</span>
                <span style="font-size:11px;color:var(--text-sub);font-weight:700;">(${pct}%)</span>
                <span style="font-size:11px;color:var(--pink-600);background:#fff;padding:1px 7px;border-radius:999px;border:1px solid var(--pink-200);font-weight:700;">詳細 ›</span>
              </div>
            </div>
            <div class="progress-track" style="height:10px;background:#fff;">
              <div style="height:100%;width:${barW}%;background:${r.color};border-radius:999px;transition:width 0.3s ease;"></div>
            </div>
          </div>
        `;
      }).join('')}
    `;
    return;
  }

  filterRow.style.display = 'block';
  const filters = [
    { id: 'ALL', label: 'すべて' },
    { id: '食費', label: '🍱 食費' },
    { id: '日用品', label: '🧻 日用品' },
    { id: '娯楽', label: '🎮 娯楽' },
    { id: '自販機', label: '🥤 自販機' },
    { id: 'その他', label: '📦 その他' }
  ];
  filterChips.innerHTML = filters.map(f => `
    <button type="button" class="chip ${bkMacroFilter === f.id ? 'active' : ''}" onclick="setBkMacroFilter('${f.id}')">${f.label}</button>
  `).join('');

  let targetSubs = [];
  if (bkMacroFilter === 'ALL') {
    targetSubs = Object.entries(subTotals)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
  } else {
    const grp = CATEGORY_HIERARCHY.find(g => g.macro === bkMacroFilter);
    const catalog = grp ? [...grp.subs] : [];
    Object.keys(subTotals).forEach(sc => {
      const m = getMacroInfo(sc).macro;
      const mapped = ['サブスク', 'ガソリン', '雑費'].includes(m) ? 'その他' : m;
      if (mapped === bkMacroFilter && !catalog.includes(sc)) catalog.push(sc);
    });
    targetSubs = catalog;
  }

  if (targetSubs.length === 0) {
    cont.innerHTML = `<div style="text-align:center;color:var(--text-sub);padding:18px;font-size:13px;">まだ明細データがないよっ♪</div>`;
    return;
  }

  const scopeTotal = targetSubs.reduce((s, sc) => s + (subTotals[sc] || 0), 0);
  const maxSubVal = Math.max(...targetSubs.map(sc => subTotals[sc] || 0), 1);

  cont.innerHTML = targetSubs.map(sc => {
    const val = subTotals[sc] || 0;
    const mInfo = getMacroInfo(sc);
    const pct = scopeTotal > 0 ? Math.round((val / scopeTotal) * 100) : 0;
    const barW = val > 0 ? Math.max(4, Math.round((val / maxSubVal) * 100)) : 0;
    const items = subItemsMap[sc] || [];
    const isExpanded = expandedSubcats.has(sc);

    const itemsDetailHtml = isExpanded
      ? `<div style="margin-top:7px;padding-top:6px;border-top:1px dashed var(--pink-200);font-size:11.5px;">
          ${items.length === 0
            ? '<div style="color:var(--text-sub);">この項目の購入記録はまだないよっ♪</div>'
            : items.map(it => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:3px 0;gap:6px;">
                  <span>・${escapeHtml(it.name)} <span style="color:var(--text-sub);font-size:10.5px;">(${it.date.slice(5)} ${escapeHtml(it.store)})</span></span>
                  <b>${yen(it.price)}</b>
                </div>
              `).join('')}
        </div>`
      : '';

    return `
      <div onclick="toggleSubcatExpand('${escapeHtml(sc)}')" style="border:1.5px solid ${val > 0 ? 'var(--pink-200)' : '#f1f5f9'};background:${val > 0 ? '#fff' : '#fafafa'};opacity:${val > 0 ? '1' : '0.72'};border-radius:12px;padding:8px 10px;margin-bottom:7px;cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:4px;">
          <div style="font-size:12.5px;font-weight:800;color:var(--text);line-height:1.35;">
            <span class="badge" style="font-size:10px;padding:1px 6px;margin-right:4px;">${mInfo.icon} ${mInfo.macro}</span>${escapeHtml(sc)}
          </div>
          <div style="white-space:nowrap;text-align:right;">
            <b style="font-size:13px;color:${val > 0 ? mInfo.color : 'var(--text-sub)'};">${yen(val)}</b>
            ${val > 0 ? `<span style="font-size:10.5px;color:var(--text-sub);"> (${pct}%)</span>` : ''}
          </div>
        </div>
        <div class="progress-track" style="height:7px;">
          <div style="height:100%;width:${barW}%;background:${mInfo.color};border-radius:999px;"></div>
        </div>
        ${itemsDetailHtml}
      </div>
    `;
  }).join('');
}

function renderCharts() {
  const mData = getMonthData();
  renderSubcatBreakdown();

  const c2 = document.getElementById('dailyChart');
  const ctx2 = c2.getContext('2d');
  ctx2.clearRect(0, 0, c2.width, c2.height);

  const [yStr, mStr] = appData.currentMonth.split('-');
  const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();
  const dailyMap = Array(daysInMonth + 1).fill(0);
  mData.transactions.forEach(tx => {
    const d = Number(tx.date.slice(8, 10));
    if (d >= 1 && d <= daysInMonth) dailyMap[d] += Number(tx.amount || 0);
  });

  const maxDay = Math.max(...dailyMap.slice(1), 1000);
  const padL = 12, padB = 24, padT = 16;
  const chartW = c2.width - padL * 2;
  const chartH = c2.height - padB - padT;
  const stepW = chartW / daysInMonth;

  ctx2.strokeStyle = '#ffd6e6';
  ctx2.beginPath();
  ctx2.moveTo(padL, padT + chartH);
  ctx2.lineTo(padL + chartW, padT + chartH);
  ctx2.stroke();

  let spendDays = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const val = dailyMap[d];
    if (val > 0) spendDays++;
    const h = Math.round((val / maxDay) * chartH);
    const x = padL + (d - 1) * stepW + 1;
    const y = padT + chartH - h;
    ctx2.fillStyle = val > 0 ? '#f2448b' : '#ffe8f1';
    ctx2.fillRect(x, val > 0 ? y : padT + chartH - 3, Math.max(3, stepW - 2), val > 0 ? h : 3);

    if (d === 1 || d % 5 === 0 || d === daysInMonth) {
      ctx2.fillStyle = '#826775';
      ctx2.font = '10px sans-serif';
      ctx2.fillText(String(d), x, padT + chartH + 14);
    }
  }
  document.getElementById('noSpendSummary').textContent = `✨ お買い物した日：${spendDays}日 ／ ノーマネーデー：${daysInMonth - spendDays}日`;
}

function renderStoreRanking() {
  const mData = getMonthData();
  const map = {};
  mData.transactions.forEach(tx => {
    const st = tx.store || '不明';
    if (!map[st]) map[st] = { total: 0, count: 0 };
    map[st].total += Number(tx.amount || 0);
    map[st].count += 1;
  });
  const list = Object.entries(map).sort((a, b) => b[1].total - a[1].total);
  const el = document.getElementById('storeRankingList');
  if (list.length === 0) {
    el.innerHTML = `<div style="text-align:center;color:var(--text-sub);padding:16px;">データがありません</div>`;
    return;
  }
  el.innerHTML = list.map(([store, info], idx) => `
    <div class="fixed-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <span class="badge" style="font-size:12px;">${idx + 1}位</span>
        <div>
          <div style="font-weight:800;font-size:14px;">${escapeHtml(store)}</div>
          <div style="font-size:11px;color:var(--text-sub);">利用回数：${info.count}回</div>
        </div>
      </div>
      <div style="font-weight:800;font-size:15px;color:var(--pink-600);">${yen(info.total)}</div>
    </div>
  `).join('');
}

function renderItemDictionary() {
  const query = (document.getElementById('itemSearchInput')?.value || '').trim().toLowerCase();
  const itemMap = {};

  Object.values(appData.months).forEach(m => {
    m.transactions.forEach(tx => {
      (tx.items || []).forEach(it => {
        if (it.price <= 0) return;
        const key = it.name.trim();
        if (!itemMap[key]) {
          itemMap[key] = {
            name: key,
            subcat: it.subcat || it.category,
            count: 0,
            minPrice: it.price,
            minStore: tx.store,
            minDate: tx.date,
            lastPrice: it.price
          };
        }
        const rec = itemMap[key];
        rec.count += 1;
        rec.lastPrice = it.price;
        if (it.price < rec.minPrice) {
          rec.minPrice = it.price;
          rec.minStore = tx.store;
          rec.minDate = tx.date;
        }
      });
    });
  });

  const items = Object.values(itemMap)
    .filter(it => !query || it.name.toLowerCase().includes(query) || it.subcat.toLowerCase().includes(query))
    .sort((a, b) => b.count - a.count);

  const el = document.getElementById('itemDictionaryList');
  if (items.length === 0) {
    el.innerHTML = `<div style="text-align:center;color:var(--text-sub);padding:16px;font-size:13px;">該当する商品履歴がないよっ♪ レシート登録すると自動で最安値が貯まっていくよ♡</div>`;
    return;
  }

  el.innerHTML = items.map(it => {
    const memo = appData.itemMemos[it.name] || '';
    return `
      <div class="tx-item">
        <div class="tx-top">
          <div>
            <span class="tx-store">${escapeHtml(it.name)}</span>
            <span class="badge sub" style="margin-left:4px;">${escapeHtml(it.subcat)}</span>
          </div>
          <span class="badge mint">👑 最安 ${yen(it.minPrice)}</span>
        </div>
        <div class="tx-meta">
          <span>購入回数：${it.count}回</span>
          <span>・最安店：<b>${escapeHtml(it.minStore)}</b>（${it.minDate}）</span>
          <span>・前回：${yen(it.lastPrice)}</span>
        </div>
        <div style="margin-top:6px;">
          <input type="text" class="input" style="padding:6px 9px;font-size:12px;" placeholder="📝 最安値メモ（例：火曜特売が狙い目！）" value="${escapeHtml(memo)}" onchange="saveItemMemo('${escapeHtml(it.name)}', this.value)">
        </div>
      </div>
    `;
  }).join('');
}

function saveItemMemo(itemName, val) {
  appData.itemMemos[itemName] = val;
  saveData();
  showToast('📝 商品メモを保存したよっ！');
}

function copySheetTSV(type) {
  const mData = getMonthData();
  const rows = type === 'variable' ? buildVariableRows(mData) : buildItemDetailRows(mData);
  const tsv = rows.map(r => r.map(c => String(c ?? '').replace(/\t|\n/g, ' ')).join('\t')).join('\n');
  navigator.clipboard.writeText(tsv).then(() => {
    showToast('📋 コピー完了！スプレッドシートに貼り付けてね♡');
    updateMashiroUI('スプレッドシート貼り付け用にコピーしたよっ♪ シートを開いてそのまま「貼り付け」してねっ♡', 'happy');
  }).catch(() => {
    showToast('⚠️ コピーできなかったからCSVダウンロードを使ってね');
  });
}

function downloadCSV(type) {
  const mData = getMonthData();
  const [y, m] = appData.currentMonth.split('-');
  const labelMonth = `${y.slice(2)}年${Number(m)}月`;

  let rows, filename;
  if (type === 'variable') {
    rows = buildVariableRows(mData);
    filename = `${labelMonth}_月変動費.csv`;
  } else if (type === 'summary') {
    rows = buildSummaryRows(mData);
    filename = `${labelMonth}_令和年月サマリー.csv`;
  } else {
    rows = buildItemDetailRows(mData);
    filename = `${labelMonth}_商品別詳細明細.csv`;
  }

  const csvStr = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`📥 ${filename} を保存したよっ！`);
}

function renderExportTab() {
  const grid = document.getElementById('mashiroImgSlots');
  if (!grid) return;
  grid.innerHTML = Object.entries(MOOD_META).map(([key, meta]) => {
    const src = appData.images[key];
    return `
      <div class="img-slot">
        <div class="img-slot-preview">
          ${src ? `<img src="${src}">` : getDefaultMashiroSVG(key)}
        </div>
        <div style="font-size:11px;font-weight:800;margin-bottom:6px;">${meta.slotName}</div>
        <div style="display:flex;gap:4px;">
          <label class="btn btn-soft btn-sm" style="flex:1;cursor:pointer;padding:6px 6px;font-size:11px;">
            選ぶ
            <input type="file" accept="image/*" style="display:none;" onchange="handleMashiroImageUpload('${key}', event)">
          </label>
          ${src ? `<button type="button" class="icon-btn" style="padding:5px 7px;font-size:10px;" onclick="clearMashiroImage('${key}')" title="初期イラストに戻す">✕</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function handleMashiroImageUpload(moodKey, event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const maxDim = 320;
      let w = img.width, h = img.height;
      if (w > h) { if (w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; } }
      else { if (h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; } }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      appData.images[moodKey] = canvas.toDataURL('image/jpeg', 0.82);
      saveData();
      renderExportTab();
      updateMashiroUI('わぁっ、新しいお写真セットしてくれてありがとうっ♡ どうかな、可愛いっ？', moodKey);
      updateAppIcons();
      showToast('🎀 マシロの画像を保存したよっ！');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearMashiroImage(moodKey) {
  appData.images[moodKey] = '';
  saveData();
  renderExportTab();
  updateMashiroUI('初期イラストに戻したよっ♪ また好きな画像を選んでねっ♡', moodKey);
  updateAppIcons();
  showToast('🎀 初期イラストに戻したよっ！');
}

function updateAppIcons() {
  const src = appData.images.normal;
  if (src) {
    document.getElementById('apple-touch-icon').href = src;
    document.getElementById('favicon-icon').href = src;
  }
}

function switchMonth(mKey) {
  appData.currentMonth = mKey;
  showAllRecentTx = false;
  expandedTxIds.clear();
  saveData();
  renderAll();
  updateMashiroUI();
}

function getPreviousMonthKey(targetKey) {
  const keys = Object.keys(appData.months).sort();
  const prevKeys = keys.filter(k => k < targetKey);
  if (prevKeys.length > 0) return prevKeys[prevKeys.length - 1];
  return appData.currentMonth;
}

function openNewMonthModal() {
  const [y, m] = appData.currentMonth.split('-').map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  document.getElementById('newMonthInput').value = `${nextY}-${String(nextM).padStart(2, '0')}`;
  previewNewMonthRakutenInfo();
  document.getElementById('newMonthModal').classList.add('show');
}

function previewNewMonthRakutenInfo() {
  const box = document.getElementById('newMonthRakutenPreview');
  const targetVal = document.getElementById('newMonthInput')?.value;
  if (!box || !targetVal) return;

  const baseKey = getPreviousMonthKey(targetVal);
  const baseMonth = appData.months[baseKey] || getMonthData();
  const baseStats = calcMonthStats(baseMonth);
  const carry = Math.max(0, baseStats.rakutenPayRemaining);
  const targetPool = baseStats.rakutenTargetPool;
  const recCharge = Math.max(0, targetPool - carry);

  box.innerHTML = `
    <div style="font-weight:800;color:var(--pink-600);margin-bottom:3px;">⚡ ${baseKey} からの楽天ペイ自動繰り越し内容</div>
    <div>・満額(目標プール)：<b>${yen(targetPool)}</b>（そのまま引き継ぎ）</div>
    <div>・前月繰越額：<b>${yen(carry)}</b>（${baseKey} の残高を自動繰越）</div>
    <div>・推奨チャージ額：<b>${yen(recCharge)}</b>（満額 − 繰越額を自動セット）</div>
  `;
}

function createMonthStructure(newKey) {
  const baseKey = getPreviousMonthKey(newKey);
  const cur = appData.months[baseKey] || getMonthData();
  const curStats = calcMonthStats(cur);
  const carryOverBalance = Math.max(0, curStats.rakutenPayRemaining);
  const targetPool = Number(cur.rakutenTargetPool ?? 35000);
  const autoNextCharge = Math.max(0, targetPool - carryOverBalance);

  appData.months[newKey] = {
    income: { salary: cur.income.salary || 0, bonus: 0, other: 0 },
    savings: { kiyo: 0, nisa: 0 },
    rakutenTargetPool: targetPool,
    rakutenCarryover: carryOverBalance,
    rakutenCharge: autoNextCharge,
    scheduledSubs: (cur.scheduledSubs || []).map((s, i) => ({
      ...s,
      id: 'sub_' + Date.now() + '_' + i,
      paid: false
    })),
    fixedCosts: cur.fixedCosts.map((f, i) => ({
      id: 'f_' + Date.now() + '_' + i,
      name: f.name,
      budget: f.budget,
      actual: null,
      paid: false
    })),
    variableBudgets: { ...cur.variableBudgets },
    transactions: []
  };
}

function createNewMonth() {
  const val = document.getElementById('newMonthInput').value;
  if (!val) return;
  if (!appData.months[val]) createMonthStructure(val);
  appData.currentMonth = val;
  saveData();
  closeModal('newMonthModal');
  renderAll();
  const s = calcMonthStats(getMonthData());
  updateMashiroUI(`${val} の家計簿を用意したよっ♪ 前月繰越 ${yen(s.rakutenCarryover)} を引き継いで、チャージ目安 ${yen(s.rakutenCharge)} にセットしておいたよっ♡`, 'happy');
}

function openBudgetEditModal() {
  const mData = getMonthData();
  document.getElementById('budgetEditFields').innerHTML = MAIN_CATEGORIES.map(cat => `
    <div class="form-group">
      <label class="form-label">${cat} の予算（円）</label>
      <input type="number" class="input budget-edit-inp" data-cat="${cat}" value="${mData.variableBudgets[cat] || 0}">
    </div>
  `).join('');
  document.getElementById('budgetModal').classList.add('show');
}

function saveVariableBudgets() {
  const mData = getMonthData();
  document.querySelectorAll('.budget-edit-inp').forEach(inp => {
    mData.variableBudgets[inp.dataset.cat] = Number(inp.value || 0);
  });
  saveData();
  closeModal('budgetModal');
  renderAll();
  updateMashiroUI();
  showToast('🎯 予算を更新したよっ！');
}

function exportFullBackup() {
  const json = JSON.stringify(appData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mashiro_kakeibo_backup_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('💾 バックアップファイルを保存したよっ！');
}

function importFullBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && parsed.months) {
        if (!parsed.images) parsed.images = { normal: '', happy: '', shy: '', worried: '', love: '' };
        if (!Array.isArray(parsed.cardAliases)) parsed.cardAliases = getDefaultCardAliases();
        Object.values(parsed.months).forEach(m => {
          if (typeof m.rakutenTargetPool !== 'number') m.rakutenTargetPool = 35000;
          if (typeof m.rakutenCharge !== 'number') m.rakutenCharge = 35000;
          if (typeof m.rakutenCarryover !== 'number') {
            m.rakutenCarryover = Math.max(0, m.rakutenTargetPool - m.rakutenCharge);
          }
          if (Array.isArray(m.fixedCosts)) {
            m.fixedCosts.forEach(f => {
              if (!('actual' in f)) f.actual = null;
            });
          }
        });
        appData = parsed;
        saveData();
        renderAll();
        updateMashiroUI('おかえりなさいっ！バックアップから思い出も家計データも全部復元できたよぉ〜っ♡', 'happy');
        showToast('📂 データを復元したよっ！');
      } else {
        showToast('⚠️ ファイルの形式が違うみたい…');
      }
    } catch (err) {
      showToast('⚠️ 読み込みに失敗しちゃった…');
    }
  };
  reader.readAsText(file);
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + tabName).classList.add('active');
  document.getElementById('nav-' + tabName).classList.add('active');
  if (tabName === 'analytics') renderAnalytics();
  if (tabName === 'export') renderExportTab();
}

function switchInputMode(mode) {
  document.getElementById('pill-receipt').classList.toggle('active', mode === 'receipt');
  document.getElementById('pill-manual').classList.toggle('active', mode === 'manual');
  document.getElementById('inputModeReceipt').style.display = mode === 'receipt' ? 'block' : 'none';
  document.getElementById('inputModeManual').style.display = mode === 'manual' ? 'block' : 'none';
}

function switchAnalyticsView(view) {
  document.getElementById('an-pill-charts').classList.toggle('active', view === 'charts');
  document.getElementById('an-pill-trend').classList.toggle('active', view === 'trend');
  document.getElementById('an-pill-card').classList.toggle('active', view === 'card');
  document.getElementById('an-pill-stores').classList.toggle('active', view === 'stores');
  document.getElementById('an-pill-items').classList.toggle('active', view === 'items');
  document.getElementById('analyticsCharts').style.display = view === 'charts' ? 'block' : 'none';
  document.getElementById('analyticsTrend').style.display = view === 'trend' ? 'block' : 'none';
  document.getElementById('analyticsCard').style.display = view === 'card' ? 'block' : 'none';
  document.getElementById('analyticsStores').style.display = view === 'stores' ? 'block' : 'none';
  document.getElementById('analyticsItems').style.display = view === 'items' ? 'block' : 'none';
  if (view === 'charts') renderCharts();
  if (view === 'trend') renderMonthlyTrend();
  if (view === 'card') runCardReconciliation();
  if (view === 'stores') renderStoreRanking();
  if (view === 'items') renderItemDictionary();
}

function openCardReconcileFromHome() {
  switchTab('analytics');
  switchAnalyticsView('card');
}

function runCardReconciliation() {
  const raw = document.getElementById('cardReconcileInput')?.value || '';
  const resEl = document.getElementById('cardReconcileResult');
  if (!resEl) return;

  const mData = getMonthData();
  const creditTxs = mData.transactions.filter(t => t.payment === 'クレジット');
  const otherTxs = mData.transactions.filter(t => t.payment !== 'クレジット');
  const sAll = calcMonthStats(mData);

  if (!raw.trim()) {
    resEl.innerHTML = `
      <div style="background:var(--pink-50);border:1.5px solid var(--pink-200);border-radius:14px;padding:11px 12px;font-size:12.5px;">
        <div style="font-weight:800;color:var(--pink-600);margin-bottom:6px;">📋 今月のクレカ請求予定の内訳（合計 ${yen(sAll.creditCardBillTotal)}）</div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px dashed var(--pink-200);color:var(--pink-600);">
          <span>⚡ 楽天ペイ クレカチャージ分</span><b>${yen(sAll.rakutenCharge)}</b>
        </div>
        ${creditTxs.map(t => `<div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed var(--pink-200);">
            <span>${t.date} ${escapeHtml(t.store)}</span><b>${yen(t.amount)}</b>
          </div>`).join('')}
      </div>
    `;
    return;
  }

  const cardRows = parseCardStatementLines(raw);
  if (cardRows.length === 0) {
    resEl.innerHTML = `<div style="font-size:12px;color:var(--red);font-weight:700;">⚠️ 日付と金額の行が読み取れなかったよっ！「2026-12-01 | お店名 | 3000」またはPDF明細の行を貼ってね♪</div>`;
    return;
  }

  const usedTxIds = new Set();
  let rakutenChargeMatched = false;
  const matched = [];
  const wrongPay = [];
  const amountMismatch = [];
  const missingInKakeibo = [];
  const refunds = [];

  cardRows.forEach(cr => {
    if (cr.amount < 0) {
      refunds.push(cr);
      return;
    }

    if (!rakutenChargeMatched && sAll.rakutenCharge > 0 && cr.amount === sAll.rakutenCharge) {
      rakutenChargeMatched = true;
      matched.push({
        card: cr,
        tx: { date: cr.date, store: '⚡ 楽天ペイ クレカチャージ分', amount: sAll.rakutenCharge },
        viaAlias: false
      });
      return;
    }

    let exact = creditTxs.find(tx =>
      !usedTxIds.has(tx.id) &&
      Number(tx.amount) === cr.amount &&
      dayDiffAbs(tx.date, cr.date) <= 5 &&
      areStoresAliasMatched(tx.store, cr.store, cr.aliasInfo)
    );
    if (!exact) {
      exact = creditTxs.find(tx =>
        !usedTxIds.has(tx.id) &&
        Number(tx.amount) === cr.amount &&
        dayDiffAbs(tx.date, cr.date) <= 5
      );
    }
    if (exact) {
      usedTxIds.add(exact.id);
      const viaAlias = Boolean(cr.aliasInfo && normalizeAliasStr(exact.store) !== normalizeAliasStr(cr.store));
      matched.push({ card: cr, tx: exact, viaAlias });
      return;
    }

    const payMistake = otherTxs.find(tx =>
      !usedTxIds.has(tx.id) &&
      Number(tx.amount) === cr.amount &&
      dayDiffAbs(tx.date, cr.date) <= 5
    );
    if (payMistake) {
      usedTxIds.add(payMistake.id);
      wrongPay.push({ card: cr, tx: payMistake });
      return;
    }

    const nearTx = [...creditTxs, ...otherTxs].find(tx =>
      !usedTxIds.has(tx.id) &&
      dayDiffAbs(tx.date, cr.date) <= 4 &&
      areStoresAliasMatched(tx.store, cr.store, cr.aliasInfo)
    );
    if (nearTx) {
      usedTxIds.add(nearTx.id);
      amountMismatch.push({ card: cr, tx: nearTx });
      return;
    }

    missingInKakeibo.push(cr);
  });

  lastParsedMissingCardItems = missingInKakeibo;
  const cardTotal = cardRows.reduce((s, r) => s + r.amount, 0);
  const diffSum = cardTotal - sAll.creditCardBillTotal;
  const warnCount = wrongPay.length + amountMismatch.length;

  resEl.innerHTML = `
    <div style="background:linear-gradient(135deg,#ff69a5,#f2448b);color:#fff;border-radius:15px;padding:12px;margin-bottom:12px;">
      <div style="font-size:12px;font-weight:700;">🔍 照合結果サマリー（別名辞書＆楽天ペイチャージ ${yen(sAll.rakutenCharge)} 込み）</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0;">
        <div style="background:rgba(255,255,255,0.18);border-radius:10px;padding:6px 9px;">
          <div style="font-size:10px;">カード明細合計（${cardRows.length}件）</div>
          <div style="font-size:16px;font-weight:800;">${yen(cardTotal)}</div>
        </div>
        <div style="background:rgba(255,255,255,0.18);border-radius:10px;padding:6px 9px;">
          <div style="font-size:10px;">家計簿クレカ請求予定合計</div>
          <div style="font-size:16px;font-weight:800;">${yen(sAll.creditCardBillTotal)}</div>
        </div>
      </div>
      <div style="font-size:11.5px;background:#fff;color:var(--text);padding:4px 10px;border-radius:999px;display:inline-block;font-weight:800;">
        ✅ 一致 ${matched.length}件 ／ ⚠️ 要確認 ${warnCount}件 ／ ❓ 未登録 ${missingInKakeibo.length}件（差額: ${diffSum >= 0 ? '+' : ''}${yen(diffSum)}）
      </div>
    </div>

    ${refunds.length > 0 ? `
      <div class="breakdown-section" style="background:var(--blue-bg);border-color:#bfdbfe;">
        <div class="breakdown-sec-head" style="color:var(--blue);border-bottom-color:#bfdbfe;">
          <span>↩️ 返金・キャンセル相殺行</span>
          <span>${refunds.length}件</span>
        </div>
        ${refunds.map(rf => `
          <div class="breakdown-row" style="font-size:12px;">
            <span>${rf.date} ${escapeHtml(rf.store)}</span>
            <b style="color:var(--blue);">${yen(rf.amount)}</b>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${(wrongPay.length > 0 || amountMismatch.length > 0) ? `
      <div class="breakdown-section" style="background:var(--amber-bg);border-color:#fde68a;">
        <div class="breakdown-sec-head" style="color:#b45309;border-bottom-color:#fde68a;">
          <span>⚠️ 要確認（金額違い・支払方法ミス）</span>
          <span>${warnCount}件</span>
        </div>
        ${wrongPay.map(wp => `
          <div style="background:#fff;border:1px solid #fde68a;border-radius:10px;padding:8px;margin-bottom:6px;font-size:12px;">
            <div><b>${wp.card.date}</b> ${escapeHtml(wp.card.store)}（${yen(wp.card.amount)}）</div>
            <div style="color:#b45309;margin-top:2px;">→ 家計簿では「<b>${escapeHtml(wp.tx.store)}</b>」が <b>${escapeHtml(wp.tx.payment)}</b> で登録されてるよっ！</div>
          </div>
        `).join('')}
        ${amountMismatch.map(am => `
          <div style="background:#fff;border:1px solid #fde68a;border-radius:10px;padding:8px;margin-bottom:6px;font-size:12px;">
            <div><b>${am.card.date}</b> ${escapeHtml(am.card.store)} ${am.card.aliasInfo ? `<span class="badge sub">🏷️ ${escapeHtml(am.card.aliasInfo.label)}</span>` : ''}</div>
            <div style="color:#b45309;margin-top:2px;">→ カード明細 <b>${yen(am.card.amount)}</b> ≠ 家計簿「${escapeHtml(am.tx.store)}」<b>${yen(am.tx.amount)}</b></div>
          </div>
        `).join('')}
      </div>
    ` : ''}

    ${missingInKakeibo.length > 0 ? `
      <div class="breakdown-section" style="background:var(--red-bg);border-color:#fecaca;">
        <div class="breakdown-sec-head" style="color:var(--red);border-bottom-color:#fecaca;">
          <span>❓ 家計簿に未登録（カード明細にのみ存在）</span>
          <span>${missingInKakeibo.length}件</span>
        </div>
        ${missingInKakeibo.map((item, idx) => {
          const suggestedName = item.aliasInfo ? item.aliasInfo.label : item.store;
          const suggestedCat = item.aliasInfo ? item.aliasInfo.category : '雑費';
          return `
            <div style="background:#fff;border:1px solid #fecaca;border-radius:10px;padding:8px;margin-bottom:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;gap:6px;">
                <div>
                  <b>${item.date}</b> ${escapeHtml(item.store)}
                  ${item.aliasInfo ? `<span class="badge" style="font-size:10px;margin-left:4px;">🏷️ ${escapeHtml(item.aliasInfo.label)}判定</span>` : ''}
                </div>
                <b style="color:var(--red);white-space:nowrap;">${yen(item.amount)}</b>
              </div>
              <div style="display:flex;gap:6px;margin-top:6px;align-items:center;">
                <select id="missCat_${idx}" class="select" style="padding:4px 8px;font-size:11px;">
                  ${MAIN_CATEGORIES.map(c => `<option value="${c}" ${c === suggestedCat ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
                <button class="btn btn-primary btn-sm" style="white-space:nowrap;" onclick="addMissingCardTx(${idx})">＋「${escapeHtml(suggestedName)}」で追加</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : ''}

    ${matched.length > 0 ? `
      <div class="breakdown-section" style="background:var(--mint-bg);border-color:#a7f3d0;">
        <div class="breakdown-sec-head" style="color:var(--mint);border-bottom-color:#a7f3d0;">
          <span>✅ ピッタリ一致（問題なし！）</span>
          <span>${matched.length}件</span>
        </div>
        ${matched.map(m => `
          <div class="breakdown-row" style="font-size:12px;">
            <span>
              ✅ ${m.card.date} ${escapeHtml(m.card.store)}
              ${m.viaAlias ? `<span class="badge sub" style="font-size:10px;">🏷️ ${escapeHtml(m.tx.store)}と一致</span>` : ''}
            </span>
            <b>${yen(m.card.amount)}</b>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;
}

function addMissingCardTx(idx) {
  const item = lastParsedMissingCardItems[idx];
  if (!item) return;
  const storeName = item.aliasInfo ? item.aliasInfo.label : item.store;
  const cat = document.getElementById(`missCat_${idx}`)?.value || (item.aliasInfo ? item.aliasInfo.category : '雑費');
  const subcat = inferSubcatFromKeyword(`${storeName} ${item.store}`, cat) || (cat === '食費、日用品' ? '日用消耗品' : (cat === '娯楽等' ? '漫画・書籍' : cat));
  getMonthData().transactions.push({
    id: 'tx_' + Date.now() + '_' + idx,
    date: item.date,
    category: cat,
    store: storeName,
    amount: item.amount,
    payment: 'クレジット',
    memo: item.aliasInfo ? `クレカ照合(${item.store})` : 'クレカ明細照合から追加',
    items: [{ name: storeName, price: item.amount, category: cat, subcat }]
  });
  saveData();
  renderAll();
  runCardReconciliation();
  showToast(`💖 「${storeName}」を家計簿に追加したよっ！`);
}

function clearCardReconcile() {
  document.getElementById('cardReconcileInput').value = '';
  runCardReconciliation();
}

function openAliasModal() {
  renderAliasManageList();
  document.getElementById('aliasModal').classList.add('show');
}

function renderAliasManageList() {
  const el = document.getElementById('aliasManageList');
  if (!el) return;
  const list = appData.cardAliases || [];
  el.innerHTML = list.map(rule => `
    <div style="border:1.5px solid var(--pink-200);border-radius:12px;padding:8px 10px;margin-bottom:6px;background:#fff;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
      <div style="min-width:0;">
        <div style="font-weight:800;font-size:13px;color:var(--pink-600);">
          🏷️ ${escapeHtml(rule.label)} <span class="badge" style="font-size:10px;">${escapeHtml(rule.category)}</span>
        </div>
        <div style="font-size:11px;color:var(--text-sub);margin-top:2px;word-break:break-all;">
          明細表記：${(rule.keywords || []).map(k => escapeHtml(k)).join(' / ')}
        </div>
      </div>
      <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;flex-shrink:0;" onclick="deleteCardAliasRule('${rule.id}')">✕</button>
    </div>
  `).join('');
}

function addCardAliasRule() {
  const label = document.getElementById('newAliasLabel').value.trim();
  const category = document.getElementById('newAliasCat').value;
  const kwRaw = document.getElementById('newAliasKeywords').value.trim();
  if (!label || !kwRaw) {
    showToast('⚠️ 名前と明細表記の両方を入れてねっ！');
    return;
  }
  const keywords = kwRaw.split(/[,、\/／]/).map(s => s.trim()).filter(Boolean);
  const existing = (appData.cardAliases || []).find(r => r.label === label);
  if (existing) {
    existing.keywords = Array.from(new Set([...existing.keywords, ...keywords]));
    existing.category = category;
  } else {
    appData.cardAliases.push({
      id: 'al_' + Date.now(),
      label,
      category,
      keywords
    });
  }
  saveData();
  document.getElementById('newAliasLabel').value = '';
  document.getElementById('newAliasKeywords').value = '';
  renderAliasManageList();
  runCardReconciliation();
  showToast(`🏷️ 「${label}」の別名ルールを登録したよっ！`);
}

function deleteCardAliasRule(id) {
  appData.cardAliases = (appData.cardAliases || []).filter(r => r.id !== id);
  saveData();
  renderAliasManageList();
  runCardReconciliation();
}

function openExpenseBreakdownModal() {
  const mData = getMonthData();
  const s = calcMonthStats(mData);
  const diffTotal = s.totalBudget - s.totalActual;
  const diffLabel = diffTotal >= 0
    ? `<span style="color:var(--mint);font-weight:800;">予算内（あと ${yen(diffTotal)}）</span>`
    : `<span style="color:var(--red);font-weight:800;">${yen(Math.abs(diffTotal))} オーバー</span>`;

  const fixedRowsHtml = mData.fixedCosts.map(f => {
    const effAct = getFixedEffectiveActual(f);
    const act = f.paid ? effAct : 0;
    return `
      <div class="breakdown-row">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" style="accent-color:var(--pink-500);width:16px;height:16px;" ${f.paid ? 'checked' : ''} onchange="toggleFixedFromBreakdown('${f.id}', this.checked)">
          <span style="${f.paid ? 'font-weight:700;' : 'color:var(--text-sub);'}">${escapeHtml(f.name)}</span>
        </label>
        <div style="text-align:right;">
          <b>${yen(act)}</b>
          <span style="font-size:11px;color:var(--text-sub);"> / 予算 ${yen(f.budget)}</span>
        </div>
      </div>
    `;
  }).join('');

  const varCatRowsHtml = MAIN_CATEGORIES.map(cat => {
    const b = Number(mData.variableBudgets[cat] || 0);
    const a = Number(s.varActualByCat[cat] || 0);
    return `
      <div class="breakdown-row">
        <span style="font-weight:700;">${escapeHtml(cat)}</span>
        <b>${yen(a)} <span style="font-size:11px;color:var(--text-sub);">/ ${yen(b)}</span></b>
      </div>
    `;
  }).join('');

  document.getElementById('expenseBreakdownContent').innerHTML = `
    <div style="background:linear-gradient(135deg,#ff69a5,#f2448b);color:#fff;border-radius:16px;padding:12px 14px;margin-bottom:12px;">
      <div style="font-size:11px;opacity:0.92;font-weight:700;">実際の支出合計（固定費支払済 ＋ 変動費）</div>
      <div style="font-size:24px;font-weight:800;margin:2px 0;">${yen(s.totalActual)}</div>
      <div style="font-size:12px;background:rgba(255,255,255,0.92);color:var(--text);padding:4px 9px;border-radius:999px;display:inline-block;margin-top:3px;">
        予算合計 ${yen(s.totalBudget)} に対して ${diffLabel}
      </div>
    </div>
    <div class="breakdown-section">
      <div class="breakdown-sec-head"><span>🏠 固定費の内訳</span><span>${yen(s.fixedActualTotal)} / ${yen(s.fixedBudgetTotal)}</span></div>
      ${fixedRowsHtml}
    </div>
    <div class="breakdown-section">
      <div class="breakdown-sec-head"><span>🛍️ 変動費の内訳</span><span>${yen(s.varActualTotal)} / ${yen(s.varBudgetTotal)}</span></div>
      ${varCatRowsHtml}
    </div>
  `;
  document.getElementById('expenseBreakdownModal').classList.add('show');
}

function toggleFixedFromBreakdown(id, checked) {
  toggleFixedPaid(id, checked);
  openExpenseBreakdownModal();
}

function renderQuickRoutineBar() {
  const list = appData.routines || [];
  const pinnedList = list.filter(r => Boolean(r.pinned));
  const totalCount = list.length;

  const homeBtn = document.getElementById('homeExpandRoutineBtn');
  if (homeBtn) homeBtn.innerHTML = `<span>📂 すべて見る</span><span>(全${totalCount}件)</span>`;
  const manualBtn = document.getElementById('manualExpandRoutineBtn');
  if (manualBtn) manualBtn.innerHTML = `<span>📂 すべて見る</span><span>(全${totalCount}件)</span>`;

  const renderIntoBar = (barId, mode) => {
    const bar = document.getElementById(barId);
    if (!bar) return;
    if (pinnedList.length === 0) {
      bar.innerHTML = totalCount === 0
        ? `<div style="font-size:12px;color:var(--text-sub);padding:4px;">「⚙️ 定番編集」からよく買うものを登録してねっ♪</div>`
        : `<div style="font-size:12px;color:var(--text-sub);padding:4px;">ピン留めなし♪ 右の「📂 すべて見る」から選べるよっ♡</div>`;
      return;
    }
    bar.innerHTML = pinnedList.map(r => {
      const clickAction = mode === 'manual' ? `selectRoutineForContext('${r.id}', 'manual')` : `triggerRoutine('${r.id}')`;
      return `
        <button type="button" class="routine-chip" onclick="${clickAction}">
          <span class="routine-chip-top">★ ${escapeHtml(r.icon || '⚡')} ${escapeHtml(r.label)}</span>
          <span class="routine-chip-sub">${yen(r.amount)}・${escapeHtml(r.payment)}</span>
        </button>
      `;
    }).join('');
  };

  renderIntoBar('quickRoutineBar', 'home');
  renderIntoBar('manualRoutineBar', 'manual');
}

function triggerRoutine(id) {
  const r = (appData.routines || []).find(x => x.id === id);
  if (!r) return;
  const todayStr = new Date().toISOString().slice(0, 10);
  const useDate = todayStr.startsWith(appData.currentMonth) ? todayStr : `${appData.currentMonth}-01`;
  const mData = getMonthData();
  const subcat = inferSubcatFromKeyword(`${r.label} ${r.store} ${r.subcat || ''}`, r.category) || r.subcat || r.category;
  const category = getDefaultMainCatForSubcat(subcat);
  mData.transactions.push({
    id: 'tx_' + Date.now(),
    date: useDate,
    category,
    store: r.store,
    amount: Number(r.amount),
    payment: r.payment,
    memo: '⚡ワンタップ定番記録',
    items: [{ name: r.label, price: Number(r.amount), category, subcat }]
  });
  saveData();
  renderAll();
  updateMashiroUI(`⚡「${r.label}」（${yen(r.amount)} / ${r.payment}）をワンタップで即記録したよっ♡ 楽チンだねっ♪`, 'happy');
  showToast(`⚡ ${r.label}（${yen(r.amount)}）を記録したよっ！`);
}

function selectRoutineForContext(id, mode = 'home') {
  const r = (appData.routines || []).find(x => x.id === id);
  if (!r) return;
  closeModal('routinePickerModal');
  if (mode === 'manual') applyRoutineToManualForm(r);
  else triggerRoutine(id);
}

function openRoutinePickerModal(mode = 'home') {
  routinePickerContext = mode;
  routinePickerFilter = 'ALL';
  const titleEl = document.getElementById('routinePickerTitle');
  const hintEl = document.getElementById('routinePickerHint');
  const searchEl = document.getElementById('routinePickerSearch');
  if (searchEl) searchEl.value = '';

  if (mode === 'manual') {
    titleEl.textContent = '📂 定番ルーティンから手入力セット';
    hintEl.innerHTML = 'タップすると<b>お店・ジャンル・いつもの金額</b>が手入力フォームにセットされるよっ♪（あとから金額だけ書き換えOK！）';
  } else {
    titleEl.textContent = '📂 定番ルーティン選択（即記録）';
    hintEl.innerHTML = 'タップした瞬間に<b>そのまま家計簿へ即記録</b>されるよっ♡';
  }

  document.querySelectorAll('#routinePickerFilters .chip').forEach(ch => {
    ch.classList.toggle('active', ch.dataset.rf === 'ALL');
  });
  renderRoutinePickerList();
  document.getElementById('routinePickerModal').classList.add('show');
}

function setRoutinePickerFilter(bucket) {
  routinePickerFilter = bucket;
  document.querySelectorAll('#routinePickerFilters .chip').forEach(ch => {
    ch.classList.toggle('active', ch.dataset.rf === bucket);
  });
  renderRoutinePickerList();
}

function renderRoutinePickerList() {
  const listEl = document.getElementById('routinePickerList');
  if (!listEl) return;
  const kw = (document.getElementById('routinePickerSearch')?.value || '').trim().toLowerCase();
  const all = appData.routines || [];

  const filtered = all.filter(r => {
    const bucket = getRoutineBucket(r);
    if (routinePickerFilter !== 'ALL' && bucket !== routinePickerFilter) return false;
    if (!kw) return true;
    return `${r.label || ''} ${r.store || ''} ${r.category || ''} ${r.subcat || ''} ${r.payment || ''}`.toLowerCase().includes(kw);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div style="text-align:center;color:var(--text-sub);padding:18px;font-size:12.5px;">条件に合う定番ルーティンが見つからなかったよっ♪</div>`;
    return;
  }

  const bucketIcons = { '食費': '🍱', '日用品': '🧻', '娯楽': '🎮', '自販機': '🥤', 'その他': '📦' };
  listEl.innerHTML = filtered.map(r => {
    const bucket = getRoutineBucket(r);
    const bIcon = bucketIcons[bucket] || '📦';
    const actionBadge = routinePickerContext === 'manual'
      ? '<span class="badge" style="background:var(--pink-500);color:#fff;">セット ›</span>'
      : '<span class="badge mint">即記録 ›</span>';
    return `
      <div class="routine-picker-card" onclick="selectRoutineForContext('${r.id}', '${routinePickerContext}')">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <span style="font-weight:800;font-size:13.5px;">${r.pinned ? '★ ' : ''}${escapeHtml(r.icon || '⚡')} ${escapeHtml(r.label)}</span>
            <span class="badge" style="font-size:10px;padding:1px 6px;">${bIcon} ${bucket}</span>
          </div>
          <div style="font-size:11px;color:var(--text-sub);margin-top:2px;">
            店名: <b>${escapeHtml(r.store)}</b> ／ ${escapeHtml(r.payment)}${r.subcat ? ` ・ ${escapeHtml(r.subcat)}` : ''}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:7px;flex-shrink:0;">
          <b style="font-size:14px;color:var(--pink-600);">${yen(r.amount)}</b>
          ${actionBadge}
        </div>
      </div>
    `;
  }).join('');
}

function openRoutineModal() {
  cancelRoutineEdit(false);
  renderRoutineManageList();
  document.getElementById('routineModal').classList.add('show');
}

function renderRoutineManageList() {
  const el = document.getElementById('routineManageList');
  if (!el) return;
  const list = appData.routines || [];
  const pinnedIndices = list.map((r, i) => (r.pinned ? i : -1)).filter(i => i !== -1);

  el.innerHTML = list.map((r, idx) => {
    const isPinned = Boolean(r.pinned);
    const isEditing = editingRoutineId === r.id;
    const posInPinned = pinnedIndices.indexOf(idx);
    const canUp = isPinned && posInPinned > 0;
    const canDown = isPinned && posInPinned !== -1 && posInPinned < pinnedIndices.length - 1;
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1.5px solid ${isEditing ? 'var(--pink-500)' : (isPinned ? 'var(--pink-300)' : 'var(--pink-200)')};background:${isEditing ? '#ffe8f2' : (isPinned ? 'var(--pink-50)' : '#fff')};border-radius:10px;margin-bottom:5px;font-size:12.5px;gap:6px;">
        <div style="min-width:0;">
          <b>${isPinned ? '★ ' : ''}${escapeHtml(r.icon || '⚡')} ${escapeHtml(r.label)}</b>
          <div style="color:var(--text-sub);font-size:11px;">${escapeHtml(r.store)} / ${yen(r.amount)} / ${escapeHtml(r.payment)}${r.subcat ? ` / ${escapeHtml(r.subcat)}` : ''}</div>
        </div>
        <div style="display:flex;align-items:center;gap:3px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;background:${isEditing ? 'var(--pink-500)' : '#fff'};color:${isEditing ? '#fff' : 'var(--pink-600)'};" onclick="startEditRoutine('${r.id}')">✏️ 編集</button>
          <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;background:${isPinned ? '#fff' : '#f8fafc'};color:${isPinned ? 'var(--pink-600)' : 'var(--text-sub)'};" onclick="toggleRoutinePin('${r.id}')">${isPinned ? '★' : '☆'}</button>
          <button type="button" class="icon-btn" style="padding:3px 6px;font-size:11px;${canUp ? '' : 'opacity:0.35;pointer-events:none;'}" onclick="movePinnedRoutine('${r.id}', -1)" title="上へ移動">↑</button>
          <button type="button" class="icon-btn" style="padding:3px 6px;font-size:11px;${canDown ? '' : 'opacity:0.35;pointer-events:none;'}" onclick="movePinnedRoutine('${r.id}', 1)" title="下へ移動">↓</button>
          <button type="button" class="icon-btn" style="padding:3px 7px;font-size:11px;" onclick="deleteRoutineItem('${r.id}')">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

function pickRoutineEmoji(emoji) {
  const el = document.getElementById('rtIcon');
  if (el) el.value = emoji;
}

function sanitizeRoutineIconInput(el) {
  if (!el || !el.value) return;
  const chars = Array.from(el.value.trim());
  if (chars.length > 2) el.value = chars.slice(-1)[0];
}

function startEditRoutine(id) {
  const r = (appData.routines || []).find(x => x.id === id);
  if (!r) return;
  editingRoutineId = id;
  document.getElementById('rtIcon').value = r.icon || '⚡';
  document.getElementById('rtLabel').value = r.label || '';
  document.getElementById('rtAmount').value = Number(r.amount || 0);
  document.getElementById('rtStore').value = r.store || '';
  document.getElementById('rtPay').value = r.payment || 'クレジット';
  document.getElementById('rtCat').value = MAIN_CATEGORIES.includes(r.category) ? r.category : '娯楽等';
  document.getElementById('rtSubcat').value = r.subcat || '';

  document.getElementById('routineFormHeading').textContent = `✏️ 「${r.label}」を編集中`;
  document.getElementById('rtCancelEditBtn').style.display = 'inline-flex';
  document.getElementById('rtSubmitBtn').textContent = '💖 変更内容を保存する';
  renderRoutineManageList();
  document.getElementById('routineFormBox')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function cancelRoutineEdit(shouldRender = true) {
  editingRoutineId = null;
  const iconEl = document.getElementById('rtIcon');
  if (iconEl) iconEl.value = '';
  const lblEl = document.getElementById('rtLabel');
  if (lblEl) lblEl.value = '';
  const amtEl = document.getElementById('rtAmount');
  if (amtEl) amtEl.value = '';
  const stEl = document.getElementById('rtStore');
  if (stEl) stEl.value = '';
  const subEl = document.getElementById('rtSubcat');
  if (subEl) subEl.value = '';
  const headEl = document.getElementById('routineFormHeading');
  if (headEl) headEl.textContent = '＋ 新しい定番ボタンを追加';
  const cancelBtn = document.getElementById('rtCancelEditBtn');
  if (cancelBtn) cancelBtn.style.display = 'none';
  const subBtn = document.getElementById('rtSubmitBtn');
  if (subBtn) subBtn.textContent = '💖 定番に追加する';
  if (shouldRender) renderRoutineManageList();
}

function toggleRoutinePin(id) {
  const list = appData.routines || [];
  const item = list.find(r => r.id === id);
  if (!item) return;
  item.pinned = !item.pinned;
  saveData();
  renderRoutineManageList();
  renderQuickRoutineBar();
  showToast(item.pinned ? `★ 「${item.label}」を一軍バーにピン留めしたよっ！` : `☆ 「${item.label}」のピン留めを外したよっ！`);
}

function movePinnedRoutine(id, dir) {
  const list = appData.routines || [];
  const pinnedIndices = list.map((r, i) => (r.pinned ? i : -1)).filter(i => i !== -1);
  const idx = list.findIndex(r => r.id === id);
  const pos = pinnedIndices.indexOf(idx);
  if (pos === -1) return;
  const swapPos = pos + dir;
  if (swapPos < 0 || swapPos >= pinnedIndices.length) return;
  const targetIdx = pinnedIndices[swapPos];
  const temp = list[idx];
  list[idx] = list[targetIdx];
  list[targetIdx] = temp;
  saveData();
  renderRoutineManageList();
  renderQuickRoutineBar();
}

function saveRoutineForm() {
  const icon = document.getElementById('rtIcon').value.trim() || '⚡';
  const label = document.getElementById('rtLabel').value.trim();
  const amount = Number(document.getElementById('rtAmount').value || 0);
  const store = document.getElementById('rtStore').value.trim() || label;
  const payment = document.getElementById('rtPay').value;
  const category = document.getElementById('rtCat').value;
  const subcatRaw = document.getElementById('rtSubcat').value.trim();
  const subcat = subcatRaw || inferSubcatFromKeyword(`${label} ${store}`, category) || category;

  if (!label || amount <= 0) {
    showToast('⚠️ 表示名と金額を入れてねっ！');
    return;
  }

  if (editingRoutineId) {
    const target = (appData.routines || []).find(r => r.id === editingRoutineId);
    if (target) {
      target.icon = icon;
      target.label = label;
      target.amount = amount;
      target.store = store;
      target.payment = payment;
      target.category = category;
      target.subcat = subcat;
    }
    saveData();
    cancelRoutineEdit(true);
    renderQuickRoutineBar();
    showToast(`✏️ 「${label}」の内容を更新したよっ！`);
  } else {
    appData.routines.push({
      id: 'rt_' + Date.now(),
      icon,
      label,
      store,
      amount,
      payment,
      category,
      subcat,
      pinned: true
    });
    saveData();
    cancelRoutineEdit(true);
    renderQuickRoutineBar();
    showToast(`⚡ 「${label}」を定番に追加したよっ！`);
  }
}

function deleteRoutineItem(id) {
  if (editingRoutineId === id) cancelRoutineEdit(false);
  appData.routines = (appData.routines || []).filter(r => r.id !== id);
  saveData();
  renderRoutineManageList();
  renderQuickRoutineBar();
}

function renderDailyPaceBanner(mData, s) {
  const el = document.getElementById('dailyPaceBanner');
  if (!el) return;
  const now = new Date();
  const curYM = now.toISOString().slice(0, 7);
  const [yStr, mStr] = appData.currentMonth.split('-');
  const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();

  let remainingDays = daysInMonth;
  if (appData.currentMonth === curYM) {
    remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
  } else if (appData.currentMonth < curYM) {
    remainingDays = 1;
  }

  const varRem = s.varBudgetTotal - s.varActualTotal;
  const dailyAllowance = Math.floor(varRem / remainingDays);
  const rakutenDaily = Math.floor(s.rakutenPayProjectedRemaining / remainingDays);

  el.innerHTML = `
    <div class="pace-banner">
      <div>
        <div style="font-size:11px;font-weight:800;color:var(--pink-600);">🏃‍♂️ 残り${remainingDays}日の1日あたり目安</div>
        <div style="font-size:11px;color:var(--text-sub);margin-top:2px;">楽天ペイ予定残ベース：<b>${yen(rakutenDaily)} / 日</b></div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:17px;font-weight:800;color:${dailyAllowance < 0 ? 'var(--red)' : 'var(--pink-600)'};">${yen(dailyAllowance)}<span style="font-size:11px;"> / 日</span></div>
        <div style="font-size:10px;color:var(--text-sub);">変動費残り ${yen(varRem)}</div>
      </div>
    </div>
  `;
}

function openCreditCardDetailModal() {
  const mData = getMonthData();
  const s = calcMonthStats(mData);
  const creditTxs = mData.transactions
    .filter(t => t.payment === 'クレジット')
    .sort((a, b) => a.date.localeCompare(b.date));
  const unpaidCreditSubs = (mData.scheduledSubs || []).filter(sub => !sub.paid && sub.payment === 'クレジット');

  const txRowsHtml = creditTxs.length === 0
    ? `<div style="font-size:12px;color:var(--text-sub);padding:4px 0;">直接のクレカ利用はまだ0件だよっ♪</div>`
    : creditTxs.map(tx => `
        <div class="breakdown-row">
          <div>
            <div style="font-weight:800;font-size:13px;">${escapeHtml(tx.store)}</div>
            <div style="font-size:11px;color:var(--text-sub);">📅 ${tx.date} ・ <span class="badge" style="font-size:10px;padding:1px 6px;">${escapeHtml(tx.category)}</span></div>
          </div>
          <b style="font-size:14px;color:var(--pink-600);">${yen(tx.amount)}</b>
        </div>
      `).join('');

  const unpaidSubHtml = unpaidCreditSubs.length === 0 ? '' : `
    <div class="breakdown-section" style="background:var(--amber-bg);border-color:#fde68a;">
      <div class="breakdown-sec-head" style="color:#b45309;border-bottom-color:#fde68a;">
        <span>⏳ 今月これから引き落とし予定（未確定）</span>
        <span>${yen(s.subsUnpaidCreditTotal)}</span>
      </div>
      ${unpaidCreditSubs.map(sub => `
        <div class="breakdown-row">
          <span style="font-size:12.5px;">毎月${sub.day}日・<b>${escapeHtml(sub.name)}</b></span>
          <b>${yen(sub.amount)}</b>
        </div>
      `).join('')}
    </div>
  `;

  document.getElementById('creditCardDetailContent').innerHTML = `
    <div style="background:linear-gradient(135deg,#ff69a5,#f2448b);color:#fff;border-radius:16px;padding:12px 14px;margin-bottom:12px;">
      <div style="font-size:11px;opacity:0.92;font-weight:700;">現在のクレカ請求確定分</div>
      <div style="font-size:24px;font-weight:800;margin:2px 0;">${yen(s.creditCardBillTotal)}</div>
      <div style="font-size:11.5px;background:rgba(255,255,255,0.2);padding:4px 9px;border-radius:999px;display:inline-block;">
        📅 予定込み最終見込み：<b>${yen(s.creditCardProjectedTotal)}</b>
      </div>
    </div>

    <div class="breakdown-section">
      <div class="breakdown-sec-head">
        <span>⚡ 楽天ペイ クレカチャージ分</span>
        <span>${yen(s.rakutenCharge)}</span>
      </div>
      <div style="font-size:11.5px;color:var(--text-sub);">
        今月の楽天ペイ満額プール ${yen(s.rakutenTargetPool)} に向けたクレカチャージ額だよっ♡
      </div>
    </div>

    <div class="breakdown-section">
      <div class="breakdown-sec-head">
        <span>🛍️ クレカ直接払い履歴（${creditTxs.length}件）</span>
        <span>${yen(s.payTotals['クレジット'])}</span>
      </div>
      ${txRowsHtml}
    </div>

    ${unpaidSubHtml}
  `;
  document.getElementById('creditCardDetailModal').classList.add('show');
}

function renderHomeReminders(mData) {
  const el = document.getElementById('homeReminderList');
  if (!el) return;
  const subs = [...(mData.scheduledSubs || [])].sort((a, b) => a.day - b.day);
  if (subs.length === 0) {
    el.innerHTML = `<div style="font-size:12px;color:var(--text-sub);">定期引き落とし予定はまだ登録されていないよっ♪</div>`;
    return;
  }

  const today = new Date();
  const curYM = today.toISOString().slice(0, 7);
  const todayDay = appData.currentMonth === curYM ? today.getDate() : 1;

  el.innerHTML = subs.map(sub => {
    const diffDays = sub.day - todayDay;
    let badgeHtml = '';
    if (sub.paid) {
      badgeHtml = `<span class="badge mint">✅ 支払済</span>`;
    } else if (diffDays < 0) {
      badgeHtml = `<span class="badge amber">🔔 ${sub.day}日予定（確認してね）</span>`;
    } else if (diffDays === 0) {
      badgeHtml = `<span class="badge" style="background:var(--red);color:#fff;">🔥 今日 ${sub.day}日引き落とし！</span>`;
    } else if (diffDays <= 5) {
      badgeHtml = `<span class="badge amber">⏰ あと${diffDays}日（${sub.day}日）</span>`;
    } else {
      badgeHtml = `<span class="badge">📅 毎月${sub.day}日（あと${diffDays}日）</span>`;
    }

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px dashed var(--pink-200);gap:8px;">
        <label style="display:flex;align-items:center;gap:7px;cursor:pointer;min-width:0;">
          <input type="checkbox" style="accent-color:var(--pink-500);width:17px;height:17px;" ${sub.paid ? 'checked' : ''} onchange="toggleScheduledSubPaid('${sub.id}', this.checked)">
          <span style="font-size:12.5px;font-weight:800;${sub.paid ? 'text-decoration:line-through;color:var(--text-sub);' : ''}">${escapeHtml(sub.name)}</span>
        </label>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          ${badgeHtml}
          <b style="font-size:13px;color:var(--pink-600);">${yen(sub.amount)}</b>
        </div>
      </div>
    `;
  }).join('');
}

function renderScheduledSubsInFixedTab() {
  const el = document.getElementById('scheduledSubsList');
  if (!el) return;
  const mData = getMonthData();
  const subs = [...(mData.scheduledSubs || [])].sort((a, b) => a.day - b.day);
  if (subs.length === 0) {
    el.innerHTML = `<div style="font-size:12px;color:var(--text-sub);padding:8px;">「＋予定追加」から毎月のサブスクや引き落としを登録してねっ♪</div>`;
    return;
  }
  el.innerHTML = subs.map(sub => `
    <div class="fixed-row">
      <div style="display:flex;align-items:center;gap:9px;">
        <input type="checkbox" class="fixed-check" ${sub.paid ? 'checked' : ''} onchange="toggleScheduledSubPaid('${sub.id}', this.checked)">
        <div>
          <div style="font-weight:800;font-size:13.5px;${sub.paid ? 'text-decoration:line-through;color:var(--text-sub);' : ''}">${escapeHtml(sub.name)}</div>
          <div style="font-size:11px;color:var(--text-sub);">毎月<b>${sub.day}日</b>・${escapeHtml(sub.payment)}・${escapeHtml(sub.category)}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <input type="number" value="${sub.amount}" class="input" style="width:88px;padding:6px 8px;text-align:right;font-weight:700;" onchange="updateScheduledSubAmount('${sub.id}', this.value)">
        <button class="icon-btn" style="padding:5px 7px;" onclick="deleteScheduledSub('${sub.id}')">✕</button>
      </div>
    </div>
  `).join('');
}

function toggleScheduledSubPaid(id, checked) {
  const mData = getMonthData();
  const sub = (mData.scheduledSubs || []).find(s => s.id === id);
  if (!sub) return;
  sub.paid = checked;
  saveData();
  renderAll();
  if (checked) {
    updateMashiroUI(`「${sub.name}」（${yen(sub.amount)}）を支払済みにチェックしたよっ♡ 確定支出に反映済みだよっ♪`, 'happy');
    showToast(`✅ ${sub.name} を支払済みにしたよっ！`);
  }
}

function updateScheduledSubAmount(id, val) {
  const sub = (getMonthData().scheduledSubs || []).find(s => s.id === id);
  if (sub) {
    sub.amount = Number(val || 0);
    saveData();
    renderAll();
  }
}

function deleteScheduledSub(id) {
  if (!confirm('この定期引き落とし予定を削除する？')) return;
  const mData = getMonthData();
  mData.scheduledSubs = (mData.scheduledSubs || []).filter(s => s.id !== id);
  saveData();
  renderAll();
}

function openAddSubModal() {
  document.getElementById('newSubName').value = '';
  document.getElementById('newSubDay').value = '10';
  document.getElementById('newSubAmount').value = '';
  document.getElementById('addSubModal').classList.add('show');
}

function addScheduledSub() {
  const name = document.getElementById('newSubName').value.trim();
  const day = Math.min(31, Math.max(1, Number(document.getElementById('newSubDay').value || 10)));
  const amount = Number(document.getElementById('newSubAmount').value || 0);
  const payment = document.getElementById('newSubPay').value;
  const category = document.getElementById('newSubCat').value;
  if (!name || amount <= 0) {
    showToast('⚠️ 項目名と金額を入れてねっ！');
    return;
  }
  const mData = getMonthData();
  if (!Array.isArray(mData.scheduledSubs)) mData.scheduledSubs = [];
  mData.scheduledSubs.push({
    id: 'sub_' + Date.now(),
    name,
    day,
    amount,
    payment,
    category,
    subcat: category === 'サブスク' ? 'サブスク・アプリ' : category,
    paid: false
  });
  saveData();
  closeModal('addSubModal');
  renderAll();
  showToast(`📅 「${name}」の予定を追加したよっ！`);
}

function renderMonthlyTrend() {
  const keys = Object.keys(appData.months).sort();
  const curIdx = keys.indexOf(appData.currentMonth);
  const prevKey = curIdx > 0 ? keys[curIdx - 1] : null;
  const curStats = calcMonthStats(getMonthData());

  const compEl = document.getElementById('monthComparisonSummary');
  if (compEl) {
    if (!prevKey) {
      compEl.innerHTML = `
        <div style="background:var(--pink-50);border:1.5px solid var(--pink-200);border-radius:14px;padding:11px 12px;font-size:12.5px;">
          ✨ 今月は最初の集計月だよっ！右上の<b>「＋月」</b>で次の月を作ると、前月との支出比較レポートが自動で表示されるよっ♡
        </div>
      `;
    } else {
      const prevStats = calcMonthStats(appData.months[prevKey]);
      const diffExp = curStats.totalActual - prevStats.totalActual;
      const diffVar = curStats.varActualTotal - prevStats.varActualTotal;
      const diffFood = curStats.varActualByCat['食費、日用品'] - prevStats.varActualByCat['食費、日用品'];
      const fmtDiff = (d) => d === 0 ? '±¥0' : (d > 0 ? `<span style="color:var(--red);">+${yen(d)}</span>` : `<span style="color:var(--mint);">-${yen(Math.abs(d))}</span>`);
      compEl.innerHTML = `
        <div style="background:linear-gradient(135deg,#fff0f6,#ffe4ef);border:1.5px solid var(--pink-300);border-radius:14px;padding:12px;">
          <div style="font-weight:800;font-size:13px;color:var(--pink-600);margin-bottom:8px;">🆚 前月（${prevKey}）との比較通信簿</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;">
            <div style="background:#fff;border-radius:10px;padding:7px 4px;">
              <div style="font-size:10.5px;color:var(--text-sub);font-weight:700;">総支出の差</div>
              <div style="font-size:13.5px;font-weight:800;margin-top:2px;">${fmtDiff(diffExp)}</div>
            </div>
            <div style="background:#fff;border-radius:10px;padding:7px 4px;">
              <div style="font-size:10.5px;color:var(--text-sub);font-weight:700;">変動費の差</div>
              <div style="font-size:13.5px;font-weight:800;margin-top:2px;">${fmtDiff(diffVar)}</div>
            </div>
            <div style="background:#fff;border-radius:10px;padding:7px 4px;">
              <div style="font-size:10.5px;color:var(--text-sub);font-weight:700;">食費日用品の差</div>
              <div style="font-size:13.5px;font-weight:800;margin-top:2px;">${fmtDiff(diffFood)}</div>
            </div>
          </div>
        </div>
      `;
    }
  }

  const canvas = document.getElementById('monthlyTrendChart');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const recentKeys = keys.slice(-6);
    const series = recentKeys.map(k => ({ key: k, stats: calcMonthStats(appData.months[k]) }));
    const maxVal = Math.max(...series.map(s => Math.max(s.stats.incTotal, s.stats.totalProjected)), 50000);

    const padL = 16, padR = 16, padT = 22, padB = 28;
    const cW = canvas.width - padL - padR;
    const cH = canvas.height - padT - padB;
    const slotW = cW / series.length;

    ctx.strokeStyle = '#ffd6e6';
    ctx.beginPath();
    ctx.moveTo(padL, padT + cH);
    ctx.lineTo(padL + cW, padT + cH);
    ctx.stroke();

    series.forEach((item, idx) => {
      const centerX = padL + idx * slotW + slotW / 2;
      const barW = Math.min(20, slotW * 0.28);

      const hInc = Math.round((item.stats.incTotal / maxVal) * cH);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(centerX - barW - 2, padT + cH - hInc, barW, hInc);

      const hExp = Math.round((item.stats.totalProjected / maxVal) * cH);
      ctx.fillStyle = item.key === appData.currentMonth ? '#f2448b' : '#ff94be';
      ctx.fillRect(centerX + 2, padT + cH - hExp, barW, hExp);

      ctx.fillStyle = '#3b2832';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.key.slice(2).replace('-', '/'), centerX, padT + cH + 16);
    });

    ctx.textAlign = 'left';
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#10b981';
    ctx.fillText('■ 収入合計', padL, 12);
    ctx.fillStyle = '#f2448b';
    ctx.fillText('■ 支出見込み合計', padL + 72, 12);
  }

  const tblEl = document.getElementById('monthlyTrendTable');
  if (tblEl) {
    tblEl.innerHTML = [...keys].reverse().map(k => {
      const st = calcMonthStats(appData.months[k]);
      return `
        <div class="fixed-row" style="font-size:12.5px;">
          <div>
            <b>${k}</b>
            <div style="font-size:11px;color:var(--text-sub);">収入 ${yen(st.incTotal)} ／ 変動費 ${yen(st.varActualTotal)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;color:var(--pink-600);">支出 ${yen(st.totalActual)}</div>
            <div style="font-size:11px;color:var(--mint);font-weight:700;">給料残 ${yen(st.actualBalanceSalary)}</div>
          </div>
        </div>
      `;
    }).join('');
  }
}

function copyAiPrompt(type) {
  let promptText = '';
  if (type === 'receipt') {
    promptText = `添付したレシート（または注文履歴スクショ）を読み取って、家計簿アプリ一括読込用の【レシート記録】フォーマットで出力してください。

【出力ルール】
・以下の形式以外は一切書かず、そのままコピーできるテキストのみ出力してください。
・1商品ずつ行を分け、消費税や値引きもあれば行に含めてください。
・大分類は必ず「食費、日用品」「サブスク」「娯楽等」「雑費」「ガソリン」のいずれか1つにしてください。
・詳細ジャンルは「食材（肉・魚・野菜）」「卵・乳製品・大豆製品」「お米・パン・麺類」「調味料・スパイス・乾物」「惣菜・弁当・外食」「お菓子・デザート」「飲料（スーパー・コンビニ）」「日用消耗品」「衛生・ケア用品」「キッチン・洗濯用品」「漫画・書籍」「ゲーム・課金」「ガジェット・趣味」「娯楽・お出かけ」「推し活・グッズ」「自販機」「サブスク・アプリ」「ガソリン・車関連」「雑費・その他」から最も近いものを選んでください。

【出力フォーマット】
【レシート記録】
日付: YYYY-MM-DD
店名: 店舗名
支払: 楽天ペイ
---
・商品名 | 金額(半角数字のみ) | 大分類 | 詳細ジャンル`;
  } else {
    promptText = `添付したクレジットカード利用明細のスクリーンショット（またはPDF内容）を読み取り、家計簿アプリの「クレカ明細照合チェッカー」にそのまま貼り付けられる形式で出力してください。

【出力ルール】
・余計な挨拶や説明は書かず、明細行のみ出力してください。
・1明細につき1行で「YYYY-MM-DD | 利用店名 | 金額(半角数字のみ)」の形式にしてください。
・返金やマイナス表記がある場合は金額にマイナス（例: -500）をつけてください。

【出力例】
2026-12-01 | タブレット | 22100
2026-12-05 | 楽天ペイチャージ | 35000`;
  }

  navigator.clipboard.writeText(promptText).then(() => {
    showToast('📋 AI用指示文をコピーしたよっ！画像と一緒に貼ってね♡');
    updateMashiroUI(
      type === 'receipt'
        ? 'レシート読み取り用の指示文をコピーしたよっ♪ 別チャットで画像と一緒に送信してねっ♡'
        : 'クレカ明細読み取り用の指示文をコピーしたよっ♪ 明細スクショと一緒に貼れば一発で照合形式になるよ♡',
      'happy'
    );
  }).catch(() => {
    alert(promptText);
  });
}

function closeModal(id) {
  document.getElementById(id).classList.remove('show');
}

function closeModalOnBg(e, id) {
  if (e.target.id === id) closeModal(id);
}

function openLockModal() {
  document.getElementById('passcodeInput').value = appData.passcode || '';
  document.getElementById('lockModal').classList.add('show');
}

function savePasscode() {
  const val = document.getElementById('passcodeInput').value.trim();
  if (val && !/^\d{4}$/.test(val)) {
    showToast('⚠️ 4桁の数字を入れてねっ！');
    return;
  }
  appData.passcode = val;
  saveData();
  closeModal('lockModal');
  updateLockButton();
  showToast(val ? '🔒 暗証番号ロックを設定したよっ！' : '🔓 ロックを解除したよっ！');
}

function updateLockButton() {
  const btn = document.getElementById('lockStatusBtn');
  btn.textContent = appData.passcode ? '🔒 ロック中' : '🔓 ロック';
}

function checkInitialLock() {
  updateLockButton();
  if (appData.passcode) {
    const av = document.getElementById('lockAvatar');
    av.innerHTML = appData.images.normal
      ? `<img src="${appData.images.normal}" style="width:100%;height:100%;object-fit:cover;">`
      : getDefaultMashiroSVG('shy');
    document.getElementById('lockScreen').classList.add('show');
  }
}

function pressPin(digit) {
  if (pinBuffer.length >= 4) return;
  pinBuffer += digit;
  updatePinDots();
  if (pinBuffer.length === 4) {
    if (pinBuffer === appData.passcode) {
      document.getElementById('lockScreen').classList.remove('show');
      pinBuffer = '';
      updatePinDots();
      updateMashiroUI('おかえりなさいっ、だいきくん♡ 今日も一緒に家計簿がんばろうねっ♪', 'love');
    } else {
      document.getElementById('lockMsg').textContent = 'あれれ？番号が違うみたいだよっ、もう一回入れてみてね♡';
      pinBuffer = '';
      setTimeout(updatePinDots, 300);
    }
  }
}

function clearPin() { pinBuffer = ''; updatePinDots(); }
function backspacePin() { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
function updatePinDots() {
  document.querySelectorAll('#pinDots .pin-dot').forEach((d, idx) => {
    d.classList.toggle('filled', idx < pinBuffer.length);
  });
}

window.addEventListener('DOMContentLoaded', () => {
  initManualForm();
  renderAll();
  updateMashiroUI();
  checkInitialLock();
});