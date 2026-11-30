import {
  getSettings,
  getRules,
  getAllKbChunks,
  getHandoffs,
  getProcessedHashes,
  markMessageProcessed,
  appendLog,
  upsertHandoff,
} from '../shared/storage.js';
import {
  evaluateHandoff,
  matchRule,
  computeMessageHash,
} from '../shared/rules-engine.js';
import { searchKnowledgeBase } from '../shared/local-kb.js';
import {
  generateGeminiReply,
  testGeminiConnection,
} from '../shared/gemini-client.js';

chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel?.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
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

async function handleProcessConversation(payload) {
  const {
    conversationId,
    customerName = 'Khách hàng',
    messages = [],
    lastCustomerMessage = '',
    hasMediaOnly = false,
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

  const messageHash = computeMessageHash(
    `${conversationId}::${lastCustomerMessage || (hasMediaOnly ? '[MEDIA_ONLY]' : '')}`
  );

  const processed = await getProcessedHashes();
  if (processed[conversationId]?.hash === messageHash) {
    return { action: 'skip', reason: 'already_processed' };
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

  // 2. Check Rule-based matching
  const rules = await getRules();
  const ruleResult = matchRule(lastCustomerMessage, rules);
  if (ruleResult.matched) {
    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
        source: `Rule: ${ruleResult.rule.name}`,
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        replyText: ruleResult.reply,
      },
      settings.maxLogs
    );
    return {
      action: 'reply',
      source: 'rule',
      ruleName: ruleResult.rule.name,
      replyText: ruleResult.reply,
    };
  }

  // 2.5 Check Local Knowledge-Base Chatbot (Offline Docs)
  if (settings.useLocalKb !== false) {
    const kbChunks = await getAllKbChunks();
    const kbResult = searchKnowledgeBase(lastCustomerMessage, kbChunks, {
      productContext,
      minScore: settings.kbMinScore ?? 0.28,
    });
    if (kbResult.matched && kbResult.answer) {
      await markMessageProcessed(conversationId, messageHash);
      await appendLog(
        {
          type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
          source: `Tài liệu: ${kbResult.docName} (${kbResult.score})`,
          conversationId,
          customerName,
          customerMessage: lastCustomerMessage,
          replyText: kbResult.answer,
        },
        settings.maxLogs
      );
      return {
        action: 'reply',
        source: 'local_kb',
        docName: kbResult.docName,
        score: kbResult.score,
        replyText: kbResult.answer,
      };
    }
  }

  // 3. Fallback to Google Gemini API
  if (!settings.useGeminiFallback || !settings.geminiApiKey) {
    await markMessageProcessed(conversationId, messageHash);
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
    });

    if (aiResult.shouldHandoff || !aiResult.reply) {
      const reason = aiResult.handoffReason || 'Gemini AI đánh giá cần nhân viên hỗ trợ trực tiếp';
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

    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: settings.mode === 'auto' ? 'auto_reply' : 'copilot_suggest',
        source: `Gemini (${settings.geminiModel})`,
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        replyText: aiResult.reply,
      },
      settings.maxLogs
    );

    return {
      action: 'reply',
      source: 'gemini',
      confidence: aiResult.confidence,
      replyText: aiResult.reply,
    };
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
          sendResponse({ ok: true, model: res.model });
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
      default:
        sendResponse({ ok: false, error: 'Unknown message type' });
    }
  })();

  return true; // Keep message channel open for async response
});
