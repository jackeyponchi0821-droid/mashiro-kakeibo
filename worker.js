/**
 * Mashiro AI proxy - Cloudflare Workers (Vision + Long JSON + Dedup Ready)
 * Secrets: GEMINI_API_KEY, OPENAI_API_KEY, MASHIRO_CLIENT_TOKEN
 * Vars: GEMINI_MODEL (default gemini-2.5-flash-lite), OPENAI_MODEL (default gpt-5.4-mini), MONTHLY_BUDGET_JPY (default 800), USDJPY (default 155), ALLOWED_ORIGIN
 * Binding: USAGE_KV (KV namespace)
 */
const cors = (origin, allowed) => ({
  'Access-Control-Allow-Origin': allowed === '*' ? '*' : (origin === allowed ? origin : allowed),
  'Access-Control-Allow-Methods': 'POST, OPTIONS, GET',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Vary': 'Origin'
});
const json = (obj, status, headers) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers }
});
const monthKey = () => new Date().toISOString().slice(0, 7);
const safeJson = async r => { try { return await r.json(); } catch { return {}; } };

function normalizeReply(text) {
  const raw = String(text || '').trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (parsed && typeof parsed === 'object') {
        // フロント側で receiptText や action 等の追加フィールドも解析できるよう JSON文字列のまま返すか展開する
        return {
          mood: String(parsed.mood || 'happy'),
          reply: raw,
          parsedObj: parsed
        };
      }
    } catch (_) {}
  }
  return { mood: 'happy', reply: raw, parsedObj: null };
}

function buildDeduplicatedHistory(rawHistory, currentMessage) {
  const list = Array.isArray(rawHistory) ? rawHistory.slice(-12) : [];
  const cur = String(currentMessage || '').trim();
  if (list.length > 0 && cur) {
    const last = list[list.length - 1];
    if (last && last.role === 'user' && String(last.content || '').trim() === cur) {
      return list.slice(0, -1);
    }
  }
  return list;
}

function sanitizeImages(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .slice(0, 6)
    .filter(im => im && typeof im.data === 'string' && im.data.length > 10)
    .map(im => ({
      mimeType: String(im.mimeType || 'image/jpeg'),
      data: String(im.data)
    }));
}

async function callGemini(env, body) {
  if (!env.GEMINI_API_KEY) throw Object.assign(new Error('WorkerにGEMINI_API_KEYが設定されていません'), { status: 503 });
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
  const endpoint = env.GEMINI_ENDPOINT || `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`;

  const currentMessage = String(body.message || 'おしゃべりしよう').slice(0, 4000);
  const dedupHistory = buildDeduplicatedHistory(body.history, currentMessage);
  const images = sanitizeImages(body.images);

  const contents = [];
  for (const item of dedupHistory) {
    if (!item || !['user', 'assistant'].includes(item.role) || !item.content) continue;
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(item.content).slice(0, 1500) }]
    });
  }

  const userParts = [{ text: currentMessage }];
  for (const im of images) {
    userParts.push({
      inlineData: {
        mimeType: im.mimeType,
        data: im.data
      }
    });
  }
  contents.push({ role: 'user', parts: userParts });

  const requestedTokens = Number(body.maxOutputTokens) || (images.length > 0 ? 2200 : 480);
  const maxTokens = Math.min(2800, Math.max(120, requestedTokens));
  const mimeType = body.responseMimeType === 'text/plain' ? 'text/plain' : 'application/json';

  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: String(body.systemInstruction || '').slice(0, 15000) }] },
      contents,
      generationConfig: {
        temperature: images.length > 0 ? 0.35 : 0.85,
        maxOutputTokens: maxTokens,
        responseMimeType: mimeType
      }
    })
  });
  const data = await safeJson(r);
  if (!r.ok) throw Object.assign(new Error(data.error?.message || `Gemini API HTTP ${r.status}`), { status: r.status });
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  const usage = data.usageMetadata || {};
  return {
    ...normalizeReply(text),
    provider: 'gemini',
    model,
    inputTokens: usage.promptTokenCount || 0,
    outputTokens: usage.candidatesTokenCount || 0
  };
}

async function callOpenAI(env, body) {
  if (!env.OPENAI_API_KEY) throw Object.assign(new Error('WorkerにOPENAI_API_KEYが設定されていません'), { status: 503 });
  const model = env.OPENAI_MODEL || 'gpt-5.4-mini';

  const currentMessage = String(body.message || 'おしゃべりしよう').slice(0, 4000);
  const dedupHistory = buildDeduplicatedHistory(body.history, currentMessage);
  const images = sanitizeImages(body.images);

  const input = [];
  for (const item of dedupHistory) {
    if (!item || !['user', 'assistant'].includes(item.role) || !item.content) continue;
    input.push({ role: item.role, content: String(item.content).slice(0, 1500) });
  }

  if (images.length > 0) {
    const userContent = [{ type: 'input_text', text: currentMessage }];
    for (const im of images) {
      userContent.push({
        type: 'input_image',
        image_url: `data:${im.mimeType};base64,${im.data}`
      });
    }
    input.push({ role: 'user', content: userContent });
  } else {
    input.push({ role: 'user', content: currentMessage });
  }

  const requestedTokens = Number(body.maxOutputTokens) || (images.length > 0 ? 2200 : 480);
  const maxTokens = Math.min(2800, Math.max(120, requestedTokens));
  const jsonHint = body.responseMimeType === 'text/plain' ? '' : '\nJSONオブジェクトのみを返してください。';

  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model,
      instructions: String(body.systemInstruction || '').slice(0, 15000) + jsonHint,
      input,
      max_output_tokens: maxTokens
    })
  });
  const data = await safeJson(r);
  if (!r.ok) throw Object.assign(new Error(data.error?.message || `OpenAI API HTTP ${r.status}`), { status: r.status });
  const text = data.output?.flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('') || data.output_text || '';
  return {
    ...normalizeReply(text),
    provider: 'openai',
    model,
    inputTokens: data.usage?.input_tokens || 0,
    outputTokens: data.usage?.output_tokens || 0
  };
}

async function getUsage(env) {
  if (!env.USAGE_KV) return { yen: 0, warning: 'USAGE_KV未接続：予算計測なし' };
  return await env.USAGE_KV.get(`usage:${monthKey()}`, 'json') || { yen: 0, calls: 0 };
}

async function addUsage(env, result) {
  if (!env.USAGE_KV) return;
  const key = `usage:${monthKey()}`;
  const current = await env.USAGE_KV.get(key, 'json') || { yen: 0, calls: 0 };
  const rates = result.provider === 'gemini' ? { input: 0.10, output: 0.40 } : { input: 0.75, output: 4.50 };
  const usd = (result.inputTokens * rates.input + result.outputTokens * rates.output) / 1_000_000;
  const yen = usd * Number(env.USDJPY || 155);
  const next = {
    yen: Math.round((Number(current.yen || 0) + yen) * 10000) / 10000,
    calls: Number(current.calls || 0) + 1,
    updatedAt: new Date().toISOString()
  };
  await env.USAGE_KV.put(key, JSON.stringify(next), { expirationTtl: 60 * 60 * 24 * 45 });
  return next;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || '*';
    const headers = cors(origin, allowed);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') return json({ ok: true, service: 'mashiro-ai-proxy' }, 200, headers);
    if (request.method !== 'POST' || url.pathname !== '/chat') return json({ error: 'Not found' }, 404, headers);
    if (!env.MASHIRO_CLIENT_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.MASHIRO_CLIENT_TOKEN}`) {
      return json({ error: '接続トークンが一致しません' }, 401, headers);
    }

    let body;
    try { body = await request.json(); } catch { return json({ error: 'リクエストJSONが不正です' }, 400, headers); }

    const budget = Number(env.MONTHLY_BUDGET_JPY || 800);
    const usage = await getUsage(env);
    if (Number(usage.yen || 0) >= budget) {
      return json({ error: `月額予算の目安 ${budget}円に達したため停止しました`, usage }, 429, headers);
    }

    const preference = ['gemini', 'openai'].includes(body.provider) ? body.provider : 'auto';
    const order = preference === 'auto' ? ['gemini', 'openai'] : [preference, preference === 'gemini' ? 'openai' : 'gemini'];
    let lastError;

    for (let i = 0; i < order.length; i++) {
      const provider = order[i];
      try {
        const result = provider === 'gemini' ? await callGemini(env, body) : await callOpenAI(env, body);
        const newUsage = await addUsage(env, result);
        return json({
          mood: result.mood,
          reply: result.reply,
          provider: result.provider,
          model: result.model,
          usage: newUsage || usage
        }, 200, headers);
      } catch (e) {
        lastError = e;
        const status = Number(e.status || 500);
        const retryable = status === 429 || status >= 500;
        if (!retryable || i === order.length - 1) break;
      }
    }

    return json({
      error: String(lastError?.message || 'AI接続に失敗しました').slice(0, 220),
      status: lastError?.status || 500
    }, lastError?.status === 429 ? 429 : 502, headers);
  }
};