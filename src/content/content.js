/**
 * Content Script for TikTok Shop Seller Center.
 * Coordinates DOM observation, unread conversation scanning, auto-send/copilot, and floating UI.
 */
(function () {
  const ns = window.__AUTOTIK__;
  if (!ns || !ns.domAdapter) return;

  const { domAdapter } = ns;
  const SETTINGS_KEY = 'autotik_settings';
  const SELECTORS_KEY = 'autotik_custom_selectors';

  let settings = {
    enabled: false,
    mode: 'copilot',
    autoScanUnread: true,
    onlyReplyUnreplied: true,
    learnUserStyle: true,
    scanIntervalMs: 4000,
    minDelayMs: 1800,
    maxDelayMs: 3800,
  };

  let isProcessing = false;
  let scanTimer = null;
  let toastTimer = null;
  let lastLearnedSignature = '';
  let pendingCopilotDraft = null;
  const sessionSkippedUnread = new Set();

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function randomDelay(min, max) {
    const low = Math.max(500, Number(min) || 1500);
    const high = Math.max(low, Number(max) || 3500);
    return Math.floor(Math.random() * (high - low + 1)) + low;
  }

  function showToast(message, isHandoff = false) {
    let toast = document.getElementById('autotik-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'autotik-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle('is-handoff', Boolean(isHandoff));
    toast.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.style.display = 'none';
    }, 5000);
  }

  function isContextInvalidatedError(err) {
    return String(err?.message || err || '').includes('Extension context invalidated');
  }

  function handleInvalidatedContext() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    showToast('🔄 Extension AutoTik vừa được cập nhật/reload. Hãy bấm F5 tải lại trang này!', true);
  }

  function renderFloatingWidget() {
    let widget = document.getElementById('autotik-floating-widget');
    if (!widget) {
      widget = document.createElement('div');
      widget.id = 'autotik-floating-widget';
      widget.innerHTML = `
        <span class="autotik-dot" title="Trạng thái AutoTik"></span>
        <span style="font-weight:700;letter-spacing:0.2px;">AutoTik</span>
        <span id="autotik-mode-badge">Copilot</span>
        <button id="autotik-toggle-btn" class="autotik-btn" type="button">Đang tắt</button>
        <button id="autotik-panel-btn" class="autotik-btn" type="button">Mở Panel</button>
      `;
      document.body.appendChild(widget);

      widget.querySelector('#autotik-toggle-btn').addEventListener('click', async () => {
        try {
          const nextEnabled = !settings.enabled;
          const data = await chrome.storage.local.get(SETTINGS_KEY);
          const current = data[SETTINGS_KEY] || {};
          await chrome.storage.local.set({
            [SETTINGS_KEY]: { ...current, enabled: nextEnabled },
          });
        } catch (err) {
          if (isContextInvalidatedError(err)) handleInvalidatedContext();
        }
      });

      widget.querySelector('#autotik-panel-btn').addEventListener('click', () => {
        try {
          chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL' }).catch((err) => {
            if (isContextInvalidatedError(err)) handleInvalidatedContext();
          });
        } catch (err) {
          if (isContextInvalidatedError(err)) handleInvalidatedContext();
        }
      });
    }

    widget.classList.toggle('is-enabled', Boolean(settings.enabled));
    const toggleBtn = widget.querySelector('#autotik-toggle-btn');
    const modeBadge = widget.querySelector('#autotik-mode-badge');
    if (toggleBtn) {
      toggleBtn.textContent = settings.enabled ? 'Đang BẬT' : 'Đang TẮT';
    }
    if (modeBadge) {
      modeBadge.textContent = settings.mode === 'auto' ? 'Auto-send' : 'Copilot';
    }
  }

  async function processActiveThread(force = false) {
    const conv = domAdapter.getActiveConversation();
    if (!conv) return false;

    // Auto-learn staff reply style from open conversations
    if (settings.learnUserStyle !== false && conv.messages.length >= 2) {
      const sig = `${conv.conversationId}:${conv.messages.length}`;
      if (sig !== lastLearnedSignature) {
        lastLearnedSignature = sig;
        chrome.runtime
          .sendMessage({ type: 'LEARN_STYLE', payload: { messages: conv.messages } })
          .catch(() => { });
      }
    }

    if (!conv.lastSenderIsCustomer) {
      return false;
    }

    if (!force && settings.onlyReplyUnreplied !== false && !conv.isUnreplied) {
      return false;
    }

    const res = await chrome.runtime.sendMessage({
      type: 'PROCESS_CONVERSATION',
      payload: {
        conversationId: conv.conversationId,
        customerName: conv.customerName,
        messages: conv.messages,
        lastCustomerMessage: conv.lastCustomerMessage,
        hasMediaOnly: conv.hasMediaOnly,
        hasTrailingMedia: conv.hasTrailingMedia,
        imageUrls: conv.imageUrls || [],
        isUnreplied: conv.isUnreplied,
        force,
        productContext: conv.productContext,
        orderContext: conv.orderContext,
      },
    });

    if (!res || res.action === 'skip') {
      return false;
    }

    if (res.action === 'handoff') {
      sessionSkippedUnread.add(conv.conversationId);
      showToast(`⚠️ Cần nhân viên (${conv.customerName}): ${res.reason}`, true);
      return true;
    }

    if (res.action === 'error') {
      showToast(`❌ Lỗi AutoTik: ${res.error}`, true);
      return false;
    }

    if (res.action === 'reply' && res.replyText) {
      if (settings.mode === 'auto') {
        const delay = randomDelay(settings.minDelayMs, settings.maxDelayMs);
        showToast(`⏳ Đang soạn trả lời ${conv.customerName} (${res.source})...`);
        await sleep(delay);

        // Re-check enabled state & active conversation after delay (prevents sending to wrong customer)
        if (!settings.enabled) return false;
        const currentConv = domAdapter.getActiveConversation();
        if (!currentConv || currentConv.conversationId !== conv.conversationId) {
          showToast(`⏭️ Đã chuyển sang hội thoại khác, hủy gửi nhầm cho ${conv.customerName}.`);
          return false;
        }
        if (domAdapter.getChatInputValue().trim().length > 0) {
          showToast(`⏭️ Ô chat đang có nội dung nháp, không ghi đè.`);
          return false;
        }

        const fillRes = domAdapter.fillChatInput(res.replyText);
        if (!fillRes.ok) {
          showToast(`❌ ${fillRes.error}`, true);
          return false;
        }
        await sleep(350);
        const sendRes = domAdapter.clickSendButton();
        if (!sendRes.ok) {
          showToast(`❌ ${sendRes.error}`, true);
          return false;
        }

        // Confirm send success so service worker marks processed & logs
        await chrome.runtime
          .sendMessage({
            type: 'CONFIRM_REPLY_SENT',
            payload: {
              conversationId: res.conversationId,
              messageHash: res.messageHash,
              logEntry: res.logEntry,
            },
          })
          .catch(() => { });

        let starNote = '';
        if (res.shouldStar) {
          await sleep(300);
          const starRes = domAdapter.starActiveConversation();
          if (starRes.ok) {
            starNote = starRes.alreadyStarred ? ' (đã có sao)' : ' ⭐ Đã gắn sao';
          }
        }
        showToast(`✅ Đã tự động trả lời ${conv.customerName} (${res.source})${starNote}`);
        return true;
      } else {
        // Copilot mode: don't overwrite if staff is already typing
        if (domAdapter.getChatInputValue().trim().length > 0) {
          return false;
        }
        const fillRes = domAdapter.fillChatInput(res.replyText);
        if (fillRes.ok) {
          pendingCopilotDraft = {
            conversationId: conv.conversationId,
            customerText: conv.lastCustomerMessage,
            suggestedText: res.replyText.trim(),
          };
          await chrome.runtime
            .sendMessage({
              type: 'CONFIRM_REPLY_SENT',
              payload: {
                conversationId: res.conversationId,
                messageHash: res.messageHash,
                logEntry: res.logEntry,
              },
            })
            .catch(() => { });
          if (res.shouldStar) {
            domAdapter.starActiveConversation();
          }
          showToast(`💡 Copilot đã điền gợi ý (${res.source}) cho ${conv.customerName}. Hãy kiểm tra và bấm Gửi!`);
        } else {
          showToast(`❌ ${fillRes.error}`, true);
        }
        return true;
      }
    }

    return false;
  }

  async function scanCycle(force = false) {
    if (isProcessing) return;
    if (!settings.enabled) {
      // Passive style learning even when AutoTik auto-reply is turned OFF
      if (settings.learnUserStyle !== false) {
        try {
          const conv = domAdapter.getActiveConversation();
          if (conv && conv.messages.length >= 2) {
            const sig = `${conv.conversationId}:${conv.messages.length}`;
            if (sig !== lastLearnedSignature) {
              lastLearnedSignature = sig;
              chrome.runtime
                .sendMessage({ type: 'LEARN_STYLE', payload: { messages: conv.messages } })
                .catch(() => { });
            }
          }
        } catch (err) {
          if (isContextInvalidatedError(err)) handleInvalidatedContext();
        }
      }
      return;
    }
    isProcessing = true;

    try {
      const handledActive = await processActiveThread(force);
      if (handledActive) {
        return;
      }

      if (settings.autoScanUnread && settings.mode === 'auto') {
        const unreadList = domAdapter.getUnreadConversations();
        const nextUnread = unreadList.find((u) => !sessionSkippedUnread.has(u.conversationId));
        if (nextUnread && nextUnread.element) {
          const prevSnap = domAdapter.getConversationSnapshot();
          nextUnread.element.click();
          const switched = await domAdapter.waitForConversationSwitch(prevSnap, 4500);
          if (switched) {
            await processActiveThread();
          }
        } else {
          // If current list has no pending items, check "Chưa trả lời" / "Chưa đọc" menu tabs
          domAdapter.switchToPendingMenuTabIfNeeded();
        }
      }
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (isContextInvalidatedError(err)) {
        handleInvalidatedContext();
      } else if (
        msg.includes('message channel closed') ||
        msg.includes('Receiving end does not exist')
      ) {
        console.debug('[AutoTik] Transient MV3 message channel closed, will retry next cycle.');
      } else {
        console.warn('[AutoTik] scanCycle error:', err);
      }
    } finally {
      isProcessing = false;
    }
  }

  function restartScanner() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    if (settings.enabled || settings.learnUserStyle !== false) {
      const interval = Math.max(2000, Number(settings.scanIntervalMs) || 4000);
      scanTimer = setInterval(scanCycle, interval);
    }
  }

  async function init() {
    try {
      const data = await chrome.storage.local.get([SETTINGS_KEY, SELECTORS_KEY]);
      if (data[SETTINGS_KEY]) {
        settings = { ...settings, ...data[SETTINGS_KEY] };
      }
      if (data[SELECTORS_KEY]) {
        domAdapter.setCustomSelectors(data[SELECTORS_KEY]);
      }

      renderFloatingWidget();
      restartScanner();

      // Track Copilot accept vs edit feedback when staff sends a message manually
      document.addEventListener(
        'click',
        (ev) => {
          if (!pendingCopilotDraft) return;
          const sendBtn = ev.target?.closest?.('button[data-testid="chat.chatroom.send_message_btn"], [data-testid="send-button"], button[class*="send" i]');
          if (!sendBtn) return;
          const currentDraft = domAdapter.getChatInputValue().trim();
          if (!currentDraft) return;
          const draft = pendingCopilotDraft;
          pendingCopilotDraft = null;
          const kind = currentDraft === draft.suggestedText ? 'accepted' : 'edited';
          chrome.runtime
            .sendMessage({
              type: 'COPILOT_FEEDBACK',
              payload: { kind, customerText: draft.customerText, editedText: currentDraft },
            })
            .catch(() => {});
        },
        true
      );

      chrome.storage.onChanged.addListener((changes, area) => {
        try {
          if (area !== 'local') return;
          if (changes[SETTINGS_KEY]) {
            settings = { ...settings, ...(changes[SETTINGS_KEY].newValue || {}) };
            renderFloatingWidget();
            restartScanner();
          }
          if (changes[SELECTORS_KEY]) {
            domAdapter.setCustomSelectors(changes[SELECTORS_KEY].newValue || null);
          }
        } catch (err) {
          if (isContextInvalidatedError(err)) handleInvalidatedContext();
        }
      });

      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        try {
          if (msg?.type === 'DIAGNOSE_SELECTORS') {
            sendResponse({ ok: true, report: domAdapter.diagnoseSelectors() });
            return true;
          }
          if (msg?.type === 'SCAN_NOW') {
            sessionSkippedUnread.clear();
            scanCycle(true).then(() => sendResponse({ ok: true }));
            return true;
          }
        } catch (err) {
          if (isContextInvalidatedError(err)) handleInvalidatedContext();
        }
        return false;
      });
    } catch (err) {
      if (isContextInvalidatedError(err)) {
        handleInvalidatedContext();
      } else {
        console.warn('[AutoTik] init error:', err);
      }
    }
  }

  init();
})();
