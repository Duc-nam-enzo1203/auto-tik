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
      const targets = [msgEl, msgEl.firstElementChild].filter(Boolean);
      for (const t of targets) {
        const style = window.getComputedStyle(t);
        if (
          style.alignSelf === 'flex-end' ||
          style.justifyContent === 'flex-end' ||
          style.flexDirection === 'row-reverse'
        ) {
          return true;
        }
      }
      // Geometric fallback: bubble sits on the right half of the message row
      const bubble = queryFirst(activeSelectors.messageText, msgEl);
      const rowRect = msgEl.getBoundingClientRect();
      if (bubble && rowRect.width > 120) {
        const bRect = bubble.getBoundingClientRect();
        const rowCenter = rowRect.left + rowRect.width / 2;
        if (bRect.left > rowCenter - 20 && bRect.right > rowRect.right - 80) {
          return true;
        }
      }
    } catch {
      // Ignore
    }
    return false;
  }

  function shortTextHash(str) {
    let h = 5381;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(16);
  }

  function buildConversationId(customerName, el, seedText = '') {
    const dataId =
      el?.getAttribute('data-conversation-id') ||
      el?.getAttribute('data-id') ||
      el?.getAttribute('data-session-id');
    if (dataId) return dataId;
    const clean = (customerName || 'unknown').trim().toLowerCase().replace(/\s+/g, '_');
    return seedText ? `conv_${clean}_${shortTextHash(seedText)}` : `conv_${clean}`;
  }

  function findUnrepliedConversationsByText() {
    const results = [];
    const seenRows = new Set();
    // Scope search to conversation list items first if available, avoiding full-document span/div scan
    const cardContainers = queryAll(activeSelectors.conversationItem, document);
    const candidates =
      cardContainers.length > 0
        ? cardContainers.flatMap((c) => Array.from(c.querySelectorAll('span, div')))
        : document.querySelectorAll('span, div');

    for (const el of candidates) {
      if (el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      const isUnrepliedLabel =
        txt === 'Chưa trả lời' ||
        txt === 'Unreplied' ||
        /^(?:hết hạn sau|expires in)\b/i.test(txt);
      if (!isUnrepliedLabel) continue;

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
        .filter(
          (l) =>
            l &&
            l !== 'Chưa trả lời' &&
            l !== 'Unreplied' &&
            !/^(?:hết hạn sau|expires in)\b/i.test(l) &&
            !/^\d{1,2}:\d{2}$/.test(l) &&
            !/^\d+$/.test(l)
        );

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

    // Also include rows with "Chưa trả lời" or "Hết hạn sau ..." (even without red unread dot)
    const seenIds = new Set(unread.map((u) => u.conversationId));
    const byText = findUnrepliedConversationsByText();
    for (const item of byText) {
      if (!seenIds.has(item.conversationId)) {
        seenIds.add(item.conversationId);
        unread.push(item);
      }
    }

    return unread;
  }

  /**
   * Checks whether the currently active conversation has "Chưa trả lời" / "Unreplied" status
   * in the left conversation list (so we don't reply to "Đã đóng" or already-replied threads).
   */
  function isActiveConversationUnreplied(customerName) {
    const cleanTarget = (customerName || '').trim().toLowerCase();
    const items = queryAll(activeSelectors.conversationItem, document);

    let activeRow = null;
    for (const item of items) {
      const cls = String(item.className || '').toLowerCase();
      const isSelected =
        item.getAttribute('aria-selected') === 'true' ||
        cls.includes('active') ||
        cls.includes('selected');
      if (isSelected) {
        activeRow = item;
        break;
      }
      if (cleanTarget) {
        const nameEl = queryFirst(activeSelectors.conversationCustomerName, item);
        const rowName = (nameEl?.textContent || '').trim().toLowerCase();
        if (rowName && rowName === cleanTarget) {
          activeRow = item;
        }
      }
    }

    if (activeRow) {
      const rowText = (activeRow.innerText || '').toLowerCase();
      if (rowText.includes('đã đóng') || rowText.includes('đã trả lời') || rowText.includes('closed') || rowText.includes('replied')) {
        return false;
      }
      if (rowText.includes('chưa trả lời') || rowText.includes('unreplied') || rowText.includes('hết hạn sau') || rowText.includes('expires in')) {
        return true;
      }
      const badgeEl = queryFirst(activeSelectors.unreadBadge, activeRow);
      if (badgeEl) {
        const style = window.getComputedStyle(badgeEl);
        if (style.display !== 'none' && style.visibility !== 'hidden') {
          return true;
        }
      }
    }

    // If user is inside "Chưa đọc" tab and row is not closed, treat as active unreplied even after read-dot clears
    const unreadMenuSelected = Boolean(
      document.querySelector('[data-uid="menu.item_chat-v2-menu-UNREAD"][class*="selected"]')
    );
    if (unreadMenuSelected && queryFirst(activeSelectors.chatInput, document)) {
      return true;
    }

    // If chat input is missing (e.g. closed chat), cannot reply
    const hasInput = Boolean(queryFirst(activeSelectors.chatInput, document));
    if (!hasInput) return false;

    // Fallback: if not explicitly marked closed/replied and input is active, allow when customer spoke last
    return true;
  }

  function isTikTokBuiltInBotMessage(msgEl, rawText) {
    const txt = (rawText || msgEl?.textContent || '').toLowerCase();
    return (
      txt.includes('câu trả lời tự động từ chatbot') ||
      txt.includes('câu trả lời tự động từ lời chào') ||
      txt.includes('auto-reply from chatbot') ||
      txt.includes('auto-reply from greeting')
    );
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
      if (!shop && !buyer) {
        if (el.querySelector('.chatd-message--left') && !el.querySelector('.chatd-bubble--other')) {
          continue;
        }
        // If neither shop nor buyer marker matched and there's no bubble at all, skip system text
        if (!el.querySelector('.chatd-bubble, [class*="bubble"]')) {
          continue;
        }
      }
      const sender = shop
        ? isTikTokBuiltInBotMessage(el)
          ? 'tiktok_bot'
          : 'shop'
        : 'customer';
      const textEl = queryFirst(activeSelectors.messageText, el);
      const text = (textEl ? textEl.textContent : el.textContent || '').trim();
      const mediaEl = queryFirst(activeSelectors.messageMedia, el);
      const hasMedia = Boolean(mediaEl);
      const mediaUrl =
        mediaEl && mediaEl.tagName === 'IMG' ? mediaEl.currentSrc || mediaEl.src || '' : '';

      if (!text && !hasMedia) continue;

      messages.push({
        sender,
        text,
        hasMedia,
        mediaUrl,
      });
    }

    // Find trailing consecutive customer messages (skipping TikTok's built-in chatbot auto-replies)
    let lastCustomerMessage = '';
    let hasMediaOnly = false;
    let hasTrailingMedia = false;
    let lastSenderIsCustomer = false;

    let endIdx = messages.length - 1;
    while (endIdx >= 0 && messages[endIdx].sender === 'tiktok_bot') {
      endIdx--;
    }

    if (endIdx >= 0) {
      const lastRealMsg = messages[endIdx];
      lastSenderIsCustomer = lastRealMsg.sender === 'customer';
      if (lastSenderIsCustomer) {
        const trailingTexts = [];
        let anyMedia = false;
        for (let i = endIdx; i >= 0; i--) {
          if (messages[i].sender === 'tiktok_bot') continue;
          if (messages[i].sender !== 'customer') break;
          if (messages[i].text) trailingTexts.unshift(messages[i].text);
          if (messages[i].hasMedia) anyMedia = true;
        }
        lastCustomerMessage = trailingTexts.join('\n').trim();
        hasTrailingMedia = anyMedia;
        hasMediaOnly = anyMedia && !lastCustomerMessage;
      }
    }

    // Collect product and order context visible on screen (also fallback to shared product cards in chat)
    const productEls = queryAll(activeSelectors.productContext, document).slice(0, 3);
    let productContext = productEls
      .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n---\n')
      .slice(0, 1200);
    if (!productContext) {
      const chatProductCards = Array.from(
        document.querySelectorAll('[data-testid*="product" i], [class*="product-card"]')
      ).slice(-2);
      productContext = chatProductCards
        .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n---\n')
        .slice(0, 800);
    }

    const orderListContainer = queryFirst(activeSelectors.orderContext, document);
    let orderContext = '';
    if (orderListContainer) {
      const orderCards = Array.from(orderListContainer.children || []).slice(0, 4);
      const formattedOrders = [];
      for (const card of orderCards) {
        const raw = (card.innerText || '').trim();
        if (!raw) continue;
        const lines = raw
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        const statusLine =
          lines.find((l) =>
            /^(đang chờ lấy hàng|đang chờ vận chuyển|đang trung chuyển|đang giao hàng|đang giao|đã giao hàng|đã giao|đã hoàn thành|đã hủy|chờ xác nhận)/i.test(
              l
            )
          ) || lines[0] || '';
        const orderIdLine = lines.find((l) => /^#\d{8,}/.test(l)) || '';
        const dateLine = lines.find((l) => /^\d{2}\/\d{2}\/\d{4}/.test(l)) || '';
        const productLine =
          lines.find((l) => l.length > 20 && !/^#/.test(l) && l !== statusLine) || '';
        formattedOrders.push(
          [
            orderIdLine ? `Đơn ${orderIdLine}` : 'Đơn hàng',
            statusLine ? `Trạng thái: ${statusLine}` : '',
            dateLine ? `Ngày: ${dateLine}` : '',
            productLine ? `SP: ${productLine}` : '',
          ]
            .filter(Boolean)
            .join(' | ')
        );
      }
      orderContext =
        formattedOrders.length > 0
          ? formattedOrders.join('\n')
          : orderListContainer.innerText.replace(/\s+/g, ' ').trim().slice(0, 1000);
    }

    // Derive stable conversationId from URL, DOM attribute, or customerName + first message seed
    const urlMatch = window.location.href.match(/(?:conversation_id|session_id|chat_id)=([^&]+)/i);
    const seedText = messages[0]?.text || '';
    const conversationId = urlMatch
      ? urlMatch[1]
      : buildConversationId(customerName, headerNameEl?.parentElement, seedText);

    const isUnreplied = isActiveConversationUnreplied(customerName);

    // Only attach images from the last 4 messages so old photos aren't re-fetched on every turn
    const imageUrls = messages
      .slice(-4)
      .filter((m) => m.sender === 'customer' && m.mediaUrl)
      .slice(-2)
      .map((m) => m.mediaUrl);

    return {
      conversationId,
      customerName,
      messages,
      lastSenderIsCustomer,
      lastCustomerMessage,
      hasMediaOnly,
      hasTrailingMedia,
      imageUrls,
      isUnreplied,
      productContext,
      orderContext,
    };
  }

  /**
   * Returns current text inside the chat input box (to avoid overwriting staff drafts).
   */
  function getChatInputValue() {
    const inputEl = queryFirst(activeSelectors.chatInput, document);
    if (!inputEl) return '';
    if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
      return String(inputEl.value || '');
    }
    return String(inputEl.textContent || '');
  }

  /**
   * Captures a lightweight snapshot of the currently rendered customer, messages, and order panel.
   */
  function getConversationSnapshot() {
    const headerEl = queryFirst(activeSelectors.activeChatCustomerName, document);
    const customerName = (headerEl?.textContent || '').trim().toLowerCase();
    const msgEls = queryAll(activeSelectors.messageItem, document);
    const lastMsgText = msgEls.length > 0 ? (msgEls[msgEls.length - 1].textContent || '').trim().slice(0, 80) : '';
    const messagesSignature = `${msgEls.length}:${lastMsgText}`;
    const orderEl = queryFirst(activeSelectors.orderContext, document);
    const orderSignature = orderEl ? (orderEl.innerText || '').trim().slice(0, 120) : '';
    return { customerName, messagesSignature, orderSignature };
  }

  /**
   * Waits until the active conversation header, messages, AND order panel finish updating
   * after clicking a conversation row (prevents reading stale context from the previous customer).
   */
  async function waitForConversationSwitch(prevSnapshotOrName, timeoutMs = 4500) {
    const prev =
      typeof prevSnapshotOrName === 'string'
        ? { customerName: prevSnapshotOrName.trim().toLowerCase(), messagesSignature: '', orderSignature: '' }
        : prevSnapshotOrName || { customerName: '', messagesSignature: '', orderSignature: '' };

    const start = Date.now();
    let headerChanged = false;
    let lastMsgSig = '';
    let stableCount = 0;

    while (Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 180));
      const snap = getConversationSnapshot();
      if (!snap.customerName || snap.customerName === prev.customerName) {
        continue;
      }
      headerChanged = true;

      const messagesUpdated = !prev.messagesSignature || snap.messagesSignature !== prev.messagesSignature;
      const ordersUpdated = !prev.orderSignature || snap.orderSignature !== prev.orderSignature;

      if (messagesUpdated) {
        if (snap.messagesSignature === lastMsgSig) {
          stableCount++;
        } else {
          lastMsgSig = snap.messagesSignature;
          stableCount = 0;
        }
        // Return immediately once orders updated OR messages stayed stable for 2 ticks (~360ms)
        if ((ordersUpdated && stableCount >= 1) || stableCount >= 2) {
          return true;
        }
      }
    }

    // Only proceed if header actually changed and messages updated
    if (headerChanged) {
      const finalSnap = getConversationSnapshot();
      return finalSnap.messagesSignature !== prev.messagesSignature;
    }
    return false;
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

  function isStarElementAlreadyActive(el) {
    if (!el) return false;
    const ariaSelected = el.getAttribute('aria-selected');
    if (ariaSelected === 'true') return true;
    if (ariaSelected === 'false') return false;
    if (el.getAttribute('aria-pressed') === 'true') return true;
    const svg = el.tagName === 'SVG' ? el : el.querySelector('svg');
    if (svg) {
      const color = window.getComputedStyle(svg).color || '';
      const fill = svg.getAttribute('fill') || '';
      const pathFill = svg.querySelector('path, polygon')?.getAttribute('fill') || '';
      const combined = `${color} ${fill} ${pathFill}`.toLowerCase();
      // Yellow/Gold star color indicates already starred
      if (
        combined.includes('250, 173') ||
        combined.includes('255, 193') ||
        combined.includes('245, 158') ||
        combined.includes('255, 180') ||
        combined.includes('#faad') ||
        combined.includes('#ffb4') ||
        combined.includes('#f59e') ||
        combined.includes('gold') ||
        combined.includes('yellow')
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Clicks the Star icon in the chat header to mark important conversations (e.g. size exchange).
   */
  function starActiveConversation() {
    let starBtn = queryFirst(activeSelectors.starButton, document);

    if (!starBtn) {
      // Fallback: locate star button in [role="topbar"] (typically second-to-last icon button before "...")
      const topbar = document.querySelector('[role="topbar"]');
      if (topbar) {
        const candidates = Array.from(topbar.querySelectorAll('button, [role="button"]')).filter((b) =>
          Boolean(b.querySelector('svg'))
        );
        for (const btn of candidates) {
          const hint = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''} ${btn.getAttribute('data-testid') || ''} ${btn.innerHTML}`.toLowerCase();
          if (hint.includes('star') || hint.includes('sao') || hint.includes('polygon')) {
            starBtn = btn;
            break;
          }
        }
        // In TikTok Seller Center topbar right icons: [power/close] [assign] [star] [...]
        if (!starBtn && candidates.length >= 4) {
          starBtn = candidates[candidates.length - 2];
        }
      }
    }

    if (!starBtn) {
      return { ok: false, error: 'Không tìm thấy nút Gắn sao trên thanh tiêu đề.' };
    }

    if (isStarElementAlreadyActive(starBtn)) {
      return { ok: true, alreadyStarred: true };
    }

    starBtn.click();
    return { ok: true, starred: true };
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

  /**
   * When the current list has 0 unread items, checks if "Chưa trả lời" or "Chưa đọc"
   * sidebar menu item has a non-zero count and switches to it.
   */
  function switchToPendingMenuTabIfNeeded() {
    const menuUids = [
      'menu.item_chat-v2-menu-UNREPLIED',
      'menu.item_chat-v2-menu-UNREAD',
    ];
    for (const uid of menuUids) {
      const item = document.querySelector(`[data-uid="${uid}"]`);
      if (!item) continue;
      const isSelected = String(item.className || '').includes('selected');
      if (isSelected) continue;
      const suffixEl = item.querySelector('[class*="suffix"]');
      const rawCount = (suffixEl?.textContent || '').trim();
      const count = rawCount.includes('99') ? 99 : parseInt(rawCount, 10);
      if (!Number.isNaN(count) && count > 0) {
        item.click();
        return true;
      }
    }
    return false;
  }

  ns.domAdapter = {
    setCustomSelectors,
    getUnreadConversations,
    switchToPendingMenuTabIfNeeded,
    getActiveConversation,
    getConversationSnapshot,
    getChatInputValue,
    waitForConversationSwitch,
    fillChatInput,
    clickSendButton,
    starActiveConversation,
    diagnoseSelectors,
  };
})();
