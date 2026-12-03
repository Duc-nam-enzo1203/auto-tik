/**
 * Google Gemini REST API client (v1beta generateContent).
 */

import { summarizeStyleProfile } from './style-learner.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const FALLBACK_MODELS = ['gemini-3.8-flash-lite', 'gemini-3.8-flash'];

/**
 * Fetches available Gemini models that support generateContent for the given API key.
 * @param {string} apiKey
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<Array<{ id: string, label: string }>>}
 */
export async function listGeminiModels(apiKey, fetchImpl = fetch) {
  if (!apiKey || !apiKey.trim()) return [];
  try {
    const opts = {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey.trim() },
    };
    if (typeof AbortSignal?.timeout === 'function') {
      opts.signal = AbortSignal.timeout(10000);
    }
    const res = await fetchImpl(GEMINI_API_BASE, opts);
    if (!res.ok) return [];
    const data = await res.json();
    const raw = Array.isArray(data?.models) ? data.models : [];
    const usable = raw
      .filter(
        (m) =>
          typeof m?.name === 'string' &&
          m.name.includes('gemini') &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          !/embedding|imagen|veo|tts|robotics|computer-use/i.test(m.name)
      )
      .map((m) => {
        const id = m.name.replace(/^models\//, '');
        return { id, label: m.displayName ? `${m.displayName} (${id})` : id };
      });

    // Prefer flash models (non-lite first, then lite, then pro), newer versions first
    usable.sort((a, b) => {
      const score = (id) => {
        let s = 0;
        if (id.includes('flash') && !id.includes('lite')) s += 30;
        else if (id.includes('flash-lite')) s += 20;
        else if (id.includes('pro')) s += 10;
        if (id.includes('latest')) s += 5;
        return s;
      };
      return score(b.id) - score(a.id) || b.id.localeCompare(a.id);
    });
    return usable;
  } catch {
    return [];
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postWithRetry(
  url,
  options,
  { fetchImpl = fetch, sleepImpl = defaultSleep, retries = 2, timeoutMs = 15000 } = {}
) {
  let lastResponse = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const opts =
      options.signal || typeof AbortSignal?.timeout !== 'function'
        ? options
        : { ...options, signal: AbortSignal.timeout(timeoutMs) };
    try {
      lastResponse = await fetchImpl(url, opts);
      if (lastResponse.ok) return lastResponse;
      if ((lastResponse.status === 503 || lastResponse.status === 429) && attempt < retries) {
        await sleepImpl(900 * (attempt + 1));
        continue;
      }
      return lastResponse;
    } catch (err) {
      const isTimeout =
        err?.name === 'TimeoutError' ||
        err?.name === 'AbortError' ||
        /timed out|timeout|aborted/i.test(String(err?.message || err || ''));
      if (attempt < retries) {
        await sleepImpl(700 * (attempt + 1));
        continue;
      }
      return {
        ok: false,
        status: isTimeout ? 408 : 0,
        isTimeout,
        text: async () =>
          isTimeout
            ? 'Quá thời gian chờ phản hồi từ máy chủ Google Gemini (có thể do mạng chậm hoặc model đang quá tải).'
            : err?.message || 'Lỗi kết nối mạng tới Gemini API',
      };
    }
  }
  return lastResponse;
}

async function postWithModelFallback(
  model,
  requestOpts,
  { apiKey = '', fetchImpl, sleepImpl, timeoutMs = 15000 }
) {
  const candidates = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  let response = null;
  let usedModel = model;
  let availableModels = [];

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(candidate)}:generateContent`;
    response = await postWithRetry(url, requestOpts, {
      fetchImpl,
      sleepImpl,
      retries: i === 0 ? 2 : 1,
      timeoutMs,
    });
    usedModel = candidate;
    if (response.ok) {
      return { response, usedModel, availableModels };
    }
    if (![408, 503, 429, 404].includes(response.status)) {
      break;
    }
  }

  // If hardcoded model IDs returned 404/503/408, discover real models supported by this API key
  if (apiKey && [404, 503, 408, 429].includes(response?.status)) {
    availableModels = await listGeminiModels(apiKey, fetchImpl);
    for (const m of availableModels) {
      if (candidates.includes(m.id)) continue;
      const url = `${GEMINI_API_BASE}/${encodeURIComponent(m.id)}:generateContent`;
      response = await postWithRetry(url, requestOpts, {
        fetchImpl,
        sleepImpl,
        retries: 0,
        timeoutMs,
      });
      usedModel = m.id;
      if (response.ok) {
        return { response, usedModel, availableModels };
      }
      if (![408, 503, 429, 404].includes(response.status)) {
        break;
      }
    }
  }

  return { response, usedModel, availableModels };
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    shouldHandoff: {
      type: 'BOOLEAN',
      description:
        'True nếu khách khiếu nại, đòi hoàn tiền/trả hàng, tức giận, hoặc bạn không đủ thông tin để trả lời chắc chắn.',
    },
    handoffReason: {
      type: 'STRING',
      description: 'Lý do ngắn gọn bằng tiếng Việt nếu shouldHandoff = true, ngược lại để chuỗi rỗng.',
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
      description: 'Mức độ tự tin của câu trả lời.',
    },
    reply: {
      type: 'STRING',
      description: 'Câu trả lời tiếng Việt lịch sự, ngắn gọn dành cho khách hàng (để trống nếu shouldHandoff = true).',
    },
  },
  required: ['shouldHandoff', 'handoffReason', 'confidence', 'reply'],
};

/**
 * Builds the system instruction for Gemini from Shop settings.
 * @param {object} settings
 * @returns {string}
 */
export function buildSystemInstruction(settings, learnedExamples = [], kbChunks = []) {
  const parts = [
    `Tên Shop: ${settings.shopName || 'Shop'}`,
    '',
    '=== HƯỚNG DẪN VAI TRÒ & GIỌNG ĐIỆU ===',
    settings.shopPrompt || '',
  ];

  if (settings.shopFaq && settings.shopFaq.trim()) {
    parts.push('', '=== THÔNG TIN & FAQ CỦA SHOP ===', settings.shopFaq.trim());
  }

  if (Array.isArray(kbChunks) && kbChunks.length > 0) {
    parts.push('', '=== TÀI LIỆU KIẾN THỨC CỦA SHOP (PHẢI TUÂN THỦ) ===');
    for (const chunk of kbChunks.slice(0, 20)) {
      if (chunk?.title && chunk?.answer) {
        parts.push(`- ${chunk.title}: ${chunk.answer}`);
      }
    }
  }

  if (Array.isArray(learnedExamples) && learnedExamples.length > 0) {
    const profile = summarizeStyleProfile(learnedExamples);
    if (profile) {
      parts.push('', '=== PHONG CÁCH TRẢ LỜI ĐÃ HỌC TỪ SHOP (BẮT CHƯỚC GIỌNG ĐIỆU NÀY) ===');
      parts.push(`Đặc trưng giọng điệu của chủ shop: ${profile}.`);
    }
  }

  parts.push(
    '',
    '=== QUY TẮC BẮT BUỘC ===',
    '- Luôn trả về JSON đúng schema yêu cầu.',
    '- CHỈ phân tích và trả lời dựa trên lịch sử hội thoại, sản phẩm và đơn hàng CỦA KHÁCH HÀNG HIỆN TẠI, tuyệt đối không suy đoán hay trộn lẫn thông tin từ khách khác.',
    '- TUYỆT ĐỐI tuân thủ chính sách trong Tài liệu & FAQ ở trên; chỉ trả lời dựa trên dữ liệu đã cung cấp, không tự bịa chính sách hay giá khuyến mãi.',
    '- Nếu có hình ảnh khách hàng gửi kèm, hãy quan sát kỹ ảnh (ví dụ: kiểm tra sản phẩm còn tem mác hay không, vị trí rách/lỗi, hoặc ảnh kênh KOC) để trả lời chính xác.',
    '- Khi khách hỏi về thời gian giao hàng / cần giao sớm hơn: kiểm tra phần THÔNG TIN ĐƠN HÀNG HIỂN THỊ:',
    '  + Nếu trạng thái là "Đang chờ lấy hàng" hoặc "Đang trung chuyển": hướng dẫn khách vào chi tiết đơn hàng xem mục "Dự kiến giao hàng".',
    '  + Nếu trạng thái là "Đã giao hàng" / "Đã giao": kiểm tra lịch sử chat xem khách đang hỏi đơn trên sàn hay đơn đổi (đổi size/hàng); nếu là đơn đổi thì mặc định trả lời đơn đổi hiện đang vận chuyển.',
    '- TUYỆT ĐỐI KHÔNG dùng các từ bị TikTok Shop quét vi phạm chính sách trong câu trả lời: "điện thoại", "số điện thoại", "sđt", "địa chỉ", "liên hệ", "shipper", "zalo", "facebook", "chuyển khoản", "số tài khoản", email hay link ngoài. Thay "shipper" bằng "đơn vị vận chuyển", thay "liên hệ" bằng "nhắn lại cho shop tại đây".',
    '- Nếu khách hỏi xin SĐT, địa chỉ, Zalo hoặc mua ngoài sàn: từ chối lịch sự và hướng dẫn trao đổi/đặt hàng ngay trên TikTok Shop.',
    '- Nếu không chắc chắn về giá, tồn kho cụ thể, hoặc khách yêu cầu khiếu nại/hoàn tiền/gặp nhân viên: đặt shouldHandoff = true.',
    '- Không sử dụng markdown phức tạp (không dùng **bold**, # heading) vì khung chat TikTok hiển thị văn bản thuần.'
  );

  return parts.join('\n');
}

/**
 * Masks sensitive customer PII (phone numbers, emails, long IDs) before sending to external AI.
 * @param {string} text
 * @returns {string}
 */
export function maskSensitivePii(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/(?:\+84|0)(?:3|5|7|8|9)\d{8}\b/g, '[SĐT]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
    .replace(/\b\d{12}\b/g, '[CCCD]')
    .replace(/(?:địa chỉ\s*[:\-]\s*[^\n]+)/gi, 'Địa chỉ: [ĐÃ ẨN]')
    .replace(/\b(?:số\s+\d+[a-zA-Z0-9\/]*\s+(?:đường|phố|ngõ|hẻm)[^,\n]*|(?:phường|p\.|xã|quận|q\.|huyện|thị xã)\s+[A-ZÀ-Ỹa-zà-ỹ0-9\s]+)/gi, '[ĐỊA CHỈ]');
}

/**
 * Builds user prompt combining product/order context and conversation history.
 * @param {object} context
 * @returns {string}
 */
export function buildConversationPrompt({
  customerName = 'Khách hàng',
  messages = [],
  productContext = '',
  orderContext = '',
}) {
  const sections = [`Khách hàng: ${customerName === 'Khách hàng' ? 'Khách hàng' : 'Khách'}`];

  if (productContext && productContext.trim()) {
    sections.push('', '=== SẢN PHẨM KHÁCH ĐANG HỎI / XEM ===', maskSensitivePii(productContext.trim()));
  }

  if (orderContext && orderContext.trim()) {
    sections.push('', '=== THÔNG TIN ĐƠN HÀNG HIỂN THỊ ===', maskSensitivePii(orderContext.trim()));
  }

  sections.push('', '=== LỊCH SỬ HỘI THOẠI GẦN ĐÂY ===');
  const recent = messages.slice(-20);
  for (const msg of recent) {
    const roleLabel = msg.sender === 'shop' ? 'Shop' : 'Khách';
    sections.push(`${roleLabel}: ${maskSensitivePii(msg.text || '[Đính kèm ảnh/media]')}`);
  }

  sections.push(
    '',
    'Hãy phân tích tin nhắn cuối cùng của Khách và tạo câu trả lời phù hợp nhất (hoặc yêu cầu chuyển nhân viên nếu cần).'
  );

  return sections.join('\n');
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Fetches an image URL and converts it into a Gemini inlineData part (max 2MB, 5s timeout).
 * Returns null gracefully on CORS/network failures.
 */
export async function fetchImageAsInlineData(url, fetchImpl = fetch) {
  if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  try {
    const opts = typeof AbortSignal?.timeout === 'function' ? { signal: AbortSignal.timeout(2000) } : {};
    const res = await fetchImpl(url, opts);
    if (!res.ok) return null;
    const contentType = (res.headers?.get?.('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) return null;
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0 || buf.byteLength > 2 * 1024 * 1024) return null;
    return {
      inlineData: {
        mimeType: contentType,
        data: uint8ToBase64(new Uint8Array(buf)),
      },
    };
  } catch {
    return null;
  }
}

/**
 * Calls Google Gemini generateContent REST API.
 * @param {object} params
 * @param {string} params.apiKey
 * @param {string} params.model
 * @param {object} params.settings
 * @param {object} params.conversation
 * @param {typeof fetch} [params.fetchImpl]
 * @returns {Promise<{ shouldHandoff: boolean, handoffReason: string, confidence: string, reply: string }>}
 */
export async function generateGeminiReply({
  apiKey,
  model = 'gemini-3.8-flash',
  settings,
  conversation,
  learnedExamples = [],
  kbChunks = [],
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chưa cấu hình Gemini API Key.');
  }

  const userParts = [{ text: buildConversationPrompt(conversation) }];
  const imageUrls = Array.isArray(conversation?.imageUrls) ? conversation.imageUrls.slice(-2) : [];
  if (imageUrls.length > 0 && typeof btoa === 'function') {
    const imageParts = await Promise.all(
      imageUrls.map((u) => fetchImageAsInlineData(u, fetchImpl))
    );
    for (const part of imageParts) {
      if (part) userParts.push(part);
    }
  }

  const body = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction(settings, learnedExamples, kbChunks) }],
    },
    contents: [
      {
        role: 'user',
        parts: userParts,
      },
    ],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  const requestOpts = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify(body),
  };

  const { response } = await postWithModelFallback(model, requestOpts, {
    apiKey: apiKey.trim(),
    fetchImpl,
    sleepImpl,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 220)}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini không trả về nội dung (có thể bị bộ lọc an toàn chặn).');
  }

  const cleanedJson = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    throw new Error(`Không parse được JSON từ Gemini: ${rawText.slice(0, 120)}`);
  }

  return {
    shouldHandoff: Boolean(parsed.shouldHandoff),
    handoffReason: String(parsed.handoffReason || ''),
    confidence: String(parsed.confidence || 'medium'),
    reply: String(parsed.reply || '').trim(),
  };
}

/**
 * Tests the Gemini API key and model with a tiny request.
 * @param {string} apiKey
 * @param {string} model
 * @param {typeof fetch} [fetchImpl]
 */
export async function testGeminiConnection(
  apiKey,
  model = 'gemini-3.8-flash',
  fetchImpl = fetch,
  sleepImpl = defaultSleep
) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key.');
  }

  const requestOpts = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Trả lời ngắn: OK' }] }],
      generationConfig: { maxOutputTokens: 16 },
    }),
  };

  const { response, usedModel, availableModels } = await postWithModelFallback(model, requestOpts, {
    apiKey: apiKey.trim(),
    fetchImpl,
    sleepImpl,
    timeoutMs: 10000,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Kết nối thất bại (${response.status}): ${errText.slice(0, 200)}`);
  }

  const finalModels =
    availableModels.length > 0 ? availableModels : await listGeminiModels(apiKey.trim(), fetchImpl);

  return { ok: true, model: usedModel, availableModels: finalModels };
}
