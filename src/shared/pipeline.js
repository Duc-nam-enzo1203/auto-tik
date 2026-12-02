/**
 * Shared Pure Decision Pipeline for AutoTik.
 * Used identically by both background/service-worker.js and tests/eval-harness.mjs
 * so test results always match production behavior.
 */

import { evaluateHandoff, matchRule } from './rules-engine.js';
import { searchKnowledgeBase } from './local-kb.js';
import { adviseSize } from './size-advisor.js';
import { adviseOrderStatus } from './order-advisor.js';
import { enforceTikTokPolicy } from './policy-guard.js';

export function evaluateExchangeFollowup(
  messages = [],
  lastCustomerMessage = '',
  hasMediaOnly = false,
  hasTrailingMedia = false
) {
  if (!Array.isArray(messages) || messages.length < 2) return null;

  const normMsg = (lastCustomerMessage || '').toLowerCase().trim();
  if (/(chưa tới|chưa nhận|giao hàng|ship|hôm rồi|ngày rồi|lâu quá|bao lâu|bao giờ|khi nào|mấy ngày|hoàn|hủy|huỷ)/i.test(normMsg)) {
    return null;
  }

  const startIdx = Math.max(0, messages.length - 5);
  let lastAskPhotoIdx = -1;
  let askedWhichSize = false;

  for (let i = messages.length - 2; i >= startIdx; i--) {
    const m = messages[i];
    if (m.sender !== 'shop') continue;
    const t = (m.text || '').toLowerCase();
    if (t.includes('đổi size thành công') || t.includes('ghi nhận thông tin đơn đổi')) {
      break;
    }
    if (lastAskPhotoIdx === -1 && (t.includes('tem mác') || t.includes('nguyên tem') || t.includes('xin ảnh'))) {
      lastAskPhotoIdx = i;
    }
    if (t.includes('đổi size gì') || t.includes('đổi sang size')) {
      askedWhichSize = true;
    }
  }

  if (lastAskPhotoIdx === -1 && !askedWhichSize) return null;

  const isShortAck = /^(đây|đây ạ|đây shop|gửi shop|em gửi|mình gửi|ảnh đây|ok|dạ|vâng)\b/i.test(normMsg);
  const isShortPhotoMessage = hasMediaOnly || (hasTrailingMedia && normMsg.length <= 35);
  const mentionsTargetSize = /\b(?:size\s*)?(s|m|l|xl|2xl|xxl)\b/i.test(normMsg);

  if (askedWhichSize && mentionsTargetSize) {
    return {
      source: 'Policy: Xác nhận đổi size',
      replyText:
        'Dạ, shop đã hỗ trợ đổi size thành công cho mình rồi ạ, hiện tại bộ phận xử lý đổi trả của shop đang hơi quá tải do lượng đơn tăng cao nên thời gian kiểm tra và xử lý có thể chậm hơn bình thường một chút ạ. Mong bạn thông cảm và chờ shop thêm nhé. Mình vui lòng đợi đơn hàng mới ship giao và đổi trả nhận sản phẩm size mới lại và không cần thao tác hoàn hàng, lưu ý chính sách đổi trả bên shop không nhận hỗ trợ phí vận chuyển nha ạ.',
    };
  }

  if (lastAskPhotoIdx >= 0 && isShortPhotoMessage) {
    if (mentionsTargetSize) {
      return {
        source: 'Policy: Xác nhận đổi size',
        replyText:
          'Dạ, shop đã hỗ trợ đổi size thành công cho mình rồi ạ, hiện tại bộ phận xử lý đổi trả của shop đang hơi quá tải do lượng đơn tăng cao nên thời gian kiểm tra và xử lý có thể chậm hơn bình thường một chút ạ. Mong bạn thông cảm và chờ shop thêm nhé. Mình vui lòng đợi đơn hàng mới ship giao và đổi trả nhận sản phẩm size mới lại và không cần thao tác hoàn hàng, lưu ý chính sách đổi trả bên shop không nhận hỗ trợ phí vận chuyển nha ạ.',
      };
    }
    return {
      source: 'Policy: Hỏi size cần đổi',
      replyText: 'Dạ shop đã nhận được ảnh rồi ạ. Bạn muốn đổi sang size gì để shop hỗ trợ mình nhé ạ?',
    };
  }

  if (lastAskPhotoIdx >= 0 && !isShortPhotoMessage && isShortAck) {
    return {
      source: 'Policy: Nhắc gửi ảnh tem mác',
      replyText:
        'Dạ hiện shop chưa thấy hình ảnh gửi kèm ạ. Mình vui lòng gửi giúp shop ảnh sản phẩm còn nguyên tem mác để shop kiểm tra và hỗ trợ đổi size cho mình nhé ạ!',
    };
  }

  return null;
}

export function buildSafeReplyResponse(res, customerMessage) {
  const policyCheck = enforceTikTokPolicy(res.replyText);
  const safeText = policyCheck.replyText;
  const source =
    policyCheck.reasons.length > 0
      ? `${res.logEntry?.source || res.source} [Đã lọc chính sách TikTok]`
      : res.logEntry?.source || res.source;

  return {
    ...res,
    replyText: safeText,
    logEntry: {
      ...res.logEntry,
      source,
      customerMessage: customerMessage || res.logEntry?.customerMessage || '',
      replyText: safeText,
    },
  };
}

/**
 * Runs the full decision pipeline for a customer conversation.
 */
export async function runConversationPipeline({
  payload,
  settings,
  rules = [],
  kbChunks = [],
  learnedExamples = [],
  messageHash = '',
  generateAiReply = null,
}) {
  const {
    conversationId,
    customerName = 'Khách hàng',
    messages = [],
    lastCustomerMessage = '',
    hasMediaOnly = false,
    hasTrailingMedia = false,
    imageUrls = [],
    productContext = '',
    orderContext = '',
  } = payload || {};

  // 0. Size-exchange multi-turn follow-up
  const exchangeFollowup = evaluateExchangeFollowup(
    messages,
    lastCustomerMessage,
    hasMediaOnly,
    hasTrailingMedia
  );
  if (exchangeFollowup) {
    return buildSafeReplyResponse(
      {
        action: 'reply',
        source: 'rule',
        ruleName: exchangeFollowup.source,
        replyText: exchangeFollowup.replyText,
        shouldStar: exchangeFollowup.source === 'Policy: Xác nhận đổi size',
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: exchangeFollowup.source,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage || '[Hình ảnh / Media]',
          replyText: exchangeFollowup.replyText,
        },
      },
      lastCustomerMessage || '[Hình ảnh / Media]'
    );
  }

  // 1. Static Human Handoff conditions
  const handoffCheck = evaluateHandoff({
    lastMessageText: lastCustomerMessage,
    hasMediaOnly,
    handoffKeywords: settings.handoffKeywords,
    handoffOnMediaOnly: settings.handoffOnMediaOnly,
  });
  if (handoffCheck.shouldHandoff) {
    return { action: 'handoff', reason: handoffCheck.reason };
  }

  // 1.2 Logistics ticket + delivery delay -> Handoff
  const hasLogisticsTicket = messages
    .slice(0, -1)
    .some((m) => /(phiếu dịch vụ|kho vận|j&t|ghn|ghtk|spx)/i.test(m.text || ''));
  if (
    hasLogisticsTicket &&
    /(chưa tới|chưa nhận|hôm rồi|ngày rồi|lâu quá|giao chậm|ship chậm|vẫn chưa)/i.test(lastCustomerMessage)
  ) {
    return {
      action: 'handoff',
      reason: 'Khách phản ánh đơn giao chậm sau khi đã tạo phiếu kho vận (cần nhân viên kiểm tra vận đơn)',
    };
  }

  // 1.3 Missing items / combo quantity mismatch -> Handoff
  if (
    /(combo|bộ|cái|chiếc|đơn).*(nhận được|chỉ có|có mỗi|thiếu)\s*\d+|(nhận được|chỉ có|có mỗi|thiếu)\s*\d+\s*(bộ|cái|chiếc)|thiếu hàng|giao thiếu/i.test(
      lastCustomerMessage
    )
  ) {
    return {
      action: 'handoff',
      reason: 'Khách báo nhận thiếu hàng / thiếu số lượng combo (cần nhân viên kiểm tra đóng gói)',
    };
  }

  // 1.5 Size Advisor
  const sizeAdvice = adviseSize(lastCustomerMessage, productContext);
  if (sizeAdvice.matched && sizeAdvice.reply) {
    return buildSafeReplyResponse(
      {
        action: 'reply',
        source: 'size_chart',
        chartName: sizeAdvice.chartName,
        replyText: sizeAdvice.reply,
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Bảng size: ${sizeAdvice.chartName}`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText: sizeAdvice.reply,
        },
      },
      lastCustomerMessage
    );
  }

  // 1.8 Order Status Advisor
  const orderAdvice = adviseOrderStatus({ lastCustomerMessage, messages, orderContext });
  if (orderAdvice.matched && orderAdvice.reply) {
    return buildSafeReplyResponse(
      {
        action: 'reply',
        source: 'order_status',
        replyText: orderAdvice.reply,
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Đơn hàng (${orderAdvice.status})`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText: orderAdvice.reply,
        },
      },
      lastCustomerMessage
    );
  }

  // 2. Rules Engine (+ multi-turn KOC context & negation guard for cancel/refund)
  let ruleResult = matchRule(lastCustomerMessage, rules);
  if (
    ruleResult.matched &&
    (ruleResult.rule.id === 'rule-cancel-order' || ruleResult.rule.id === 'rule-refund') &&
    /(?:không muốn|k muốn|ko muốn|chứ không phải|chứ k phải|chứ ko phải|không phải|đừng)\s+(?:hủy|huỷ|hoàn|trả)/i.test(
      lastCustomerMessage
    )
  ) {
    ruleResult = { matched: false };
  }
  if (!ruleResult.matched && Array.isArray(messages) && messages.length > 1) {
    const kocRule = rules.find((r) => r.id === 'rule-koc' && r.enabled !== false);
    const alreadySentKocReply = messages.some(
      (m) => m.sender === 'shop' && /duyệt KOC|mẫu miễn phí/i.test(m.text || '')
    );
    const customerMentionedKocEarlier = messages.some(
      (m) =>
        m.sender === 'customer' &&
        /\b(koc|kol|xin mẫu|booking|hợp tác.*review|kênh em|link kênh)\b/i.test(m.text || '')
    );
    if (kocRule && !alreadySentKocReply && customerMentionedKocEarlier) {
      ruleResult = { matched: true, rule: kocRule, reply: kocRule.reply };
    }
  }
  if (ruleResult.matched) {
    let replyText = ruleResult.reply;
    if (ruleResult.rule.id === 'rule-defect-wrong-item' && hasTrailingMedia) {
      replyText =
        'Dạ, shop rất xin lỗi mình vì sự cố hàng lỗi/gửi nhầm mẫu ạ! Shop đã nhận được hình ảnh mình gửi, trường hợp này mình muốn đổi về đúng sản phẩm như trên mẫu sẽ hoàn toàn KHÔNG mất phí đổi ạ. Nhân viên shop đang kiểm tra và hỗ trợ đổi miễn phí ngay cho mình nhé ạ!';
    }
    return buildSafeReplyResponse(
      {
        action: 'reply',
        source: 'rule',
        ruleId: ruleResult.rule.id,
        ruleName: ruleResult.rule.name,
        replyText,
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Rule: ${ruleResult.rule.name}`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText,
        },
      },
      lastCustomerMessage
    );
  }

  // 2.5 Local Knowledge-Base (skip on clarifications; require >= 0.88 when Gemini AI is active)
  const isClarification =
    /^(không|k\b|ko\b|ý mình|ý em|nhầm|không phải|k phải)/i.test((lastCustomerMessage || '').trim()) ||
    /(chứ không phải|chứ k phải|chứ ko phải)/i.test(lastCustomerMessage || '');

  const hasGemini = Boolean(settings.useGeminiFallback && settings.geminiApiKey);
  if (settings.useLocalKb !== false && !isClarification) {
    const minKbScore = hasGemini ? Math.max(settings.kbMinScore ?? 0.45, 0.88) : (settings.kbMinScore ?? 0.45);
    const kbResult = searchKnowledgeBase(lastCustomerMessage, kbChunks, {
      productContext,
      minScore: minKbScore,
    });
    if (kbResult.matched && kbResult.answer) {
      return buildSafeReplyResponse(
        {
          action: 'reply',
          source: 'local_kb',
          docName: kbResult.docName,
          score: kbResult.score,
          replyText: kbResult.answer,
          conversationId,
          messageHash,
          logEntry: {
            type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
            source: `Tài liệu: ${kbResult.docName} (${kbResult.score})`,
            conversationId,
            customerName,
            customerMessage: lastCustomerMessage,
            replyText: kbResult.answer,
          },
        },
        lastCustomerMessage
      );
    }
  }

  // Note: Learned examples are NO LONGER replayed verbatim offline (prevents cross-customer leaks).
  // They are used exclusively for style/tone guidance in Gemini AI.

  // 3. Google Gemini AI
  if (!hasGemini || typeof generateAiReply !== 'function') {
    return {
      action: 'skip',
      reason: 'no_rule_and_no_ai',
      detail: settings.geminiApiKey
        ? 'Không khớp Rule và đã tắt Gemini fallback'
        : 'Không khớp Rule và chưa nhập Gemini API Key',
    };
  }

  try {
    const aiResult = await generateAiReply({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      settings,
      conversation: { customerName, messages, productContext, orderContext, imageUrls },
      learnedExamples,
      kbChunks,
    });

    if (aiResult.shouldHandoff || !aiResult.reply || aiResult.confidence === 'low') {
      const reason =
        aiResult.handoffReason ||
        (aiResult.confidence === 'low'
          ? 'Gemini AI đánh giá độ tự tin thấp, cần nhân viên hỗ trợ trực tiếp'
          : 'Gemini AI đánh giá cần nhân viên hỗ trợ trực tiếp');
      return { action: 'handoff', reason };
    }

    return buildSafeReplyResponse(
      {
        action: 'reply',
        source: 'gemini',
        confidence: aiResult.confidence,
        replyText: aiResult.reply,
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Gemini (${settings.geminiModel})`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText: aiResult.reply,
        },
      },
      lastCustomerMessage
    );
  } catch (err) {
    return { action: 'error', error: err.message || 'Lỗi gọi Gemini API' };
  }
}
