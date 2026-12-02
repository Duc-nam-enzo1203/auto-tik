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
  recordCopilotFeedback,
} from '../shared/storage.js';
import { computeMessageHash } from '../shared/rules-engine.js';
import { runConversationPipeline } from '../shared/pipeline.js';
import { extractStylePairs, mergeLearnedExamples } from '../shared/style-learner.js';
import { generateGeminiReply, testGeminiConnection } from '../shared/gemini-client.js';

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

async function handleProcessConversation(payload) {
  const {
    conversationId,
    customerName = 'Khách hàng',
    messages = [],
    lastCustomerMessage = '',
    hasMediaOnly = false,
    isUnreplied = false,
    force = false,
  } = payload || {};

  if (!conversationId) {
    return { action: 'skip', reason: 'missing_conversation_id' };
  }

  const settings = await getSettings();
  if (!settings.enabled) {
    return { action: 'skip', reason: 'disabled' };
  }

  await learnFromConversationMessages(messages).catch(() => {});

  if (!force && settings.onlyReplyUnreplied !== false && !isUnreplied) {
    return { action: 'skip', reason: 'not_unreplied' };
  }

  const messageHash = computeMessageHash(
    `${conversationId}::${messages.length}::${lastCustomerMessage || (hasMediaOnly ? '[MEDIA_ONLY]' : '')}`
  );

  const processed = await getProcessedHashes();
  if (!force && processed[conversationId]?.hash === messageHash) {
    return { action: 'skip', reason: 'already_processed' };
  }

  // Track if customer is clarifying/re-asking right after a bot reply
  if (
    /^(không|k\b|ko\b|ý mình|ý em|nhầm|không phải|k phải)/i.test((lastCustomerMessage || '').trim()) ||
    /(chứ không phải|chứ k phải|chứ ko phải)/i.test(lastCustomerMessage || '')
  ) {
    await recordCopilotFeedback('reasked').catch(() => {});
  }

  const [rules, kbChunks, learnedExamples] = await Promise.all([
    getRules(),
    getAllKbChunks(),
    settings.learnUserStyle !== false ? getLearnedExamples() : Promise.resolve([]),
  ]);

  const result = await runConversationPipeline({
    payload,
    settings,
    rules,
    kbChunks,
    learnedExamples,
    messageHash,
    generateAiReply: generateGeminiReply,
  });

  if (result.action === 'handoff') {
    await upsertHandoff({
      conversationId,
      customerName,
      lastMessage: lastCustomerMessage || '[Hình ảnh / Media]',
      reason: result.reason,
    });
    await markMessageProcessed(conversationId, messageHash);
    await appendLog(
      {
        type: 'handoff',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage || '[Hình ảnh / Media]',
        reason: result.reason,
      },
      settings.maxLogs
    );
    await refreshBadge();
  } else if (result.action === 'skip' && result.detail) {
    await appendLog(
      {
        type: 'skipped',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason: result.detail,
      },
      settings.maxLogs
    );
  } else if (result.action === 'error') {
    await appendLog(
      {
        type: 'error',
        conversationId,
        customerName,
        customerMessage: lastCustomerMessage,
        reason: result.error || 'Lỗi gọi Gemini API',
      },
      settings.maxLogs
    );
  }

  return result;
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
        case 'COPILOT_FEEDBACK': {
          const { kind, customerText, editedText } = message.payload || {};
          await recordCopilotFeedback(kind);
          if (kind === 'edited' && customerText && editedText) {
            const existing = await getLearnedExamples();
            const merged = mergeLearnedExamples(
              existing,
              [{ customer: customerText, shop: editedText }],
              60
            );
            await saveLearnedExamples(merged);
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

  return true;
});
