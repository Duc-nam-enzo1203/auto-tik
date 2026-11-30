/**
 * DOM Adapter for TikTok Shop Seller Center Chat UI.
 * Handles reading conversations, message history, product/order context,
 * and safely typing + sending replies in React-controlled inputs.
 */
(function () {
  const ns = (window.__AUTOTIK__ = window.__AUTOTIK__ || {});
  let activeSelectors = { ...ns.DEFAULT_SELECTORS };

  function setCustomSelectors(custom) {
    if (!custom || typeof custom !== 'object') {
      activeSelectors = { ...ns.DEFAULT_SELECTORS };
      return;
    }
    const merged = { ...ns.DEFAULT_SELECTORS };
    for (const [key, val] of Object.entries(custom)) {
      if (Array.isArray(val) && val.length > 0) {
        merged[key] = val;
      } else if (typeof val === 'string' && val.trim()) {
        merged[key] = val
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
    activeSelectors = merged;
  }

  function queryFirst(selectorList, root = document) {
    if (!root || !Array.isArray(selectorList)) return null;
    for (const sel of selectorList) {
      try {
        const el = root.querySelector(sel);
        if (el) return el;
      } catch {
        // Ignore invalid selector syntax
      }
    }
    return null;
  }

  function queryAll(selectorList, root = document) {
    if (!root || !Array.isArray(selectorList)) return [];
    for (const sel of selectorList) {
      try {
        const list = root.querySelectorAll(sel);
        if (list && list.length > 0) return Array.from(list);
      } catch {
        // Ignore invalid selector syntax
      }
    }
    return [];
  }

  function isBuyerMessage(msgEl) {
    const markers = activeSelectors.buyerMessageMarker || [];
    for (const sel of markers) {
      try {
        if (msgEl.matches(sel) || msgEl.querySelector(sel)) {
          return true;
        }
      } catch {
        // Ignore
      }
    }
    return false;
  }

  function isShopMessage(msgEl) {
    for (const sel of activeSelectors.shopMessageMarker) {
      try {
        if (msgEl.matches(sel) || msgEl.querySelector(sel)) {
          return true;
        }
      } catch {
        // Ignore
      }
    }
    // Layout fallback for obfuscated React classes (shop messages align right)
    try {
      const style = window.getComputedStyle(msgEl);
      if (style.alignSelf === 'flex-end' || style.justifyContent === 'flex-end') {
        return true;
      }
    } catch {
      // Ignore
    }
    return false;
  }

  function buildConversationId(customerName, el) {
    const dataId =
      el?.getAttribute('data-conversation-id') ||
      el?.getAttribute('data-id') ||
      el?.getAttribute('data-session-id');
    if (dataId) return dataId;
    const clean = (customerName || 'unknown').trim().toLowerCase().replace(/\s+/g, '_');
    return `conv_${clean}`;
  }

  function findUnrepliedConversationsByText() {
    const results = [];
    const seenRows = new Set();
    const candidates = document.querySelectorAll('span, div');

    for (const el of candidates) {
      if (el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      if (txt !== 'Chưa trả lời' && txt !== 'Unreplied') continue;

      // Walk up to find the clickable conversation row
      let row = el.parentElement;
      for (let depth = 0; depth < 6 && row; depth++) {
        const rect = row.getBoundingClientRect();
        // Conversation list sits to the right of the left filter sidebar
        if (rect.left >= 140 && rect.width >= 180 && rect.width <= 520 && rect.height >= 48 && rect.height <= 150) {
          break;
        }
        row = row.parentElement;
      }

      if (!row || seenRows.has(row)) continue;
      const rect = row.getBoundingClientRect();
      if (rect.width < 180 || rect.height < 48 || rect.left < 140) continue;

      seenRows.add(row);
      const lines = (row.innerText || '')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && l !== 'Chưa trả lời' && l !== 'Unreplied' && !/^\d{1,2}:\d{2}$/.test(l) && !/^\d+$/.test(l));

      const customerName = lines[0] || 'Khách hàng';
      const conversationId = buildConversationId(customerName, row);

      results.push({
        element: row,
        conversationId,
        customerName,
        unreadCount: 1,
      });
    }

    return results;
  }

  /**
   * Returns unread / unreplied conversation items from the conversation list.
   */
  function getUnreadConversations() {
    const items = queryAll(activeSelectors.conversationItem, document);
    const unread = [];

    for (const item of items) {
      const badgeEl = queryFirst(activeSelectors.unreadBadge, item);
      if (!badgeEl) continue;

      const style = window.getComputedStyle(badgeEl);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      const badgeText = (badgeEl.textContent || '').trim();
      const count = badgeText ? parseInt(badgeText, 10) : 1;
      if (Number.isNaN(count) || count <= 0) {
        if (!badgeEl.className.toLowerCase().includes('dot')) continue;
      }

      const nameEl = queryFirst(activeSelectors.conversationCustomerName, item);
      const customerName = (nameEl?.textContent || 'Khách hàng').trim();
      const conversationId = buildConversationId(customerName, item);

      unread.push({
        element: item,
        conversationId,
        customerName,
        unreadCount: Number.isNaN(count) ? 1 : count,
      });
    }

    if (unread.length > 0) {
      return unread;
    }

    // Fallback: locate conversation rows containing the "Chưa trả lời" badge
    return findUnrepliedConversationsByText();
  }

  /**
   * Reads the currently open chat thread, product card, and order card.
   */
  function getActiveConversation() {
    const headerNameEl = queryFirst(activeSelectors.activeChatCustomerName, document);
    const customerName = (headerNameEl?.textContent || 'Khách hàng').trim();

    const msgElements = queryAll(activeSelectors.messageItem, document);
    const messages = [];

    for (const el of msgElements) {
      const shop = isShopMessage(el);
      const buyer = isBuyerMessage(el);
      // Skip system notices (e.g., "Cuộc trò chuyện đã được chỉ định cho...") that have neither self nor other bubble
      if (!shop && !buyer && el.querySelector('.chatd-message--left') && !el.querySelector('.chatd-bubble--other')) {
        continue;
      }
      const sender = shop ? 'shop' : 'customer';
      const textEl = queryFirst(activeSelectors.messageText, el);
      const text = (textEl ? textEl.textContent : el.textContent || '').trim();
      const mediaEl = queryFirst(activeSelectors.messageMedia, el);
      const hasMedia = Boolean(mediaEl);

      if (!text && !hasMedia) continue;

      messages.push({
        sender,
        text,
        hasMedia,
      });
    }

    // Find last customer message
    let lastCustomerMessage = '';
    let hasMediaOnly = false;
    let lastSenderIsCustomer = false;

    if (messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      lastSenderIsCustomer = lastMsg.sender === 'customer';
      if (lastSenderIsCustomer) {
        lastCustomerMessage = lastMsg.text;
        hasMediaOnly = lastMsg.hasMedia && !lastMsg.text;
      }
    }

    // Collect product and order context visible on screen
    const productEls = queryAll(activeSelectors.productContext, document).slice(0, 3);
    const productContext = productEls
      .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n---\n')
      .slice(0, 1200);

    const orderEls = queryAll(activeSelectors.orderContext, document).slice(0, 2);
    const orderContext = orderEls
      .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n---\n')
      .slice(0, 1000);

    // Derive stable conversationId from URL or customerName
    const urlMatch = window.location.href.match(/(?:conversation_id|session_id|chat_id)=([^&]+)/i);
    const conversationId = urlMatch
      ? urlMatch[1]
      : buildConversationId(customerName, headerNameEl?.parentElement);

    return {
      conversationId,
      customerName,
      messages,
      lastSenderIsCustomer,
      lastCustomerMessage,
      hasMediaOnly,
      productContext,
      orderContext,
    };
  }

  /**
   * Fills text into React-controlled textarea or contenteditable input.
   */
  function fillChatInput(text) {
    const inputEl = queryFirst(activeSelectors.chatInput, document);
    if (!inputEl) {
      return { ok: false, error: 'Không tìm thấy ô nhập tin nhắn (chatInput selector).' };
    }

    inputEl.focus();

    if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
      const proto =
        inputEl.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(inputEl, text);
      } else {
        inputEl.value = text;
      }
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, inputEl };
    }

    // ContentEditable element
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(inputEl);
    selection?.removeAllRanges();
    selection?.addRange(range);

    document.execCommand('insertText', false, text);
    inputEl.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text })
    );
    return { ok: true, inputEl };
  }

  function findSendButtonByText() {
    const buttons = document.querySelectorAll('button');
    for (const btn of buttons) {
      const label = (btn.textContent || '').trim().toLowerCase();
      if ((label === 'gửi' || label === 'send') && !btn.disabled) {
        return btn;
      }
    }
    return null;
  }

  /**
   * Sends the currently filled message by clicking Send button or pressing Enter.
   */
  function clickSendButton() {
    const sendBtn = queryFirst(activeSelectors.sendButton, document) || findSendButtonByText();
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      return { ok: true, method: 'button' };
    }

    const inputEl = queryFirst(activeSelectors.chatInput, document);
    if (inputEl) {
      inputEl.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
        })
      );
      return { ok: true, method: 'enter' };
    }

    return { ok: false, error: 'Không tìm thấy nút Gửi (sendButton selector).' };
  }

  /**
   * Checks which selectors currently match on the page for debugging.
   */
  function diagnoseSelectors() {
    const report = {};
    for (const [key, list] of Object.entries(activeSelectors)) {
      let matchedSelector = null;
      let count = 0;
      for (const sel of list) {
        try {
          const found = document.querySelectorAll(sel);
          if (found.length > 0) {
            matchedSelector = sel;
            count = found.length;
            break;
          }
        } catch {
          // Ignore
        }
      }
      report[key] = { matched: Boolean(matchedSelector), selector: matchedSelector, count };
    }
    return report;
  }

  ns.domAdapter = {
    setCustomSelectors,
    getUnreadConversations,
    getActiveConversation,
    fillChatInput,
    clickSendButton,
    diagnoseSelectors,
  };
})();
