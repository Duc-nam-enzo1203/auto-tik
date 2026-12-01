import {
  getSettings,
  getRules,
  getAllKbChunks,
  getHandoffs,
  getProcessedHashes,
  markMessageProcessed,
  appendLog,
  upsertHandoff,
  getLogs,
  getLearnedExamples,
  saveLearnedExamples,
} from '../shared/storage.js';
import {
  evaluateHandoff,
  matchRule,
  computeMessageHash,
} from '../shared/rules-engine.js';
import { searchKnowledgeBase } from '../shared/local-kb.js';
import { adviseSize } from '../shared/size-advisor.js';
import { adviseOrderStatus } from '../shared/order-advisor.js';
import { enforceTikTokPolicy } from '../shared/policy-guard.js';
import {
  extractStylePairs,
  mergeLearnedExamples,
  findLearnedReply,
} from '../shared/style-learner.js';
import {
  generateGeminiReply,
  testGeminiConnection,
} from '../shared/gemini-client.js';

chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel?.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => { });
  }
  await refreshBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await refreshBadge();
});

async function refreshBadge() {
  try {
    const handoffs = await getHandoffs();
    const count = handoffs.length;
    await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    if (count > 0) {
      await chrome.action.setBadgeBackgroundColor({ color: '#FE2C55' });
    }
  } catch {
    // Ignore badge errors in restricted contexts
  }
}

export function evaluateExchangeFollowup(
  messages = [],
  lastCustomerMessage = '',
  hasMediaOnly = false,
  hasTrailingMedia = false
) {
  if (!Array.isArray(messages) || messages.length < 2) return null;

  const normMsg = (lastCustomerMessage || '').toLowerCase().trim();
  // Never hijack shipping/delivery/timing questions as size-exchange photo replies
  if (/(chưa tới|chưa nhận|giao hàng|ship|hôm rồi|ngày rồi|lâu quá|bao lâu|bao giờ|khi nào|mấy ngày|hoàn|hủy|huỷ)/i.test(normMsg)) {
    return null;
  }

  // Only inspect the most recent 4 messages before the current customer turn
  const startIdx = Math.max(0, messages.length - 5);
  let lastAskPhotoIdx = -1;
  let askedWhichSize = false;

  for (let i = messages.length - 2; i >= startIdx; i--) {
    const m = messages[i];
    if (m.sender !== 'shop') continue;
    const t = (m.text || '').toLowerCase();
    // If exchange was already confirmed, stop looking further back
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

async function learnFromConversationMessages(messages = []) {
  if (!Array.isArray(messages) || messages.length < 2) return;
  const settings = await getSettings();
  if (settings.learnUserStyle === false) return;

  const logs = await getLogs();
  const botReplies = new Set(logs.map((l) => (l.replyText || '').trim()).filter(Boolean));
  const pairs = extractStylePairs(messages, botReplies);
  if (pairs.length === 0) return;

  const existing = await getLearnedExamples();
  const merged = mergeLearnedExamples(existing, pairs, 60);
  if (merged.length !== existing.length || pairs.some((p, idx) => merged[idx]?.shop === p.shop)) {
    await saveLearnedExamples(merged);
  }
}

function buildSafeReplyResponse(res, customerMessage) {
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

async function handleProcessConversation(payload) {
  const {
    conversationId,
    customerName = 'Khách hàng',
    messages = [],
    lastCustomerMessage = '',
    hasMediaOnly = false,
    hasTrailingMedia = false,
    isUnreplied = false,
    force = false,
    productContext = '',
    orderContext = '',
  } = payload || {};

  if (!conversationId) {
    return { action: 'skip', reason: 'missing_conversation_id' };
  }

  const settings = await getSettings();
  if (!settings.enabled) {
    return { action: 'skip', reason: 'disabled' };
  }

  await learnFromConversationMessages(messages).catch(() => {});

  if (settings.onlyReplyUnreplied !== false && !isUnreplied) {
    return { action: 'skip', reason: 'not_unreplied' };
  }

  const messageHash = computeMessageHash(
    `${conversationId}::${messages.length}::${lastCustomerMessage || (hasMediaOnly ? '[MEDIA_ONLY]' : '')}`
  );

  const processed = await getProcessedHashes();
  if (!force && processed[conversationId]?.hash === messageHash) {
    return { action: 'skip', reason: 'already_processed' };
  }

  // 0. Check size-exchange follow-up (Item 7 in documents.md: customer sends tag photo / "Đây ạ")
  const exchangeFollowup = evaluateExchangeFollowup(
    messages,
    lastCustomerMessage,
    hasMediaOnly,
    hasTrailingMedia
  );
  if (exchangeFollowup) {
    return buildSafeReplyResponse({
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
    }, lastCustomerMessage || '[Hình ảnh / Media]');
  }

  // 1. Check static Human Handoff conditions
  const handoffCheck = evaluateHandoff({
    lastMessageText: lastCustomerMessage,
    hasMediaOnly,
    handoffKeywords: settings.handoffKeywords,
    handoffOnMediaOnly: settings.handoffOnMediaOnly,
  });

  if (handoffCheck.shouldHandoff) {
    await upsertHandoff({
      conversationId,
      customerName,
      lastMessage: lastCustomerMessage || '[Hình ảnh / Media]',
      reason: handoffCheck.reason,
    });
    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: 'handoff',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage || '[Hình ảnh / Media]',
        reason: handoffCheck.reason,
      },
      settings.maxLogs
    );
    await refreshBadge();
    return { action: 'handoff', reason: handoffCheck.reason };
  }

  // 1.2 Context-aware handoff: logistics ticket already exists + customer reports delivery delay
  const hasLogisticsTicket = messages
    .slice(0, -1)
    .some((m) => /(phiếu dịch vụ|kho vận|j&t|ghn|ghtk|spx)/i.test(m.text || ''));
  if (
    hasLogisticsTicket &&
    /(chưa tới|chưa nhận|hôm rồi|ngày rồi|lâu quá|giao chậm|ship chậm|vẫn chưa)/i.test(lastCustomerMessage)
  ) {
    const reason = 'Khách phản ánh đơn giao chậm sau khi đã tạo phiếu kho vận (cần nhân viên kiểm tra vận đơn)';
    await upsertHandoff({
      conversationId,
      customerName,
      lastMessage: lastCustomerMessage,
      reason,
    });
    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: 'handoff',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason,
      },
      settings.maxLogs
    );
    await refreshBadge();
    return { action: 'handoff', reason };
  }

  // 1.3 Context-aware handoff: customer reports missing items / combo quantity mismatch
  if (
    /(combo|bộ|cái|chiếc|đơn).*(nhận được|chỉ có|có mỗi|thiếu)\s*\d+|(nhận được|chỉ có|có mỗi|thiếu)\s*\d+\s*(bộ|cái|chiếc)|thiếu hàng|giao thiếu/i.test(
      lastCustomerMessage
    )
  ) {
    const reason = 'Khách báo nhận thiếu hàng / thiếu số lượng combo (cần nhân viên kiểm tra đóng gói)';
    await upsertHandoff({
      conversationId,
      customerName,
      lastMessage: lastCustomerMessage,
      reason,
    });
    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: 'handoff',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason,
      },
      settings.maxLogs
    );
    await refreshBadge();
    return { action: 'handoff', reason };
  }

  // 1.5 Check Dream Tears Size Advisor (from document/images size charts)
  const sizeAdvice = adviseSize(lastCustomerMessage, productContext);
  if (sizeAdvice.matched && sizeAdvice.reply) {
    return buildSafeReplyResponse({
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
    }, lastCustomerMessage);
  }

  // 1.8 Check Order Status Advisor (e.g., "Tôi cần nó sớm hơn" -> inspect Đang chờ lấy hàng / Đang trung chuyển / Đã giao hàng)
  const orderAdvice = adviseOrderStatus({
    lastCustomerMessage,
    messages,
    orderContext,
  });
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

  // 2. Check Rule-based matching (on lastCustomerMessage, plus multi-turn KOC context fallback)
  const rules = await getRules();
  let ruleResult = matchRule(lastCustomerMessage, rules);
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
    return buildSafeReplyResponse({
      action: 'reply',
      source: 'rule',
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
    }, lastCustomerMessage);
  }

  // 2.5 Check Local Knowledge-Base Chatbot
  // Skip fuzzy KB if customer is clarifying/correcting ("không", "chứ k phải", "ý mình là")
  // and raise threshold when Gemini AI is active so AI can think over full context.
  const isClarification =
    /^(không|k\b|ko\b|ý mình|ý em|nhầm|không phải|k phải)/i.test((lastCustomerMessage || '').trim()) ||
    /(chứ không phải|chứ k phải|chứ ko phải)/i.test(lastCustomerMessage || '');

  const kbChunks = await getAllKbChunks();
  const hasGemini = Boolean(settings.useGeminiFallback && settings.geminiApiKey);
  if (settings.useLocalKb !== false && !isClarification) {
    const minKbScore = hasGemini ? Math.max(settings.kbMinScore ?? 0.45, 0.85) : (settings.kbMinScore ?? 0.45);
    const kbResult = searchKnowledgeBase(lastCustomerMessage, kbChunks, {
      productContext,
      minScore: minKbScore,
    });
    if (kbResult.matched && kbResult.answer) {
      return buildSafeReplyResponse({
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
      }, lastCustomerMessage);
    }
  }

  // 2.8 Check Learned User Style replies (skip on clarifications; require >= 0.85 when Gemini is active)
  const learnedExamples = settings.learnUserStyle !== false ? await getLearnedExamples() : [];
  if (learnedExamples.length > 0 && !isClarification) {
    const minLearnedScore = hasGemini ? 0.85 : 0.72;
    const learnedMatch = findLearnedReply(lastCustomerMessage, learnedExamples, minLearnedScore);
    if (learnedMatch.matched && learnedMatch.answer) {
      return buildSafeReplyResponse({
        action: 'reply',
        source: 'learned_style',
        score: learnedMatch.score,
        replyText: learnedMatch.answer,
        conversationId,
        messageHash,
        logEntry: {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Phong cách đã học (${learnedMatch.score})`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText: learnedMatch.answer,
        },
      }, lastCustomerMessage);
    }
  }

  // 3. Fallback to Google Gemini API
  if (!settings.useGeminiFallback || !settings.geminiApiKey) {
    await appendLog(
      {
        type: 'skipped',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason: settings.geminiApiKey
          ? 'Không khớp Rule và đã tắt Gemini fallback'
          : 'Không khớp Rule và chưa nhập Gemini API Key',
      },
      settings.maxLogs
    );
    return { action: 'skip', reason: 'no_rule_and_no_ai' };
  }

  try {
    const aiResult = await generateGeminiReply({
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel,
      settings,
      conversation: {
        customerName,
        messages,
        productContext,
        orderContext,
      },
      learnedExamples,
      kbChunks,
    });

    if (aiResult.shouldHandoff || !aiResult.reply || aiResult.confidence === 'low') {
      const reason =
        aiResult.handoffReason ||
        (aiResult.confidence === 'low'
          ? 'Gemini AI đánh giá độ tự tin thấp, cần nhân viên hỗ trợ trực tiếp'
          : 'Gemini AI đánh giá cần nhân viên hỗ trợ trực tiếp');
      await upsertHandoff({
        conversationId,
        customerName,
        lastMessage: lastCustomerMessage,
        reason,
      });
      await markMessageProcessed(conversationId, messageHash);
      await appendLog(
        {
          type: 'handoff',
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          reason,
        },
        settings.maxLogs
      );
      await refreshBadge();
      return { action: 'handoff', reason };
    }

    return buildSafeReplyResponse({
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
    }, lastCustomerMessage);
  } catch (err) {
    await appendLog(
      {
        type: 'error',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason: err.message || 'Lỗi gọi Gemini API',
      },
      settings.maxLogs
    );
    return { action: 'error', error: err.message };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'OPEN_SIDEPANEL': {
          if (chrome.sidePanel?.open && sender.tab?.windowId) {
            await chrome.sidePanel.open({ windowId: sender.tab.windowId });
          }
          sendResponse({ ok: true });
          break;
        }
        case 'PROCESS_CONVERSATION': {
          const result = await handleProcessConversation(message.payload);
          sendResponse(result);
          break;
        }
        case 'TEST_GEMINI': {
          try {
            const res = await testGeminiConnection(message.payload?.apiKey, message.payload?.model);
            sendResponse({
              ok: true,
              model: res.model,
              availableModels: res.availableModels || [],
            });
          } catch (err) {
            sendResponse({ ok: false, error: err.message });
          }
          break;
        }
        case 'LOG_EVENT': {
          const settings = await getSettings();
          await appendLog(message.payload || {}, settings.maxLogs);
          sendResponse({ ok: true });
          break;
        }
        case 'REFRESH_BADGE': {
          await refreshBadge();
          sendResponse({ ok: true });
          break;
        }
        case 'LEARN_STYLE': {
          await learnFromConversationMessages(message.payload?.messages || []);
          sendResponse({ ok: true });
          break;
        }
        case 'CONFIRM_REPLY_SENT': {
          const { conversationId, messageHash, logEntry } = message.payload || {};
          if (conversationId && messageHash) {
            await markMessageProcessed(conversationId, messageHash);
          }
          if (logEntry) {
            const settings = await getSettings();
            await appendLog(logEntry, settings.maxLogs);
          }
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      try {
        sendResponse({ ok: false, action: 'error', error: err?.message || 'Service worker error' });
      } catch {
        // Channel already closed
      }
    }
  })();

  return true; // Keep message channel open for async response
});
