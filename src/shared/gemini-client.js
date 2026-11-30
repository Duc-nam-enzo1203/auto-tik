/**
 * Google Gemini REST API client (v1beta generateContent).
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const FALLBACK_MODEL = 'gemini-3.8-flash-lite';

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postWithRetry(url, options, { fetchImpl = fetch, sleepImpl = defaultSleep, retries = 2 } = {}) {
  let lastResponse = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    lastResponse = await fetchImpl(url, options);
    if (lastResponse.ok) return lastResponse;
    if ((lastResponse.status === 503 || lastResponse.status === 429) && attempt < retries) {
      await sleepImpl(900 * (attempt + 1));
      continue;
    }
    return lastResponse;
  }
  return lastResponse;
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
export function buildSystemInstruction(settings) {
  const parts = [
    `Tên Shop: ${settings.shopName || 'Shop'}`,
    '',
    '=== HƯỚNG DẪN VAI TRÒ & GIỌNG ĐIỆU ===',
    settings.shopPrompt || '',
  ];

  if (settings.shopFaq && settings.shopFaq.trim()) {
    parts.push('', '=== THÔNG TIN & FAQ CỦA SHOP ===', settings.shopFaq.trim());
  }

  parts.push(
    '',
    '=== QUY TẮC BẮT BUỘC ===',
    '- Luôn trả về JSON đúng schema yêu cầu.',
    '- Nếu không chắc chắn về giá, tồn kho cụ thể, hoặc khách yêu cầu khiếu nại/hoàn tiền/gặp nhân viên: đặt shouldHandoff = true.',
    '- Không sử dụng markdown phức tạp (không dùng **bold**, # heading) vì khung chat TikTok hiển thị văn bản thuần.'
  );

  return parts.join('\n');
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
  const sections = [`Khách hàng: ${customerName}`];

  if (productContext && productContext.trim()) {
    sections.push('', '=== SẢN PHẨM KHÁCH ĐANG HỎI / XEM ===', productContext.trim());
  }

  if (orderContext && orderContext.trim()) {
    sections.push('', '=== THÔNG TIN ĐƠN HÀNG HIỂN THỊ ===', orderContext.trim());
  }

  sections.push('', '=== LỊCH SỬ HỘI THOẠI GẦN ĐÂY ===');
  const recent = messages.slice(-12);
  for (const msg of recent) {
    const roleLabel = msg.sender === 'shop' ? 'Shop' : 'Khách';
    sections.push(`${roleLabel}: ${msg.text || '[Đính kèm ảnh/media]'}`);
  }

  sections.push(
    '',
    'Hãy phân tích tin nhắn cuối cùng của Khách và tạo câu trả lời phù hợp nhất (hoặc yêu cầu chuyển nhân viên nếu cần).'
  );

  return sections.join('\n');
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
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chưa cấu hình Gemini API Key.');
  }

  const body = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction(settings) }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: buildConversationPrompt(conversation) }],
      },
    ],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 450,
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

  let url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  let response = await postWithRetry(url, requestOpts, { fetchImpl, sleepImpl, retries: 2 });

  // If primary model is overloaded (503), fallback to flash-lite automatically
  if (!response.ok && response.status === 503 && model !== FALLBACK_MODEL) {
    const fallbackUrl = `${GEMINI_API_BASE}/${encodeURIComponent(FALLBACK_MODEL)}:generateContent`;
    response = await postWithRetry(fallbackUrl, requestOpts, { fetchImpl, sleepImpl, retries: 1 });
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 220)}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini không trả về nội dung (có thể bị bộ lọc an toàn chặn).');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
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

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
  const response = await postWithRetry(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Trả lời ngắn: OK' }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    },
    { fetchImpl, sleepImpl, retries: 2 }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Kết nối thất bại (${response.status}): ${errText.slice(0, 200)}`);
  }

  return { ok: true, model };
}
